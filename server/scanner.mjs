import {blood,bytes} from '../domain/blood.js';
import net from 'node:net';

// SI-3. Send one length-prefixed ClamD INSTREAM chunk with a zero-length
// terminator. The route already limits a document to 12 MiB. No local path,
// principal or user-supplied filename leaves the process.
export async function scan(path,body,deadlineMs=15000){
  const unavailable=()=>Object.assign(Error('Document scanner unavailable'),{code:'DOCUMENT_SCAN_UNAVAILABLE'});
  const socket=net.createConnection({path});
  const timeout=setTimeout(()=>socket.destroy(unavailable()),deadlineMs);
  const reply=[];
  let received=0;
  try{
    const header=Buffer.from('zINSTREAM\0\0\0\0\0');
    header.writeUInt32BE(body.length,10);
    socket.write(header);
    socket.write(body);
    socket.write(Buffer.alloc(4));
    for await(const chunk of socket){
      if(!blood().store_receive(received,chunk.length))throw unavailable();
      received+=chunk.length;
      reply.push(chunk);
    }
  }catch{
    throw unavailable();
  }finally{
    clearTimeout(timeout);
    socket.destroy();
  }
  // Accept only a single, complete clean result. Never echo scanner details.
  const verdict=bytes(Buffer.concat(reply),blood().store_verdict);
  if(verdict===-1)throw Object.assign(Error('Document scan rejected'),{code:'DOCUMENT_SCAN_REJECTED'});
  if(verdict!==1)throw unavailable();
}
