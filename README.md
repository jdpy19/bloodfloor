# Bloodfloor

A residential design studio for moving from a parcel or reference drawing to a coordinated home model, checks, revisions and field records. The same [Blood](https://github.com/anomalyco/blood) engine runs in the browser, on the server and at the command line.

**Use this for design and review.** Drawings are preliminary. The program cannot authenticate surveys, validate seals, issue permits or authorize construction. The sample deliberately fails a stair check so you can see how a change affects other dimensions.

[Six concept sheets](public/modern-farmhouse.pdf) · [20-sheet building study](public/modern-farmhouse-study.pdf) · [Operating guide](OPERATIONS.md) · [Codes and ordinances](docs/REGULATIONS.md) · [Standards](STANDARDS.md) · [Security](SECURITY.md) · [Readiness assessment](READINESS.md)

[Blood engine and verification evidence](docs/BLOOD.md) maps sheet and CAD geometry, engineering batches, standards selection, proposal checks and history to their source and tests. Blood owns the geometry, verification, edit rules and view descriptions. The host binds them to React, files and platform services. The GitHub Actions summary and `npm run coverage` report runtime source lines and bytes.

## Run locally

Use a Git checkout, Node.js 24.24.0, npm, OpenSSL, a POSIX shell, zip and unzip. The tested environment is Linux. No cloud account or AI key is required. Run the following in Bash from the repository root.

```bash
npm ci --ignore-scripts
npm run check
read -rs -p 'New local studio password: ' BLOODFLOOR_PASSWORD
echo
export BLOODFLOOR_PASSWORD
npm start
```

Open [the local studio](http://127.0.0.1:4173/) as **studio** with the password you entered. Use a unique random password of 20–128 printable ASCII characters without spaces. The server listens on IPv4 loopback. Use this numeric address, including the port. Keep it off shared networks and reverse proxies. After stopping it, run `unset BLOODFLOOR_PASSWORD`. Choose a new password at restart to rotate access. The program does not store the password.

### Projects and developments

Start at **Projects**. Choose **Standalone house** for one residence or **New development** to draw a site. The development owns the lot boundaries, service routes and links. Each house has its own plans, review results, evidence and revision history.

1. Choose **Open demo** to copy [Baker James Farm, Option 1](https://bakerjamesfarm.com/development/sewer/). This saves a development and seven sample houses. The [source KML](https://bakerjamesfarm.com/maps/sewer-plan.kml) supplies the concept geometry. Open **Area reconciliation**. The source outline measures 45.24 acres, the gross lots total 38.21 acres and the allocation totals 31 acres. These areas require a survey and deed review.
2. Toggle **Sewer** to see the municipal loop and off-site route. In **Topography**, select **Lot 2 · H1** and compare the Brick Manor footprint with **Lot 3 · H2**, Cedar House. Move the trial pad slider to compare cut and fill. Open **Site coordination**. New studies move seven footprints clear of the original drive and sewer lines. Compare the proposed connections in **Access**, **Drainage** and **Sanitary**. Change runoff or the receiving invert. See the [engineering review and siting schedule](docs/SITE-REVIEW.md).
3. Choose **Open home**. Use **Design options** to compare trial sections, heating, electrical loads and water supply. Select **Printable study** for a copy of the assumptions and results. In **House plans**, select a room on either floor to see dimensions and opening IDs. Select an opening ID to see the wall, sill, head and offset. **Sheet index** opens the design basis. Check open items on G002 and the linked site study on C101.
4. Open **Terrain** to review the draft footprint. Save a house revision and choose **Baker James Farm · Option 1** to return to the same lot. The map reads the latest saved geometry. The lot and the other houses retain their own revision history.

**Home designs** starts an independent draft from any of the eight [farm watercolors](https://bakerjamesfarm.com/developer/homes/). Option 1 uses seven of them. Meadow House is available in the gallery. The paintings establish the exterior reference only. The building models propose the dimensions, rooms, roof forms, material choices, lot assignments and placement. Earlier copies remain in **Saved projects**. Choose **Start a fresh Option 1 study** to see updated layouts without changing an earlier copy.

For your own development, use **Draw** or enter local coordinates. Choose **Create home** on a lot to save a new house with a copy of its boundary, or use **Edit feature** to link an existing house. Save a development revision to keep the link. Later boundary edits remain independent. See [working with a development](OPERATIONS.md#working-with-a-development).

### Project inputs

Open **Project inputs** on a development to record a surveyed lot. Open a house to record its boundary, elevation triangles, framing or footing sections, beam loads and building services. Read one PDF page, PNG or JPEG on this device, load a text table or enter the values by hand. Check the original, target and units. Select **Review changes**, confirm the comparison, then select **Apply to draft** and save a revision.

The private source register tracks the document, edition, sheet, page, reviewer and recorded values. It flags changes to the target. See [reviewed inputs](OPERATIONS.md#record-project-inputs) and [document scanning](docs/SCAN.md) for examples, privacy and limits.

### Codes and ordinances

Click the project title and enter the proposed house latitude and longitude in the brief. Open **Standards → Codes & ordinances** to see candidate sources for Indiana, Hamilton or Marion County, and the mapped municipality or planning area. Verify the office and local amendments before relying on a checklist. Search for `sewer` to compare connection requirements with development rules. The [import guide](docs/REGULATIONS.md) explains how to archive PDFs privately and add another jurisdiction to the public reference index.

Open **Project tools → Code review → Permit checklist**. Confirm the office and date, enter site facts and track the evidence for each phase. Use **Plan room → Trade sheets ZIP** to take current indexed PDFs offline. Extract the ZIP and open `index.html`. Review [the builder and trade handoff](OPERATIONS.md#builder-and-trade-handoff) before distribution. Generated drawings are preliminary. The builder must obtain and verify issued construction documents and external approvals.

### Try a review

1. Open **Modern Farmhouse** and check the stair finding. In **Standards**, search for `IN-STAIRS` and review the edition, exceptions and evidence required. Change the count from 15 to 16 risers and review the new run, landing and headroom. Save a revision.
2. Open **Project tools**. Edit building objects, evaluate the survey and engineering worksheets, and inspect the linked drawings. The eight stages track 27 records from project brief through closeout.
3. Use **AI workspace** to export a review packet. An agent can propose a change against an exact revision. Review the change and recomputed findings before applying it. No agent tool can approve or save a change.
4. Review **Export** before sharing. The gallery strips private labels. A drawing set or model can still identify the property. Keep the original signed records separately.

### CLI and data

```sh
node cli.mjs sample > house.json
node cli.mjs propose house.json '{"risers":16}' > proposal.json
node cli.mjs export html house.json > drawings.html
node cli.mjs standards review house.json > standards.json
node cli.mjs verify house.json
```

Both review commands return 1 for the deliberate failure. See [the guide](OPERATIONS.md) for the JSON contract, agent workflow, scopes, units, field records, IFC, DXF and PDF tools. The CLI kit retains the Fieldwork interchange names for compatibility.

Live projects, revisions and attachment bytes are in `.data/studio.sqlite` by default. Set `BLOODFLOOR_DATA` to a private directory outside the repository to relocate the database. Set `PORT` to change the port. Password protection does not encrypt the database.

### Protect work and operate a service

Follow [the recovery guide](docs/RECOVERY.md) to configure the key, back up the database, test a restore or upgrade a 0.3 backup job. A JSON design export omits attachments.

[Managed mode](docs/DEPLOYMENT.md) supports isolated workspaces on one Linux host behind a separately operated identity gateway. It requires mutual TLS, scoped access tokens, a private data directory and [a document scanner](docs/STORAGE.md). Local password mode remains loopback only. Check [the release criteria](READINESS.md) before changing the audience.

## Development

- `npm run standards -- server/access.mjs` shows the linked requirements, standards, tests and residual risks. [Record decisions](STANDARDS.md) with each implementation change.
- `npm run check` checks those links, builds the UI and routes, enforces line, function and branch coverage, checks the engine and lockfile, and tests the generated offline kit. It also exercises concurrent managed requests and encrypted recovery against synthetic accounts.
- `npm audit --audit-level=low` checks the complete npm lockfile against the registry.
- `sh build-engine.sh` uses Blood 0.0.27 with the [pinned LLVM 19.1.7 toolchain](scripts/llvm19.sha256) and Python 3. Review numerical changes before updating the reference digest in `scripts/preflight.mjs`.
- `npm run equivalence` compares the release with pinned 0.4, 0.5 and 0.6 Git snapshots on Node.js 24.24.0, Linux x86-64. It needs the full Git history.
- `npm run coverage:blood` instruments a separate symbolized build and requires the kit tests to reach every source function. It requires the Blood toolchain.
- `node build-print.mjs --samples` regenerates the sample PDFs with Inkscape, Python and pypdf. It checks the sheet count, bookmarks, page size and preliminary status.
- `npm run dev` builds once and starts the local server. Restart after edits.

The checked-in WebAssembly lets the studio run without a compiler. The local server bundles the TypeScript routes against SQLite and a single authenticated request context. The hosted edition uses its own identity and storage bindings. This repository contains no customer database or hosted identity configuration.
