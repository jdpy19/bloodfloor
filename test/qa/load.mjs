// BF-DR. Repeatable, isolated service and recovery acceptance on this host.
// The two users share an opaque project ID. No deployed account or path is used.
import test from 'node:test';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {dirname} from 'node:path';
import {request} from 'node:https';
import {managedFixture} from '../managed-fixture.mjs';
import {managedConfig} from '../../server/access.mjs';
import {storageOptions} from '../../server/bindings.mjs';
import {studio} from '../../server/http.mjs';
import {protect,recover} from '../../server/recovery.mjs';
import {starter,basis,projectDay} from '../../domain/project.js';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const elapsed=start=>Math.round(performance.now()-start);
const api='/api/projects', id=randomUUID();
const detail=api+'?id='+id;
const getFile=file=>'/api/files?id='+file.id;
const inputs=['modern-farmhouse.pdf','modern-farmhouse-study.pdf'].map(name=>({
  name,body:readFileSync(new URL('../../public/'+name,import.meta.url))
}));

test('two managed workspaces survive concurrent use, encrypted backup and isolated restoration',{timeout:90000},async t=>{
  const fixture=await managedFixture(t);
  const {env,sign,agent}=fixture;
  // The ClamD integration runner starts a real daemon with one harmless
  // signature and supplies its private socket. Exercise the production entry
  // point in separate processes before and after recovery in that run.
  const realSocket=process.argv[2];
  const root=env.BLOODFLOOR_DATA;
  const source=join(root,'studio.sqlite'), vault=join(root,'test.bfvault');
  const destination=join(root,'restored'), key=join(root,'local-test.key');
  writeFileSync(key,randomBytes(32),{mode:0o600,flag:'wx'});
  const audit=[];
  const timings=[];
  let server,processExit,child,port;
  async function start(filename){
    if(realSocket){
      child=spawn(process.execPath,['server/start.mjs'],{
        env:{...env,BLOODFLOOR_CLAM_SOCKET:realSocket,BLOODFLOOR_DATA:dirname(filename)},
        stdio:['ignore','pipe','inherit'],timeout:80000
      });
      processExit=once(child,'close');
      const lines=createInterface({input:child.stdout});
      const first=once(lines,'line').then(([value])=>value);
      lines.on('line',value=>{if(value.startsWith('{'))audit.push(JSON.parse(value))});
      const address=await Promise.race([first,processExit.then(()=>{throw Error('Managed startup failed.')})]);
      assert.match(address,/^Bloodfloor https:\/\/127\.0\.0\.1:\d+$/);
      port=Number(address.split(':').at(-1));
      return;
    }
    server=studio({filename,managed:managedConfig(env),store:storageOptions(env),audit:row=>audit.push(row)});
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    port=server.address().port;
  }
  async function stop(){
    if(child){
      child.kill('SIGTERM');
      child=undefined;
      const [code]=await processExit;
      assert.equal(code,0);
    }
    if(server?.listening){
      server.close();
      await once(server,'close');
    }
  }
  t.after(stop);
  await start(source);

  async function send(token,path,{body,type,want=[200]}={}){
    const startTime=performance.now();
    const bytes=body&&!type?Buffer.from(JSON.stringify(body)):body;
    const response=await new Promise((resolve,reject)=>{
      const req=request({
        agent,hostname:'127.0.0.1',servername:'studio.example',port,
        path,method:bytes?'POST':'GET',signal:AbortSignal.timeout(10000),headers:{
          host:'studio.example',origin:env.BLOODFLOOR_ORIGIN,authorization:'Bearer '+token,
          ...(bytes?{'x-fieldwork':'1','content-type':type??'application/json','content-length':bytes.length}:{})
        }
      },res=>{
        const chunks=[];
        res.on('data',chunk=>chunks.push(chunk));
        res.on('error',reject);
        res.on('end',()=>resolve({status:res.statusCode,bytes:Buffer.concat(chunks)}));
      });
      req.on('error',reject);
      req.end(bytes);
    });
    assert(want.includes(response.status),'Unexpected HTTP '+response.status);
    return {...response,json:()=>JSON.parse(response.bytes),ms:elapsed(startTime)};
  }

  const monitor=await sign('monitor',{scope:'bloodfloor.monitor'});
  const ready=async()=>assert.equal((await send(monitor,'/healthz')).json().ready,true);
  await ready();
  const users=await Promise.all(['alice','bob'].map(async(subject,index)=>{
    const token=await sign(subject);
    const sourceFile=inputs[index];
    const upload=await send(token,'/api/files?name='+sourceFile.name,{
      body:sourceFile.body,type:'application/pdf',want:[201]
    });
    const file=upload.json(),hash=sha(sourceFile.body);
    assert.equal(file.digest,hash);
    const data=starter('Study '+index);
    data.records.brief={note:'Acceptance',by:'Reviewer',date:projectDay(),basis:await basis(data),file};
    const submit=(base,reason)=>send(token,api,{body:{id,base,reason,data},want:[201,409]});
    assert.equal((await submit(0,'Initial')).status,201);
    const race=await Promise.all([submit(1,'First editor'),submit(1,'Second editor')]);
    assert.deepEqual(race.map(result=>result.status).sort(),[201,409]);
    return {token,file,hash,name:data.name};
  }));

  const started=performance.now();
  for(let round=0;round<12;round++){
    await Promise.all(users.flatMap(({token,file,hash,name},index)=>[
      send(token,detail).then(row=>{
        assert.equal(row.json().data.name,name);
        assert.equal(row.json().rev,2);
        timings.push(row.ms);
      }),
      send(token,detail+'&history').then(row=>{
        assert.equal(row.json().length,2);
        timings.push(row.ms);
      }),
      send(token,getFile(file)).then(row=>{
        assert.equal(sha(row.bytes),hash);
        timings.push(row.ms);
      }),
      send(token,getFile(users[1-index].file),{want:[404]}).then(row=>timings.push(row.ms))
    ]));
  }
  const readMs=elapsed(started);
  timings.sort((a,b)=>a-b);
  const p95=timings[Math.ceil(0.95*timings.length)-1];
  assert.equal(timings.length,96);
  await ready();
  const backupStarted=performance.now();
  const expected={revisions:4,files:2};
  assert.deepEqual(await protect(source,vault,key),expected);
  const backupMs=elapsed(backupStarted);
  await stop();
  const restoreStarted=performance.now();
  assert.deepEqual(await recover(vault,destination,key),expected);
  await start(join(destination,'studio.sqlite'));
  await ready();
  for(const [index,{token,file,hash,name}] of users.entries()){
    assert.equal((await send(token,detail)).json().data.name,name);
    assert.equal((await send(token,detail+'&rev=1')).json().rev,1);
    assert.equal(sha((await send(token,getFile(file))).bytes),hash);
    await send(token,getFile(users[1-index].file),{want:[404]});
  }
  const restoredAndCheckedMs=elapsed(restoreStarted);
  await stop();
  assert.equal(audit.filter(row=>row.status===409).length,2);
  assert.equal(audit.filter(row=>row.status===404).length,26);
  assert.equal(audit.filter(row=>row.status>=500).length,0);
  assert.equal(audit.length,115);
  t.diagnostic(JSON.stringify({
    scope:realSocket?'full process restart, mTLS, isolated ClamD marker database':'local synthetic mTLS, two distinct workspaces, accepting ClamD protocol fixture',
    requests:audit.length,concurrency:8,readRequests:timings.length,readMs,
    p50Ms:timings[47],p95Ms:p95,maxMs:timings.at(-1),documentsBytes:inputs.reduce((n,f)=>n+f.body.length,0),
    backupMs,backupBytes:statSync(vault).size,restoredAndCheckedMs,...expected
  }));
});
