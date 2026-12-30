// Explicit local integration suite. Never writes to deployed data.
import assert from 'node:assert/strict';
import {starter,basis} from './domain/project.js';
import test from 'node:test';
import {invoke as fetch,setUser,env} from "./tests-runtime.mjs";
import {withCoord,currentModel} from './domain/contract.js';
import {appendField,fieldDay} from './domain/field.js';

process.env.NODE_ENV='production';
const bytes=Buffer.from('RIFF0000WEBPfixture');
const pdf=Buffer.from('%PDF-1.7\n%Sample for transmission checks only\n%%EOF');
const host='http://127.0.0.1:4173';
const id=crypto.randomUUID();
async function union(path,options={},status=200){
 const r=await fetch(host+path,options);
 const data=await r.text();
 assert.equal(r.status,status,path+' returned '+r.status+' '+data.slice(0,200));
 return JSON.parse(data);
}
const post=data=>({method:'POST',headers:{'Content-Type':'application/json','x-fieldwork':'1'},body:JSON.stringify(data)});
const d=starter('QA '+id.slice(0,6));
const push=(base,data=d)=>post({id,base,reason:'Synthetic local API test',data});
const endpoint='/api/projects';
const rpc=(method,params)=>union('/mcp',post({jsonrpc:'2.0',method,id:1,params})).then(r=>r.result);
const call=(name,args)=>rpc('tools/call',{name,arguments:args});
await test('Account-bound attachments, revision conflicts, immutable registers and read-only tools',async()=>{
  await union(endpoint,{},401);
  setUser('reviewer');
  let opts=push(0);delete opts.headers['x-fieldwork'];
  await union(endpoint,opts,403);
  await union(endpoint,push(5),409);
  await union(endpoint,push(0,{...d,approved:true}),422);
  assert.equal((await union(endpoint,push(0),201)).rev,1);

  const upload=await union('/api/files?name=test.webp',{method:'POST',headers:{'Content-Type':'image/webp','x-fieldwork':'1','Content-Length':String(bytes.byteLength)},body:bytes},201);
  assert.deepEqual(Buffer.from(await (await fetch(host+'/api/files?id='+upload.id)).arrayBuffer()),bytes);
  await union('/api/files?name=test.pdf',{method:'POST',headers:{'Content-Type':'application/pdf','Content-Length':String(bytes.byteLength),'x-fieldwork':'1'},body:bytes},422);
  d.records.brief={note:'Example',by:'Test',date:fieldDay(),basis:await basis(d),file:upload};
  const duel=await Promise.all([1,2].map(()=>fetch(host+endpoint,push(1)).then(r=>r.status)));
  assert.deepEqual(duel.sort(),[201,409]);
  assert.deepEqual((await union(endpoint+'?id='+id)).data,d);
  assert.equal((await union(endpoint+'?id='+id+'&history')).length,2);
  assert.deepEqual((await union(endpoint+'?id='+id+'&rev=1')).data.records,{});
  const {tools}=await rpc('tools/list');
  assert.equal(tools.length,6);
  assert(tools.every(t=>t.annotations.readOnlyHint));
  const properties=tools.find(t=>t.name==='design_propose').inputSchema.properties.changes.properties;
  assert.equal(properties.risers.type,'integer');
  assert.equal(properties.tread.type,'number');
  assert(!Object.hasOwn(properties,'front'));
  assert.ok(JSON.parse((await call('project_list',{})).content[0].text).some(v=>v.project===id));
  const proposal=await call('design_propose',{project:id,changes:{risers:16}});
  assert.equal(JSON.parse(proposal.content[0].text).verification.checks[0].state,'pass');
  assert.equal((await call('design_propose',{project:id,changes:{approved:true}})).isError,true);
  const read=await call('project_review',{project:id});
  assert.equal(JSON.parse(read.content[0].text).verification.checks[0].state,'fail');
  assert(!read.content[0].text.includes('test.webp'));
  setUser('other');
  await union(endpoint+'?id='+id,{},404);
  await union('/api/files?id='+upload.id,{},404);
  assert.equal((await call('project_review',{project:id})).isError,true);
  await union(endpoint,push(0),422);
  setUser('reviewer');

  const set=await union('/api/files?name=office%20sheets.pdf',{method:'POST',headers:{'Content-Type':'application/pdf','Content-Length':String(pdf.byteLength),'x-fieldwork':'1'},body:pdf},201);
  const original=await fetch(host+'/api/files?id='+set.id+'&inline=1');
  assert.match(original.headers.get('Content-Disposition'),/^inline;.*office%20sheets/);
  assert.deepEqual(Buffer.from(await original.arrayBuffer()),pdf);
  const hash=await basis(d);
  const f=appendField({plans:[{file:set,title:'Private sheets QA',edition:'QA',date:fieldDay(),basis:hash,pages:[{page:1,code:'A1',title:'floor'}],replaces:null}],events:[]},hash,{
    kind:'review',title:'Review details',owner:'QA reviewer',note:'Private review notes',plan:set.id,page:1,reference:'',file:null});
  const edited=withCoord(d,{field:f});
  assert.equal(await basis(edited),hash);
  const tamper=structuredClone(edited);
  tamper.work.field.plans[0].file.name='wrong.pdf';
  await union(endpoint,push(2,tamper),422);
  await union(endpoint,push(2,edited),201);
  assert.deepEqual((await union(endpoint+'?id='+id)).data,edited);
  await union(endpoint,push(3,d),422);
  const tamperEvent=structuredClone(edited);
  tamperEvent.work.field.events[0].owner='Other';
  await union(endpoint,push(3,tamperEvent),422);
  const closed=withCoord(edited,{field:appendField(f,hash,{ticket:1,status:'closed',owner:'Verifier',reference:'signed document 1',note:'Reference logged',file:set})});
  await union(endpoint,push(3,closed),201);
  const modelResponse=JSON.parse((await call('building_model',{project:id})).content[0].text);
  assert.equal(modelResponse.base,4);
  assert.equal(modelResponse.building.stairs[0].id,'ST1');
  const change={collection:'stairs',id:'ST1',changes:{risers:16}};
  const tryModel=await call('building_propose',{project:id,objects:[change]});
  assert.equal(tryModel.isError,false);
  assert.deepEqual(JSON.parse(tryModel.content[0].text).proposal,{base:4,design:hash,project:id,objects:[change]});
  assert.equal((await call('building_propose',{project:id,objects:[{...change,changes:{approval:true}}]})).isError,true);
  const review=await call('coordination_review',{project:id});
  assert(!review.isError);
  assert(!/office sheets|Private sheets QA|Private review notes|QA reviewer|signed document 1/.test(review.content[0].text));
  assert.equal(JSON.parse(review.content[0].text).allowedToBuild,false);
  assert.equal((await union(endpoint+'?id='+id)).rev,4);
  setUser('other');
  await union('/api/files?id='+set.id+'&inline=1',{},404);
  await union(endpoint,push(0,{...edited,records:{}}),422);
  for(const name of ['building_model','building_propose','coordination_review'])assert((await call(name,{project:id})).isError);
});

const attachment=(body=pdf,mime='application/pdf')=>({
  method:'POST',headers:{'Content-Type':mime,'x-fieldwork':'1','Content-Length':String(body.length)},body
});
const create=(data=starter(),extra={})=>post({data,base:0,id:crypto.randomUUID(),reason:'Test revision',...extra});
const projectData=reply=>JSON.parse(reply.content[0].text);

await test('No anonymous production access, loopback-only development storage and private responses',async()=>{
  setUser(null);
  await union(endpoint,create(),403);
  await union('/api/files?id='+id,{},403);
  await union('/api/files',attachment(),403);
  assert((await call('project_review',{project:'sample'})).isError);
  process.env.NODE_ENV='development';
  try{
    assert.equal((await fetch('https://private.example/api/projects')).status,401);
    const saved=await union(endpoint,create(),201);
    assert.equal((await union(endpoint))[0].project,saved.project);
    assert.equal((await fetch('http://localhost/api/projects')).status,200);
  }finally{process.env.NODE_ENV='production'}
  const response=await fetch(host+endpoint);
  assert.equal(response.status,401);
  assert.equal(response.headers.get('Cache-Control'),'private, no-store');
  assert.equal(response.headers.get('Cross-Origin-Resource-Policy'),'same-origin');
  assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff');
  assert.equal(response.headers.get('Referrer-Policy'),'no-referrer');
});

await test('State changes require the app write marker and consistent browser origin metadata',async()=>{
  setUser('browser');
  for(const [path,make] of [[endpoint,create],['/api/files',attachment]]){
    for(const metadata of [{Origin:'null'},{Origin:'https://foreign.example'},{'Sec-Fetch-Site':'same-site'},{'Sec-Fetch-Site':'cross-site'}]){
      const opts=make();Object.assign(opts.headers,metadata);
      await union(path,opts,403);
    }
    const missing=make();delete missing.headers['x-fieldwork'];
    await union(path,missing,403);
    const ok=make();
    Object.assign(ok.headers,{Origin:host,'Sec-Fetch-Site':'same-origin'});
    await union(path,ok,201);
  }
  assert.equal((await union(endpoint)).length,1);
});

await test('Bounded requests reject malformed lengths, incompatible content and oversized streams before writes',async()=>{
  setUser('input');
  const headers={'Content-Type':'application/json','x-fieldwork':'1'};
  const raw=(body,h={},path=endpoint,status=400)=>union(path,{method:'POST',body,headers:{...headers,...h}},status);
  for(const value of ['-1','25.1','abc','0','+3'])await raw('{}',{'Content-Length':value});
  await raw(undefined);
  for(const path of [endpoint,'/api/files','/mcp']){
    await union(path,{method:'POST',headers:{'x-fieldwork':'1'},body:new Uint8Array(16)},415);
  }
  await raw('{}',{'Content-Length':'3'});
  await raw('{}',{'Content-Length':'1'},endpoint,413);
  await raw('{',{'Content-Length':'1500001'},endpoint,413);
  await raw(' '.repeat(1500001),{},endpoint,413);
  await raw(' '.repeat(50001),{},'/mcp',413);
  await raw('{',{'Content-Length':'50001'},'/mcp',413);
  for(const v of ['application/jsonp','text/html','application/json;charset=utf-16'])await raw('{}',{'Content-Type':v},endpoint,415);
  await raw(Buffer.from([255,254,0]));
  for(const invalid of ['','{','null','[]','false'])await raw(invalid);
  await union(endpoint,{...create(),body:new ReadableStream({start(c){c.error(Error('fault'))}}),duplex:'half'},400);
  let cancelled=false;
  const stream=new ReadableStream({
    start(c){c.enqueue(new Uint8Array(32000));c.enqueue(new Uint8Array(18001))},
    cancel(){cancelled=true}
  });
  await union('/mcp',{method:'POST',headers,body:stream,duplex:'half'},413);
  assert(cancelled);
  assert.deepEqual(await union(endpoint),[]);
  const exact=create();
  exact.headers['Content-Length']=String(Buffer.byteLength(exact.body));
  exact.headers['Content-Type']='application/json; charset="utf-8"';
  await union(endpoint,exact,201);
});

await test('Malformed revision selectors cannot silently load the latest version',async()=>{
  setUser('revisions');
  const saved=await union(endpoint,create(),201);
  const query='?id='+saved.project;
  await union(endpoint,create(starter(),{id:saved.project}),409);
  for(const value of ['','-1','0','01','1.1','abc','1e0','9007199254740992','1&history','1&rev=1']){
    await union(endpoint+query+'&rev='+value,{},400);
  }
  for(const value of ['?id=','?id=bad','?history','?rev=1',query+'&id='+id,query+'&extra=1',query+'&history&history']){
    await union(endpoint+value,{},400);
  }
  await union(endpoint+query+'&rev=2',{},404);
  assert.equal((await union(endpoint+query+'&rev=1')).rev,1);
  assert.equal((await union(endpoint+query+'&history'))[0].rev,1);
  setUser('independent');
  assert.deepEqual(await union(endpoint+query+'&history'),[]);
  const sharedId=await union(endpoint,create(starter('Second account'),{id:saved.project}),201);
  assert.equal(sharedId.rev,1);
  assert.equal((await union(endpoint+query)).data.name,'Second account');
  setUser('revisions');
  assert.equal((await union(endpoint+query)).data.name,starter().name);
});

await test('Only complete, valid project inputs and simple parcel boundaries can be saved',async()=>{
  setUser('drafts');
  for(const invalid of [{id:'bad'},{id:[id]},{reason:''},{reason:'   '},{reason:'bad\nsummary'},
    {reason:'r'.repeat(161)},{reason:1},{base:1.1},{base:'1'},{base:-1},{base:Number.MAX_SAFE_INTEGER},{extra:'ignored'}]){
    await union(endpoint,create(starter(),invalid),400);
  }
  await union(endpoint,post({id,base:0,reason:'Test',unknown:true}),400);
  await union(endpoint,create(null),422);
  const crossed=starter();
  crossed.p.points=[[0,0],[240,360],[0,360],[240,0]];
  await union(endpoint,create(crossed),422);
  assert.deepEqual(await union(endpoint),[]);
  const unfiled=starter();
  unfiled.records.brief={note:'Review',by:'Tester',date:fieldDay(),basis:await basis(unfiled),file:null};
  await union(endpoint,create(unfiled),201);
});

await test('File signatures, size limits, Unicode names, download policy and storage integrity',async()=>{
  setUser('files');
  await union('/api/files?id=bad',{},403);
  await union('/api/files?id='+id+'&id='+id,{},403);
  await union('/api/files',attachment(pdf,'text/plain'),415);
  await union('/api/files',attachment(Buffer.from('short')),422);
  const noLength=attachment();delete noLength.headers['Content-Length'];
  await union('/api/files',noLength,400);
  const large=attachment();large.headers['Content-Length']=String(12*1024*1024+1);
  await union('/api/files',large,413);
  for(const [mime,sig] of [['image/jpeg','ffd8ff'],['image/png','89504e470d0a1a0a']]){
    const data=Buffer.concat([Buffer.from(sig,'hex'),Buffer.alloc(16)]);
    const image=await union('/api/files',attachment(data,mime),201);
    assert.equal(image.name,'document');
    const res=await fetch(host+'/api/files?id='+image.id+'&inline=1');
    assert.match(res.headers.get('Content-Disposition'),/^attachment;/);
    assert.equal(res.headers.get('Content-Type'),mime);
    assert.match(res.headers.get('Content-Security-Policy'),/sandbox/);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()),data);
  }
  const name="O'Neil(α)*\n/\\\u202e.pdf";
  const ref=await union('/api/files?name='+encodeURIComponent(name),attachment(),201);
  assert.equal(ref.name,"O'Neil(α)*____.pdf");
  const file=await fetch(host+'/api/files?id='+ref.id+'&inline=1');
  assert.match(file.headers.get('Content-Disposition'),/O%27Neil%28%CE%B1%29%2a/);
  assert.match(file.headers.get('Content-Security-Policy'),/frame-ancestors 'self'/);
  const long=await union('/api/files?name='+encodeURIComponent('屋'.repeat(181)+'.pdf'),attachment(),201);
  assert(encodeURIComponent(long.name).length<=768);
  assert(long.name.endsWith('.pdf'));
  assert.equal((await union('/api/files?name=..',attachment(),201)).name,'document');
  const emoji=await union('/api/files?name='+encodeURIComponent('🪚'+'x'.repeat(179)),attachment(),201);
  assert(emoji.name.isWellFormed());
  const draft=starter();
  for(const metadata of [{digest:'0'.repeat(64)},{id:[ref.id]},{digest:[ref.digest]},{id:crypto.randomUUID()},
    {name:'\ud800'},{type:'image/png'},{size:ref.size+1}]){
    draft.records.brief={note:'Example',by:'Test',date:fieldDay(),basis:await basis(draft),file:{...ref,...metadata}};
    await union(endpoint,create(draft),422);
  }
  assert.deepEqual(await union(endpoint),[]);
});

await test('Private storage errors never include internal diagnostic text or imply successful writes',async()=>{
  setUser('outages');
  const secret='private-storage-diagnostic';
  const broken=()=>{throw Error(secret)};
  const {DB,BUCKET}=env;
  try{
    env.DB={prepare:broken};
    for(const opts of [{},create()]){
      const error=await union(endpoint,opts,503);
      assert(!JSON.stringify(error).includes(secret));
    }
    const rpcError=await call('project_list',{});
    assert(rpcError.isError);
    assert(!JSON.stringify(rpcError).includes(secret));
    env.BUCKET={get:broken,put:broken};
    const path='/api/files?id='+id;
    for(const opts of [{},attachment()]){
      const error=await union(path,opts,503);
      assert(!JSON.stringify(error).includes(secret));
    }
    for(const [code,status,text] of [
      ['DOCUMENT_SCAN_REJECTED',422,/rejected/],['DOCUMENT_SCAN_UNAVAILABLE',503,/scanning is unavailable/],['STORAGE_LIMIT',507,/limit reached/]
    ]){
      env.BUCKET.put=async()=>{throw Object.assign(Error(secret),{code})};
      const result=await union('/api/files',attachment(),status);
      assert.match(result.error,text);
      assert(!JSON.stringify(result).includes(secret));
    }
    env.BUCKET.put=async()=>null;
    await union('/api/files',attachment(),503);
    env.BUCKET.put=async()=>({size:pdf.length+1});
    await union('/api/files',attachment(),503);
    env.BUCKET.get=async()=>({size:pdf.length,body:pdf});
    const missing=await fetch(host+path);
    assert.equal(missing.headers.get('Content-Type'),'application/octet-stream');
    assert.match(missing.headers.get('Content-Disposition'),/evidence/);
    env.BUCKET.get=async()=>({size:pdf.length,body:pdf,httpMetadata:{contentType:'text/html'}});
    const untrusted=await fetch(host+path+'&inline=1');
    assert.equal(untrusted.headers.get('Content-Type'),'application/octet-stream');
    assert.match(untrusted.headers.get('Content-Disposition'),/^attachment;/);
  }finally{env.DB=DB;env.BUCKET=BUCKET}
});

await test('Tool discovery, input contract and custom model reads preserve read-only behavior',async()=>{
  setUser('rpc');
  assert.equal((await rpc('server/discover')).supportedVersions[0],'2026-07-28');
  assert.equal((await union('/mcp',post({jsonrpc:'2.0',method:'tools/list',id:'request'}))).id,'request');
  assert.equal((await union('/mcp',post({jsonrpc:'2.0',method:'tools/list'}))).id,null);
  for(const obj of [{},{jsonrpc:'2.0'},{jsonrpc:'2.0',method:'tools/list',id:[]}]){
    assert.equal((await union('/mcp',post(obj))).error.code,-32600);
  }
  assert.equal((await union('/mcp',post({jsonrpc:'2.0',method:'undefined'}))).error.code,-32601);
  assert((await rpc('tools/call')).isError);
  assert((await call('missing',{})).isError);
  assert.deepEqual(projectData(await call('project_list')),[]);
  for(const args of [null,1,[],{},{unrelated:'sample'},{project:[id]},{project:'bad'},{project:'sample',other:true}]){
    assert((await call('project_review',args)).isError);
  }
  assert.equal(projectData(await call('building_model',{project:'sample'})).base,0);
  const model=currentModel(starter());
  model.stairs[0].risers=16;
  const data=withCoord(starter(),{model});
  const row=await union(endpoint,create(data),201);
  const project=row.project;
  const read=projectData(await call('project_review',{project}));
  assert.equal(read.custom,true);
  assert.equal(read.proposal,null);
  const change=projectData(await call('design_propose',{project,changes:{x:94}}));
  assert.equal(change.proposal.changes.x,94);
  const preview=projectData(await call('building_propose',{project,objects:[{collection:'stairs',id:'ST1',changes:{risers:15}}]}));
  assert(preview.failures.length);
  assert.equal(preview.saved,false);
  assert.equal(preview.approval,false);
  const actual=await union(endpoint+'?id='+project);
  assert.equal(actual.rev,1);
  assert.equal(actual.data.work.model.stairs[0].risers,16);
  assert.equal(actual.data.p.x,data.p.x);
});

await test('An overflowing JSON-RPC number cannot become a missing ID or nullable measurement',async()=>{
  setUser('rpc');
  const request=body=>union('/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body});
  const malformed=await request('{"jsonrpc":"2.0","id":1e999,"method":"tools/list"}');
  assert.equal(malformed.error.code,-32600);
  assert.equal(malformed.id,null);
  const proposal=await request('{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"design_propose","arguments":{"project":"sample","changes":{"rise":1e999}}}}');
  assert.equal(proposal.id,7);
  assert.equal(proposal.result.isError,true);
});
