import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {mkdtempSync,chmodSync,rmSync,readdirSync,readFileSync,writeFileSync,existsSync,statSync,symlinkSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {starter,basis,projectDay} from '../domain/project.js';
import {inspectSnapshot,protect,recover} from '../server/recovery.mjs';

async function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'bf-dr-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const src=join(dir,'studio.sqlite'),out=join(dir,'vault','copy.bfvault'),restore=join(dir,'new'),key=join(dir,'secret.key');
  writeFileSync(key,randomBytes(32),{mode:0o600});
  const db=new DatabaseSync(src);
  t.after(()=>db.close());
  db.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;');
  db.exec(readFileSync('drizzle/0000_even_newton_destine.sql','utf8'));
  db.exec('CREATE TABLE files (key TEXT PRIMARY KEY,body BLOB NOT NULL,metadata TEXT NOT NULL)');
  const body=Buffer.from('%PDF-1.7\nPrivate original, for test use only.');
  const id=randomUUID(),hash=createHash('sha256').update(body).digest('hex');
  const ref={id,digest:hash,name:'Sheet 1.pdf',type:'application/pdf',size:body.length};
  const meta={sha256:hash,customMetadata:{name:encodeURIComponent(ref.name),digest:hash},httpMetadata:{contentType:ref.type}};
  const d=starter('Private first home');
  d.records.brief={note:'Source',by:'Owner',date:projectDay(),basis:await basis(d),file:ref};
  const insert=db.prepare('INSERT INTO revisions VALUES(?,?,?,?,?,?,?)');
  for(const owner of ['1'.repeat(64),'2'.repeat(64)]){
    const project=randomUUID();
    db.prepare('INSERT INTO files VALUES(?,?,?)').run(owner+'/'+id,body,JSON.stringify(meta));
    insert.run(owner,project,1,'2026-01-02',d.name,'Initial',JSON.stringify(d));
    insert.run(owner,project,2,'2026-01-03',d.name,'Second',JSON.stringify({...d,records:{}}));
  }
  return {dir,src,out,restore,key,db,ref,meta};
}
const counts={revisions:4,files:2};
test('BF-DR online encrypted snapshots round-trip every owner, WAL entry and historical attachment',async t=>{
  const {dir,src,out,restore,key,db}=await fixture(t);
  assert.deepEqual(await protect(src,out,key),counts);
  await assert.rejects(protect(src,out,key),{code:'EEXIST'});
  const bytes=readFileSync(out);
  assert(!bytes.includes('Private'));
  assert(!bytes.includes('SQLite format'));
  assert.equal(statSync(out).mode&0o077,0);
  const another=out+'2.bfvault';
  await protect(src,another,key);
  assert(!readFileSync(another).equals(bytes));
  db.exec('DELETE FROM revisions');
  assert.deepEqual(await recover(out,restore,key),counts);
  assert.deepEqual(readdirSync(restore),['studio.sqlite']);
  assert.equal(statSync(restore).mode&0o077,0);
  assert.deepEqual(inspectSnapshot(join(restore,'studio.sqlite')),counts);
  await assert.rejects(recover(out,restore,key),{code:'EEXIST'});
  assert(!readdirSync(dir).some(x=>x.startsWith('.recovery-')));
});
test('BF-DR rejects invalid keys, tampered, truncated and mislabeled snapshots without publishing',async t=>{
  const {src,out,restore,key}=await fixture(t);
  await assert.rejects(protect(src,'not-a-vault',key),/bfvault/);
  await assert.rejects(protect(src,out),/KEY_FILE/);
  chmodSync(key,0o644);
  await assert.rejects(protect(src,out,key),/private/);
  chmodSync(key,0o600);
  symlinkSync(key,key+'.link');
  await assert.rejects(protect(src,out,key+'.link'),{code:'ELOOP'});
  await protect(src,out,key);
  const bytes=readFileSync(out);
  for(const offset of [0,9,60,bytes.length-1]){
    const changed=Buffer.from(bytes);
    changed[offset]^=1;
    writeFileSync(out,changed);
    await assert.rejects(recover(out,restore,key));
    assert(!existsSync(restore));
  }
  writeFileSync(out,bytes.subarray(0,6));
  await assert.rejects(recover(out,restore,key),/length/);
  await assert.rejects(recover(out,restore),/KEY_FILE/);
  writeFileSync(out,bytes);
  writeFileSync(key,randomBytes(32));
  await assert.rejects(recover(out,restore,key));
  assert(!existsSync(restore));
});
test('BF-DR blocks logical corruption even with a healthy SQLite page tree',async t=>{
  const {src,out,db,key}=await fixture(t);
  db.exec("DELETE FROM revisions WHERE rev=1");
  await assert.rejects(protect(src,out,key),/history/);
  assert(!existsSync(out));
});
test('BF-DR verifies attachment metadata, bytes and ownership across past revisions',async t=>{
  const {db,src}=await fixture(t);
  for(const [sql,error] of [
    ["UPDATE revisions SET title='Other'",/identity/],
    ["UPDATE revisions SET owner='other' WHERE owner LIKE '1%'",/identity/],
    ["UPDATE revisions SET project='invalid'",/identity/],
    ["UPDATE files SET key='bad'||key",/owner/],
    ["UPDATE files SET body=X'00'",/digest/],
    ["DELETE FROM files WHERE key LIKE '1%'",/historical/],
    ["UPDATE files SET metadata=json_set(metadata,'$.customMetadata.name','changed')",/reference/],
    ["UPDATE files SET metadata=json_set(metadata,'$.customMetadata.digest','changed')",/digest/],
    ["UPDATE files SET metadata=json_set(metadata,'$.httpMetadata.contentType','image/png')",/reference/]
  ]){
    const fresh=await fixture(t);
    fresh.db.exec(sql);
    assert.throws(()=>inspectSnapshot(fresh.src),error);
  }
  assert.deepEqual(inspectSnapshot(src),counts);
  db.exec('DELETE FROM files');
  assert.throws(()=>inspectSnapshot(src),/historical/);
});
test('BF-DR managed CLI refuses plaintext fallback and verifies the restored database',async t=>{
  const {dir,out,restore,key}=await fixture(t);
  const env={BLOODFLOOR_MODE:'managed',BLOODFLOOR_DATA:dir};
  const run=(...args)=>spawnSync(process.execPath,[resolve('scripts/backup.mjs'),...args],{cwd:dir,env,encoding:'utf8',timeout:10000});
  assert.equal(run('plaintext.sqlite').status,1);
  assert.equal(run(out).status,1);
  assert.equal(run('--restore',out).status,2);
  env.BLOODFLOOR_BACKUP_KEY_FILE=key;
  const result=run(out);
  assert.equal(result.status,0,result.stderr);
  assert.equal(run('--restore',out,restore).status,0);
  assert.deepEqual(inspectSnapshot(join(restore,'studio.sqlite')),counts);
});
