import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {request} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {storage,env,getChatGPTUser} from '../server/bindings.mjs';
import {studio} from '../server/http.mjs';
import {farmHouses} from '../domain/farmConcepts.js';
import {starter,basis,projectDay} from '../domain/project.js';

const password=crypto.randomUUID();
const authorization='Basic '+Buffer.from('studio:'+password).toString('base64');
const api='/api/projects';
const json=body=>({method:'POST',headers:{'content-type':'application/json','x-fieldwork':'1'},body:JSON.stringify(body)});
async function launch(t,filename=':memory:'){
  const server=studio({filename,password});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const close=()=>new Promise(resolve=>server.close(resolve));
  t.after(()=>server.listening&&close());
  return {origin,close,get:(path,init={})=>fetch(origin+path,{...init,headers:{authorization,...init.headers}})};
}

test('password and principal are mandatory and a bad file digest never reaches storage',()=>{
  for(const bad of [undefined,'','abc',password+' ',password.repeat(4)])assert.throws(()=>studio({password:bad}),/PASSWORD/);
  assert.equal(getChatGPTUser(),undefined);
  const session=storage(':memory:');
  try{
    session.run(()=>assert.throws(()=>env.BUCKET.put('bad',new Uint8Array([7]),{sha256:'wrong'}),/Invalid digest/));
  }finally{session.close()}
});
test('the local HTTP boundary protects the studio, API, assets and MCP',async t=>{
  const {origin,get}=await launch(t);
  for(const path of ['/','/studio.js',api,'/mcp','/api/files']){
    const r=await fetch(origin+path);
    assert.equal(r.status,401);
    assert.match(r.headers.get('www-authenticate'),/Basic/);
  }
  assert.equal((await get('/',{headers:{authorization:'Basic abc'}})).status,401);
  assert.equal((await get('/',{headers:{origin:'https://outside.example'}})).status,403);
  assert.equal((await get('/',{headers:{origin}})).status,200);
  const raw=(headers,path='/')=>new Promise((resolve,reject)=>{
    request(origin,{headers:{authorization,...headers},path},res=>{res.resume();resolve(res.statusCode)}).on('error',reject).end();
  });
  assert.equal(await raw({host:'outside.example'}),400);
  assert.equal(await raw({'sec-fetch-site':'cross-site'}),403);
  assert.equal(await raw({},'//outside.example'),400);
  assert.equal(await raw({},'/a\\b'),400);
  for(const path of ['/database','/.data/studio.sqlite','/dist/routes.mjs','/api/db','/package.json','/server/start.mjs'])
    assert.equal((await get(path)).status,404);
  for(const path of ['/','/api/projects','/mcp'])assert.equal((await get(path,{method:'PUT'})).status,405);
  assert.equal((await get('/mcp')).status,405);
  assert.equal((await get(api,{...json({}),headers:{'content-type':'application/json'}})).status,403);
  for(const path of ['/','/studio.js','/studio.css','/favicon.svg','/house.svg','/fieldwork.wasm','/dm-sans.woff2','/fieldwork-kit.zip','/modern-farmhouse.pdf','/modern-farmhouse-study.pdf','/modern-farmhouse.html','/modern-farmhouse-gallery.html']){
    const res=await get(path);
    assert.equal(res.status,200);
    const csp=res.headers.get('content-security-policy');
    assert.match(csp,path.endsWith('.pdf')?/frame-ancestors 'self'/:/frame-ancestors 'none'/);
    if(path.endsWith('html'))assert.match(csp,/script-src 'sha256-/);
    assert.equal(res.headers.get('x-content-type-options'),'nosniff');
    assert.match(res.headers.get('cache-control'),/no-store/);
    const bytes=await res.arrayBuffer();
    assert.equal(bytes.byteLength,+res.headers.get('content-length'));
    assert(bytes.byteLength>50);
    assert.equal((await (await get(path,{method:'HEAD'})).text()),'');
  }
  const mcp=await get('/mcp',json({id:1,jsonrpc:'2.0',method:'tools/list'}));
  assert((await mcp.json()).result.tools.every(x=>x.annotations.readOnlyHint));
});
test('the authenticated asset list serves only known farm watercolors',async t=>{
  const {origin,get}=await launch(t);
  assert.equal((await fetch(origin+farmHouses[0].image)).status,401);
  assert.equal((await get('/other-house.webp')).status,404);
  for(const {image} of farmHouses){
    const res=await get(image);
    assert.equal(res.status,200);
    assert.equal(res.headers.get('content-type'),'image/webp');
    assert.equal(res.headers.get('x-content-type-options'),'nosniff');
    const data=Buffer.from(await res.arrayBuffer());
    assert.equal(data.toString('ascii',0,4),'RIFF');
    assert.equal(data.toString('ascii',8,12),'WEBP');
  }
});
test('saved revision, verified attachment, write race and SQLite restore work together',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'bloodfloor-test-'));
  const file=join(dir,'store.sqlite');
  const id=crypto.randomUUID();
  const {get,close}=await launch(t,file);
  try{
    const body=Buffer.from('%PDF-1.7\n% test only\n%%EOF');
    const up=await get('/api/files?name=plan.pdf',{method:'POST',body,headers:{'content-type':'application/pdf','x-fieldwork':'1'}});
    assert.equal(up.status,201);
    const attachment=await up.json();
    const data=starter();
    data.records.brief={note:'Source',by:'Owner',date:projectDay(),basis:await basis(data),file:attachment};
    const write=json({id,base:0,data,reason:'First record'});
    const pair=await Promise.all([get(api,write),get(api,write)]);
    assert.deepEqual(pair.map(r=>r.status).sort(),[201,409]);
    assert.equal((await (await get(api)).json())[0].rev,1);
    assert.equal((await get(api,json({id,base:1,data,reason:'Second record'}))).status,201);
    await close();
    const reopened=await launch(t,file);
    const path='/api/files?id='+attachment.id;
    assert.deepEqual(Buffer.from(await (await reopened.get(path)).arrayBuffer()),body);
    assert.deepEqual((await (await reopened.get(api+'?id='+id+'&rev=1')).json()).data,data);
    assert.equal((await (await reopened.get(api+'?id='+id+'&history')).json()).length,2);
    const db=new DatabaseSync(file);
    db.prepare('UPDATE files SET body=?').run(Buffer.alloc(body.length));
    db.close();
    assert.equal((await reopened.get(path)).status,503);
    assert.equal((await reopened.get('/api/files?id='+crypto.randomUUID())).status,404);
    await reopened.close();
  }finally{rmSync(dir,{recursive:true,force:true})}
});
test('unexpected transport failures send no internal details to the caller',async t=>{
  const {origin}=await launch(t);
  const old=globalThis.Request;
  try{
    globalThis.Request=class {constructor(){throw Error('Do not send this detail')}};
    const result=await new Promise((resolve,reject)=>{
      request(origin+api,{headers:{authorization}},res=>{
        let body='';
        res.on('data',c=>body+=c);
        res.on('end',()=>resolve([res.statusCode,body]));
      }).on('error',reject).end();
    });
    assert.deepEqual(result,[500,'']);
  }finally{globalThis.Request=old}
});
