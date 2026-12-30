import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync, writeFileSync, chmodSync, linkSync, symlinkSync, unlinkSync} from 'node:fs';
import {Agent, request} from 'node:https';
import {once} from 'node:events';
import {generateKeyPair} from 'jose';
import {managedFixture} from './managed-fixture.mjs';
import {managedConfig,budgets,privateData} from '../server/access.mjs';
import {storageOptions} from '../server/bindings.mjs';
import {studio} from '../server/http.mjs';
import {starter,basis,projectDay} from '../domain/project.js';

async function launch(t,fixture,overrides={}) {
  const audit=[];
  const config={filename:':memory:',managed:managedConfig(fixture.env),store:storageOptions(fixture.env),audit:record=>audit.push(record),...overrides};
  const server=studio(config);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return {audit,service:client(server.address().port,fixture.agent)};
}
function client(port,agent){
  return (token,path='/',{headers,body,method,signal,transport=agent}={})=>new Promise((resolve,reject)=>{
    const req=request({agent:transport,signal,hostname:'127.0.0.1',servername:'studio.example',port,method:method??(body?'POST':'GET'),path,headers:{
      host:'studio.example',...(token?{authorization:'Bearer '+token}:{}),...headers
    }},response=>{
      const chunks=[];
      response.on('data',chunk=>chunks.push(chunk));
      response.on('end',()=>{
        const bytes=Buffer.concat(chunks);
        resolve({status:response.statusCode,headers:response.headers,bytes,json:()=>JSON.parse(bytes)});
      });
    });
    req.on('error',reject);
    req.end(body);
  });
}
const post=value=>({body:JSON.stringify(value),headers:{'content-type':'application/json','x-fieldwork':'1',origin:'https://studio.example'}});
const api='/api/projects';

test('managed configuration refuses ambiguous mode, mixed credentials, unsafe files and bad policy',async t=>{
  const {env,jwk,policy,accounts}=await managedFixture(t);
  assert.equal(managedConfig({}),undefined);
  for(const invalid of [
    {BLOODFLOOR_DATA:'relative-dir'}, {BLOODFLOOR_MODE:'prod'}, {BLOODFLOOR_MODE:['managed']}, {BLOODFLOOR_MODE:'local'}, {BLOODFLOOR_PASSWORD:'incompatible'},
    {BLOODFLOOR_ISSUER:'https://u:p@issuer.test'}, {BLOODFLOOR_ISSUER:'https://issuer.test?key=value'},
    {BLOODFLOOR_ORIGIN:'http://studio.example'}, {BLOODFLOOR_ORIGIN:'https://studio.example/subpath'},
    {BLOODFLOOR_JWKS:'relative.json'}, {BLOODFLOOR_AUDIENCE:''}
  ])assert.throws(()=>managedConfig({...env,...invalid}),/Invalid managed/);
  const dir=env.BLOODFLOOR_DATA, data=dir+'/studio.sqlite';
  chmodSync(dir,0o750);
  assert.throws(()=>privateData(dir),/Invalid managed/);
  chmodSync(dir,0o700);
  privateData(dir);
  linkSync(env.BLOODFLOOR_TLS_KEY,data);
  assert.throws(()=>privateData(dir),/Invalid managed/);
  unlinkSync(data);
  symlinkSync(env.BLOODFLOOR_ACCESS_FILE,data);
  assert.throws(()=>privateData(dir),/Invalid managed/);
  assert.throws(()=>managedConfig({...env,BLOODFLOOR_ACCESS_FILE:data}),{code:'ELOOP'});
  unlinkSync(data);
  writeFileSync(data,'',{mode:0o600});
  privateData(dir);
  chmodSync(env.BLOODFLOOR_TLS_KEY,0o640);
  assert.throws(()=>managedConfig(env),/Invalid managed/);
  chmodSync(env.BLOODFLOOR_TLS_KEY,0o600);
  for(const invalid of [{accounts:[...accounts,accounts[0]]},{accounts:[{subject:'forbidden',notBefore:0,permissions:['admin']}]},{revoked:[0]},
    {accounts:[{...accounts[0],notBefore:'0'}]},{accounts:[{...accounts[0],permissions:[['studio']]}]}]){
    policy(invalid);
    assert.throws(()=>managedConfig(env),/Invalid managed/);
  }
  policy();
  for(const keys of [[],[jwk,jwk],[{...jwk,d:'private'}],[{...jwk,alg:'HS256'}]]){
    writeFileSync(env.BLOODFLOOR_JWKS,JSON.stringify({keys}));
    assert.throws(()=>managedConfig(env),/Invalid managed/);
  }
});

test('RFC 9068 token restrictions and fresh allowlists govern every authorization',async t=>{
  const f=await managedFixture(t);
  const auth=managedConfig(f.env);
  const {sign,policy,accounts}=f;
  const now=Math.floor(Date.now()/1000);
  const check=async token=>auth.authorize('Bearer '+token,'projects');
  const current=await sign('alice',{jti:'session-A'});
  assert.equal((await check(current)).userId,JSON.stringify([f.env.BLOODFLOOR_ISSUER,'alice']));
  for(const claim of [
    {sub:''},{scope:[]},{jti:42},{exp:now-60},{exp:now+600},{iat:now+20},
    {iss:'https://other.example'},{aud:'other'},{aud:['bloodfloor-api','other']},
    {client_id:'other'},{cnf:{}},{iat:now-1.5},{exp:now+4.5},{nbf:now+60}
  ])assert.equal((await check(await sign('alice',claim))).status,401,JSON.stringify(claim));
  for(const header of [{typ:'JWT'},{kid:'unknown'},{kid:undefined}])
    assert.equal((await check(await sign('alice',{},header))).status,401);
  const {privateKey}=await generateKeyPair('RS256');
  assert.equal((await check(await sign('alice',{},{},privateKey))).status,401);
  assert.equal((await check('invalid')).status,401);
  assert.equal((await check(await sign('unknown'))).status,403);
  policy({revoked:['session-A']});
  assert.equal((await check(current)).status,403);
  policy({accounts:[{...accounts[0],notBefore:now+5}]});
  assert.equal((await check(current)).status,403);
  policy({accounts:[]});
  assert.equal((await check(current)).status,403);
  writeFileSync(f.env.BLOODFLOOR_ACCESS_FILE,'{');
  assert.equal((await check(current)).status,503);
  policy();
  assert.equal((await check(current)).status,undefined);
});

test('mTLS gateway checks host, browser origin, request type and least-privileged scopes',async t=>{
  const f=await managedFixture(t);
  const {service,audit}=await launch(t,f);
  const alice=await f.sign();
  const monitor=await f.sign('monitor',{scope:'bloodfloor.monitor'});
  const agent=await f.sign('agent',{scope:'bloodfloor.agent'});
  const noCert=new Agent({ca:readFileSync(f.env.BLOODFLOOR_TLS_CERT)});
  t.after(()=>noCert.destroy());
  await assert.rejects(service(alice,'/',{transport:noCert}));
  const anonymous=await service();
  assert.equal(anonymous.status,401);
  assert.match(anonymous.headers['www-authenticate'],/^Bearer/);
  assert.equal((await service(alice,'/',{headers:{host:'wrong.example'}})).status,400);
  assert.equal((await service(alice,'/',{headers:{origin:'https://wrong.example'}})).status,403);
  assert.equal((await service(alice,'/',{headers:{'content-encoding':'gzip'}})).status,415);
  const cross={'sec-fetch-site':'cross-site','sec-fetch-mode':'navigate','sec-fetch-dest':'document'};
  const home=await service(alice,'/',{headers:cross});
  assert.equal(home.status,200);
  assert.match(home.headers['strict-transport-security'],/^max-age=/);
  assert.equal((await service(alice,api,{headers:cross})).status,403);
  assert.equal((await service(alice,'/healthz')).status,403);
  assert.equal((await service(monitor,'/healthz',{method:'POST'})).status,405);
  assert.equal((await service(monitor,'/healthz')).json().ready,true);
  assert.equal((await service(monitor,api)).status,403);
  assert.equal((await service(agent,api)).status,403);
  const tools=await service(agent,'/mcp',post({jsonrpc:'2.0',id:1,method:'tools/list'}));
  assert.equal(tools.status,200);
  assert(tools.json().result.tools.every(tool=>tool.annotations.readOnlyHint));
  assert.equal((await service(alice,'/nothing?private=secret')).status,404);
  assert(audit.some(row=>row.resource==='projects'&&row.status===403));
  assert(audit.some(row=>row.resource==='agent'&&row.actor?.length===64));
  assert(!JSON.stringify(audit).includes(alice));
  assert.doesNotMatch(JSON.stringify(audit),/alice|secret|[?]|login\.example/);
});

test('independent owners can reuse a project ID without seeing or referencing each other’s files',async t=>{
  const f=await managedFixture(t);
  const {service}=await launch(t,f);
  const alice=await f.sign('alice');
  const bob=await f.sign('bob');
  const fileData=Buffer.from('%PDF-1.7\n% an isolated test attachment\n%%EOF');
  const uploaded=await service(alice,'/api/files?name=sheets.pdf',{
    body:fileData,headers:{'content-type':'application/pdf','content-length':fileData.length,'x-fieldwork':'1'}
  });
  assert.equal(uploaded.status,201);
  const file=uploaded.json(),id=crypto.randomUUID();
  const data=starter('Design A');
  data.records.brief={note:'Review',by:'Owner',date:projectDay(),basis:await basis(data),file};
  const packet=post({id,data,reason:'Source',base:0});
  assert.equal((await service(alice,api,packet)).status,201);
  assert.equal((await service(bob,api,packet)).status,422);
  assert.equal((await service(bob,api+'?id='+id)).status,404);
  assert.deepEqual((await service(bob,api+'?id='+id+'&history')).json(),[]);
  const filePath='/api/files?id='+file.id;
  assert.equal((await service(bob,filePath)).status,404);
  assert.deepEqual((await service(alice,filePath)).bytes,fileData);
  assert.equal((await service(bob,api,post({id,base:0,data:starter('Design B'),reason:'Separate project'}))).status,201);
  const rows=await Promise.all([service(alice,api),service(bob,api)]);
  assert.deepEqual(rows.map(r=>r.json().map(p=>p.title)),[['Design A'],['Design B']]);
});

test('per-owner bursts, authentication cooldowns, total request budget and idle expiry',t=>{
  let now=10;
  t.mock.method(performance,'now',()=>now);
  const limit=budgets();
  for(let i=0;i<180;i++)assert(limit.accept());
  assert.equal(limit.accept(),false);
  now+=100;
  assert(limit.accept());
  for(let i=0;i<12;i++)assert(limit.invalid());
  assert.equal(limit.invalid(),false);
  assert.equal(limit.accept(),false);
  now+=2000;
  assert(limit.accept());
  for(let i=0;i<100;i++)assert(limit.owner('one',false));
  assert.equal(limit.owner('one',false),false);
  assert(limit.owner('two',true));
  now+=61000;
  assert(limit.owner('one',true));
});

test('HTTP responses surface auth backoff, denied writes and exhausted storage',async t=>{
  const f=await managedFixture(t);
  const {service}=await launch(t,f);
  const alice=await f.sign();
  t.mock.method(performance,'now',()=>1);
  const result=await Promise.all(Array.from({length:14},()=>service(alice,'/mcp',post({jsonrpc:'2.0',method:'tools/list',id:2}))));
  assert(result.some(r=>r.status===429));
  for(let i=0;i<13;i++)await service();
  const retry=await service();
  assert.equal(retry.status,429);
  assert.equal(retry.headers['retry-after'],'2');
  assert.equal((await service(alice,'/')).status,200);
  const missing=await launch(t,f,{store:{clamSocket:f.env.BLOODFLOOR_DATA+'/missing.sock'}});
  const checker=await f.sign('monitor',{scope:'bloodfloor.monitor'});
  assert.equal((await missing.service(checker,'/healthz')).status,503);
  const limited=await launch(t,f,{store:{maxBytes:4800,ownerMaxBytes:4800,clamSocket:f.env.BLOODFLOOR_CLAM_SOCKET}});
  const body=Buffer.alloc(200);
  body.write('%PDF-1.7');
  const upload=await limited.service(alice,'/api/files?name=sheet.pdf',{
    body,headers:{'content-type':'application/pdf','content-length':body.length,'x-fieldwork':'1'}
  });
  assert.equal(upload.status,201);
  const health=await limited.service(await f.sign('monitor',{scope:'bloodfloor.monitor'}),'/healthz');
  assert.equal(health.status,503);
});

test('managed startup creates only an authenticated TLS listener with redacted event output',async t=>{
  const f=await managedFixture(t);
  const proc=spawn(process.execPath,['server/start.mjs'],{env:f.env,stdio:['ignore','pipe','pipe']});
  t.after(()=>proc.kill('SIGTERM'));
  let stderr='';
  proc.stderr.on('data',data=>stderr+=data);
  const output=await Promise.race([
    once(proc.stdout,'data').then(([chunk])=>String(chunk)),
    once(proc,'exit').then(()=>Promise.reject(Error('Failed startup '+stderr)))
  ]);
  const port=Number(output.match(/https:\/\/127\.0\.0\.1:(\d+)/)[1]);
  const event=once(proc.stdout,'data');
  const token=await f.sign();
  const response=await client(port,f.agent)(token,'/');
  assert.equal(response.status,200);
  const row=JSON.parse(String((await event)[0]));
  assert.equal(row.status,200);
  assert.equal(row.resource,'asset');
  assert(!JSON.stringify(row).includes(token));
});

test('duplicate credentials fail closed and a disconnected request emits a cancellation event',async t=>{
  const f=await managedFixture(t);
  const {service}=await launch(t,f);
  const credentials='Bearer '+await f.sign();
  const duplicate=await service('',api,{headers:{authorization:[credentials,credentials]}});
  assert.equal(duplicate.status,400);
  const entered=Promise.withResolvers(), resume=Promise.withResolvers(), audit=Promise.withResolvers();
  const managed=managedConfig(f.env);
  const authorize=managed.authorize;
  const slow=await launch(t,f,{managed:{...managed,async authorize(...args){
    entered.resolve();
    await resume.promise;
    return authorize(...args);
  }},audit:audit.resolve});
  const signal=new AbortController();
  const req=slow.service('',api,{headers:{authorization:credentials},signal:signal.signal});
  await entered.promise;
  signal.abort();
  await assert.rejects(req,{name:'AbortError'});
  const event=await audit.promise;
  assert.equal(event.status,499);
  resume.resolve();
});

test('a burst of failed local logins briefly blocks further password checks',async t=>{
  let now=20;
  t.mock.method(performance,'now',()=>now);
  const password=crypto.randomUUID();
  const server=studio({filename:':memory:',password});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url='http://127.0.0.1:'+server.address().port+'/api/projects';
  const options={headers:{authorization:'Basic '+Buffer.from('studio:'+password).toString('base64')}};
  for(let i=0;i<12;i++)assert.equal((await fetch(url)).status,401);
  assert.equal((await fetch(url)).status,429);
  assert.equal((await fetch(url,options)).status,429);
  now+=2000;
  assert.equal((await fetch(url,options)).status,200);
});
