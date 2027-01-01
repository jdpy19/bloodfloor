# Bloodfloor operations

Bloodfloor is a residential design and review studio. Each owner works in a separate workspace. Fieldwork is the name used in its file formats and command-line kit. Use the included command-line kit to reproduce its selected checks and drawings offline. Every sheet is preliminary. The software cannot authorize construction, determine legal boundaries, approve a design or issue a permit.

## First review

1. Open the Modern Farmhouse sample. Select **Checks**, then **Stair riser height**. The sample intentionally starts with a failed comparison. Review the longer horizontal run before applying 16 risers. Review the landing, headroom and adjacent rooms separately.
2. Choose the project name at the top to create a separate project. Open **Project brief** and record the goals, site and review authority. An elevation study is a style reference. With a flat, uniformly scaled image you can calibrate two points against a known dimension and measure a second pair. Verify all assumed dimensions independently.
3. In **Survey & site**, import one simple polygon as GeoJSON longitude and latitude or local coordinate pairs in feet. Use east-positive X and south-positive Y. A test shape is [[0,0],[220,0],[220,300],[130,300],[130,240],[0,240]]. The importer translates the bounding corner to zero and resets positional and grade assumptions. It approximates a local plane for geographic data. Keep the signed, georeferenced original separately. Confirm drive access, title, easements, zoning, PUD conditions, drainage, well or sewer and septic feasibility.
4. Select rooms on either plan. Use the ruler for approximate checks. Change a dimension and press Enter. Check both plans, site, elevation, stair section and cutaway. Verify print scaling against the four-inch calibration bar on each 36 by 24 inch sheet. Only sheets explicitly marked 1:48 have that model scale at 100% print size. Never scale a screen capture.
5. Use **Stage** to work through eight stages and 27 records. The project progress button shows the next outstanding item. Open issues lead the list. Record findings, including reviewer, date and source. Add one optional document to each record. Keep signed originals separately. Recording a file uploads it immediately to private storage. Detaching a file or discarding a draft does not delete it. A storage operator can remove abandoned files under the retention policy. Recordings do not authenticate the author or contents.
6. In **Checks**, open missing survey, civil, bedroom or inspection inputs to enter reported observations. Revisit all affected records when the design changes. Evidence status is independent of calculated results. Entering a record alone cannot turn a failed check into an approval.
7. **Save revision** persists a snapshot. Undo and redo affect the draft only. Restore an earlier snapshot to a draft, then save a new revision. Concurrent saves against an older revision return a conflict. Export a backup before switching away from an unsaved draft. Private JSON backups contain references to files in the original account, with no embedded file bytes.
8. At handover, export the private report and archive the agency records, signed construction set, amendments and actual field records separately. Retain any required paper set. Fieldwork has no permit submission, automatic source updates, seal validation or agency synchronization.

## Working with a development

On **Projects**, choose **Standalone house** for a single build or **New development** for a neighborhood. The development contains the site plan, shared infrastructure and links from lots to houses. Select a lot to open its house. Each house has its own design, findings, evidence, drawings and revision history. You can also work on a development before any lot has a house.

Choose **Open demo** to save a copy of **Baker James Farm · Option 1** with seven linked houses. Choose **Resume development** on later visits. **Start a fresh Option 1 study** creates a separate copy with the latest layouts. The plan illustrates the [municipal sewer loop](https://bakerjamesfarm.com/development/sewer/). The plan has one retained farmstead and six sale lots. The local sketch uses the [concept map](https://bakerjamesfarm.com/maps/sewer-plan.kml). Expand **Area reconciliation**. The source outline measures 45.24 acres. Its gross lots total 38.21 acres against a 31-acre allocation. The source drive lines ended inside the seven initial footprints. Revised placements leave gaps to those lines. They do not show a verified access route. The proposed houses face south and start near the centers of their concept envelopes. Confirm orientation, access, easements, service capacity, elevations and boundaries separately.

### Compare design options

1. In a fresh Option 1 study, choose **Access**. Focus on H4 and compare walk cuts and drive grades. Select **Drainage** and change effective runoff from 2 to 4 in. In **Sanitary**, change the receiving invert from 780 to 785 ft. Check the effect on gravity service to F and H6.
2. Choose H1, then **Open home → Design options**. Set the variable roof load to 60 psf. Check the header shear result. In **Building services**, compare the two electrical cases and change the winter temperature. Expand **Assumptions and checks** for the loads, units and required field checks.
3. Select **Printable study** before leaving the study. The file contains the active comparison and revision references. The settings are temporary. The reviewed inputs and printable drawing set stay unchanged.
4. The civil comparison needs all seven reference footprints and the revised placements. Edits or survey input can make a reference comparison unavailable. Use the current project worksheets for changed conditions. Keep the existing project when opening a separate reference copy. See the [study limits and schedule](docs/SITE-REVIEW.md).

### Review a proposed house

1. Open a linked house or start one of the eight designs in **Home designs**. Each new design uses its own saved building objects. Previous template projects retain their original data.
2. In **House plans**, select a floor and room. The highlighted zone shows the proposed inside dimensions. The plate totals include wall and stair zones. They do not measure finished living area. Compare **View reference** with the proposed **South elevation**. Check the assumptions for features such as unmodeled chimneys.
3. Select an opening ID in the room panel to see the wall in station order. **Return to plan** retains the room. Use **Schedules** to cross-check the opening and host wall. Check offsets from the wall start, width, sill and head heights in inches. A room route traces connected zones, passages and stair ends. It does not verify door handing, accessibility, headroom or egress.
4. Select a schedule ID to edit an object. Check surrounding objects separately. A change to one object does not move adjacent walls, roof sections, supports, openings or room zones. Use **Construction review** and the drawing set to find conflicts. For example, extend the Brick Manor porch by 12 in. The model flags the 13 ft² gap in roof coverage and the unchanged porch beam. Unknown footing and member sizes require engineering input.
5. **Printable set** includes the design basis and sheet index on G001. G002 and its continuation sheets list open items. C101 compares the linked footprint, source drive and pad elevations when the site has terrain coverage. The revision stamp identifies the house. The site uses the linked lot at opening, independent of the house revision. Standalone and historical house exports omit C101. **Coordination JSON** includes the revision, design hash, quantities, opening associations and unresolved coordination items. Use **Edit model** for the full building JSON and DXF plans. Verify print scale, revision and source geometry before review. The drawings remain preliminary.

### Review uneven ground at Baker James Farm

1. Select **Topography**. The map shows [Hamilton County contours](https://bakerjamesfarm.com/developer/terrain/) at 1 ft intervals. Colors run from low blue ground to high ochre ground. The blue arrows show modeled downhill directions. White gaps have insufficient support. The arrows do not establish runoff quantities.
2. Open **Site coordination**. Check routes, missing inverts and detention storage. Select **H1**. Brick Manor covers 2,941 ft² including the porch. The low-to-high section rises 4.8 ft at a 6.4% grade. Compare **Lot 3 · H2**, where Cedar House spans a 0.7 ft rise at 1.2%. Compare the [revised siting schedule](docs/SITE-REVIEW.md) with earlier copies.
3. Move **Trial pad elevation**. Compare trials half a foot above and below the current pad. In the revised H1 study, raising the pad from 800.3 ft to 800.8 ft changes cut from 57 to 33 yd³ and fill from 38 to 69 yd³. **Reset** returns to the saved lot pad or the estimated center elevation rounded to 0.1 ft. **Set lot pad** updates the development draft. Use **Save revision** to retain that elevation.
4. Choose **Open home → Terrain**. Follow A–B on the map and profile. Toggle **Cut and fill map** to see the underlying contours. Orange indicates excavation and blue indicates fill. The profile shows ground across gaps between wings. The pad shading and volumes exclude those gaps. Trial results leave the civil worksheet unchanged.
5. Return to the lot after saving an edit to the house. The detailed demo loads the latest saved floor plates. The study stops if the parcel differs, the ground plates overlap, the footprint extends outside the parcel, the terrain lacks coverage or the mesh exceeds the worksheet limit. Older sample plans may show the concept envelope. Check the area label.

The [importer](scripts/import-farm-terrain.py) converts the simplified 2024 contours to a 10 ft grid. The mesh follows plate edges. The original Brick Manor study uses 102 triangles. Blood splits triangles where the ground crosses the trial pad and integrates each side separately. Quantities are in-place cubic yards. They exclude working space, slopes beyond the footprint, topsoil removal, shrinkage and expansion. Confirm the vertical datum and obtain a current survey and civil design before estimating costs or planning construction.

Open **Schedules → Framing**. Distinguish the total length of a drawn beam from the spans between actual supports. Review roof intersections and the load path on **Construction review**. Repeated references to one physical member on the same reaction path block affected calculations.

The service worksheet displays the source status separately from the calculation. Earlier service records and transferred beam cases that lack the new design references can show **Recheck**. Compare each with the original. To confirm the same values, use **Project inputs** and select the existing destination. Save a new revision. Prior evidence stays in the register.

### Edit a site plan

1. Choose a feature type and **Draw**. Place points in order or choose **Enter coordinates** before placing the first point. The map snaps to whole feet. The editor accepts up to three decimals. Use a common origin with positive X east and positive Y south. Drag to pan. Use the zoom controls to inspect a selection or fit the plan.
2. Use **Finish drawing** to check coordinates and add a name, measurements and notes. Record sources, date and datum in notes. Keep unknown measurements empty. The editor closes polygons automatically. It rejects crossings, repeated corners, backtracking and overlapping lot interiors. Lots may share an edge.
3. Use **Add to plan** or **Apply changes**. Toggle layers to isolate systems or filter the list to find an asset. Layer totals always include hidden features. The review is preliminary. Obtain a coordinated survey and qualified civil and utility review before relying on it.
4. Select a lot. **Create home** immediately saves an independent template house with a one-time local parcel copy and a suggested placement. Verify the placement, dimensions, setbacks and geographic location in that project. Only parcels supported by the home editor can be copied, including width and depth of 20–20,000 ft. Alternatively, **Edit feature → Home project** links a saved house in the same workspace. A house can appear only once in each plan. A development cannot contain another development.
5. Choose **Save revision** on the development to keep new links. Select a lot and choose **Open home** to open the latest saved house in the same tab. Select the development name above the house to return to its plan. Later edits to the lot leave the house parcel unchanged. Changes to a house leave the plan unchanged. Removing a link or deleting the lot preserves the house and its history.

| Layer | Measurement and limitation |
| --- | --- |
| Lots | Plan area and an optional pad elevation. A sketch cannot establish a surveyed boundary or building fit. |
| Roads | Horizontal centerline length and optional width. Unknown widths use a symbolic line. |
| Sewer | Horizontal length and signed average slope from the first invert to the last. Negative values fall in drawing order. |
| Electric | Horizontal route length. Excludes vertical runs and slack. |
| Grade | Signed average percent change between elevations on one datum along the drawn route. Local grades may differ. |
| Retention | Summed polygon areas, counting overlap. Enter planned and required volumes in cubic feet from a separate study. No capacity is inferred from area. |

A development document has three fields. Its `kind` is `development`, its `name` matches the plan name and its `development` field holds the plan. The plan contains a name and up to 256 features. Each has a stable ID, kind, name, notes and 2–64 local points within ±100,000 ft. Polygons need at least three corners. These are software limits. Complex intersecting bounding boxes also have a processing budget. Each project save request must fit in 1,500,000 bytes. Save each linked house separately.

**Revision and recovery.** Open the development history to restore a past plan as a draft. Each development revision stores the plan and house IDs. The IDs always open the latest saved houses. If you need to reproduce a particular design review, record each house revision separately. Keep a full database backup to recover both histories and any attachments. Use **Download development** to export the plan and its links as JSON. Import the file through the **Projects** dialog. The file contains no house designs or attachment bytes. Replace or remove unavailable links before saving. The server checks that each house belongs to the current workspace.

**Map display.** Select **Fit plan** to include a complete set of typed coordinates before saving the feature. On small screens, numbered lots show just the number. Select the lot or search the list for the full details. A label can be partly or fully hidden where its parcel bends around another lot. Use the list to identify that parcel.

**Upgrade.** Back up before upgrading. Deploy the current client, server and ABI 8 Wasm together. Older houses, including houses with embedded sketches, keep their original document format and history. In an older house, choose **Neighborhood** above the design to copy an embedded sketch into a separate development draft. A saved project keeps its type for all revisions. To roll back, use a pre-upgrade copy in a separate location. An older server that supports embedded sketches can still fail to read an independent development.

## Record project inputs

1. Open the correct project and select **Project inputs**. Select the input type and destination. A development can receive a boundary for an existing lot. A house holds its own survey control, grade triangles, section sizes and engineering cases.
2. Select a document or type the source values. Check the [scan limits](docs/SCAN.md). For a searchable PDF, compare the recognized text with the visible sheet. Use **Use OCR** for an incorrect text layer. Use **Try PDF page** after an unreadable page. Changing a page or type starts a new comparison.
3. Enter the source, sheet or detail, edition, page, reviewer and date. Check signs, units, load case and member IDs. Select **Review changes**. Correct any discrepancies, compare the results and confirm the comparison. Select **Apply to draft**. Save a revision.
4. Reopen **Project inputs**. Expand the record. **Matches draft** compares recorded inputs and target state. **Recheck** indicates a change. **Source replaced** identifies a superseded plan room file. **Replaced** identifies a later entry for the same target. Resolve discrepancies with the author. A name and date record the reviewer's statement. They do not establish a seal or authorize construction.

**Survey.** Use one projected grid in international feet. Supply the vertical datum and benchmark. Use a common development origin. Enter ordered easting and northing pairs with up to three decimal places. Omit the closing point. Use **Use linked lot survey** in a house to copy a current parent record for a separate comparison. The house uses minimum easting and maximum northing as its origin. East is right and south is down. The importer does no unit, grid or datum conversion. Review offsets, location, setbacks, drainage and utility routes after a boundary change. An edit to one project does not update another.

**Elevations.** Enter three rows per triangle. Each row needs easting, northing, existing elevation and design elevation on the same datum. Supply the triangulation from the design source. Check the covered area, spot elevations and cut and fill in **Survey & civil**. Quantities cover only the entered triangles. Gaps remain unmeasured. The regional demonstration contours remain illustrative.

**Structure and services.** Use actual section dimensions and the applicable calculations. Confirm the selected member or footing in **Building**. Inspect the beam case, zone heating, electrical supply, plumbing supply or gravity utility in **Engineering** or **Survey & civil**. A blank worksheet value remains unknown. Record each load case separately. This workflow does not select members or equipment, lay out distribution networks or verify the complete building design.

**Privacy.** Reading a sheet runs locally. On an authenticated installation, choose the storage checkbox to upload the original PDF or image when applying the draft. A matching file already in the plan room can be reused. A scan packet contains a transcript and a claimed digest. Keep the original separately. Protect project backups and private register exports as source records. In the browser-only demo use sample data and leave original storage off.

## Check the basis for a finding

Open **Standards** and search for a check ID, reference, clause or publisher. Choose the stage and select **Linked to open findings**. For example, expand `IN-STAIRS` to see the proposed comparison, exceptions and evidence to collect. Use **Full register** to archive all references with the project review, including unresolved items. Protect this export as project information.

A source can describe a method, exchange format or review process. Only the applicable authority determines the governing rules. Record the governing date and office in **Code review** and confirm them before relying on measurements. Preserve the signed records independently. Save a dated report after a change of scope, design, authority or rule edition.

## From a concept to a field record

Use **Project tools** to open the disciplines. Save complete edits with **Save revision**. The application keeps saved snapshots in the signed-in owner's workspace. The temporary undo list clears when you save. Restoring earlier geometry keeps the latest saved plan and field register.

1. **Building** starts with the concept template. Select a drawing component, or use the collection and object lists. Add, edit, duplicate and remove objects. The first object change separates the building from the concept dimensions. You can still move its site origin in the concept site view. The architectural editor uses orthogonal geometry, rectangular room zones and schematic roofs. Confirm room faces, connections, slopes and opening details independently. Default footing rows need sizes. No framing scheme is assumed.
2. **Code review** records an applicant-selected office, scope and date. Document room uses and clear finished measurements with source references. Review the applicable [Indiana rules](https://www.in.gov/dhs/boards-and-commissions/fpbsc-rules/) and local exceptions. A passed calculation answers one question about its inputs. Manual, unsupported and missing checks remain visible. The preliminary review never grants release.
3. **Export** produces printable building sheets and schedules. The model editor also exports one SVG, model JSON and a layered R12 plan DXF. DXF coordinates use one inch per unit and positive Y north. Toggle level and structural layers in CAD. The 20 sheets in the example vary with model content. Check page size, scale bar, dimensions and revision before use.
4. **Engineering** studies simple beam cases, reaction transfers, winter heat losses, resistive circuits and water pressure. Enter actual values, calculation sources and applicable criteria. Link a case to its framing ID and verify the cross section and span. These studies omit many effects, including complete load combinations, lateral systems, bracing, connections, dynamic effects, equipment selection and code-complete trade design.
5. **Survey & civil** checks a simple parcel against ground plates and studies easement buffers, grade triangles, gravity lines, drainage and common-plan disturbance. Inputs must share one surveyed frame and datum. Compare each utility and access scenario with the appropriate authorities. A sketch or aerial trace cannot establish a boundary, drainage capacity or development entitlement.
6. **Plan room** lets you index original PDFs and supersede editions. Link sheets in Code review. The permit ZIP includes whole current linked PDFs, a printable index and hashes. It lists missing and stale links. **Reviews** can export a request from a saved revision. Open the returned comment in that revision and inspect it before recording it. The author's identity is unverified. The owner sends and files all documents outside this application.
7. **Field log** tracks issues, requests, changes, inspections, as-built evidence and handover. Compare an observed dimension with a named modeled object and a documented tolerance. A difference outside tolerance opens a discrepancy. A value within tolerance opens an as-built review. Confirm decisions with their issuers. A closure requires a reference, and document-based closures also need an attachment.

## Builder and trade handoff

The builder controls distribution. Use the same saved design and issue register for the installer, inspector and office. Keep the signed, issued originals, applicable permits, approved revisions and required paper copies available. Bloodfloor cannot issue construction documents, authenticate a seal, submit a permit or authorize field work.

1. **Before pricing**, locate the house in the brief. Confirm boundaries, office, scope and date in **Code review**. Check utility service, access, flood and disturbance assumptions against the survey. Resolve missing local rules with the responsible office. Record its decision, date and reference.
2. **Before filing**, use **Permit checklist** for site work, application, construction inspections and occupancy. Review each source, conditional requirement and open item. **Printable checklist** saves a script-free HTML file. Open it in a browser and print it for the site meeting. Keep private references in the project.
3. **Control the drawings** in **Plan room**. Index the original issued PDFs against the saved design and record the edition. Enter one row per sheet, for example `3 | A101 | Ground floor`. Verify that PDF page 3 actually shows A101, the correct address, revision, dimensions, scale and issue status. Index every needed page. Link them in **Code review** and record references. Check separate calculations, specifications and approvals. Review omissions and whole PDFs in **Download permit ZIP** before using the office's filing process.
4. **Before mobilizing**, record agency decisions, permit conditions, inspections and responsible people. Check unresolved issues, design changes and inspection holds. Use **Plan room → Trade sheets ZIP** only after reviewing the proposed distribution. It includes whole current indexed PDFs with all their pages. It omits stale and superseded editions, private ticket text and separate field attachments. Titles, revisions, issue flags and content embedded in the PDFs remain visible. Share only with authorized recipients using a protected channel. Keep the full field archive private.
5. **At the job site**, extract `trade-sheets.zip` to one folder and open `index.html` offline. Choose the trade, then the sheet. If the viewer ignores the page link, navigate to the stated PDF page and check the title block. Groups follow sheet prefixes. Check the general notes and other disciplines. Read project milestone and permit warnings separately from the field ticket count. Resolve duplicate sheet numbers and all hold IDs with the builder, including holds without a current page. Use written dimensions and verified benchmarks. Never scale from a phone screen. Stop affected work for a discrepancy or missing decision and request clarification through the builder.
6. **For changes**, log the request and written response, obtain revised drawings and required approvals, supersede the old set, relink pages and recheck the design. Reissue to each trade, record receipt and withdraw earlier copies. Downloaded ZIPs cannot update themselves. Log required inspections and verify acceptance before covering work.
7. **At turnover**, resolve punch items and collect inspection results, occupancy documentation, as-built drawings, warranties and maintenance information. Check the handover register against the originals. Archive the private record securely and provide the owner with the approved turnover set.

## Data and distribution

- **Bloodfloor Studio gallery** includes building geometry with neutral labels. It omits the parcel, location, private names, original object IDs, schedules and evidence. It contains approximate floor plans. Review the export before making it public. The website does not automatically publish projects.
- **Building sheets** include project identity and specifications. The concept-only six-sheet export also includes the site sketch. The standalone viewers work after download without a connection. Browser PDF support and page jumps vary. Always retain the originals.
- **Agent input** includes building geometry and specification text, design criteria, parcel and numerical findings. The private backup contains all project data and file references. Both can be sensitive. Inspect them before sharing.
- **Private register ZIP** contains register documents, names, notes, superseded editions, an HTML index and machine-readable records. It excludes separately uploaded milestone files. The project backup stores references only. Keep the originals and protect all unencrypted exports. File hashes check the downloaded bytes against the archive manifest. They do not validate seals, signatures, the PDF page index or the submitter.
- The register supports 16 distinct files, 120 indexed pages per set, 500 entries and 500 kB of register data. Files are limited to 12 MiB each. Total save payload is limited to 1.5 MB. Uploads are stored privately and persist when a draft is discarded. Keep a separate controlled document repository for larger projects.
- Read-only assistant tools operate on saved revisions. Project changes require a human preview and save. A policy, design, project brief or analysis change can invalidate previous references. Confirm affected inputs again before relying on them. Saving a revision never communicates a decision to an authority.

## Command-line kit

Use Node.js 24.24.0. For a home in a development, open that house and export its JSON. House commands reject a development plan with exit status 2. No package installation is necessary. Run these commands inside the extracted fieldwork-kit directory.

```sh
node --test regression.mjs *.test.mjs
node cli.mjs sample > house.json
node cli.mjs verify house.json > review.json
node cli.mjs propose house.json '{"risers":16}' > patch.json
node cli.mjs export html house.json > drawings.html
node cli.mjs export svg house.json A102 > upper.svg
node cli.mjs export dxf house.json > plan.dxf
node cli.mjs export ifc house.json > massing.ifc
```

The sample verify command returns 1 for the deliberate stair failure. A normal verify returns 0 when no automated comparison fails. Use --strict to return 1 when any unresolved or manual comparison remains. Strict verification currently cannot grant release. Invalid input and stale proposals return 2. The proposal command writes only an unapplied patch to stdout. The separate diagnostic on stderr compares failure IDs, rise and run. Exports always use the supplied model. Creating a proposal does not edit a file.

## Reproduce the project review

Use a full project backup for interdisciplinary review. Reduced Agent input supports model checks, clashes, model drawings and proposals. Keep the entire JSON response, including missing and manual items. A command that reports a conflict returns exit status 1, even when it successfully produced JSON.

```sh
node cli.mjs model validate house.json
node cli.mjs standards review house.json --strict > standards.json
node cli.mjs codes verify house.json --strict
node cli.mjs structural analyze house.json
node cli.mjs systems analyze house.json
node cli.mjs civil analyze house.json
node cli.mjs clashes detect house.json
node cli.mjs drawings generate house.json > model.html
node cli.mjs drawings dxf house.json > model.dxf
node cli.mjs drawings gallery house.json > gallery.html
node cli.mjs permit review house.json
node cli.mjs field export house.json > field.html
node cli.mjs release check house.json
```

The standards review returns 1 for a failed comparison or unmapped finding. Strict mode also flags unresolved findings. Use a full project JSON backup. The release check deliberately returns 1. The engine cannot approve a building. Browser printing works from the HTML file. For an optional vector PDF with sheet bookmarks, install Inkscape, Python 3 and pypdf, then run `node build-print.mjs house.json review.pdf` with a new output filename. The converter checks 36 × 24 inch page boxes, the bookmark count and the warning on each sheet.

## AI review

In **AI workspace**, download **Agent input** for the current draft. The examples use `agent-input.json`. Substitute the downloaded filename, such as `modern-farmhouse-input.json`. Review it before sharing. It includes site geometry, applicable design fields, review findings and entered measurements, and excludes record text and file contents. A private backup contains much more information. An agent using the reduced input cannot independently verify records that were omitted. Use a full trusted backup locally for that review.

```sh
node cli.mjs propose agent-input.json '{"risers":16,"tread":10}' > proposal.json
node cli.mjs propose agent-input.json proposal.json
```

Use object edits to change existing components. The following example creates an unapplied proposal from an agent packet that has a stair named ST1.

```sh
node cli.mjs proposal create agent-input.json '{"objects":[{"collection":"stairs","id":"ST1","changes":{"risers":16}}]}' > proposal.json
```

For a full AI-generated design, export Model JSON in Building and get the field definitions from Import model. Preserve the building/1 structure and IDs. Upload or paste only the building JSON to preview additions, removals, changes and conflicts. Applying the import changes the working draft. Document uncertain dimensions and verify the generated sheets before sharing them.

For an image-driven study, give an agent a reference and the input file. Ask the agent to identify visible features, list unmeasured assumptions, test one small change and return a proposal. Require separate evidence for dimensions, authority, product data and site facts. Never infer a survey, hidden framing, loads or approval from a rendering.

Paste the returned object in **AI workspace**. It contains project, base, design and either changes or objects. Fieldwork compares the project ID, saved revision and a SHA-256 fingerprint of the current design with the proposal, validates allowed keys and ranges, then reruns checks on your actual draft. Entering a proposal never changes the saved model. Review the diff and unresolved findings before applying it. Save deliberately.

The `/mcp` endpoint exposes `project_list`, `project_review`, `design_propose`, `building_model`, `building_propose` and `coordination_review`. The list includes the owner's standalone and linked houses. To review a house in a development, use its house ID. The tools exclude development documents and leave saved revisions unchanged. Agent proposals may change dimensions and placement. Parcel extents, setbacks, survey uncertainty, grade observations, verdicts, rule selection and private evidence are outside the proposal contract.

## Scope of the calculations

Blood 0.0.27 compiles the geometry, measurement, engineering, evidence and verification rules to WebAssembly. The browser, server and CLI load the same build. Inputs are in inches for the house and feet for site coordinates, offsets, grade elevations and survey precision. Pitch is rise per 12. The template uses six-inch exterior walls, four-inch partitions, a 108-inch ground ceiling and a 52-inch upper knee wall. Upper height zones exclude dormers and finish thickness. The limited template is unsuitable for arbitrary freeform floor plans.

Review the selected rules against the permit date, intended use, current local adoption, amendments and exceptions. The ruleset is a versioned snapshot, IN-2020-residential.2. The authority selector records a candidate. The software does not assign a site to an authority automatically.

- [Indiana adoption register](https://www.in.gov/dhs/boards-and-commissions/fpbsc-rules/) and [Indiana residential amendments](https://clarkcounty.in.gov/images/2026/Planning/2020-Indiana-Residential-Code-Final-Rule.pdf). Read alongside the [2018 IRC base text](https://www.lumpkincounty.gov/DocumentCenter/View/3170/-2018-International-Residential-Code-IRC). Checks cover selected dimensions in R304 and R305, straight new interior stair rise and tread limits in R311, and spreads from reported field measurements. The tool does not check the full stair, exits, guards, structural adequacy or every room.
- R310.2 net width, height, area and sill comparisons use reported normal-operation clear openings at the two upper bedrooms. These are not calculated from an exterior symbol or inferred from nominal glass size. Verify access, window operation, hardware and discharge separately.
- R401.3 and 675 IAC 14-4.4-39 cover a limited drainage screen. Supply elevations at the wall and 10 feet away on unobstructed pervious ground. The general slope calculator is independent. A single transect does not verify grading or runoff.
- [865 IAC 1-12-7](https://www.law.cornell.edu/regulations/indiana/865-IAC-1-12-7) supplies the reported point-pair comparison for the single-family lot classification. Confirm survey class and method with the surveyor. The calculation is independent of setback uncertainty. A polygon can be valid while its legal location is wrong.
- The sketch tests parcel topology and wall and porch containment. Comparisons for manually entered setbacks assume a rectangular lot with southern frontage. They omit eaves, easements, projections and special lot conditions. Irregular setback interpretation remains manual.
- [Noblesville residential guide](https://www.noblesville.in.gov/DocumentCenter/View/346/One-and-Two-Family-Residential-New-Construction-PDF) and [Hamilton County permit packet](https://www.hamiltoncounty.in.gov/DocumentCenter/View/17693/Building-Permit-PDF) support the stage checklist. Confirm which agency applies.

## Drawings and gallery

The separate template HTML uses six inline vector views and works offline. It includes the project name and site sketch. It excludes the private location description, project notes, verification records and files. Check for identifying details before public release. For the existing Astro gallery, place a reviewed export in the site's public directory and link the corresponding home to it. Never publish a private report or project backup. For embedded use, allocate the viewer a full page with adequate height, a descriptive title and a link to open it independently.

The separate template DXF includes the ground-floor linework and labels in inches, with no associative dimensions. The IFC4 file is an approximate exterior mass in metres with a southwest origin, structural openings omitted, no site coordinates or framing, and no quantity guarantees. Obtain coordinated discipline drawings and signed professional reviews before relying on a construction set.

## Rebuild

Run `sh build-engine.sh` with Blood 0.0.27, the LLVM 19 WebAssembly toolchain and Python 3. The build runs VM and native tests and includes the math notices in the module. Keep the kit and module from the same release. Run the regression suite again after editing code, references or thresholds. Update the policy ID whenever the interpretation changes. The developer kit excludes hosted storage, private records and deployment configuration.
