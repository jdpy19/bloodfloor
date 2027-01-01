# Restore a verified workspace

This runbook covers the standalone SQLite service. It does not apply to a hosted database, an agent packet or a JSON design export. A database snapshot contains **all owners**, their revisions and attachment bytes. It excludes signing keys, access policy, gateway sessions, certificates, scanner updates and logs. Recover these independently.

## Objectives and owners

The service owner should approve recovery objectives from the impact of lost revisions and interrupted access. A starting proposal is an hourly snapshot, a maximum two-hour recovery point age and service restoration within four hours. These are project choices. Measure both on the intended system. If a field operation requires a shorter interruption, maintain a separately controlled issued set and an offline procedure.

The operator owns backup completion and off-site transfer. A separate custodian controls recovery keys. The project owner checks content before reopening work. Record the release, snapshot time in UTC, key version, verified counts, elapsed time, operator, exceptions and outcome. Keep the record private.

## Prepare

1. Use the service account on a protected Linux host. Encrypt both the data volume and the recovery workspace. Keep data, backup and key directories outside the repository with trusted parents. Use private directories, mode 0700. Require local hard-link support for atomic publication.
2. Allocate space for the active database, WAL, a full plaintext staging copy beside it and an encrypted copy at the destination. The maximum individual SQLite snapshot is 64 GiB minus 32 bytes. Monitor physical size separately from logical quotas. Size the transfer window and storage for full copies.
3. Provision **32 random binary bytes** from the key service. A local owner may create the key once with the following commands. The exclusive create refuses to replace an existing key. Preserve a separately protected recovery copy before using it.

```sh
umask 077
mkdir -p "$HOME/.bloodfloor-keys" "$HOME/private-backups"
export BLOODFLOOR_BACKUP_KEY_FILE="$HOME/.bloodfloor-keys/v1.key"
node -e "require('node:fs').writeFileSync(process.argv[1],require('node:crypto').randomBytes(32),{flag:'wx',mode:0o600})" "$BLOODFLOOR_BACKUP_KEY_FILE"
```

For subsequent runs set only the key path and the same `BLOODFLOOR_DATA` used by the server. The key file must be a private regular file without a symlink at the final component. Keep keys out of the database, vault directory, exports, command arguments and logs. Do not reuse a key across deployments. Record a new version when rotating, keep the old key for retained copies and test both. Rotate after suspected exposure, according to the approved cryptoperiod, and well before 2³² encryptions under any one key.

## Capture and transfer

```sh
file="$HOME/private-backups/$(date -u +%Y%m%dT%H%M%SZ).bfvault"
npm run backup -- "$file"
```

The tool snapshots committed SQLite state, checks database integrity, revision continuity, schema validation, owner-scoped references and file digests. It streams AES-256-GCM with a fresh random 96-bit IV, authenticated version header and 128-bit tag. Existing destinations are never replaced. Every new CLI backup requires a key, including a local backup. A missing key or invalid snapshot fails the job.

For developments, the check verifies that project types stay fixed across revisions and every historical lot link resolves to a house of the same owner. An older house with an embedded sketch retains its legacy format. A link stores the house ID. The linked house and its revision history remain separate records in the same database. During a recovery exercise, open a development, follow a lot link and verify an earlier house revision against the recovery point.

- Adapt the [systemd service](../deploy/bloodfloor-backup.service) and [hourly timer](../deploy/bloodfloor-backup.timer) to the actual account, executable, working directory and mounts. Load the key through the credential manager. Verify unit syntax and run one job under the service account before enabling the timer. The templates do not schedule anything until installed and activated.
- On a successful exit, copy the vault through authenticated transport to protected, versioned storage in a separate failure domain. Restrict deletion independently of the server account. Check the received digest against a trusted manifest. Enforce the approved retention and legal hold policy there. Keep time, key version and snapshot identity in a separately protected catalog. Authentication of a vault cannot establish that it is the newest copy.
- Alert on job failure, absent off-site confirmation, capacity pressure, stale copies, unhealthy key access and a missed restore exercise. HTTP readiness cannot detect these conditions. If interrupted, restrict access to leftover staging directories and investigate before disposal. Never distribute a temporary copy.

## Rehearse and recover

1. Obtain the release that wrote the backup and the correct key version. Use a separate encrypted host or volume. Verify the protected catalog, destination parent and available capacity. Keep all live and suspect data intact. The output directory **must not exist**.

```sh
new="$HOME/recovery-$(date -u +%Y%m%dT%H%M%SZ)"
npm run restore -- "$file" "$new"
```

2. Check the exit status and counts. Restore authenticates before opening SQLite, repeats the logical checks and only then publishes `studio.sqlite`. Do not attach old WAL or journal files. A failed or interrupted operation must never be promoted.
3. Start a separate isolated instance with `BLOODFLOOR_DATA` pointing to the new directory. For managed recovery use the original issuer and subject mapping, current revocations and a trusted scanner. Never reactivate a suspended account by restoring stale policy. Check readiness, two distinct workspaces, a failed cross-owner read, current and older revisions, file hashes and an independent export. Have the project owner reconcile changes after the recovery point.
4. For a real cutover, stop writes, preserve the prior directory, select the accepted copy and restart a single writer. Confirm access, audit delivery and the next backup. If verification fails, isolate the copy, retain evidence and return to the last known good state after reconciling writes. Repeat restoration after key or schema changes and at least quarterly under the proposed schedule.

**Upgrade from 0.3** — existing plaintext SQLite snapshots remain sensitive. Keep them protected and unchanged. In isolation, copy a verified snapshot as `studio.sqlite` into a fresh private data directory. Run the compatible release there, verify history and create a new encrypted archive before retiring the old job. No automatic conversion or erasure occurs.

## Basis and evidence

Decision `BF-DR` maps [NIST SP 800-53](https://csrc.nist.gov/pubs/sp/800/53/r5/upd1/final) CP-9, CP-10 and SC-28 to backup, restore and data protection. [SP 800-34](https://csrc.nist.gov/pubs/sp/800/34/r1/upd1/final) informs the exercise, [SP 800-57](https://csrc.nist.gov/pubs/sp/800/57/pt1/r5/final) informs key custody and [SP 800-38D](https://csrc.nist.gov/pubs/sp/800/38/d/final) describes GCM. See [snapshot tests](../test/backup.test.mjs), [failure cases](../test/recovery.test.mjs), [development history](../test/development-project.test.mjs) and [managed recovery](../test/qa/load.mjs). These checks do not validate a particular production operator, cryptographic module or disaster recovery commitment.
