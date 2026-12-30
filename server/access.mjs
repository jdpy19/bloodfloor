// NIST SP 800-53 Rev. 5 AC-2, AC-3, IA-2 and SC-8. See docs/DEPLOYMENT.md.
import {closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, realpathSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {blood,text,outVector} from '../domain/blood.js';
import {createLocalJWKSet, jwtVerify} from 'jose';

const atom = value => typeof value === 'string' && /^[!-~]{1,256}$/.test(value);
const numeric=value=>typeof value==='number'?value:NaN;
const permittedFile=(kind,info)=>blood().service_private(kind,kind===2?info.isDirectory():info.isFile(),info.size,info.mode,
  info.uid===process.getuid(),info.uid===0,info.nlink);
const settings = ['ORIGIN','ISSUER','AUDIENCE','CLIENT_ID','JWKS','ACCESS_FILE','TLS_KEY','TLS_CERT','GATEWAY_CA'];
const requireValid = condition => {
  if (!condition) throw Error('Invalid managed configuration. See docs/DEPLOYMENT.md.');
};

function configFile(path, privateKey = false) {
  requireValid(isAbsolute(path));
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(fd);
    requireValid(permittedFile(privateKey?1:0,info));
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
}

// AC-3. An administrator must also protect the parent and mount point from
// renames. These startup checks cannot secure a compromised workstation.
export function privateData(dir) {
  requireValid(realpathSync(dir) === dir);
  requireValid(permittedFile(2,lstatSync(dir)));
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const file = lstatSync(join(dir, 'studio.sqlite' + suffix), {throwIfNoEntry:false});
    if (file) requireValid(permittedFile(3,file));
  }
}

// Read on each request so an atomic policy replacement takes effect before
// the next authorization decision, even if an access token remains valid.
function policy(path) {
  const {accounts, revoked} = JSON.parse(configFile(path));
  requireValid(Array.isArray(accounts) && Array.isArray(revoked) && revoked.every(atom));
  const subjects = new Map();
  for (const row of accounts) {
    requireValid(atom(row.subject) && !subjects.has(row.subject) && blood().service_epoch(numeric(row.notBefore)));
    requireValid(Array.isArray(row.permissions));
    let grants=0;
    for(const permission of row.permissions){
      const bit=typeof permission==='string'&&text(permission,blood().service_permission);
      requireValid(bit);
      grants|=bit;
    }
    subjects.set(row.subject,{grants,notBefore:row.notBefore});
  }
  return {subjects, revoked};
}

export function managedConfig(env) {
  const mode = env.BLOODFLOOR_MODE ?? 'local';
  const config = Object.fromEntries(settings.map(key => [key, env['BLOODFLOOR_' + key]]));
  const values=Object.values(config);
  const profile=text(typeof mode==='string'?mode:'',(p,n)=>blood().service_mode(p,n,
    values.filter(v=>v!==undefined).length,values.filter(v=>typeof v==='string'&&v.length).length,
    env.BLOODFLOOR_PASSWORD!==undefined,typeof env.BLOODFLOOR_DATA==='string'&&isAbsolute(env.BLOODFLOOR_DATA)));
  requireValid(profile);
  if(profile===1)return;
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
        if(!blood().service_claim(ids.has(protectedHeader.kid),payload.aud===AUDIENCE,payload.client_id===CLIENT_ID,
          atom(payload.sub),atom(payload.jti),typeof payload.scope==='string',numeric(payload.iat),numeric(payload.exp),
          'cnf' in payload))return {status:401};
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
      const allowed=account&&text(resource,(r,m)=>text(claims.scope,(p,n)=>
        blood().service_authorize(r,m,p,n,account.grants,claims.iat,account.notBefore,current.revoked.includes(claims.jti))));
      if (!allowed) return {status:403};
      return {userId:JSON.stringify([ISSUER, claims.sub])};
    }
  };
}

// NIST AC-7, SC-5. The single-process budget bounds work per second. Keys
// can only come from operator-approved subjects. The edge also limits IPs.
function bucket(kind) {
  let balance=-1, updated=performance.now();
  return now=>{
    const [allowed,next]=outVector(2,(p,n)=>blood().service_charge(kind,balance,now-updated,p,n));
    updated=now;
    balance=next;
    return !!allowed;
  };
}

export function budgets(local = true) {
  const total = bucket(0), failures = bucket(1), owners = new Map();
  let blockedUntil = 0;
  return {
    accept: () => performance.now() >= blockedUntil && total(performance.now()),
    invalid() {
      const now = performance.now();
      if (failures(now)) return true;
      blockedUntil=blood().service_cooldown(local,now);
      return false;
    },
    owner(id, write) {
      const now = performance.now();
      for (const [key, value] of owners) if (blood().service_idle(now,value.last)) owners.delete(key);
      if (!owners.has(id)) owners.set(id,{all:bucket(2), writes:bucket(3)});
      const account = owners.get(id);
      account.last = now;
      return account.all(performance.now()) && (!write || account.writes(performance.now()));
    }
  };
}
