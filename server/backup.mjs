import {blood,text} from '../domain/blood.js';
import {backup,DatabaseSync} from 'node:sqlite';
import {chmodSync,existsSync,linkSync,mkdirSync,mkdtempSync,rmSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';

// SQLite's online backup reads the live database including committed WAL pages.
// Only link the finished file into place after validating it, never overwrite.
export async function snapshot(from,to){
  const source=resolve(from),target=resolve(to),parent=dirname(target);
  const info=statSync(source);
  const status=text(target,(p,n)=>blood().retention_snapshot(info.isFile(),info.size,p,n));
  if(status===1)throw Error('Expected a nonempty SQLite source file.');
  const sidecars=['-wal','-shm','-journal'];
  if(status)throw Error('Do not use a SQLite sidecar as the destination.');
  mkdirSync(parent,{recursive:true,mode:0o700});
  const stage=mkdtempSync(join(parent,'.bloodfloor-'));
  const copy=join(stage,'snapshot.sqlite');
  try{
    const db=new DatabaseSync(source,{readOnly:true,timeout:5000});
    try{
      await backup(db,copy);
    }finally{db.close()}
    chmodSync(copy,0o600);
    const check=new DatabaseSync(copy);
    try{
      // Leave a single portable file that does not need supporting WAL files.
      check.exec('PRAGMA trusted_schema=OFF; PRAGMA journal_mode=DELETE;');
      const rows=check.prepare('PRAGMA integrity_check').all();
      if(!blood().retention_integrity(rows.length,rows[0]?.integrity_check==='ok'))throw Error('SQLite integrity check failed.');
    }finally{check.close()}
    if(sidecars.some(ext=>existsSync(target+ext)))throw Error('Destination already has SQLite sidecar files.');
    linkSync(copy,target);
    return target;
  }finally{rmSync(stage,{recursive:true,force:true})}
}
