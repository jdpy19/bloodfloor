// SI-3(6). Real Unix-socket protocol check against a disposable ClamD instance.
// The only signature is for our own harmless PDF with a unique test comment.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {files} from '../../dist/routes.mjs';
import {storage} from '../../server/bindings.mjs';

const digest=value=>createHash('sha256').update(value).digest('hex');
const clean=readFileSync(new URL('../../public/modern-farmhouse.pdf',import.meta.url));
const marked=Buffer.concat([clean,Buffer.from('\n% Bloodfloor integration test marker\n')]);
const executable=process.env.CLAMD_BIN||'/usr/sbin/clamd';
const dir=mkdtempSync('/tmp/bloodfloor-av-');
const socket=join(dir,'clamd.sock');
const config=join(dir,'clamd.conf');
const signatures=join(dir,'signatures');
const store=storage(':memory:',{managed:true,clamSocket:socket});
const tenant=JSON.stringify(['https://issuer.example','integration']);
const submit=body=>store.run(()=>files.POST(new Request('https://studio.example/api/files?name=sample.pdf',{
  method:'POST',headers:{'Content-Length':String(body.length),'Content-Type':'application/pdf','X-Fieldwork':'1'},body
})),tenant);
try{
  mkdirSync(signatures);
  writeFileSync(join(signatures,'marker.hsb'),digest(marked)+':'+marked.length+':Bloodfloor.Test.Marker\n');
  writeFileSync(config,[
    'Foreground yes','DatabaseDirectory '+signatures,'TemporaryDirectory '+dir,'LocalSocket '+socket,
    'LocalSocketMode 600','StreamMaxLength 16M','OfficialDatabaseOnly no','LogTime yes',''
  ].join('\n'));
  const daemon=spawn(executable,['--config-file='+config],{cwd:dir,stdio:['ignore','inherit','inherit']});
  let startupFailure;
  const closed=new Promise(resolve=>{
    daemon.once('error',e=>{startupFailure=e;resolve()});
    daemon.once('close',resolve);
  });
  try{
    const timeout=Date.now()+20000;
    while(!existsSync(socket)||!await store.scanReady()){
      if(startupFailure)throw startupFailure;
      if(daemon.exitCode!==null||Date.now()>=timeout)throw Error('ClamD failed its readiness check.');
      await wait(100);
    }
    const upload=await submit(clean);
    assert.equal(upload.status,201);
    const file=await upload.json();
    assert.equal(file.digest,digest(clean));
    const download=await store.run(()=>files.GET(new Request('https://studio.example/api/files?id='+file.id)),tenant);
    assert.deepEqual(Buffer.from(await download.arrayBuffer()),clean);
    const before=store.usage();
    const blocked=await submit(marked);
    assert.equal(blocked.status,422);
    assert.match((await blocked.json()).error,/safety scan rejected/i);
    assert.deepEqual(store.usage(),before);
    const drill=spawn(process.execPath,['test/qa/load.mjs',socket],{stdio:'inherit',timeout:100000});
    const result=await new Promise((resolve,reject)=>{
      drill.once('error',reject);
      drill.once('close',resolve);
    });
    assert.equal(result,0,'Managed process recovery exercise failed.');
  }finally{
    daemon.kill('SIGTERM');
    const kill=setTimeout(()=>daemon.kill('SIGKILL'),5000);
    await closed;
    clearTimeout(kill);
  }
  assert.equal(await store.scanReady(),false);
  const before=store.usage();
  assert.equal((await submit(clean)).status,503);
  assert.deepEqual(store.usage(),before);
  console.log('ClamD verified clean round-trip, harmless marker denial and scanner outage with no failed upload persisted.');
}finally{
  store.close();
  rmSync(dir,{recursive:true,force:true});
}
