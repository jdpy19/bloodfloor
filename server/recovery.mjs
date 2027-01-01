import {blood,text} from '../domain/blood.js';
// BF-DR, NIST SP 800-53 CP-9, CP-10, SC-28. Keep the plaintext copy on
// protected local storage. Only authenticated ciphertext reaches the backup volume.
import {DatabaseSync} from 'node:sqlite';
import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
import {closeSync,constants,createReadStream,createWriteStream,fstatSync,fsyncSync,linkSync,mkdirSync,mkdtempSync,openSync,readFileSync,readSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {snapshot} from './backup.mjs';
import {linkedHouses,validateStoredProject} from '../domain/developmentProject.js';
import {coord} from '../domain/contract.js';
import {fieldFiles,validateAttachment} from '../domain/field.js';

const magic=Buffer.from('BFSNAP01');
const ivBytes=12,tagBytes=16,headerSize=magic.length+ivBytes;
const check=(ok,reason)=>{if(!ok)throw Error(reason)};
const cipherName='aes-256-gcm';
function loadKey(file){
  check(file,'Set BLOODFLOOR_BACKUP_KEY_FILE to a protected key file.');
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const stat=fstatSync(fd);
    check(blood().retention_key(stat.isFile(),stat.size,stat.mode),'Expected a private 32-byte key file.');
    return readFileSync(fd);
  }finally{closeSync(fd)}
}
function sync(file){
  const fd=openSync(file,'r');
  try{fsyncSync(fd)}finally{closeSync(fd)}
}

// Verify application invariants after SQLite integrity. A healthy page tree alone
// cannot prove that an uploaded file matches its digest or a historical reference.
export function inspectSnapshot(file){
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    const integrity=db.prepare('PRAGMA integrity_check').all();
    check(blood().retention_integrity(integrity.length,integrity[0]?.integrity_check==='ok'),'SQLite integrity check failed.');
    const histories=db.prepare(`SELECT min(rev) lo,max(rev) hi,count(*) n,count(DISTINCT rev) uniq,
      count(DISTINCT coalesce(json_extract(data,'$.kind'),'house')) kinds,
      sum(typeof(rev)<>'integer') malformed FROM revisions GROUP BY owner,project`);
    for(const {lo,hi,n,uniq,malformed,kinds} of histories.iterate())
      check(kinds===1&&blood().retention_history(lo,hi,n,uniq,malformed),'Discontinuous revision history.');
    const result={revisions:0,files:0};
    for(const row of db.prepare('SELECT key,body,metadata FROM files').iterate()){
      const meta=JSON.parse(row.metadata);
      check(createHash('sha256').update(row.body).digest('hex')===meta.sha256&&meta.sha256===meta.customMetadata.digest,'Attachment digest mismatch.');
      const [owner,id]=row.key.split('/');
      check(text(owner,blood().retention_owner)&&owner+'/'+id===row.key,'Incorrect attachment owner.');
      validateAttachment({id,name:decodeURIComponent(meta.customMetadata.name),size:row.body.length,type:meta.httpMetadata.contentType,digest:meta.sha256});
      result.files++;
    }
    const lookup=db.prepare('SELECT length(body) size,metadata FROM files WHERE key=?');
    const house=db.prepare("SELECT 1 FROM revisions WHERE owner=? AND project=? AND rev=1 AND json_type(data,'$.kind') IS NULL");
    for(const {owner,data,project:id,title} of db.prepare('SELECT owner,data,project,title FROM revisions').iterate()){
      const project=validateStoredProject(JSON.parse(data));
      check(text(owner,blood().retention_owner)&&text(id,blood().service_id)&&title===project.name,'Invalid project identity or title.');
      const refs=(project.inputs??[]).map(i=>i.file);
      if(project.kind==='development'){
        for(const link of linkedHouses(project))check(house.get(owner,link),'Missing historical home link.');
      }else refs.push(...Object.values(project.records).map(r=>r.file),...fieldFiles(coord(project).field));
      for(const ref of refs.filter(Boolean)){
        const row=lookup.get(owner+'/'+ref.id);
        check(row,'Missing or incomplete historical attachment.');
        const meta=JSON.parse(row.metadata);
        check(blood().store_evidence(ref.size,row.size,meta.sha256===ref.digest,
          meta.customMetadata.name===encodeURIComponent(ref.name),meta.httpMetadata.contentType===ref.type),
          'Historical reference mismatch.');
      }
      result.revisions++;
    }
    return result;
  }finally{db.close()}
}

export async function protect(source,destination,keyFile){
  check(text(destination,blood().retention_vault),'Use a .bfvault destination.');
  check(statSync(source).isFile(),'Invalid database file.');
  const scratch=mkdtempSync(join(dirname(source),'.recovery-'));
  let key;
  try{
    key=loadKey(keyFile);
    const plain=await snapshot(source,join(scratch,'verified.sqlite'));
    const result=inspectSnapshot(plain);
    check(blood().retention_length(true,statSync(plain).size,false),'Snapshot exceeds one encryption invocation.');
    const parent=dirname(destination);
    mkdirSync(parent,{recursive:true,mode:0o700});
    const stage=mkdtempSync(join(parent,'.sealed-'));
    try{
      const output=join(stage,'backup');
      const iv=randomBytes(ivBytes);
      const header=Buffer.concat([magic,iv]);
      const cipher=createCipheriv(cipherName,key,iv,{authTagLength:tagBytes});
      cipher.setAAD(header);
      writeFileSync(output,header,{mode:0o600,flag:'wx'});
      await pipeline(createReadStream(plain),cipher,createWriteStream(output,{flags:'a'}));
      writeFileSync(output,cipher.getAuthTag(),{flag:'a'});
      sync(output);
      linkSync(output,destination);
      sync(parent);
      return result;
    }finally{rmSync(stage,{recursive:true,force:true})}
  }finally{key?.fill(0);rmSync(scratch,{recursive:true,force:true})}
}

export async function recover(input,newDir,keyFile){
  let key;
  const fd=openSync(input,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    key=loadKey(keyFile);
    const stat=fstatSync(fd);
    const size=stat.size;
    check(blood().retention_length(stat.isFile(),size,true),'Invalid backup length.');
    const header=Buffer.alloc(headerSize),tag=Buffer.alloc(tagBytes);
    readSync(fd,header,0,headerSize,0);
    check(header.subarray(0,magic.length).equals(magic),'Unsupported backup format.');
    readSync(fd,tag,0,tag.length,size-tag.length);
    const decipher=createDecipheriv(cipherName,key,header.subarray(magic.length),{authTagLength:tagBytes});
    decipher.setAAD(header);
    decipher.setAuthTag(tag);
    // A new private directory is mandatory. Never write through an operator-supplied
    // existing path, and do not expose a database name until authentication succeeds.
    mkdirSync(newDir,{mode:0o700});
    try{
      const part=join(newDir,'.unverified');
      await pipeline(createReadStream(input,{fd,autoClose:false,start:headerSize,end:size-tagBytes-1}),decipher,
        createWriteStream(part,{mode:0o600,flags:'wx'}));
      const result=inspectSnapshot(part);
      sync(part);
      linkSync(part,join(newDir,'studio.sqlite'));
      rmSync(part);
      sync(newDir);
      sync(dirname(newDir));
      return result;
    }catch(error){
      rmSync(newDir,{recursive:true,force:true});
      throw error;
    }
  }finally{key?.fill(0);closeSync(fd)}
}
