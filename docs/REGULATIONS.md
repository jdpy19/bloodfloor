# Codes and ordinances

## Find sources for a proposed house

1. Click the project title in the navigation panel to edit the brief. Enter **House coordinates** in WGS 84 decimal degrees, latitude first. Use a point at the proposed house. The address field is a label. A parcel centroid or mailing city may place a house in the wrong jurisdiction.
2. Read the county, municipality, planning area and warnings. Confirm the actual reviewing office and governing date before selecting a checklist. Save the brief.
3. Open **Standards → Codes & ordinances**. Search the candidate sources by subject, section or ID. Expand a source to inspect dates, scope, edition, page and publisher. Use **Browse all sources** to check other authorities. Without a point the browser starts with the full collection.
4. **Download index** saves the complete [catalog](../domain/regulations.json). The standards register and agent review use the location subset with the catalog revision and map date. They omit the numeric point. The private project and its backups contain the coordinates. No external geocoding service is used.

Try the same selection from the repository or extracted kit. These examples exercise Noblesville, an unincorporated planning area near Noblesville, Speedway and a dated transition in Cumberland. Substitute example points only. Shell histories can retain arguments.

```sh
node regulations-cli.mjs locate '40.044708,-86.001106' 2026-12-30
node regulations-cli.mjs locate '40.086314,-86.008159' 2026-12-30
node regulations-cli.mjs locate '39.791169,-86.242860' 2026-12-30
node regulations-cli.mjs locate '39.777956,-85.966654' 2027-01-01
```

A project can include `"site":{"latitude":40.044708,"longitude":-86.001106}`. The optional pair participates in the design hash. Check earlier evidence again after a change. Replacing a parcel or moving a pinned house in local X/Y clears the point and office. Re-enter both after confirming the location. A point cannot describe a footprint or lot that spans a boundary.

## Coverage and review limits

The December 30, 2026 collection has 207 entries. It covers Indiana, Hamilton County with eight municipalities and Marion County with sixteen. It contains **88 archived PDFs** (5,556 pages), **115 online references** and **four gaps**. Current municipal codes for Crows Nest, North Crows Nest, Warren Park and Wynnedale remain unverified. Ask each town for its enacted ordinances, amendments, road controls and permit requirements. Other entries may cover only one subject, point to a publisher, or document an earlier edition. A town appearing on the map does not establish complete coverage.

For those four towns, record the parcel, scope, governing date and clerk's written reply. Request the current ordinance text and uncodified amendments, the reviewing office for the address, any local permits and the inspection sequence. [Wynnedale's clerk contact](https://www.wynnedale.org/contact/) and the [Indiana local government directory](https://www.in.gov/counties/) provide starting points. Confirm the [metropolitan filing process](https://www.indy.gov/activity/apply-for-permits-online) separately.

The browser opens the live publisher URL. Match the digest to identify an archived copy. Inspect drawings, tables and the 416 pages without extractable text visually. Access incorporated [ICC text](https://codes.iccsafe.org/content/INRC2020P1) through the publisher. Indiana’s [adoption and amendments](https://www.in.gov/dhs/boards-and-commissions/fpbsc-rules/) alone cannot answer every building question.

| Geographic match | Candidate sources and action |
| --- | --- |
| Hamilton County | Compare corporate limits with the county's [nine planning areas](https://www.hamiltoncounty.in.gov/620/Zoning-Jurisdictions). Outside a municipality, only [selected planning references](../domain/routing.json) follow its planning boundary. Check county health, drainage and other service areas independently. |
| Marion County | Use the [state directory](https://www.in.gov/counties/) to distinguish included towns from excluded cities. Include Indianapolis references for included towns. Retain countywide leads and check separate local provisions for Beech Grove, Lawrence, Southport and Speedway. Verify the administering office for each subject. |
| Cumberland in Marion County | The town describes a [change on January 1, 2027](https://www.town.cumberland.in.us/government/hb1131.php). Without a governing date, withhold the competing permit routes. Check how pending applications are handled. The Hancock County portion is outside this map. |
| Within approximately 25 metres of a mapped edge, conflicting areas, a map gap, or outside coverage | Withhold the automatic list and checklist. Verify with the offices and a surveyor. Browse the complete index manually. The review band is a conservative product choice for these latitudes. It has no legal significance. |

The selected date filters known start and end dates. Unknown dates need review. The map is a snapshot and cannot reconstruct historical or future annexations. For a mapped site, confirm the matching office to activate the submittal index. A planning area alone cannot activate a municipal building permit. Older projects without coordinates retain the original Hamilton County and Noblesville packets. The source list cannot supply parcel zoning, variances, recorded restrictions, flood elevations, utility availability, a permit or construction approval.

## Permit actions and evidence

The [permit catalog](../domain/permits.json) contains 234 actions across 27 profiles. Nine are statewide, 115 cover Hamilton County and its eight municipalities, and 110 cover Marion County and its sixteen municipalities. These counts include requests for review, conditional work and documentation. Several actions can share a source. The four missing town codes always require direct verification, even when all references are recorded.

1. Run `locate` as above to inspect candidate actions. Blood combines state, county and selected local sources. It distinguishes the filing office from other authorities. For example, an included Marion County town can have its own approvals in addition to Indianapolis review. Check each agency's service area. A boundary warning, missing office or date conflict requires investigation.
2. In **Code review**, set the scope and governing date. The residential comparison profile requires a confirmed office, a new detached home with at most three modeled levels, and a date from 2019-12-26 through the earlier of today and 2026-12-30. Later routing examples test the transition only. Verify the applicable law and update the review before relying on a later date.
3. In **Permit checklist**, enter the disturbed area in square feet across the work including grading and access. Reconcile it with **Survey & civil**. Supply what is known about a larger common plan, septic system, well, state highway access, flood conditions and trusses. Unknown values stay open. A reported exclusion needs review.
4. Review the source ID, section or page, office and stage on each action. Required, conditional and manual actions have separate evidence states. Link current pages in the submittal index and record a private reference for each determination. A reference documents the review. It cannot verify the contents of a PDF, signature, inspection or approval.
5. Run `node cli.mjs standards review private-project.json` on a protected machine. The `permits` result on a matched project shows open counts and status by stage. Exit 1 means the review reports unresolved issues or incomplete evidence. Reduced AI input omits the pin and private evidence. Recheck any proposed changes in the originating project.

The [Blood screens](../engine/local_permits.blood) use `IN-STORM` for the one-acre (43,560 ft²) disturbance threshold and separate common-plan review. The `MAR-LAW-DRAIN` screen in Lawrence also checks 200 ft² under section 5-2-6-4(A). A smaller disturbance can still require review under a larger project. Check the linked terms and exceptions before filing. The [boundary tests](../permit-workflow.test.mjs) exercise both thresholds, missing facts and exclusions.

The optional `work.code.permit` object holds `facts` and `evidence`. Omit unknown facts. Use a number for `disturbed` and `yes` or `no` for `common`, `septic`, `well`, `highway`, `flood` and `trusses`. The engine checks references against the design, source revision, policy digest and any linked plan edition and page. Recheck after changes. The printed checklist omits the private references and exact coordinates. Treat it as project information.

The earlier 195-entry archive remains reproducible under its own manifest. This revision adds twelve links and retains the same PDF set. Always pair a private query with its actual revision. Never substitute the current catalog digest for a previous import.

## Reproduce the map

[Boundary metadata](../domain/boundaries.json) records five layer URLs, retrieval date and source hashes. Credits go to Hamilton County GIS, the Hamilton County Surveyor’s Office and Indianapolis and Marion County GIS. The layers are for general reference. Confirm accuracy, coverage and reuse terms with their providers.

Use Python 3.12, Shapely 2.2.0 with GEOS 3.14.1 and curl. Use a new private directory and the actual download date. Preserve the raw layers for repeatable builds.

```sh
set -eu
umask 077
MAP=$(mktemp -d)
DAY=$(date -u +%F)
python scripts/boundaries.py "$MAP" "$DAY" --fetch > "$MAP/candidate.json"
python scripts/boundaries.py "$MAP" "$DAY" > "$MAP/replay.json"
cmp "$MAP/candidate.json" "$MAP/replay.json"
node --test site-geography.test.mjs site-routing.test.mjs
```

Review changed polygons, attribution, jurisdiction names, overlaps, source scope and annexations before replacing the bundled snapshot. The fixture tests exercise the bundled copy. Run them again after replacement. To add a county, add the layers and local authority policy, update the Blood selection logic and catalog, and supply independently checked positive, boundary and unresolved fixtures. Importing documents alone never enables geographic coverage.

## Before applying a provision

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
6. For a permit action, review its authority, routing, status, dates, source, locator, sheet category and condition against the text. Add a site fixture and a negative case for a nearby authority. Update the policy digest in `domain/site.js` using the exact input order in `permit-workflow.test.mjs`. A changed digest invalidates prior references.
7. Treat every newly discovered provision as a candidate for professional review. Enabling an automated comparison requires a separate change to the [standards register](../domain/standards.json), Blood implementation, scope, tests for thresholds and exceptions, and independent review. Neither an import nor a successful test can authorize construction.

The [BF-CATALOG decision](../assurance/decisions.mjs) connects integrity and input checks to NIST SP 800-53 SI-7 and SI-10, citation traceability to ISO/IEC/IEEE 29148, and the controlled exchange to ISO 19650-4. Limits, the local schema, SQLite and the private workflow are project choices.
