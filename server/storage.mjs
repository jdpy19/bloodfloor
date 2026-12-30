import {blood,text} from '../domain/blood.js';
import fs from 'node:fs';
import {isAbsolute} from 'node:path';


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
    const size=text(raw,blood().store_setting);
    if(size<0)throw Error('Invalid '+key);
    config[property]=size;
  }
  if(env.BLOODFLOOR_CLAM_SOCKET!==undefined)config.clamSocket=env.BLOODFLOOR_CLAM_SOCKET;
  return config;
}

const quota=value=>typeof value==='number'?value:NaN;
export function policy({managed=false,clamSocket,ownerMaxBytes=blood().store_default(true),maxBytes=blood().store_default(false)}){
  const path=typeof clamSocket==='string'?clamSocket:'';
  const result=text(path,(p,n)=>blood().store_options(quota(ownerMaxBytes),quota(maxBytes),
    !!managed,clamSocket!==undefined,isAbsolute(path),p,n));
  if(result===1)throw Error('Invalid storage limit in bytes.');
  if(result===2)throw Error('Owner storage limit exceeds total storage limit.');
  if(result)throw Error('Set BLOODFLOOR_CLAM_SOCKET to a valid absolute Unix socket path.');
  return {managed,clamSocket,ownerMaxBytes,maxBytes};
}

// SC-5(2) and SC-6. Reserve overhead for each small object. Covering indexes
// measure UTF-8 and binary payloads, including pre-existing rows, without
// reading BLOB bodies or maintaining a second set of mutable counters.
const overhead=blood().store_charge();
const fileCharge='octet_length(body)+octet_length(metadata)+'+overhead;
const revisionCharge='octet_length(data)+octet_length(title)+octet_length(reason)+'+overhead;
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
    return !!blood().store_ready(disk.bavail,disk.bsize);
  }
  const healthy=()=>diskReady()&&!!blood().store_budget(usage().usedBytes,0,maxBytes,ownerMaxBytes,true);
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
      requireSpace(blood().store_budget(charge.total,charge.mine,maxBytes,ownerMaxBytes,false));
      db.exec('COMMIT');
      return result;
    }catch(error){
      if(db.isTransaction)db.exec('ROLLBACK');
      throw error;
    }
  }
  return {usage,healthy,write};
}
