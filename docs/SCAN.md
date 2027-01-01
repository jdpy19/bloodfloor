# Read a source sheet

Use one edition of the original for each review. Choose a single PDF page or a PNG or JPEG photo in the document reader. The browser loads its PDF and English OCR tools from this installation. It extracts text and prepares a preview on the device. Reading the page sends no file to an OCR service. Saving project inputs or attaching an original is a separate action. For sensitive records, confirm who can access the project and its backups.

The reader uses embedded PDF text when available. It uses optical character recognition (OCR) for photos and pages without text. A scanned plan can have a few searchable letters in its title block or an old OCR layer. Force OCR when the text does not match the visible sheet. Check the entire original. A preview can omit annotations, form values or fine linework. Large drawings often need a crop of the schedule. Keep the original and record the crop's source page and location.

## Check each input

1. Match the document, edition, sheet code, physical PDF page and drawing detail. Page 3 of the PDF can be sheet C101.
2. Compare each proposed value with the original. Check digits, negative signs, fractions, decimal points, units, table headings and the applicable revision. Check the scale bar only on drawings intended for scaling.
3. For a boundary or elevation, check the coordinate reference, axis order, origin, foot definition, vertical datum and benchmark against the survey. For sizing or service data, check the exact member or equipment ID and design conditions. Keep unknowns open.
4. Check the target project, lot and object before applying a change. Review any affected calculations and drawings. Save the revision and keep the source available for the next reviewer.

The document fingerprint identifies the source file bytes. It cannot authenticate a surveyor or a seal, establish that an edition is current, or verify extracted text. A scan packet can be edited. Independently compare the digest against the original when importing a packet from another device. Never treat OCR as an engineering decision or approval.

## Try a sample

Save the following fictitious rows as a UTF-8 text file. Select **Electrical supply** in a house, then read the file. Confirm the three values. Enter a row label. Check that the missing supply path data remains open.

```text
Supply: 240 V
Design demand: 4800 VA
Design current limit: 25 A
```

The design current for this example is 20 A. The source supplies no length, conductor resistance or voltage drop budget. Do not infer these values from the example.

For a sample boundary, set a local test grid in international feet, a test datum and benchmark, and an origin at 1000 east and 5000 north. Use these ordered pairs on a new house with a footprint inside the lot.

```text
1000 5000
1200 5000
1200 4800
1000 4800
```

After applying the boundary, choose **Elevation triangles**. These two triangles cover a small part of the lot. The third column represents the existing surface. The fourth represents the proposed surface.

```text
1000 5000 0 1
1018 5000 0 1
1000 4988 0 1
1018 4988 0 -2
1018 5000 0 1
1000 4988 0 1
```

Check for 216 square feet of coverage in **Survey & civil**. The example does not represent Baker James Farm.

## Run the offline reader

Use the Linux command-line reader for batches or an isolated workstation. It uses Python 3.10 or later with system Poppler and Tesseract English data. An Ubuntu installation can use the following packages.

```sh
sudo apt-get install --no-install-recommends python3 poppler-utils tesseract-ocr tesseract-ocr-eng fonts-liberation
```

Run from the repository root with a private output directory. Choose a new destination for each scan.

```sh
python3 scripts/scan-document.py survey.pdf --pages 1,3-5 -o survey.scan.json
python3 scripts/scan-document.py schedule.pdf --pages 2 --ocr -o schedule.scan.json
python3 scripts/scan-document.py photo.jpg -o photo.scan.json
```

Select the resulting JSON as the source in the studio. Pages keep their physical numbers. Omit `--pages` to read every page in a document with at most 120 pages. Select explicit ranges for larger documents. Use `--ocr` to ignore embedded text in the selected pages. Without `-o`, the command writes the complete packet to standard output. Avoid that mode in logs and recorded terminals.

The JSON contains the format identifier `bloodfloor-scan/1`, the basename in `name`, a lowercase SHA-256 `digest` of the full source file and a list of `pages`. Each page has its original one-based page number, the extraction method (`text` or `ocr`) and the text. The packet excludes source images and approval fields. A blank page or reader failure stops the batch. Exclude blank pages explicitly. Never mix pages from different editions.

| Limit | Value |
| --- | --- |
| Source file | 12 MiB |
| Browser image | 32 megapixels and 16,384 pixels per side |
| Browser rendering | Up to 8 megapixels and 3,600 pixels per side |
| Browser preview | Up to 1,600 pixels per side |
| Physical page | 1 through 5,000 |
| Text per page | 30,000 UTF-16 code units |
| Offline packet | Up to 120 distinct pages and 1,500,000 UTF-8 bytes |
| Offline process | 45 seconds per tool, 10 minutes per batch |

## Isolate untrusted files

Treat new documents and extracted text as untrusted. For an unfamiliar source, prepare a disposable, patched Linux virtual machine. Install the tools first. Disable network access and shared folders, provide a read-only copy of the source and run as an unprivileged user. Keep the workspace free of credentials and unrelated records. Use a private temporary directory and take out only the reviewed packet. Dispose of the workspace afterward. File size and process limits cannot isolate an unsafe native parser. OCR does not replace malware scanning.

## Verify the readers

```sh
python3 test/qa/scan_document.py
npm run build
CHROME_BIN=/path/to/chromium node test/qa/scan-browser.mjs
```

The tests generate synthetic pages and exercise real text extraction, forced OCR, image recognition and rejected input. The browser test checks the studio's content security policy and rejects external requests. Browser notices are available at `/scan-licenses.txt` in the running application.
