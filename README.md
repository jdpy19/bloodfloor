# Bloodfloor

A local residential design studio for moving from a parcel or reference drawing to a coordinated home model, checks, revisions and field records. The same [Blood](https://github.com/anomalyco/blood) engine runs in the browser, on the server and at the command line.

**Use this for design and review.** Drawings are preliminary. The program cannot authenticate surveys, validate seals, issue permits or authorize construction. The sample deliberately fails a stair check so you can see how a change affects other dimensions.

[Six concept sheets](public/modern-farmhouse.pdf) · [20-sheet building study](public/modern-farmhouse-study.pdf) · [Operating guide](OPERATIONS.md) · [Security](SECURITY.md) · [Readiness assessment](READINESS.md)

## Run locally

Use Node.js 24.24.0, npm, a POSIX shell, zip and unzip. The tested environment is Linux. No cloud account or AI key is required. Run the following in Bash from the repository root.

```bash
npm ci --ignore-scripts
npm run check
read -rs -p 'New local studio password: ' BLOODFLOOR_PASSWORD
echo
export BLOODFLOOR_PASSWORD
npm start
```

Open [the local studio](http://127.0.0.1:4173/) as **studio** with the password you entered. Use a unique random password of 20–128 printable ASCII characters without spaces. The server listens on IPv4 loopback. Use this numeric address, including the port. Keep it off shared networks and reverse proxies. After stopping it, run `unset BLOODFLOOR_PASSWORD`. Choose a new password at restart to rotate access. The program does not store the password.

### Try a review

1. Open **Modern Farmhouse** and check the stair finding. Change the count from 15 to 16 risers and review the new run, landing and headroom. Save a revision.
2. Open **Project tools**. Edit building objects, evaluate the survey and engineering worksheets, and inspect the linked drawings. The eight stages track 27 records from project brief through closeout.
3. Use **AI workspace** to export a review packet. An agent can propose a change against an exact revision. Review the change and recomputed findings before applying it. No agent tool can approve or save a change.
4. Review **Export** before sharing. The gallery strips private labels. A drawing set or model can still identify the property. Keep the original signed records separately.

### CLI and data

```sh
node cli.mjs sample > house.json
node cli.mjs propose house.json '{"risers":16}' > proposal.json
node cli.mjs export html house.json > drawings.html
node cli.mjs verify house.json
```

The last command returns 1 for the deliberate failure. See [the guide](OPERATIONS.md) for the JSON contract, agent workflow, scopes, units, field records, IFC, DXF and PDF tools. The CLI kit retains the Fieldwork interchange names for compatibility.

Live projects, revisions and attachment bytes are in `.data/studio.sqlite` by default. Set `BLOODFLOOR_DATA` to a private directory outside the repository to relocate the database. Set `PORT` to change the port. Password protection does not encrypt the database.

```sh
npm run backup -- "$HOME/private-backups/studio-$(date +%Y%m%d-%H%M%S).sqlite"
```

The backup captures committed changes, checks SQLite integrity and refuses to replace an existing file. Keep snapshots on encrypted storage with hard-link support. For a restore, stop the app, keep the original directory, copy a verified snapshot into a **new empty private directory** as `studio.sqlite`, and start with `BLOODFLOOR_DATA` pointing there. Check the latest revision, a prior revision and a sample attachment before resuming work. Never mix old WAL files into a restored directory.

## Development

- `npm run check` builds the UI and routes, enforces line, function and branch coverage, checks the engine and lockfile, and tests the generated offline kit.
- `npm audit --audit-level=low` checks the complete npm lockfile against the registry.
- `sh build-engine.sh` uses Blood 0.0.27 with Clang and LLD 19. Review numerical changes before updating the reference digest in `scripts/preflight.mjs`.
- `node build-print.mjs --samples` regenerates the sample PDFs with Inkscape, Python and pypdf. It checks the sheet count, bookmarks, page size and preliminary status.
- `npm run dev` builds once and starts the local server. Restart after edits.

The checked-in WebAssembly lets the studio run without a compiler. The local server bundles the TypeScript routes against SQLite and a single authenticated request context. The hosted edition uses its own identity and storage bindings. This repository contains no customer database or hosted identity configuration.
