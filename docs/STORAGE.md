# Document storage and retention

This guide covers the SQLite distribution. The separate hosted edition uses different storage bindings. Use the same local database directory for maintenance as for the running service.

## Standards and decisions

The references below point to [NIST SP 800-53 Rev. 5](https://csrc.nist.gov/pubs/sp/800/53/r5/upd1/final) and its [control text](https://doi.org/10.6028/NIST.SP.800-53r5). These are selected control objectives. Bloodfloor sets the numerical limits below. The controls do not prescribe these numbers or certify this implementation.

| Control | Decision | Evidence |
| --- | --- | --- |
| AC-3, SC-4 | Scope every revision query, conditional insert and document key to the verified principal. Distinguish the issuer and subject from each other and from the legacy local user. | [Request bindings](../server/bindings.mjs) and [tenant tests](../test/storage.test.mjs) exercise concurrent owners, repeated project IDs and distinct issuers. |
| SC-5(2), SC-5(3), SC-6 | Bound stored data per owner and database, reserve disk space, and signal capacity pressure. Serialize quota decisions and writes with a [SQLite immediate transaction](https://www.sqlite.org/lang_transaction.html). | [Accounting](../server/storage.mjs) and [storage tests](../test/storage.test.mjs) cover two writers, pre-existing rows, competing quotas, low disk and rollback. |
| SI-3, SI-3(6), SI-7 | Verify the digest, scan a private copy in managed mode, persist the same bytes and check the digest again on download. Only accept a single clean verdict. | [Scanner](../server/scanner.mjs), [bindings](../server/bindings.mjs) and [tests](../test/storage.test.mjs) cover split replies, detections, outages, malformed replies, deadlines and post-submission mutation. |
| SI-10(6), SI-11 | Bind query values separately. Report only fixed user guidance for storage limits and scan failures. | [Route helpers](../app/db.ts), [API tests](../test-api.mjs) and [HTTP tests](../test/server.test.mjs). |
| SI-12 | Preserve all historical attachments. Permit explicit removal of aged abandoned uploads after operator review. Recheck files at commit if cleanup overlaps a save. | [Cleanup command](../scripts/cleanup.mjs) and [storage tests](../test/storage.test.mjs) exercise historical references, undated uploads, malformed history and a cleanup race. |

## Configure the service

| Variable | Meaning and default |
| --- | --- |
| `BLOODFLOOR_DATA` | Private data directory. Default is `.data` under the working directory. Use an absolute path on protected local storage in production. |
| `BLOODFLOOR_CLAM_SOCKET` | Absolute Unix socket path of up to 103 bytes. Required in managed mode. Optional for local use with trusted documents. An explicit empty value is invalid. |
| `BLOODFLOOR_OWNER_BYTES` | Positive integer byte limit per identity. Default 1,073,741,824 (1 GiB). |
| `BLOODFLOOR_TOTAL_BYTES` | Positive integer byte limit for the database. Default 8,589,934,592 (8 GiB). Must be at least the owner limit. |

The authenticated identity binds the issuer and subject. A user with only the project ID cannot retrieve another owner's model or file. Operators with filesystem access have access to all owners. Keep issuer and subject assignments stable. Decommission an identity before reassigning any related credentials.

The logical charge for each file is the binary size plus stored metadata. Each revision includes the serialized model, title and reason. Add 4,096 bytes per record to limit very small writes. The app counts existing rows. Lowering the limit leaves existing data readable. New data above the limit rolls back and the caller receives HTTP 507. Keep the draft and contact the operator. Never remove historical records to make a save pass.

Plan extra disk space for database pages, indexes, the write-ahead log and backup staging. The service checks for at least 64 MiB free on the database filesystem before and during a write. The readiness check reports pressure at 90% of the total logical limit, below the free-space threshold or on a failed scanner probe. Monitor actual filesystem growth separately. A logical quota cannot cap all physical writes.

## Verify upload handling before launch

1. Install [ClamD](https://docs.clamav.net/manual/Usage/Scanning.html) under a separate service account on the same host. Restrict the socket and its parent directory. Only the authorized operator and daemon should be able to replace it. Give Bloodfloor permission to connect. Never share an unauthenticated scanner over the network.
2. Configure [FreshClam](https://docs.clamav.net/manual/Usage/SignatureManagement.html) updates and daemon reloads. Monitor signature age, scan errors, limit warnings and detections. Define an escalation path for false positives and periodic rescanning of stored material. Keep scanner temporary files on protected storage.
3. Set the scanner's stream and file limits to cover the 12 MiB request limit. Configure scan-depth, archive and encrypted-file policies with the operator. Test how the selected daemon version reports unsupported, encrypted or oversized content. If policy requires blocking these, configure the scanner to report a non-clean result and verify that behavior.
4. In staging with the real daemon, confirm the health check, upload a benign sample and verify the download digest. Use the security team's approved detection fixture in an accepted format. Confirm HTTP 422 with no new file. Disable the staging scanner and confirm HTTP 503 for both readiness and upload. Restore the daemon and repeat the clean check.
5. Document test date, daemon and signature versions, policy, outcome and responsible owner. Keep document contents, paths and credentials out of logs.

The [ClamD protocol](https://docs.clamav.net/manual/Usage/ClamdProtocol.html) adapter sends the file content in one length-delimited INSTREAM request. It waits for a complete clean reply and connection close within 15 seconds. An ambiguous reply, disconnect, error or timeout blocks storage. The readiness probe uses a short clean payload with a two-second deadline. It checks connectivity and basic operation only. A clean result cannot guarantee safety. The unit tests use a protocol peer, with a loopback substitute if the test host forbids Unix listeners. They do not establish deployed antivirus effectiveness.

### Repeat the daemon integration check

After `npm run build`, run `node test/qa/clamav.mjs` on Linux with Unix sockets and the `clamav-daemon` package. Set `CLAMD_BIN` if the executable is outside `/usr/sbin/clamd`. The [integration check](../test/qa/clamav.mjs) starts an isolated daemon with a temporary [hash signature](https://docs.clamav.net/manual/Signatures/HashSignatures.html) for a harmless marked copy of the sample PDF. It tests the actual upload and download handlers, rejection with no stored bytes, service shutdown and refusal on scanner outage. It uses no live malware, customer data or production signature database. Keep production signatures separate.

## Review and remove abandoned uploads

The operator must confirm applicable recordkeeping obligations, legal holds, backup coverage and local policy before applying cleanup. The command operates across all owners and has no HTTP entry point. Retain originals independently. A saved reference is protected even after a file is detached in a later draft. An unsaved draft or an external exported file does not protect an upload.

1. Verify the selected data directory and create a verified backup. Save outstanding drafts. Use a maintenance window because the history scan holds a database write lock.
2. Run `npm run cleanup`. Inspect the candidate count and payload bytes. The default is a dry run. It does not print personal information, document names or identifiers.
3. If authorized, run `npm run cleanup -- --apply`. The command recomputes eligibility inside one transaction. It removes uploads at least 30 days old whose IDs appear in no saved revision under that owner. It excludes legacy uploads with no recorded upload time. Invalid history aborts the operation.
4. Record the operator, date, reason and returned counts. Repeat the dry run and verify the latest and an older revision. If the operator needs a mistakenly removed draft upload, recover the backup to a separate protected directory and reconcile the file before any new save.

Cleanup is a logical deletion. [SQLite secure deletion](https://www.sqlite.org/pragma.html#pragma_secure_delete) does not erase external backups, earlier exports or all filesystem remnants. Apply separate end-of-life policies to each storage layer. This command does not delete signed records, projects, owners or protected revision history.
