import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import fs,{mkdtempSync,rmSync,existsSync,symlinkSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {scanner} from './scanner.mjs';
import {scan} from '../server/scanner.mjs';
import {storage,storageOptions,env,getChatGPTUser} from '../server/bindings.mjs';
import {files,projects} from '../dist/routes.mjs';
import {starter,basis,projectDay} from '../domain/project.js';

const hash=data=>createHash('sha256').update(data).digest('hex');
const body=Buffer.from('%PDF-1.7\n% synthetic file for storage policy testing\n%%EOF');
const alice=JSON.stringify(['https://example.org','alice']);
const bob=JSON.stringify(['https://example.org','bob']);
const upload=()=>files.POST(new Request('https://example.org/api/files?name=test.pdf',{
  method:'POST',body,headers:{'Content-Type':'application/pdf','Content-Length':String(body.length),'X-Fieldwork':'1'}
}));
const read=id=>files.GET(new Request('https://example.org/api/files?id='+id));
const list=(query='')=>projects.GET(new Request('https://example.org/api/projects'+query));
const write=(id,data,base=0)=>projects.POST(new Request('https://example.org/api/projects',{
  method:'POST',body:JSON.stringify({id,data,base,reason:'test'}),headers:{'Content-Type':'application/json','X-Fieldwork':'1'}
}));
async function project(file){
  const data=starter();
  data.records.brief={note:'File',by:'Test',date:projectDay(),file,basis:await basis(data)};
  return data;
}
function temporary(t){
  const dir=mkdtempSync(join(tmpdir(),'bf-storage-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function open(t,options={},path=':memory:'){
  const store=storage(path,options);
  t.after(store.close);
  return store;
}

test('managed mode cannot silently drop the scanner, principal or owner limits',()=>{
  assert.deepEqual(storageOptions({}),{});
  assert.deepEqual(storageOptions({BLOODFLOOR_CLAM_SOCKET:'/run/clamd',BLOODFLOOR_TOTAL_BYTES:'11000',BLOODFLOOR_OWNER_BYTES:'5000'}),
    {clamSocket:'/run/clamd',ownerMaxBytes:5000,maxBytes:11000});
  for(const v of ['','invalid','1.5','1e3','-1','0','01','7 '])
    assert.throws(()=>storageOptions({BLOODFLOOR_OWNER_BYTES:v}),/Invalid/);
  for(const v of [0,-1,NaN,'5000',Number.MAX_SAFE_INTEGER+1])assert.throws(()=>storage(':memory:',{ownerMaxBytes:v}),/Invalid/);
  assert.throws(()=>storage(':memory:',{maxBytes:1}),/exceeds/);
  for(const clamSocket of [undefined,'',null,'relative.sock','/null\0path','/'+('é'.repeat(55))])
    assert.throws(()=>storage(':memory:',{managed:true,clamSocket}),/CLAM_SOCKET/);
});

test('issuer-bound tenants stay isolated during concurrent reads and writes, including legacy local projects',async t=>{
  const filename=join(temporary(t),'studio.sqlite');
  const local=open(t,{},filename);
  const managed=open(t,{managed:true,clamSocket:await scanner(t)},filename);
  assert.throws(()=>managed.run(()=>{}),/identity/);
  assert.throws(()=>managed.run(()=>{},' '),/identity/);
  const id=crypto.randomUUID();
  assert.equal((await local.run(()=>write(id,starter('Private legacy')))).status,201);
  const [one,two]=await Promise.all([alice,bob].map(name=>managed.run(async()=>{
    const before=getChatGPTUser().userId;
    const up=await upload();
    assert.equal(up.status,201);
    const file=await up.json();
    const draft=await project(file);
    assert.equal((await write(id,draft)).status,201);
    assert.equal(before,getChatGPTUser().userId);
    return file;
  },name)));
  assert.notEqual(one.id,two.id);
  for(const [name,mine,other] of [[alice,one,two],[bob,two,one]]){
    await managed.run(async()=>{
      assert.equal((await read(other.id)).status,404);
      assert.deepEqual(Buffer.from(await (await read(mine.id)).arrayBuffer()),body);
      const latest=await (await list('?id='+id)).json();
      assert.equal(latest.data.records.brief.file.id,mine.id);
      assert.equal((await (await list('?id='+id+'&history')).json()).length,1);
      assert.equal((await write(id,await project(other),1)).status,422);
      const foreign=hash('local-owner');
      assert.throws(()=>env.BUCKET.get(foreign+'/'+mine.id),/scope/);
      assert.throws(()=>env.DB.prepare('SELECT owner FROM revisions WHERE owner=?').bind(foreign),/scope/);
      assert.throws(()=>env.DB.prepare('SELECT 1').bind(hash(getChatGPTUser().userId)).run(),/scope/);
    },name);
  }
  for(const principal of ['local-owner',JSON.stringify(['https://example.net','alice'])]){
    assert.deepEqual(await (await managed.run(()=>list(),principal)).json(),[]);
  }
  assert.equal((await (await local.run(()=>list())).json())[0].title,'Private legacy');
  assert.equal(getChatGPTUser(),undefined);
  assert(managed.healthy());
  assert(await managed.scanReady());
  assert(await local.scanReady());
});

test('clean verdict binds to a frozen byte sequence and metadata, with no names submitted',async t=>{
  const actual=Buffer.from(body);
  const clamSocket=await scanner(t,(socket,data)=>{
    assert.deepEqual(data,body);
    socket.write('stream: ');
    setImmediate(()=>socket.end('OK\0'));
  });
  const session=open(t,{managed:true,clamSocket});
  await session.run(async()=>{
    const key=hash(getChatGPTUser().userId)+'/'+crypto.randomUUID();
    const meta={sha256:hash(actual)};
    const pending=env.BUCKET.put(key,actual,meta);
    actual.fill(0);
    meta.sha256=hash(actual);
    await pending;
    const result=env.BUCKET.get(key);
    assert.deepEqual(Buffer.from(result.body),body);
    assert.equal(result.sha256,hash(body));
  },alice);
});

test('only a complete clean scan is accepted, including under outages, ambiguity and timeout',async t=>{
  for(const [reply,status] of [['stream: ClassifiedSignature FOUND\0',422],['ERROR\0',503],
    ['stream: OK',503],['stream: OK\0extra\0',503],['x'.repeat(2500),503],['',503]]){
    const session=open(t,{managed:true,clamSocket:await scanner(t,s=>s.end(reply))});
    const result=await session.run(upload,alice);
    assert.equal(result.status,status);
    assert.doesNotMatch(await result.text(),/ClassifiedSignature|test.pdf|alice/);
    assert.equal(session.usage().usedBytes,0);
  }
  const missing=open(t,{managed:true,clamSocket:join(temporary(t),'absent')});
  assert.equal((await missing.run(upload,alice)).status,503);
  assert.equal(missing.usage().usedBytes,0);
  assert(!await missing.scanReady());
  await assert.rejects(scan(await scanner(t,()=>{}),body,30),{code:'DOCUMENT_SCAN_UNAVAILABLE'});
});

test('byte caps account for old rows, block competing writes atomically and do not block reads',async t=>{
  const filename=join(temporary(t),'studio.sqlite');
  const options={managed:true,clamSocket:await scanner(t),ownerMaxBytes:7000,maxBytes:9450};
  const store=open(t,options,filename);
  const peer=open(t,options,filename);
  const attempts=await Promise.all([store.run(upload,alice),peer.run(upload,alice)]);
  assert.deepEqual(attempts.map(i=>i.status).sort(),[201,507]);
  const ref=await attempts.find(i=>i.ok).json();
  const charge=store.usage().usedBytes;
  assert(charge>body.length);
  assert.equal((await store.run(()=>write(crypto.randomUUID(),starter()),alice)).status,507);
  assert.equal(store.usage().usedBytes,charge);
  assert.equal((await store.run(upload,bob)).status,201);
  assert.equal((await store.run(upload,'another')).status,507);
  assert.equal(peer.usage().usedBytes,charge*2);
  assert.equal((await peer.run(()=>read(ref.id),alice)).status,200);
  assert.deepEqual(await (await peer.run(()=>list(),alice)).json(),[]);
  assert(!peer.healthy());
  const reduced=open(t,{...options,maxBytes:charge,ownerMaxBytes:charge},filename);
  assert.equal(reduced.usage().usedBytes,charge*2);
  assert.equal((await reduced.run(upload,bob)).status,507);
});

const cleanupEntry=resolve('scripts/cleanup.mjs');
function cleanup(dir,args=[],cwd=dir,env={BLOODFLOOR_DATA:dir}){
  return spawnSync(process.execPath,[cleanupEntry,...args],{cwd,env,encoding:'utf8',timeout:10000});
}
function report(dir,args=[],cwd,env){
  const result=cleanup(dir,args,cwd,env);
  assert.equal(result.status,0,result.stderr);
  return JSON.parse(result.stdout);
}
function database(t,filename){
  const db=new DatabaseSync(filename);
  t.after(()=>db.close());
  return db;
}

test('maintenance protects every owner and every historical reference, and deletes only eligible abandoned uploads',async t=>{
  const root=temporary(t);
  const dir=join(root,'.data');
  mkdirSync(dir);
  const filename=join(dir,'studio.sqlite');
  const session=open(t,{},filename);
  const id=crypto.randomUUID();
  const file=await (await session.run(upload)).json();
  const draft=await project(file);
  assert.equal((await session.run(()=>write(id,draft))).status,201);
  assert.equal((await session.run(()=>write(id,starter(),1))).status,201);
  const old=await (await session.run(upload)).json();
  const fresh=await (await session.run(upload)).json();
  const legacy=await (await session.run(upload)).json();
  const db=database(t,filename);
  const key=ref=>hash('local-owner')+'/'+ref.id;
  db.prepare("UPDATE files SET metadata=json_remove(metadata,'$.uploadedAt') WHERE key=?").run(key(legacy));
  db.prepare("UPDATE files SET metadata=json_set(metadata,'$.uploadedAt',CAST(? AS INTEGER)) WHERE key IN (?,?)")
    .run(Date.now()-31*86400000,key(file),key(old));
  const foreign=hash('other')+'/'+file.id;
  db.prepare('INSERT INTO files SELECT ?,body,metadata FROM files WHERE key=?').run(foreign,key(file));
  const expected={apply:false,minimumAgeDays:30,candidates:2,candidateBytes:2*body.length,removed:0};
  const before=session.usage().usedBytes;
  assert.deepEqual(report(dir,[],root,{}),expected);
  assert.equal(session.usage().usedBytes,before);
  assert.deepEqual(report(dir,['--apply']),{...expected,apply:true,removed:2});
  assert.equal(db.prepare('SELECT key FROM files WHERE key=?').get(foreign),undefined);
  assert.equal((await session.run(()=>read(old.id))).status,404);
  for(const ref of [file,fresh,legacy])assert.equal((await session.run(()=>read(ref.id))).status,200);
  assert(session.usage().usedBytes<before);
  assert.deepEqual(report(dir,['--apply']),{...expected,apply:true,candidates:0,candidateBytes:0});
});

test('cleanup fails safely on invalid flags, missing data, links, unreadable history and database rollback',async t=>{
  const dir=temporary(t);
  const filename=join(dir,'studio.sqlite');
  assert.equal(cleanup(dir,['bad']).status,2);
  assert.equal(cleanup(dir,['--apply','--apply']).status,2);
  assert.equal(cleanup(dir).status,1);
  assert(!existsSync(filename));
  const source=join(dir,'source.sqlite');
  const session=open(t,{},source);
  symlinkSync(source,filename);
  assert.equal(cleanup(dir,['--apply']).status,1);
  rmSync(filename);
  const real=open(t,{},filename);
  const db=database(t,filename);
  const ref=await (await real.run(upload)).json();
  db.exec(`UPDATE files SET metadata=json_set(metadata,'$.uploadedAt',1);
    INSERT INTO revisions VALUES ('untrusted','example',1,'now','project','reason','bad-history');`);
  const err=cleanup(dir,['--apply']);
  assert.equal(err.status,1);
  assert.doesNotMatch(err.stderr,/bad-history|studio.sqlite|test.pdf/);
  assert.equal((await real.run(()=>read(ref.id))).status,200);
  db.exec("CREATE TRIGGER blocked BEFORE INSERT ON files BEGIN SELECT RAISE(ROLLBACK, 'test rollback'); END;");
  assert.equal((await real.run(upload)).status,503);
  assert.equal(session.usage().usedBytes,0);
});

test('an intervening cleanup cannot leave a saved revision pointing to a missing document',async t=>{
  const dir=temporary(t);
  const filename=join(dir,'studio.sqlite');
  const session=open(t,{},filename);
  const db=database(t,filename);
  const ref=await (await session.run(upload)).json();
  const draft=await project(ref);
  db.exec("UPDATE files SET metadata=json_set(metadata,'$.uploadedAt',1)");
  await session.run(async()=>{
    const head=env.BUCKET.head;
    t.mock.method(env.BUCKET,'head',key=>{
      const metadata=head(key);
      assert.equal(report(dir,['--apply']).removed,1);
      return metadata;
    });
    const result=await write(crypto.randomUUID(),draft);
    assert.equal(result.status,503);
    assert.deepEqual(await (await list()).json(),[]);
  });
});

test('a low disk reserve makes storage unhealthy and rejects writes while preserving existing files',async t=>{
  const session=open(t,{},join(temporary(t),'studio.sqlite'));
  const first=await (await session.run(upload)).json();
  const usage=session.usage();
  t.mock.method(fs,'statfsSync',()=>({bavail:1,bsize:4096}));
  assert(!session.healthy());
  const result=await session.run(upload);
  assert.equal(result.status,507);
  assert.equal((await session.run(()=>read(first.id))).status,200);
  assert.deepEqual(session.usage(),usage);
});
