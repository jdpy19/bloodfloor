# Codes and ordinances

Open **Standards → Codes & ordinances**. Search by subject, section or ID, then choose a jurisdiction. Expand a source to see its scope, edition, dates and link. **Download index** saves the complete [catalog](../domain/regulations.json). The same metadata travels with the standards register and agent input. A browser search covers the index. Private full-text search runs in the offline CLI.

The December 30, 2026 collection covers selected subjects in Indiana, Hamilton County and Noblesville. It includes 18 archived PDFs and nine links. The browser opens the publisher’s live URL, which can change. Use the digest to identify the exact copy in the private archive. Access the incorporated [ICC text](https://codes.iccsafe.org/content/INRC2020P1) through the publisher. Indiana’s [adoption and amendments](https://www.in.gov/dhs/boards-and-commissions/fpbsc-rules/) alone cannot answer every building question.

### Before applying a provision

1. Confirm parcel boundaries and each responsible authority. Compare the [county map](https://www.hamiltoncounty.in.gov/DocumentCenter/View/1450/County-Jurisdictional-Map-PDF#page=2) with [Noblesville § 159.005](https://codelibrary.amlegal.com/codes/noblesville/latest/noblesville_in/0-0-0-8075). Planning, building, health and drainage can have different boundaries.
2. Confirm the governing date, adopted edition, amendments, exceptions, overlays, planned development conditions and agency interpretations. Unknown dates remain visible. Filtering the list never selects an office or changes a calculation.
3. Read related provisions separately. For sewer review, compare [§ 50.008(D)](https://codelibrary.amlegal.com/codes/noblesville/latest/noblesville_in/0-0-0-76854) with [§ 159.080](https://codelibrary.amlegal.com/codes/noblesville/latest/noblesville_in/0-0-0-9267). The provisions use different applicability and measurement conditions. Also verify state rules, county health review and site feasibility.
4. Check the original pages, particularly figures, signed scans and tables. Resolve conflicts with the reviewing office. Record the document ID, revision, PDF digest, page, section, evidence and qualified reviewer with the project.

## Private document store

Use Node 24.12 or later and Poppler’s `pdftotext` for PDF ingestion. Reading an existing store only needs Node and the Bloodfloor engine. Work in a restricted, encrypted directory outside the repository and web root. Protect and back up the SQLite file separately from project storage. It contains plaintext documents and derived text. Limit access to trusted operators. Use an isolated, patched environment to scan and process files that you are authorized to store. The importer accepts local files only. It does not follow URLs, grant publication rights or perform malware screening.

Run from the repository root or the extracted offline kit. Set `STORE` to a private directory containing `manifest.json` and an `inbox` directory. Use one file named `ID.pdf` per PDF record. A pinned index can serve directly as the manifest. Link records need no file.

```sh
set -eu
umask 077
DB="$STORE/regulations.sqlite"
REV=$(node regulations-cli.mjs ingest "$DB" "$STORE/manifest.json" "$STORE/inbox")
node regulations-cli.mjs search "$DB" "$REV" '300 feet'
node regulations-cli.mjs get "$DB" "$REV" NOB-SEWER > "$STORE/sewer-copy.pdf"
node regulations-cli.mjs export "$DB" "$REV" > "$STORE/candidate.json"
```

The import transaction stores original PDFs once per SHA-256 digest and preserves prior manifests. A new edition gets a new revision. Replaying a pinned manifest fails if a PDF or the catalog changed. Each read checks the manifest and the requested original and extracted page data. A hash detects unexpected byte changes only when compared with a trusted record. Keep the reviewed revision separately.

Search returns literal, case-insensitive matches by document ID and one-based PDF page. The `unreadable` list reports pages with no extractable text. Line wraps, diagrams, partial text layers and OCR errors can still hide results. No OCR runs automatically. Read the Hamilton County sewage scan visually. Link-only records have no local pages.

## Add a jurisdiction or an edition

1. Copy the index to a private working manifest. Keep `version` at 1 and remove the top-level `revision` only when deliberately preparing a new version. Preserve unchanged pins. Include all documents intended for the next application index. Retain old editions under distinct IDs when users need them side by side.
2. Follow the exact record fields in the [index](../domain/regulations.json). Use unique uppercase IDs with digits and hyphens. Choose `state`, `county` or `city` and a distinct jurisdiction name including the state. Record the publisher or authority in the edition or title. Use a verified public HTTPS address without credentials, queries or fragments. Record a page or section in `locator`. Review every field for sensitive content.
3. Use ISO calendar dates. Set `checked` to the actual source review date. Enter `effective` and the exclusive `until` date only with supporting evidence. Use an empty string for either unknown date. A signature, a retrieval date or a revision label cannot establish legal effect by itself.
4. For a new PDF, set `format` to `pdf`, `page` to the opening page, `sha256` to an empty string and both `pages` and `searchable` to zero. For a link, set `format` to `link` and all three counts to zero. Never include private excerpts in public metadata. Each catalog accepts up to 512 records, 256 MiB of input PDFs and 50,000 pages. Individual PDFs are limited to 48 MiB, 10,000 pages, 16 MiB of extracted output and 30 seconds of extraction.
5. Ingest, inspect the candidate against authoritative originals and review the diff. Check publisher rights, dates, labels, scan gaps and locators. After review, copy the exported metadata to `domain/regulations.json`, update the decision evidence per [AGENTS.md](../AGENTS.md) and run `npm run check`. Rebuild the app and kit. Re-exporting a prior revision restores its index without deleting newer holdings.
6. Treat every newly discovered provision as a candidate for professional review. Enabling an automated comparison requires a separate change to the [standards register](../domain/standards.json), Blood implementation, scope, tests for thresholds and exceptions, and independent review. Neither an import nor a successful test can authorize construction.

The [BF-CATALOG decision](../assurance/decisions.mjs) connects integrity and input checks to NIST SP 800-53 SI-7 and SI-10, citation traceability to ISO/IEC/IEEE 29148, and the controlled exchange to ISO 19650-4. Limits, the local schema, SQLite and the private workflow are project choices.
