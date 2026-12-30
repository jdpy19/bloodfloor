// NIST SP 800-53 Rev. 5 AC-2, AC-3, IA-2 and SC-8. See docs/DEPLOYMENT.md.
import {closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, realpathSync} from 'node:fs';
import {join} from 'node:path';
import {isAbsolute} from 'node:path';
import {createLocalJWKSet, jwtVerify} from 'jose';

const atom = value => typeof value === 'string' && /^[!-~]{1,256}$/.test(value);
const epoch = value => Number.isSafeInteger(value) && value >= 0;
const permissions = ['studio', 'agent', 'monitor'];
const settings = ['ORIGIN','ISSUER','AUDIENCE','CLIENT_ID','JWKS','ACCESS_FILE','TLS_KEY','TLS_CERT','GATEWAY_CA'];
const requireValid = condition => {
  if (!condition) throw Error('Invalid managed configuration. See docs/DEPLOYMENT.md.');
};

function configFile(path, privateKey = false) {
  requireValid(isAbsolute(path));
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(fd);
    requireValid(info.isFile() && info.size <= 1024 * 1024 && !(info.mode & (privateKey ? 0o077 : 0o022)));
    requireValid([0, process.getuid()].includes(info.uid));
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
}

// AC-3. An administrator must also protect the parent and mount point from
// renames. These startup checks cannot secure a compromised workstation.
export function privateData(dir) {
  requireValid(realpathSync(dir) === dir);
  const owner = process.getuid();
  const folder = lstatSync(dir);
  requireValid(folder.isDirectory() && folder.uid === owner && !(folder.mode & 0o077));
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const file = lstatSync(join(dir, 'studio.sqlite' + suffix), {throwIfNoEntry:false});
    if (file) requireValid(file.isFile() && file.uid === owner && file.nlink === 1 && !(file.mode & 0o077));
  }
}

// Read on each request so an atomic policy replacement takes effect before
// the next authorization decision, even if an access token remains valid.
function policy(path) {
  const {accounts, revoked} = JSON.parse(configFile(path));
  requireValid(Array.isArray(accounts) && Array.isArray(revoked) && revoked.every(atom));
  const subjects = new Map();
  for (const row of accounts) {
    requireValid(atom(row.subject) && !subjects.has(row.subject) && epoch(row.notBefore));
    requireValid(Array.isArray(row.permissions) && row.permissions.every(p => permissions.includes(p)));
    subjects.set(row.subject, row);
  }
  return {subjects, revoked};
}

export function managedConfig(env) {
  const mode = env.BLOODFLOOR_MODE ?? 'local';
  const config = Object.fromEntries(settings.map(key => [key, env['BLOODFLOOR_' + key]]));
  if (mode === 'local') {
    requireValid(Object.values(config).every(v => v === undefined));
    return;
  }
  requireValid(mode === 'managed' && env.BLOODFLOOR_PASSWORD === undefined);
  requireValid(typeof env.BLOODFLOOR_DATA === 'string' && isAbsolute(env.BLOODFLOOR_DATA));
  requireValid(Object.values(config).every(value => typeof value === 'string' && value.length > 0));
  const {ORIGIN, ISSUER, AUDIENCE, CLIENT_ID, JWKS, ACCESS_FILE, TLS_KEY, TLS_CERT, GATEWAY_CA} = config;
  const origin = new URL(ORIGIN), issuer = new URL(ISSUER);
  requireValid(origin.protocol === 'https:' && origin.origin === ORIGIN && atom(AUDIENCE) && atom(CLIENT_ID));
  requireValid(issuer.protocol === 'https:' && !issuer.username && !issuer.password && !/[?#]/.test(ISSUER));
  const {keys} = JSON.parse(configFile(JWKS));
  requireValid(Array.isArray(keys) && keys.length > 0);
  const ids = new Set();
  for (const key of keys) {
    requireValid(key.kty === 'RSA' && key.alg === 'RS256' && key.use === 'sig' && !('d' in key));
    requireValid(atom(key.kid) && !ids.has(key.kid) && typeof key.n === 'string' && atom(key.e));
    ids.add(key.kid);
  }
  // RFC 8725 sections 3.1, 3.8–3.12. No discovery URL, embedded key or
  // algorithm is chosen by the sender. Require distinct access-token typing.
  const trust = createLocalJWKSet({keys});
  policy(ACCESS_FILE);
  return {
    origin: ORIGIN,
    authority: origin.host,
    tls: {
      minVersion: 'TLSv1.3',
      requestCert: true, rejectUnauthorized: true, handshakeTimeout: 10000,
      key: configFile(TLS_KEY,true), cert: configFile(TLS_CERT), ca: configFile(GATEWAY_CA)
    },
    async authorize(authorization, resource) {
      if (typeof authorization !== 'string' || !/^Bearer \S+$/i.test(authorization)) return {status:401};
      let claims;
      try {
        const {payload, protectedHeader} = await jwtVerify(authorization.slice(7), trust, {
          algorithms:['RS256'], typ:'at+jwt', issuer:ISSUER, audience:AUDIENCE,
          requiredClaims:['iss','aud','exp','iat','jti','client_id','sub','scope'], maxTokenAge:300
        });
        // RFC 9068 sections 2.2 and 4, with one explicit audience and client.
        if (!ids.has(protectedHeader.kid) || payload.aud !== AUDIENCE || payload.client_id !== CLIENT_ID ||
            !atom(payload.sub) || !atom(payload.jti) || typeof payload.scope !== 'string' ||
            !epoch(payload.iat) || !epoch(payload.exp) || payload.exp - payload.iat > 300 ||
            'cnf' in payload) return {status:401};
        claims = payload;
      } catch {
        return {status:401};
      }
      let current;
      try {
        current = policy(ACCESS_FILE);
      } catch {
        return {status:503};
      }
      const account = current.subjects.get(claims.sub);
      if (!account || claims.iat < account.notBefore || current.revoked.includes(claims.jti)) return {status:403};
      const scopes = claims.scope.split(' ');
      const permitted = name => account.permissions.includes(name) && scopes.includes('bloodfloor.' + name);
      const allowed = resource === 'health' ? permitted('monitor') :
        permitted('studio') || (resource === 'agent' && permitted('agent'));
      if (!allowed) return {status:403};
      return {userId:JSON.stringify([ISSUER, claims.sub])};
    }
  };
}

// NIST AC-7, SC-5. The single-process budget bounds work per second. Keys
// can only come from operator-approved subjects. The edge also limits IPs.
function bucket(capacity, refill) {
  let tokens = capacity, updated = performance.now();
  return now => {
    tokens = Math.min(capacity, tokens + (now - updated) * refill / 1000);
    updated = now;
    if (tokens < 1) return false;
    tokens--;
    return true;
  };
}

export function budgets(local = true) {
  const total = bucket(180,20), failures = bucket(12,0.5), owners = new Map();
  let blockedUntil = 0;
  return {
    accept: () => performance.now() >= blockedUntil && total(performance.now()),
    invalid() {
      const now = performance.now();
      if (failures(now)) return true;
      if (local) blockedUntil = now + 2000;
      return false;
    },
    owner(id, write) {
      const now = performance.now();
      for (const [key, value] of owners) if (now - value.last > 60000) owners.delete(key);
      if (!owners.has(id)) owners.set(id,{all:bucket(100,5), writes:bucket(12,1)});
      const account = owners.get(id);
      account.last = now;
      return account.all(performance.now()) && (!write || account.writes(performance.now()));
    }
  };
}
