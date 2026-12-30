# Security

## Supported boundary

Run the current main branch on a trusted, single-owner workstation. The local HTTP password protects requests. Anyone with access to the operating system account, process environment or storage may be able to read the data. Use full-disk encryption and restrict directory permissions. Browser sessions can cache Basic authentication. Close the browser profile and stop the server after use.

Do not expose the server to a LAN, forward a port, run it as a shared service, or grant untrusted applications access to the data directory. No public signup, TLS termination, credential recovery, tenant isolation or centralized access revocation is provided by this distribution.

## Data handling

- The server binds to 127.0.0.1, checks the exact Host and browser origin, requires authentication for all files and APIs, and only serves an explicit asset list. Project and file writes also require the X-Fieldwork header.
- Project data is validated on the server. Revisions use conditional inserts. The plan register and field event history must retain their saved prefix.
- Uploads have a 12 MiB cap and format signature checks. Metadata is normalized and file references bind to owner, identifier, digest, name, length and type. SQLite downloads recheck the content digest. These controls cannot identify all malicious documents. Only open trusted files. Avoid active PDF content and scan originals separately.
- Uploads persist even after detaching a record. The database and backups are plaintext. Project JSON exports contain file references. Keep external copies of signed originals.
- Agent inputs can reveal design and site information. Treat notes, imported labels and model suggestions as untrusted data. An agent with the local HTTP password has the same HTTP permissions as the owner. Prefer a reviewed, exported packet.
- The gallery removes owner records and uses neutral output labels. Geometry may still identify a project. Inspect each output before publishing.

## Report a security issue

Use GitHub's private vulnerability reporting option if available. Otherwise contact the repository owner privately and request a secure channel. Exclude passwords, documents, customer details and confidential project geometry from public issues.

If you suspect exposure, stop the server, preserve evidence privately, rotate the password and restrict access to affected storage and backups. Verify integrity and restore into a fresh directory before reopening the project.
