"""Extract one local document as unverified text for Bloodfloor. See docs/SCAN.md."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import resource
import stat
import subprocess
import sys
import tempfile
import time


# BF-FILES. Bound the source like the plan register. Limit one review packet
# independently of the total sheets in a source. No document goes to a URL.
SOURCE_BYTES = 12 * 1024 * 1024
PACKET_BYTES = 1_500_000
MAX_SHEETS = 120
MAX_PAGE = 5000
MAX_TEXT = 30_000
CONTROLS = re.compile(r'[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]')


class ScanError(Exception):
    pass


def units(value):
    return len(value.encode("utf-16-le")) // 2


def select_pages(value, count):
    if value is None:
        if count > MAX_SHEETS:
            raise ScanError("Select up to 120 pages with --pages.")
        return list(range(1, count + 1))
    selected = set()
    for item in value.split(","):
        if not re.fullmatch(r"[1-9][0-9]{0,3}(-[1-9][0-9]{0,3})?", item):
            raise ScanError("Use page numbers and ranges such as --pages 1,3-5.")
        first, _, last = item.partition("-")
        start, end = int(first), int(last or first)
        if start > end or end > min(count, MAX_PAGE):
            raise ScanError("Select existing pages from 1 to 5000 in ascending ranges.")
        for page in range(start, end + 1):
            if page in selected:
                raise ScanError("Select each page only once.")
            selected.add(page)
            if len(selected) > MAX_SHEETS:
                raise ScanError("Select up to 120 pages per packet.")
    return sorted(selected)


def read_source(path):
    # Hash and parse one snapshot. Avoid waiting on a pipe or device.
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW), "rb") as src:
        if not stat.S_ISREG(os.fstat(src.fileno()).st_mode):
            raise ScanError("Select a regular local file.")
        data = src.read(SOURCE_BYTES + 1)
    if len(data) > SOURCE_BYTES:
        raise ScanError("The source exceeds 12 MiB.")
    if (not path.name.strip() or units(path.name) > 180 or CONTROLS.search(path.name) or
            re.search(r"[\\\n\t]", path.name)):
        raise ScanError("Use a plain filename up to 180 characters.")
    if not data.startswith((b"%PDF-", b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff")):
        raise ScanError("Select a PDF, PNG or JPEG.")
    return data


def run(tool, args, data, work, deadline, limit=256_000):
    # Bound each native reader. The private working directory and resource
    # limits are not a security sandbox. Use a separate offline VM for new files.
    def restrict():
        for key, cap in [(resource.RLIMIT_FSIZE, limit + 1), (resource.RLIMIT_AS, 1536 << 20),
                         (resource.RLIMIT_CORE, 0)]:
            soft, hard = resource.getrlimit(key)
            if soft == resource.RLIM_INFINITY or soft > cap:
                resource.setrlimit(key, (cap, hard))

    env = {"PATH": os.defpath, "LC_ALL": "C", "HOME": work, "TMPDIR": work, "OMP_THREAD_LIMIT": "1"}
    with tempfile.TemporaryFile(dir=work) as output:
        try:
            subprocess.run([tool, *args], input=data, stdout=output, stderr=subprocess.DEVNULL,
                           timeout=min(45, deadline - time.monotonic()), check=True, cwd=work,
                           env=env, preexec_fn=restrict)
        except FileNotFoundError:
            raise ScanError(f"Install {tool} from your system packages.") from None
        except subprocess.TimeoutExpired:
            raise ScanError(f"{tool} reached the scan time limit.") from None
        except subprocess.SubprocessError:
            raise ScanError(f"{tool} failed. Check the document and local reader limits.") from None
        output.seek(0)
        result = output.read(limit + 1)
        if len(result) > limit:
            raise ScanError(f"{tool} exceeded its output limit.")
        return result


def clean(raw):
    text = raw.decode("utf-8").replace("\r\n", "\n").replace("\r", "\n").strip("\n\f")
    if CONTROLS.search(text):
        raise ScanError("Check for hidden control characters or use --ocr.")
    if units(text) > MAX_TEXT:
        raise ScanError("The page exceeds 30,000 characters. Review a smaller area.")
    return text


def extract(data, pdf, page, force, read):
    pages = ["-f", str(page), "-l", str(page)]
    if pdf and not force:
        raw = read("pdftotext", [*pages, "-layout", "-nopgbrk", "-enc", "UTF-8", "-", "-"], data)
        text = clean(raw)
        if text.strip():
            return {"page": page, "method": "text", "text": text}
    if pdf:
        data = read("pdftoppm", [*pages, "-singlefile", "-gray", "-scale-to", "4800", "-"],
                    data, limit=24_000_000)
    text = clean(read("tesseract", ["stdin", "stdout", "-l", "eng"], data))
    if not text.strip():
        raise ScanError("No text found. Check the image or select other pages.")
    return {"page": page, "method": "ocr", "text": text}


def packet(path, selection, force):
    data = read_source(path)
    pdf = data.startswith(b"%PDF-")
    deadline = time.monotonic() + 600
    with tempfile.TemporaryDirectory() as work:
        def read(tool, args, source, **kwargs):
            return run(tool, args, source, work, deadline, **kwargs)

        count = 1
        if pdf:
            info = read("pdfinfo", ["-"], data)
            matches = re.findall(rb"^Pages:[ \t]+([1-9][0-9]{0,8})[ \t]*$", info, flags=re.MULTILINE)
            if len(matches) != 1:
                raise ScanError("Cannot determine the PDF page count.")
            count = int(matches[0])
        rows = []
        for page in select_pages(selection, count):
            try:
                rows.append(extract(data, pdf, page, force, read))
            except ScanError as exc:
                raise ScanError(f"Page {page}. {exc}") from None
    result = {"format": "bloodfloor-scan/1", "name": path.name,
              "digest": hashlib.sha256(data).hexdigest(), "pages": rows}
    encoded = json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode("utf-8") + b"\n"
    if len(encoded) > PACKET_BYTES:
        raise ScanError("The packet exceeds 1.5 MB. Select fewer pages.")
    return encoded


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("source", type=Path, help="Local PDF, PNG or JPEG")
    parser.add_argument("--pages", help="Page numbers, for example 1,3-5. Default is all pages.")
    parser.add_argument("--ocr", action="store_true", help="Read rendered pages even if a PDF has embedded text.")
    parser.add_argument("-o", "--output", type=Path, help="New private JSON file. Default is standard output.")
    args = parser.parse_args()
    try:
        content = packet(args.source, args.pages, args.ocr)
        if args.output:
            # Refuse to overwrite a source, prior packet or symlink.
            with os.fdopen(os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as out:
                out.write(content)
        else:
            sys.stdout.buffer.write(content)
    except FileExistsError:
        parser.error("The destination exists. Choose a new filename.")
    except (OSError, UnicodeError):
        parser.error("Check local input and output access, free space and UTF-8 encoding.")
    except ScanError as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
