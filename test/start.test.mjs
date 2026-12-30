import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,statSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {once} from 'node:events';

test('real entry point defaults to local storage, binds only loopback and closes cleanly',async()=>{
  const dir=mkdtempSync(resolve(tmpdir(),'bloodfloor-start-'));
  const before=process.umask();
  process.env.PORT='0';
  process.env.BLOODFLOOR_PASSWORD=crypto.randomUUID();
  process.env.BLOODFLOOR_DATA=dir;
  try{
    const {server,settings}=await import('../server/start.mjs');
    if(!server.listening)await once(server,'listening');
    assert.deepEqual(settings({}),{dir:resolve('.data'),port:4173,password:undefined});
    for(const p of ['-1','1.5','70000','a'])assert.throws(()=>settings({PORT:p}),/Invalid PORT/);
    assert.equal(server.address().address,'127.0.0.1');
    assert.equal(process.env.BLOODFLOOR_PASSWORD,undefined);
    assert.equal(statSync(resolve(dir,'studio.sqlite')).mode&0o077,0);
    const closed=once(server,'close');
    process.emit('SIGTERM');
    await closed;
  }finally{
    process.umask(before);
    rmSync(dir,{recursive:true,force:true});
  }
});
