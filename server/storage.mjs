import fs from 'node:fs';
import {isAbsolute} from 'node:path';

const MiB=1024**2;
const GiB=1024*MiB;
const settings={
  BLOODFLOOR_OWNER_BYTES:'ownerMaxBytes',
  BLOODFLOOR_TOTAL_BYTES:'maxBytes'
};

// Only explicit options override defaults. An empty setting is a configuration
// error, since treating it as absent could silently disable scanning.
export function storageOptions(env){
  const config={};
  for(const [key,property] of Object.entries(settings)){
    const raw=env[key];
    if(raw===undefined)continue;
    if(!/^[1-9]\d*$/.test(raw))throw Error('Invalid '+key);
    config[property]=Number(raw);
  }
  if(env.BLOODFLOOR_CLAM_SOCKET!==undefined)config.clamSocket=env.BLOODFLOOR_CLAM_SOCKET;
  return config;
}

export function policy({managed=false,clamSocket,ownerMaxBytes=GiB,maxBytes=8*GiB}){
  for(const size of [ownerMaxBytes,maxBytes]){
    if(!Number.isSafeInteger(size)||size<=0)throw Error('Invalid storage limit in bytes.');
  }
  if(ownerMaxBytes>maxBytes)throw Error('Owner storage limit exceeds total storage limit.');
  if(managed||clamSocket!==undefined){
    if(typeof clamSocket!=='string'||!isAbsolute(clamSocket)||clamSocket.includes('\0')||Buffer.byteLength(clamSocket)>103)
      throw Error('Set BLOODFLOOR_CLAM_SOCKET to a valid absolute Unix socket path.');
  }
  return {managed,clamSocket,ownerMaxBytes,maxBytes};
}

// SC-5(2) and SC-6. Reserve overhead for each small object. Covering indexes
// measure UTF-8 and binary payloads, including pre-existing rows, without
// reading BLOB bodies or maintaining a second set of mutable counters.
const fileCharge='octet_length(body)+octet_length(metadata)+4096';
const revisionCharge='octet_length(data)+octet_length(title)+octet_length(reason)+4096';
export function accounting(db,filename,{maxBytes,ownerMaxBytes}){
  db.exec(`
    CREATE INDEX IF NOT EXISTS file_charges ON files(substr(key,1,64),${fileCharge});
    CREATE INDEX IF NOT EXISTS revision_charges ON revisions(owner,${revisionCharge});
  `);
  const charges=db.prepare(`
    SELECT coalesce(sum(bytes),0) AS total,coalesce(sum(bytes) FILTER(WHERE id=?),0) AS mine
    FROM (
      SELECT substr(key,1,64) AS id,${fileCharge} AS bytes FROM files INDEXED BY file_charges
      UNION ALL
      SELECT owner AS id,${revisionCharge} AS bytes FROM revisions INDEXED BY revision_charges
    )
  `);
  const usage=()=>({usedBytes:charges.get('').total,maxBytes,ownerMaxBytes});
  function diskReady(){
    if(filename===':memory:')return true;
    const disk=fs.statfsSync(filename);
    return disk.bavail*disk.bsize>=64*MiB;
  }
  const healthy=()=>diskReady()&&usage().usedBytes<0.9*maxBytes;
  function requireSpace(withinBudget){
    if(!withinBudget||!diskReady())
      throw Object.assign(Error('Storage limit reached'),{code:'STORAGE_LIMIT'});
  }
  function write(owner,action){
    requireSpace(true);
    // No await in this section. A second connection cannot change the
    // accounting snapshot or reclaim an attachment before this commit.
    db.exec('BEGIN IMMEDIATE');
    try{
      const result=action();
      const charge=charges.get(owner);
      requireSpace(charge.mine<=ownerMaxBytes&&charge.total<=maxBytes);
      db.exec('COMMIT');
      return result;
    }catch(error){
      if(db.isTransaction)db.exec('ROLLBACK');
      throw error;
    }
  }
  return {usage,healthy,write};
}
