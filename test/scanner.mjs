// Isolated ClamD protocol peer. No daemon, real documents or signatures needed.
import net,{createServer} from 'node:net';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import assert from 'node:assert/strict';

export async function scanner(t,reply=socket=>socket.end('stream: OK\0')){
  const folder=mkdtempSync(join(tmpdir(),'bf-scan-'));
  const path=join(folder,'clamd.sock');
  const sockets=new Set();
  const server=createServer(socket=>{
    sockets.add(socket);
    socket.on('close',()=>sockets.delete(socket));
    socket.on('error',()=>{});
    let data=Buffer.alloc(0);
    socket.on('data',chunk=>{
      data=Buffer.concat([data,chunk]);
      if(data.length<14)return;
      assert.equal(data.subarray(0,10).toString(),'zINSTREAM\0');
      const size=data.readUInt32BE(10);
      if(data.length<size+18)return;
      assert.equal(data.length,size+18);
      assert.equal(data.readUInt32BE(14+size),0);
      reply(socket,data.subarray(14,14+size));
    });
  });
  t.after(async()=>{
    for(const socket of sockets)socket.destroy();
    await new Promise(resolve=>server.close(resolve));
    rmSync(folder,{recursive:true,force:true});
  });
  try{
    server.listen(path);
    await once(server,'listening');
  }catch(error){
    if(error.code!=='EPERM')throw error;
    // A restricted sandbox can forbid AF_UNIX listeners. Use a test-only
    // loopback transport for this path and leave the production code intact.
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const connect=net.createConnection;
    t.mock.method(net,'createConnection',(options,...rest)=>options.path===path
      ?connect({host:'127.0.0.1',port:server.address().port})
      :connect(options,...rest));
  }
  return path;
}
