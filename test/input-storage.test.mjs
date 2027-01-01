import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {randomBytes,randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {invoke,setUser} from '../tests-runtime.mjs';
import {starter,projectDay,digest} from '../domain/project.js';
import {developmentProject} from '../domain/developmentProject.js';
import {inspectSnapshot,protect,recover} from '../server/recovery.mjs';

const host='http://127.0.0.1:4173/api/';
const projects=host+'projects',files=host+'files';
const bytes=Buffer.from('%PDF-1.7\n% Synthetic source fixture\n%%EOF');
async function original(){
  const receipt=await invoke(files+'?name=Survey%20C101.pdf',{method:'POST',body:bytes,
    headers:{'Content-Type':'application/pdf','Content-Length':String(bytes.length),'X-Fieldwork':'1'}});
  assert.equal(receipt.status,201);
  const file=await receipt.json();
  assert.equal(file.digest,await digest(bytes));
  return file;
}
function record(target,file){
  return {kind:'boundary',target,document:'Private survey source',edition:'A',sheet:'C101',page:1,
    reviewer:'Test survey reader',checked:projectDay(),method:'text',digest:file.digest,file,stamp:'a'.repeat(64),
    values:{grid:'Test grid · ft',datum:'BM1 · test datum',east:'1000',north:'5000',points:'1000 5000\n1200 5000\n1200 4800\n1000 4800'}};
}
function development(project=null){
  return developmentProject({name:'Test development',features:[
    {id:'L1',kind:'lot',name:'Lot 1',notes:'',project,padZ:null,points:[[0,0],[200,0],[200,200],[0,200]]}
  ]});
}
async function write(id,base,data,status,reason){
  const res=await invoke(projects,{method:'POST',headers:{'Content-Type':'application/json','X-Fieldwork':'1'},
    body:JSON.stringify({id,base,data,reason:'Record the survey edition'})});
  const response=await res.json();
  assert.equal(res.status,status,response.error);
  if(reason)assert.match(response.error,reason);
}
const read=(id,rev)=>invoke(projects+'?id='+id+'&rev='+rev);

for(const [scope,target,make] of [['house','parcel',starter],['development','L1',development]]){
  test(scope+' source references require the owner’s original and preserve the full review history',async()=>{
    const owner=randomUUID(),id=randomUUID();
    setUser(owner);
    const file=await original(),item=record(target,file);
    const data=make(),first={...data,inputs:[item]};
    const changed='0'.repeat(64);
    await write(id,0,{...data,inputs:[{...item,digest:changed}]},422,/Invalid project/);
    await write(id,0,{...data,inputs:[{...item,digest:changed,file:{...file,digest:changed}}]},422,/source document/);
    await write(id,0,{...data,inputs:[{...item,file:{...file,name:'different.pdf'}}]},422,/source document/);
    await write(id,0,first,201);
    assert.deepEqual((await (await read(id,1)).json()).data,first);
    const list=await (await invoke(projects)).text();
    assert.ok(!list.includes(item.reviewer)&&!list.includes(file.id)&&!list.includes(item.document));

    setUser(randomUUID());
    assert.equal((await read(id,1)).status,404);
    assert.equal((await invoke(files+'?id='+file.id)).status,404);
    await write(randomUUID(),0,first,422,/source document/);
    const foreign=await original();
    // Identical bytes give the same digest but do not grant file access.
    assert.equal(foreign.digest,file.digest);
    setUser(owner);
    await write(id,1,{...data,inputs:[item,record(target,foreign)]},422,/source document/);

    const correction={...item,edition:'B',file:null,method:'manual',digest:null,stamp:'b'.repeat(64)};
    await write(id,1,data,422,/Preserve/);
    await write(id,1,{...data,inputs:[correction]},422,/Preserve/);
    const reordered=Object.fromEntries(Object.entries(item).reverse());
    const next={...data,inputs:[reordered,correction]};
    await write(id,1,next,201);
    await write(id,2,{...data,inputs:[correction,reordered]},422,/Preserve/);
    await write(id,2,first,422,/Preserve/);
    assert.deepEqual((await (await read(id,1)).json()).data,first);
    assert.deepEqual((await (await read(id,2)).json()).data,next);
    assert.deepEqual(Buffer.from(await (await invoke(files+'?id='+file.id)).arrayBuffer()),bytes);
  });
}

test('a protected snapshot restores original evidence for both project types and rejects absent or mismatched references',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'bf-input-'));
  const source=join(dir,'studio.sqlite'),db=new DatabaseSync(source);
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})});
  db.exec(readFileSync('drizzle/0000_even_newton_destine.sql','utf8'));
  db.exec('CREATE TABLE files (key TEXT PRIMARY KEY,body BLOB NOT NULL,metadata TEXT NOT NULL)');
  const user=randomUUID(),owner=await digest(new TextEncoder().encode(user));
  setUser(user);
  const house=randomUUID(),site=randomUUID();
  const records=[];
  for(const [id,project,target] of [[house,starter(),'parcel'],[site,development(house),'L1']]){
    const file=await original();
    const metadata={sha256:file.digest,customMetadata:{name:encodeURIComponent(file.name),digest:file.digest},httpMetadata:{contentType:file.type}};
    const data={...project,inputs:[record(target,file)]};
    db.prepare('INSERT INTO files VALUES(?,?,?)').run(owner+'/'+file.id,bytes,JSON.stringify(metadata));
    db.prepare('INSERT INTO revisions VALUES(?,?,?,?,?,?,?)').run(owner,id,1,projectDay(),data.name,'Initial',JSON.stringify(data));
    records.push({id,data,file,metadata});
  }
  const key=join(dir,'key'),vault=join(dir,'inputs.bfvault'),out=join(dir,'restore');
  writeFileSync(key,randomBytes(32),{mode:0o600});
  const counts={files:2,revisions:2};
  assert.deepEqual(await protect(source,vault,key),counts);
  assert.deepEqual(await recover(vault,out,key),counts);
  const restored=new DatabaseSync(join(out,'studio.sqlite'),{readOnly:true});
  try{
    for(const {id,data,file,metadata} of records){
      const lookup=restored.prepare('SELECT data FROM revisions WHERE owner=? AND project=?').get(owner,id);
      assert.deepEqual(JSON.parse(lookup.data),data);
      assert.deepEqual(Buffer.from(restored.prepare('SELECT body FROM files WHERE key=?').get(owner+'/'+file.id).body),bytes);
      db.prepare("UPDATE files SET metadata=json_set(metadata,'$.customMetadata.name','other.pdf') WHERE key=?").run(owner+'/'+file.id);
      assert.throws(()=>inspectSnapshot(source),/reference mismatch/);
      db.prepare('DELETE FROM files WHERE key=?').run(owner+'/'+file.id);
      assert.throws(()=>inspectSnapshot(source),/historical attachment/);
      db.prepare('INSERT INTO files VALUES(?,?,?)').run(owner+'/'+file.id,bytes,JSON.stringify(metadata));
    }
  }finally{restored.close()}
});
