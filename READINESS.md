# Production readiness decision

**Bloodfloor 0.7.0 · 30 December 2026**

| Intended use | Decision | Evidence or condition |
| --- | --- | --- |
| Single-owner residential design and coordination | **Ready within scope** | Use a protected workstation, trusted files, encrypted storage and verified backups. Keep the local listener private. |
| Managed service with isolated owners | **Ready for controlled staging** | Identity, storage, recovery and monitoring controls are implemented. A specific installation must pass the acceptance tests below before admitting users. |
| Public signup, shared editing or high availability | **Out of scope** | One process, a local SQLite volume and an explicit account allowlist. No public signup, shared workspace or automatic failover. |
| Issued drawings, professional approval or permission to build | **Blocked** | Drawings remain preliminary. No automated release. Keep approved documents independently and verify the requirements for the site and proposed work. |

The source repository is public. This does not make any project public. The separately hosted studio uses its own storage, identity, deployment and recovery controls.

## Evidence from this review

| Check | Result or reproducible test |
| --- | --- |
| Automated runtime suite | 390 passing, no skips or failures. Node 24.24.0 measured 100% of executable lines, branches and functions in 61 runtime modules. |
| Software and project decisions | 20 decisions, 189 implementation and configuration paths, 44 source entries including 25 product references across eight phases. All 83 sample findings link to sources. |
| Application dependencies | Clean npm install without package scripts. No advisories reported by the full npm audit at review time. Review host packages and validation tools separately. |
| Identity and concurrency | In a 115-request local mutual TLS exercise, two owners used one project identifier. Both concurrent save pairs produced one success and one conflict. All 26 cross-owner file reads returned 404. Zero 5xx responses. |
| Recovery | The same exercise read 96 requests at concurrency eight, recovered four revisions and two PDFs totaling 847,563 bytes, and verified historical data and isolation. Synthetic identities and a scanner protocol fixture keep this repeatable. The separate ClamD job repeats it across actual process restarts. |
| Scanner | CI starts ClamD with one disposable benign signature, checks a clean round trip, denial of a marked file, scanner outage and no storage change for failed uploads. This does not measure real malware detection or signature freshness. |
| Browser | Chromium at 1440 × 960 and 390 × 844. Sheet navigation, house location, source search, keyboard dismissal, save, reload and history passed. Ten automated accessibility scans found no violations in those states. Fixed text contrast and accessible names for progress and mobile export. |
| Exchange | Independent ezdxf reads of template and edited-model R12 output returned the expected 720 × 480 inch footprint. IfcOpenShell validated sample IFC4 schema, EXPRESS rules, units and storey elevations. Strict PDF parsing checked 6 and 20 preliminary pages at 36 × 24 inches. |
| Engine and distributions | The two Wasm copies match the reviewed digest. The CLI kit is extracted and tested independently. The compiler passed 141 tests in the VM and 141 natively. A fresh build reproduced the exact bytes. The isolated kit exercised all 1,210 authored Blood functions. Sample release exits 1 with approval, construction authority and release all false. |
| Differential comparisons | Each of the [0.4, 0.5 and 0.6 comparisons](docs/BLOOD.md) covered 256 projects, 292,076 numbers, 136,249 state values, 3,000 beam limits, 30,012 projected coordinates and 568 placement checks. Each run also checked 256 IFC models, 1,536 views, 160 sheets, 128 DXF exports, 1,333 rotations, 64 proposal previews and 64 imports. |
| [Regulatory source archive](docs/REGULATIONS.md) | Checked all 88 originals against their hashes and the private store. Of 5,556 pages, 416 had no extractable text. The index also has 115 online references and four explicit gaps. Map fixtures cover 24 municipalities, unincorporated sites and disputed boundaries. The CLI flags those pages for visual review. Current applicability remains a separate review. |
| Permit coordination | 234 actions across 27 profiles. [Mapped tests](mapped-packets.test.mjs) cover both counties, all 24 municipalities and date-sensitive office routing. Missing town codes remain explicit holds. Evidence checks establish identity and currency only. |
| Trade distribution | [Field tests](field.test.mjs) check current PDF selection, duplicate codes, blocked milestones, unassigned and displaced holds, and private note exclusion. The builder must review each original and control offline copies. |
| Module failure | Both viewport sizes refused to open a project with an incompatible module and recovered on reload. |

The source inventory reports 23,032 Blood and 4,140 JavaScript, JSX and TypeScript runtime lines. Blood accounts for 84.76% of those lines and 81.00% of the UTF-8 bytes in the same inventory. The 90% source target remains open. See the [counting method](docs/BLOOD.md).

Blood instrumentation measures function entry only. It does not report Blood line or branch coverage. V8 measures the enumerated JS, transformed JSX and TypeScript runtime, including API, CLI and maintenance commands. It excludes dependencies, compiler and Wasm internals, styles, generated bundles, build and validation scripts, infrastructure and the separately hosted runtime. [CI](.github/workflows/verify.yml) and [the coverage inventory](scripts/coverage.mjs) define the checks. A successful run establishes these test outcomes for its commit. It cannot establish regulatory compliance, independent security assurance, accessibility conformance or peak capacity.

## Acceptance before broader use

Record the candidate commit, operator, environment, date, evidence location, outstanding risks, responsible reviewer and decision for each row. Keep secrets and logs outside the public repository. A failing prerequisite keeps that deployment closed.

| Priority | Owner | Required evidence |
| --- | --- | --- |
| P0 | Identity and infrastructure | On [the target gateway](docs/DEPLOYMENT.md), verify issuer and client claims, MFA, explicit enrollment, login, refresh, logout, revocation, trust rotation, missing client certificate denial, two real test accounts, scoped agent access and monitor-only readiness. |
| P0 | Operations | Verify encrypted disks, application service account, scanner updates and age alerts, successful clean upload, harmless marker denial, scanner failure, quota response, protected logs and alert delivery. Confirm [retention and cleanup](docs/STORAGE.md) against preservation obligations. |
| P0 | Recovery owner | Install and monitor the [backup job](docs/RECOVERY.md), escrow keys separately and restore an off-site vault on another protected host. Confirm approved recovery time and maximum data loss, current access policy and rollback. |
| P0 | Security reviewer | Independently assess access boundaries, deployment configuration, document handling, build provenance and incident response. Record remediation and retest before exposing the service. |
| P1 | Product and operations | Test representative project sizes, peak load, sustained writes, scanner latency and recovery on target hardware. Approve limits. Check actual supported browsers, touch, zoom, keyboard and assistive technology with field users. |
| Per project | Responsible professionals and authority | Confirm jurisdiction, governing dates, amendments, zoning and PUD terms, survey control, geotechnical basis, complete structural and trade design, required releases, inspections and occupancy records. Verify scale, revision and exchange results in the recipient's tools. Maintain the issued set separately. |

## Reproduce

Use a clean Git checkout on Linux with Node.js 24.24.0, OpenSSL, zip and unzip. Set `BLOODFLOOR_CHANGE_BASE` to the full commit ID immediately preceding the proposed change. Omit it for an inventory-only check.

```sh
npm ci --ignore-scripts --no-audit
npm audit --audit-level=low
npm run check
npm run equivalence
# With Blood 0.0.27, Clang 19 and LLD 19 installed
sh build-engine.sh
git diff --exit-code -- engine/fieldwork.wasm public/fieldwork.wasm
npm run coverage:blood
CHROME_BIN="$(command -v google-chrome)" npm run browser
python3.12 -m venv /tmp/bloodfloor-qa
/tmp/bloodfloor-qa/bin/pip install --only-binary=:all: --require-hashes -r test/qa/interchange.txt
/tmp/bloodfloor-qa/bin/python test/qa/interchange.py
node test/qa/clamav.mjs
systemd-analyze verify deploy/bloodfloor-backup.service deploy/bloodfloor-backup.timer
```

The wheel lock targets CPython 3.12 on x86-64 Linux. The scanner test requires an installed ClamD binary and Unix socket support. Use an isolated test host. CI verifies the Blood tool archive and runs the source checks. To verify the native rebuild separately, use Blood 0.0.27 with Clang and LLD 19 in a disposable checkout. Run `sh build-engine.sh` and `git diff --exit-code -- engine/fieldwork.wasm public/fieldwork.wasm`.

See [security findings](SECURITY.md), [software decisions](STANDARDS.md), [project review procedure](docs/PRODUCT-STANDARDS.md) and [calculation limits](OPERATIONS.md).
