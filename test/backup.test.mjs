import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,symlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {storage} from '../server/bindings.mjs';
import {snapshot} from '../server/backup.mjs';

function setup(t,dir='live'){
  const base=mkdtempSync(join(tmpdir(),'bloodfloor-backup-'));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const folder=join(base,dir),source=join(folder,'studio.sqlite');
  mkdirSync(folder);
  return {base,source,folder,to:join(base,'copies','new.sqlite')};
}

test('online copy restores committed revisions and file bytes independently of the open WAL',async t=>{
  const {source,base,to}=setup(t);
  const db=new DatabaseSync(source);
  try{
    db.exec(`PRAGMA journal_mode=WAL;PRAGMA wal_autocheckpoint=0;
      CREATE TABLE revisions (id INTEGER PRIMARY KEY, name TEXT);
      CREATE TABLE files (key TEXT PRIMARY KEY, body BLOB);
      INSERT INTO revisions VALUES (1,'Draft');
      INSERT INTO files VALUES ('sheet',X'0001FEFF');
      BEGIN;INSERT INTO revisions VALUES (2,'Uncommitted');`);
    assert.ok(statSync(source+'-wal').size>0);
    assert.equal(await snapshot(source,to),to);
    db.exec("COMMIT; DELETE FROM files");
    assert.equal(db.prepare('SELECT count(*) AS n FROM revisions').get().n,2);
  }finally{db.close()}
  assert.deepEqual(readdirSync(join(base,'copies')),['new.sqlite']);
  assert.equal(statSync(join(base,'copies')).mode&0o777,0o700);
  assert.equal(statSync(to).mode&0o777,0o600);
  const restored=join(base,'restored.sqlite');
  copyFileSync(to,restored);
  const db2=new DatabaseSync(restored);
  try{
    assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.equal(db2.prepare('PRAGMA journal_mode').get().journal_mode,'delete');
    assert.deepEqual(db2.prepare('SELECT name FROM revisions').all().map(r=>r.name),['Draft']);
    assert.equal(db2.prepare('SELECT hex(body) AS contents FROM files').get().contents,'0001FEFF');
    db2.exec("INSERT INTO revisions VALUES(2,'Resumed')");
  }finally{db2.close()}
});

test('missing, empty, malformed and inconsistent sources never publish a partial file',async t=>{
  const {source,folder,to,base}=setup(t);
  await assert.rejects(snapshot(source,to),{code:'ENOENT'});
  assert.ok(!existsSync(source));
  await assert.rejects(snapshot(folder,to),/nonempty/);
  writeFileSync(source,'');
  await assert.rejects(snapshot(source,to),/nonempty/);
  writeFileSync(source,'Not a database');
  await assert.rejects(snapshot(source,to));
  rmSync(source);
  const db=new DatabaseSync(source);
  try{
    db.exec('CREATE TABLE grades(z INTEGER CHECK(z>0)); PRAGMA ignore_check_constraints=ON; INSERT INTO grades VALUES(-1)');
    await assert.rejects(snapshot(source,to),/integrity check/);
    db.exec('INSERT INTO grades VALUES(-2)');
    await assert.rejects(snapshot(source,to),/integrity check/);
  }finally{db.close()}
  assert.deepEqual(readdirSync(join(base,'copies')),[]);
});

test('atomic no-replace protects the source, existing files, symlinks and concurrent snapshots',async t=>{
  const {source,to,base}=setup(t);
  const db=new DatabaseSync(source);
  db.exec('CREATE TABLE projects(id INTEGER PRIMARY KEY)');
  db.close();
  const original=readFileSync(source);
  await assert.rejects(snapshot(source,source),{code:'EEXIST'});
  await assert.rejects(snapshot(source,source+'-wal'),/sidecar/);
  const link=join(base,'existing-link');
  symlinkSync(source,link);
  await assert.rejects(snapshot(source,link),{code:'EEXIST'});
  const orphan=join(base,'orphan.sqlite');
  writeFileSync(orphan+'-journal','existing');
  await assert.rejects(snapshot(source,orphan),/sidecar/);
  assert.equal(readFileSync(orphan+'-journal','utf8'),'existing');
  const attempts=await Promise.allSettled([snapshot(source,to),snapshot(source,to)]);
  assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(attempts.find(r=>r.status==='rejected').reason.code,'EEXIST');
  assert.deepEqual(readFileSync(source),original);
  assert.deepEqual(readdirSync(join(base,'copies')),['new.sqlite']);
});

test('backup executable honors the configured and default data directories and reports failures',t=>{
  const entry=fileURLToPath(new URL('../scripts/backup.mjs',import.meta.url));
  for(const dir of ['.data','custom']){
    const {base,source,folder,to}=setup(t,dir);
    const env=dir==='.data'?{}:{BLOODFLOOR_DATA:folder};
    const run=(...args)=>spawnSync(process.execPath,[entry,...args],{cwd:base,env,encoding:'utf8',timeout:10000});
    assert.equal(run().status,2);
    storage(source).close();
    const vault=join(base,'new.bfvault');
    assert.equal(run(to).status,1);
    assert.equal(run(vault).status,1);
    assert(!existsSync(to)&&!existsSync(vault));
    env.BLOODFLOOR_BACKUP_KEY_FILE=join(base,'local.key');
    writeFileSync(env.BLOODFLOOR_BACKUP_KEY_FILE,randomBytes(32),{mode:0o600});
    assert.equal(run(to).status,1);
    const result=run(vault);
    assert.equal(result.status,0,result.stderr);
    assert.match(result.stdout,/Verified encrypted snapshot/);
    const retry=run(vault);
    assert.equal(retry.status,1);
    assert.match(retry.stderr,/already exists/);
  }
});
