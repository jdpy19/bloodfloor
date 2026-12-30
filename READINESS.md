# Security and production readiness review

**30 December 2026 · Bloodfloor 0.3.0**

**Decision** — Suitable for local, single-owner design review with trusted documents on a protected workstation. Hold internet deployment, multi-user operations and construction reliance. A new project needs an independent survey, jurisdiction-specific review, the required professional documents and confirmation of issued approvals. No test or software flag grants that authority.

## Evidence

| Check | Observed result |
| --- | --- |
| Automated runtime suite | 180 tests passed, zero failures, zero skipped |
| V8 coverage on Node 24.24.0 | 100% of instrumented lines, branches and functions across all 49 application, CLI, API, backup and local server modules |
| Blood 0.0.27 | Source checked. Six tests passed natively and the same six passed in the VM |
| Rebuild | The Clang and LLD 19.1.7 build matched both shipped WebAssembly copies byte for byte |
| Dependency audit | Three initial findings in the standalone dependency tree. The revised lockfile had zero reported vulnerabilities including development packages |
| Project lifecycle | Save and history, stale concurrent writes, missing attachments, restored data, backup races, edited geometry and failed review gates tested |
| Artifacts | 6 concept pages and 20 study pages checked for bookmarks, paper size and preliminary markings. Extracted CLI kit tested independently |
| Release behavior | Sample release returned exit code 1. Approval, construction authorization and release all remained false |

Node measures the executable program, including transformed React JSX and TypeScript route modules. Its test suite exercises real React components with jsdom, the real Wasm engine, HTTP loopback and isolated SQLite databases. The tests supply browser geometry, image decoding and download behavior. Coverage excludes the compiler, Wasm internals, CSS, configuration, build and verification tooling, dependency code and generated bundles. This is a defensive source and configuration review with regression tests. It provides no independent penetration test, code certification, visual accuracy guarantee or load qualification.

## Issues addressed

| Risk | Change and verification |
| --- | --- |
| Unnecessary server runtime and dependency exposure | Bundle a static browser client and dedicated HTTP routes. Remove server component rendering from this distribution. Lock versions, check package integrity and scan dev dependencies too. |
| Unauthorized project access | Require a password, isolate the authenticated request context, check Host and Origin, enforce same-origin writes and deny unexpected paths. Exercise unauthenticated and cross-owner cases. |
| Large or malformed bodies | Count actual streamed bytes. Reject malformed UTF-8, false lengths and unsupported formats. Bound archive downloads as well as uploads. |
| File substitution and unsafe rendering | Bind metadata to stored files, verify hashes on local reads, normalize names, restrict inline PDF use, and escape exported text. Check the gallery allowlist and CAD transformations. |
| Lost updates and unsafe state | Use conditional inserts, preserve historical field records, and reject stale agent proposals. Correct the project brief form after opening an evidence record. |
| Private data leaks | Omit hosted configuration, personal art and project records. Limit client errors and CLI diagnostics. Keep gallery output separate from project backups. |
| Unrecoverable work | Capture committed WAL pages with SQLite's online backup, check integrity and publish without replacement. Exercise restoration of revisions and document bytes. |
| False confidence in checks | Detect more partial roof and opening conflicts, reject missing design hashes and conflicting evidence, and preserve a blocked construction release. |

## Release gates still open

1. **Before exposing the service** — Replace the loopback password with managed identity, per-user authorization, session revocation and TLS. Add rate and storage limits, upload scanning, retention and deletion workflows, and tenant-boundary tests. Obtain an independent security review.
2. **Before institutional use** — Validate the target hardware and supported desktop and mobile browsers, define recovery objectives, schedule encrypted backups, rehearse restoration off-device and monitor availability, disk pressure, rejected writes and restore failures. Load-test realistic document sets.
3. **Before field reliance** — Have the responsible professionals and authority verify project inputs, applicability, adopted editions and amendments, load paths, engineering calculations, surveying controls, sheet coordination, print scale and required original records. Validate DXF and IFC interoperability in the actual downstream tools. Record changes and recheck the affected work. Maintain the approved construction set independently.

## Reproduce

Use a clean checkout. Run `npm ci --ignore-scripts`, `npm audit --audit-level=low` and `npm run check`. Run `blood test --engine vm` inside `engine`. In a disposable checkout with the native toolchain, run `sh build-engine.sh` and `git diff --exit-code -- engine/fieldwork.wasm public/fieldwork.wasm`. See [the operating guide](OPERATIONS.md) for engineering limits and primary references.

Review guidance includes [OWASP upload controls](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html), [OWASP request forgery controls](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and [GitHub Actions hardening](https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions).
