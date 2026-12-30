# Managed deployment and acceptance

Bloodfloor has two security boundaries. The default mode supports a trusted local owner. Managed mode supports isolated owners behind an identity gateway on the same Linux host. Both bind only to IPv4 loopback. Never forward the local password endpoint. A browser authenticates to a separately operated OpenID Connect gateway. Only that gateway and approved service clients hold certificates for the upstream mutual TLS connection.

The example below is a deployment pattern. Operators must provision and validate the real issuer, keys, gateway, malware scanner, protected storage, monitoring, restoration and independent review before opening access. The server does not run an identity provider or provision a public listener.

## Design decisions and references

The following requirements tailor [NIST SP 800-53 Rev. 5](https://csrc.nist.gov/pubs/sp/800/53/r5/upd1/final) to this deployment. The selected implementation limits are project policy. No certification or federal assurance level is implied.

| Decision | Standard and rationale | Enforcement and evidence |
| --- | --- | --- |
| Verify a signed access token for each request and deny unknown accounts | AC-2, AC-3, IA-2, [NIST SP 800-63C-4](https://pages.nist.gov/800-63-4/sp800-63c.html) on issuer and audience restrictions, [RFC 9068 §§2, 4](https://www.rfc-editor.org/rfc/rfc9068.html), [RFC 8725 §3](https://www.rfc-editor.org/rfc/rfc8725.html) | [Access policy](../server/access.mjs) checks signatures, token purpose, audience, client and times. [Tests](../test/access.test.mjs) cover revoked, expired, wrong-key, wrong-audience and wrong-purpose tokens. |
| Keep bearer credentials on authenticated links and separate agent access | AC-6, SC-8, SC-23, [RFC 6750 §§2–3](https://www.rfc-editor.org/rfc/rfc6750.html), [RFC 9700 §2](https://www.rfc-editor.org/rfc/rfc9700.html), [RFC 8446](https://www.rfc-editor.org/rfc/rfc8446.html) and [RFC 6797 §6](https://www.rfc-editor.org/rfc/rfc6797.html) | [HTTP service](../server/http.mjs) requires a trusted client certificate and TLS 1.3 in managed mode. Access tests cover missing certificates, cross-origin attempts and limited roles. |
| Bound expensive work and credential attempts | AC-7, SC-5 and [RFC 6585 §4](https://www.rfc-editor.org/rfc/rfc6585.html#section-4) | Service budgets, denial cooldown, owner isolation and explicit retry responses. Edge limits remain necessary before cryptographic and connection work. |
| Protect local records, detect outages and retain minimal audit data | AC-3, AU-2, AU-3, AU-9, SI-3, SI-4, CP-9, CP-10 | Startup path checks, [storage controls](STORAGE.md), role-restricted readiness probe, structured events and [recovery exercise](../test/qa/load.mjs). Protect log collection and backups externally. |

## Provision the server

1. Use a dedicated unprivileged Linux account and a local, encrypted filesystem. Protect parent directories from replacement by other users. Start one process per SQLite database. The data directory must be absolute, owned by the service account, free of symlinks and inaccessible to other accounts. Existing database files and sidecars must be private regular files with one hard link.
2. Install Node.js, npm, zip, unzip and OpenSSL. From a clean source checkout run `npm ci --ignore-scripts`, `npm audit --audit-level=low` and `npm run check` (includes the load exercise). Build before starting the service. Retain the previous verified release for rollback.
3. Give the app a server certificate whose SAN matches the name checked by the gateway. Use a dedicated CA that issues client certificates only for approved gateway and service identities. The app accepts any currently valid client chain under that CA. Rotate certificates, isolate the CA and restart the service on key or trust changes. No online certificate revocation service runs in the app.
4. Place the public signing-key set, account policy and TLS files in administrator-controlled directories. Each file must be an absolute path to a regular file, at most 1 MiB, owned by root or the service account with no group or other write permissions. The server private key must grant no group or other access. Symlinked final path components are rejected. Keep the signing private keys at the issuer.
5. Configure a separate identity client with authorization code flow, PKCE, managed MFA, a fixed HTTPS callback, short session limits and server-side revocation. Exclude machine grants from end-user subjects and prohibit user-controlled subject identifiers. Configure ClamD as described in [Storage](STORAGE.md). Managed mode fails to start without the scanner path. An unavailable scanner blocks uploads and readiness.

Example service environment for fictional hostnames follows. Leave `BLOODFLOOR_PASSWORD` unset, including empty values.

```sh
export BLOODFLOOR_MODE=managed
export BLOODFLOOR_DATA=/var/lib/bloodfloor
export BLOODFLOOR_ORIGIN=https://studio.example
export BLOODFLOOR_ISSUER=https://login.example/issuer
export BLOODFLOOR_AUDIENCE=bloodfloor-api
export BLOODFLOOR_CLIENT_ID=bloodfloor-edge
export BLOODFLOOR_JWKS=/etc/bloodfloor/issuer-public.json
export BLOODFLOOR_ACCESS_FILE=/etc/bloodfloor/access.json
export BLOODFLOOR_TLS_KEY=/etc/bloodfloor/node.key
export BLOODFLOOR_TLS_CERT=/etc/bloodfloor/node-chain.pem
export BLOODFLOOR_GATEWAY_CA=/etc/bloodfloor/gateway-client-ca.pem
export BLOODFLOOR_CLAM_SOCKET=/run/clamav/clamd.ctl
export PORT=4173
node server/start.mjs
```

The origin is an exact canonical HTTPS origin with no trailing slash. The issuer is an exact HTTPS issuer identifier. The audience must be one string. Reject providers that cannot supply this token profile. Install a vetted JWKS containing only public RSA signature keys with unique `kid`, `use=sig`, `alg=RS256`, `n` and `e`. Provision keys of at least 2048 bits. The service loads these keys at startup and never follows token-supplied key URLs. Preload the successor public key, restart, rotate at the issuer, wait for old tokens to expire, remove the old key and restart again.

## Limit access and revoke sessions

Use the same approved client ID and single audience for every scope, including monitoring and delegated review. Use printable ASCII without spaces, 1–256 characters, for the identifiers `client_id`, `aud`, `sub`, `jti` and `kid`. The request header budget is 8,192 bytes.

The access-token header must identify an RFC 9068 access token with a known key ID. Require `iss`, `sub`, `client_id`, `aud`, `jti`, `iat`, `exp` and space-delimited `scope`. Require integer NumericDate values, expiry within 300 seconds of issuance and synchronized clocks. A confirmation-bound token is rejected because this profile does not implement sender-bound access tokens. The service authenticates the gateway separately. Never place bearer tokens in browser storage, public URLs or logs.

Example access file with fictional immutable subject IDs follows.

```json
{
  "accounts": [
    {"subject": "owner-070", "notBefore": 0, "permissions": ["studio"]},
    {"subject": "ops-008", "notBefore": 0, "permissions": ["monitor"]},
    {"subject": "reviewer-031", "notBefore": 0, "permissions": ["agent"]}
  ],
  "revoked": []
}
```

Both an allowed permission and the corresponding scope are required.

| Permission | OAuth scope | Accessible resources |
| --- | --- | --- |
| studio | bloodfloor.studio | Studio assets, own projects, own files and own read-only MCP tools |
| agent | bloodfloor.agent | Own read-only MCP endpoint only |
| monitor | bloodfloor.monitor | GET /healthz only |

The verified issuer and subject determine the workspace. An independent agent subject has its own workspace. To review an owner's saved geometry, issue a delegated access token for that owner with only `bloodfloor.agent`, and authorize the agent permission on that account. Use the approved client ID and secure gateway. Keep other users' credentials separate. A local project does not automatically become a managed project.

To revoke a token, add its exact `jti` to `revoked`. To invalidate a subject's older tokens, set `notBefore` to the first acceptable issue time in Unix seconds. To suspend all access, remove the subject. Validate a complete new file, then atomically rename it over the old one on the same filesystem. Every authorization decision reads the current policy. A malformed or unavailable policy denies access. A request already authorized can finish. Also terminate the gateway and issuer sessions and revoke refresh grants.

## Example browser gateway

Run an OIDC authenticator such as OAuth2 Proxy on a private loopback endpoint protected from untrusted processes. Configure the provider and claims above, HTTPS callback `https://studio.example/oauth2/callback`, `--reverse-proxy`, `--set-xauthrequest`, `--pass-access-token`, `--code-challenge-method=S256`, `--cookie-secure`, `--cookie-httponly`, `--cookie-samesite=lax` and scope `openid profile email bloodfloor.studio`. Use a protected server-side session store, a single small cookie and a refresh interval shorter than the issuer's access-token lifetime. Restrict redirects and accounts to the intended deployment. Keep client secrets in the secret manager. Confirm the auth subrequest supplies an access token rather than an ID token.

This NGINX example assumes a dedicated HTTPS virtual host and the HTTP auth request module. Replace every hostname and path with verified values. Use a separate default server that rejects unmatched hosts. Validate on staging with `nginx -t` and a real sign-in before use. The gateway overwrites credentials and forwards only necessary application headers.

```nginx
# In the http context
limit_req_zone $binary_remote_addr zone=studio:10m rate=10r/s;
server {
    listen 443 ssl;
    server_name studio.example;
    ssl_certificate /etc/nginx/public-chain.pem;
    ssl_certificate_key /etc/nginx/public.key;
    ssl_protocols TLSv1.3;
    client_max_body_size 12m;
    limit_req_status 429;
    add_header Strict-Transport-Security "max-age=31536000" always;
    access_log off;

    location /oauth2/ {
        proxy_pass http://127.0.0.1:4180;
        proxy_set_header Host studio.example;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-Host studio.example;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header Authorization "";
        proxy_set_header X-Auth-Request-Redirect https://studio.example/;
    }
    location = /oauth2/auth {
        internal;
        proxy_pass http://127.0.0.1:4180;
        proxy_pass_request_body off;
        proxy_set_header Content-Length "";
        proxy_set_header Host studio.example;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-Host studio.example;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header Authorization "";
    }
    location @login {
        if ($request_method != GET) { return 401; }
        return 302 /oauth2/start?rd=/;
    }
    location = /healthz { return 404; }
    location / {
        limit_req zone=studio burst=30 nodelay;
        auth_request /oauth2/auth;
        error_page 401 = @login;
        auth_request_set $access $upstream_http_x_auth_request_access_token;
        auth_request_set $refresh $upstream_http_set_cookie;
        add_header Set-Cookie $refresh always;
        add_header Strict-Transport-Security "max-age=31536000" always;
        proxy_hide_header Strict-Transport-Security;
        proxy_pass_request_headers off;
        proxy_set_header Host studio.example;
        proxy_set_header Authorization "Bearer $access";
        proxy_set_header Origin $http_origin;
        proxy_set_header Content-Type $content_type;
        proxy_set_header X-Fieldwork $http_x_fieldwork;
        proxy_set_header Sec-Fetch-Site $http_sec_fetch_site;
        proxy_set_header Sec-Fetch-Mode $http_sec_fetch_mode;
        proxy_set_header Sec-Fetch-Dest $http_sec_fetch_dest;
        proxy_ssl_name bloodfloor-node.internal;
        proxy_ssl_server_name on;
        proxy_ssl_verify on;
        proxy_ssl_verify_depth 3;
        proxy_ssl_trusted_certificate /etc/nginx/node-ca.pem;
        proxy_ssl_certificate /etc/nginx/gateway-client.pem;
        proxy_ssl_certificate_key /etc/nginx/gateway-client.key;
        proxy_ssl_protocols TLSv1.3;
        proxy_pass https://127.0.0.1:4173;
    }
}
```

Use the [OAuth2 Proxy integration guide](https://oauth2-proxy.github.io/oauth2-proxy/7.14.x/configuration/integrations/nginx/), [NGINX auth request reference](https://nginx.org/en/docs/http/ngx_http_auth_request_module.html) and [NGINX upstream TLS reference](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) for version-specific configuration. Keep the session store and authenticator on a private, protected transport. Encrypt temporary proxy body storage or use a restricted memory-backed filesystem. Test callback handling, session refresh, logout, missing scopes, two distinct users, a real PDF upload and a failing scan. The browser example returns to the studio root after login. Provide separate protected service access for monitoring and agent tokens. Never allow arbitrary client-supplied identity headers through the gateway.

## Observe, test and roll back

- Probe `GET /healthz` locally every 30 seconds using the correct Host, TLS server name, trusted gateway certificate and short-lived monitor token. HTTP 200 reports readiness and aggregate logical storage use. HTTP 503 signals a failed readiness check, including storage pressure or scanner failure. Investigate other non-200 responses as well. Check signature age and scanner updates separately.
- The app accepts up to 32 open connections. Token buckets allow a process burst of 180 requests with 20 per second replenishment. Each owner has 100 requests with five per second replenishment and 12 POST operations with one per second replenishment. Idle budgets expire after one minute. Invalid credentials have a separate bucket of 12 with one slot every two seconds. Local mode also pauses password checks for two seconds when depleted. These in-memory controls reset on restart. Keep distributed rate controls and authentication throttling at the edge and issuer.
- Collect the managed server's JSON request events and service output separately from untrusted input. Events include UTC time, a random request ID, actor digest after successful authorization, resource class, method, status and elapsed milliseconds. Denied requests record a null actor. Treat actor digests as sensitive. Alert on missing telemetry, repeated access denials, storage warnings, elevated latency, rate limits, failed writes and recovery failures. Status 499 is an internal client-disconnect marker. TLS handshake failures occur before HTTP events. Collect protected edge and TLS metrics separately. Restrict log access, enforce retention, prevent alteration and test collector failure.
- Run `npm run load` after building on each candidate host. It creates temporary certificates, synthetic accounts, a ClamD protocol fixture, two real sample PDFs and an ephemeral recovery key. It exercises 115 local mutual-TLS requests, including 96 reads at concurrency eight, isolates owners sharing a project ID, checks conflicting updates and health, and recovers an encrypted snapshot to a new directory. A fresh listener verifies the prior revisions, attachment hashes and owner boundaries. Each request has a 10-second deadline. The run times out after 90 seconds. Review the JSON timing summary against operator-approved recovery and latency objectives. This exercise does not test the deployed gateway, real scanner, external storage or peak production capacity.
- The separate ClamD test repeats the exercise with two fresh server processes, a real Unix socket and a disposable marker signature. On the target host, also test the actual [recovery procedure](RECOVERY.md) with the service account, mounted credentials and a protected off-site copy.
- For rollback, stop new traffic, preserve the original database directory and logs, capture a verified encrypted snapshot, and start the previous compatible release with a verified copy in a new directory. Recheck readiness, access controls, latest and earlier revisions, attachment hashes and active sessions. Return traffic only after the operator accepts the results. Never overwrite the live database with an unverified copy.
