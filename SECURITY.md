# Security policy and audit

**Review date** 30 December 2026. Scope covers the standalone distribution through 0.7.0, its build, data paths, recovery tools and sample exports. Evidence comes from source review and defensive tests. This is an internal assessment. It excludes independent penetration testing, operator infrastructure and professional certification. See [release decisions](READINESS.md) and [control traceability](STANDARDS.md).

## 0.7.0 review

ABI 7 moves request, export and view decisions into Blood. The host still owns token and certificate verification, filesystem access, scanner transport, hashing and the storage transaction. Only deploy matching, reviewed JavaScript and WebAssembly together. The trusted module chooses the control tree and action names. Treat a module change as executable code, including changes to tag names, links and event bindings.

[Service tests](service.test.mjs) exercise request refusal and output projections. [Studio tests](studio-engine.test.mjs) check revision-bound proposals, changed site data, local file identifiers and restricted templates. [Field tests](field-view.test.mjs) cover stale selections and evidence references. The public gallery builds from allowlisted geometry. The private verification report and backup can contain sensitive project information.

## 0.6.0 review

ABI 6 checks proposal identity and mutable fields, verifies model references and rejects changes to stored register prefixes. The service still verifies the owner and expected revision before a write. The comparison input uses canonical key order and preserves array order. A failure to decode history, compute progress or enumerate current tickets stops the operation. Regressions cover malformed register data, conflicting edits, reference types and a 500-entry register.

Drawing and standards decisions run in the same import-free module. The host still escapes display text and enforces attachment ownership and upload limits. The embedded source catalog provides references for review. Conflicting office and jurisdiction metadata cannot establish local authority.

## 0.5.0 engine changes

A single WebAssembly module now handles calculations, review rules and release decisions. Both host loaders check the interface revision and require a denied release before accepting a module. The CLI also denies release independently. The browser blocks project access on startup failure. The build verifies the exact artifact digest, the exported symbols, zero module imports, license notices and agreement of the two copies. CI rebuilds the module and compares it with the checked-in bytes.

These checks detect accidental drift. They cannot authenticate software from a compromised distributor. Treat the compiler and linker as trusted build inputs. Keep build tools off the production host when using the reviewed artifacts. Validate project shapes and bound collection sizes before passing arrays to Blood. See [engine checks and limitations](docs/BLOOD.md).

## Trust boundaries

- **Local owner** — Use one trusted operating system account, a private browser profile and encrypted storage. The listener accepts only IPv4 loopback with a fixed Host and a unique local password. Never forward this listener. Browser Basic credentials may remain cached. Stop the service, close the profile and rotate the password after suspected exposure. Anyone holding it can act as the owner, including clients with direct HTTP access.
- **Managed workspaces** — Use one server process on a protected Linux host with a dedicated gateway, mutually authenticated TLS, an approved issuer, an access policy and a private scanner socket. The server verifies a short-lived access token and current subject policy on each request. No self-registration, cross-owner collaboration or interactive sign-in service is built in. Every client certificate under the configured CA is trusted for transport. Keep that CA purpose-specific. See [deployment and revocation](docs/DEPLOYMENT.md).
- **External services** — The operator controls the issuer, session store, certificate authority, gateway, scanner updates, host, log collector, key custody and off-site backups. An administrator with storage access can read or alter live projects. A separate hosted edition uses platform identity and storage. Do not infer its controls from this Node service.
- **Project data** — Treat every imported document, note, AI proposal and design as untrusted. Confirm applicable rules and original records with their issuers. No check, signature field, hash or successful import authorizes construction.

## Findings and disposition

| Priority and exposure | Implemented mitigation | Verification and remaining work |
| --- | --- | --- |
| High · Shared credentials and confused identities | Separate startup modes. Enforce exact issuer, client, audience, token type, approved keys, lifetime, roles and per-request revocation. Scope owner data to the authenticated issuer and subject. | [BF-ACCESS tests](test/access.test.mjs) and [storage cases](test/storage.test.mjs). Test MFA, delegation, session refresh, certificate rotation and emergency suspension with the real gateway. |
| High · Unsafe uploads and file substitution | Bound streamed bytes and signatures, normalize metadata, verify owner and hashes, recheck references on save and require an affirmative managed scan before persistence. Fail closed on scanner errors. | [BF-FILES tests](test/storage.test.mjs) and [ClamD integration](test/qa/clamav.mjs). Monitor signature freshness and scanner limits. Local mode permits trusted uploads without a scanner. A clean result cannot establish safety. |
| High · Exposure or loss of backup data | Require an encrypted vault for every CLI backup. Check the database, history and historical file contents. Restore only into a fresh private directory. | [BF-DR tests](test/recovery.test.mjs) and [recovery runbook](docs/RECOVERY.md). Require independent key custody, physical disk protection, protected replication and off-site exercises. |
| High · Cross-origin writes, excessive requests and disk exhaustion | Restrict origins, hosts, fetch metadata, methods and public paths. Require the application header for browser writes. Bound HTTP work, file size, per-owner and global logical usage. Reserve disk capacity. | [HTTP](test/server.test.mjs), [API](test-api.mjs) and [managed acceptance](test/qa/load.mjs). Keep upstream rate, connection and body limits. In-memory budgets reset on restart. |
| High · Stale revisions and accidental destruction | Validate each save. Enforce conditional inserts and historical prefixes. Require an explicit operator action to remove aged abandoned uploads. Preserve references from all saved revisions. | [History and races](test/storage.test.mjs). Define retention and legal holds before [cleanup](docs/STORAGE.md). A discarded draft or offline export does not protect an unreferenced upload. |
| High · Misleading construction approval | Separate reported evidence, numerical comparisons, unimplemented checks and manual review. Keep approval, construction authority and release disabled. | [Source mappings](standards.test.mjs) and [release check](scripts/preflight.mjs). Obtain actual authority and professional determinations separately. |
| Medium · Excessive disclosure | Use restricted assets and security headers, safe names, escaped exports, private responses and managed request logs without tokens, bodies, queries or specific document names. | [Gallery tests](gallery.test.mjs) and [audit tests](test/access.test.mjs). Actor digests and geometry remain linkable. Limit log access. Review exports individually. |
| Medium · Agent privileges and stale proposals | Separate the managed agent scope from studio writes. Require an exact revision, design digest, validation and a human save. | [API](test-api.mjs) and [CLI](cli.test.mjs) tests. Do not give an agent owner credentials. Treat text in plans as data, never as operator instructions. |
| Medium · Dependency and build drift | Use a lockfile, integrity checks, a read-only CI token, pinned actions, a compiler archive digest and a required source and decision inventory. | [Verification workflow](.github/workflows/verify.yml). Review advisories and changes independently. Keep an approved known-good release. An advisory scan covers only its ecosystem and date. |

## Handling and incident response

Live SQLite files, browser downloads, working copies and legacy SQLite snapshots contain plaintext. Protect directories, swap, proxy staging, exports and media. A project JSON backup stores document references only. An archive may contain original PDFs and identifying information. Keep signed originals under separate control. Never commit credentials, real designs, vaults, logs or service configuration to the public repository.

Report a suspected issue privately through GitHub vulnerability reporting when available, or request a secure channel from the maintainer. Include the affected release and a sanitized description of observed impact. Exclude credentials, tokens, private project geometry and customer files from issues and logs.

For suspected exposure, isolate traffic, preserve access-controlled evidence and record the incident time. Revoke affected subjects, tokens, sessions and keys as appropriate. Reconcile changes and original records, restore into a separate verified directory when needed and confirm isolation before reopening. The operator owns impact assessment, notifications and a regression test for each confirmed defect.
