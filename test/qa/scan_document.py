"""Offline acceptance tests. Run python3 test/qa/scan_document.py on Linux."""

import hashlib
import json
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch


CLI = Path(__file__).resolve().parents[2] / "scripts/scan-document.py"
scanner = runpy.run_path(str(CLI))
ScanError = scanner["ScanError"]


def stream(data, fields=b""):
    return b"<< " + fields + b" /Length %d >>\nstream\n" % len(data) + data + b"\nendstream"


def document(*pages, image=None):
    # Generate a small PDF without optional Python dependencies. Use real
    # Poppler and Tesseract readers against synthetic, non-project values.
    kids = b" ".join(b"%d 0 R" % (5 + 2 * i) for i in range(len(pages)))
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [" + kids + b"] /Count %d >>" % len(pages),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    for label in pages:
        content = b"BT /F1 24 Tf 60 100 Td (" + label + b") Tj ET" if label else b""
        extra = b""
        if image:
            content += b" q 720 0 0 240 0 0 cm /Photo Do Q"
            extra = b" /XObject << /Photo 6 0 R >>"
        objects.append(stream(content))
        objects.append(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 720 240] /Resources << "
                       b"/Font << /F1 3 0 R >>" + extra + b" >> /Contents %d 0 R >>" % len(objects))
    if image:
        objects.append(stream(image, b"/Type /XObject /Subtype /Image /Width 720 /Height 240 "
                              b"/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode"))
    pdf = b"%PDF-1.4\n"
    offsets = []
    for i, obj in enumerate(objects, 1):
        offsets.append(len(pdf))
        pdf += b"%d 0 obj\n" % i + obj + b"\nendobj\n"
    xref = len(pdf)
    pdf += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    pdf += b"".join(b"%010d 00000 n \n" % offset for offset in offsets)
    return pdf + b"trailer << /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)


def photo(fmt):
    return subprocess.run(["pdftoppm", "-singlefile", "-r", "72", "-" + fmt, "-"],
                          input=document(b"BENCHMARK 810.25 FT"), stdout=subprocess.PIPE, check=True).stdout


class Scan(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "Survey 01.pdf"

    def invoke(self, data, *args, succeeds=True):
        self.path.write_bytes(data)
        result = subprocess.run([sys.executable, CLI, self.path, *args], capture_output=True, timeout=30)
        if succeeds:
            self.assertEqual(result.returncode, 0, result.stderr.decode())
            self.assertEqual(result.stderr, b"")
            return result.stdout
        self.assertEqual(result.returncode, 2)
        self.assertEqual(result.stdout, b"")
        self.assertNotIn(b"BENCHMARK", result.stderr)
        self.assertNotIn(self.path.name.encode(), result.stderr)
        return result.stderr

    def test_selected_pages_keep_source_digest_and_real_numbers(self):
        data = document(b"First", b"Second", b"Third", b"Fourth")
        result = json.loads(self.invoke(data, "--pages", "3-4,1"))
        self.assertEqual(result, {
            "format": "bloodfloor-scan/1", "name": self.path.name,
            "digest": hashlib.sha256(data).hexdigest(),
            "pages": [{"page": n, "method": "text", "text": label}
                      for n, label in [(1, "First"), (3, "Third"), (4, "Fourth")]]
        })

    def test_image_files_and_pdf_image_fallback(self):
        jpeg = photo("jpeg")
        for extension, data in [(".png", photo("png")), (".jpg", jpeg), (".pdf", document(b"", image=jpeg))]:
            with self.subTest(extension=extension):
                self.path = self.path.with_suffix(extension)
                result = json.loads(self.invoke(data))
                self.assertEqual(result["digest"], hashlib.sha256(data).hexdigest())
                self.assertEqual(len(result["pages"]), 1)
                page = result["pages"][0]
                self.assertEqual((page["page"], page["method"]), (1, "ocr"))
                self.assertRegex(page["text"], r"BENCHMARK\s+810\.25\b")

    def test_force_ocr_bypasses_an_inaccurate_text_layer(self):
        data = document(b"Wrong", image=photo("jpeg"))
        self.assertEqual(json.loads(self.invoke(data))["pages"][0]["text"], "Wrong")
        page = json.loads(self.invoke(data, "--ocr"))["pages"][0]
        self.assertEqual((page["page"], page["method"]), (1, "ocr"))
        self.assertRegex(page["text"], r"BENCHMARK\s+810\.25\b")
        self.assertNotIn("Wrong", page["text"])

    def test_reader_failures_do_not_expose_document_contents(self):
        for problem, message in [(FileNotFoundError(), "Install pdfinfo"),
                                 (subprocess.TimeoutExpired("pdfinfo", 1), "time limit")]:
            self.path.write_bytes(document(b"BENCHMARK"))
            with patch.object(subprocess, "run", side_effect=problem), self.assertRaisesRegex(ScanError, message):
                scanner["packet"](self.path, None, False)

    def test_private_output_and_no_overwrite(self):
        out = self.path.with_suffix(".json")
        data = document(b"First")
        self.assertEqual(self.invoke(data, "-o", out), b"")
        original = out.read_bytes()
        self.assertEqual(json.loads(original)["pages"][0]["text"], "First")
        self.assertEqual(out.stat().st_mode & 0o077, 0)
        self.assertIn(b"exists", self.invoke(document(b"Second"), "-o", out, succeeds=False))
        self.assertEqual(original, out.read_bytes())

    def test_blank_sheet_does_not_publish_a_partial_scan(self):
        out = self.path.with_suffix(".json")
        error = self.invoke(document(b"BENCHMARK", b""), "-o", out, succeeds=False)
        self.assertIn(b"Page 2", error)
        self.assertFalse(out.exists())

    def test_invalid_documents_and_page_requests(self):
        self.invoke(b"%PDF-BENCHMARK", succeeds=False)
        self.invoke(b"\x89PNG\r\n\x1a\nBENCHMARK", succeeds=False)
        self.invoke(b"BENCHMARK", succeeds=False)
        self.path = self.path.with_name("Scan\treader.pdf")
        self.assertIn(b"filename", self.invoke(document(b"First"), succeeds=False))
        self.path = self.path.with_name("Survey.pdf")
        self.invoke(b"%PDF-" + bytes(scanner["SOURCE_BYTES"]), succeeds=False)
        self.invoke(document(b"BENCHMARK"), "--pages", "2", succeeds=False)
        select = scanner["select_pages"]
        for value in ["", "0", "3-2", "2,2", "1-4,3", "1,,2", "1-121", "1,5001", "1.2", "-1", None]:
            with self.assertRaises(ScanError):
                select(value, 5001)
        self.assertEqual(len(select(None, 120)), 120)
        self.assertEqual(select("5000", 5001), [5000])

    def test_guard_text_and_packet_bounds(self):
        clean = scanner["clean"]
        self.assertEqual(len(clean(("🟩" * 15_000).encode())), 15_000)
        for value in [b"x" * 30_001, ("🟩" * 15_001).encode(), b"\x00", "\u0085".encode(), "\u202d".encode()]:
            with self.assertRaises(ScanError):
                clean(value)
        self.path.write_bytes(document(b"First"))
        packet = scanner["packet"]
        with patch.dict(packet.__globals__, PACKET_BYTES=100), self.assertRaisesRegex(ScanError, "1.5 MB"):
            packet(self.path, None, False)


if __name__ == "__main__":
    unittest.main()
