// Small, uncompressed ZIPs with just ASCII paths. At most sixteen 12 MiB
// originals and three generated reports fit comfortably in ZIP32 fields.
import {validateAttachment,fieldArchivePath,fieldFiles,fieldHandover} from './field.js';
const encoder=new TextEncoder();
const table=Uint32Array.from({length:256},(_,i)=>{
  for(let n=0;n<8;n++)i=(i>>>1)^((i&1)?0xedb88320:0);
  return i;
});
function crc32(bytes){
  let crc=0xffffffff;
  for(let i=0;i<bytes.length;i++)crc=table[(crc^bytes[i])&255]^(crc>>>8);
  return (crc^0xffffffff)>>>0;
}
function zipWriter(){
  const local=[],directory=[];
  let offset=0,length=0;
  return {
    add(path,bytes){
      const name=encoder.encode(path),size=bytes.byteLength,crc=crc32(bytes);
      const header=(central)=>{
        const start=central?46:30,fields=central?6:4;
        const raw=new Uint8Array(start+name.length),v=new DataView(raw.buffer);
        v.setUint32(0,central?0x02014b50:0x04034b50,true);
        if(central){v.setUint16(4,20,true);v.setUint32(42,offset,true)}
        v.setUint16(fields,20,true);
        v.setUint16(fields+2,0x0800,true); // UTF-8, STORE, no data descriptor
        v.setUint16(fields+8,33,true); // fixed DOS epoch 1980-01-01
        v.setUint32(fields+10,crc,true);
        v.setUint32(fields+14,size,true);
        v.setUint32(fields+18,size,true);
        v.setUint16(fields+22,name.length,true);
        raw.set(name,start);
        return raw;
      };
      const record=new Blob([header(false),bytes]),entry=header(true);
      local.push(record);directory.push(entry);
      offset+=record.size;length+=entry.length;
    },
    finish(){
      const end=new DataView(new ArrayBuffer(22));
      end.setUint32(0,0x06054b50,true);
      end.setUint16(8,local.length,true);
      end.setUint16(10,local.length,true);
      end.setUint32(12,length,true);
      end.setUint32(16,offset,true);
      return new Blob([...local,...directory,end],{type:'application/zip'});
    }
  };
}
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const json=data=>encoder.encode(JSON.stringify(data,null,2));
export async function fieldArchive(data,hash,{request=fetch,onProgress=()=>{}}={}){
  if(typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))throw Error('Wait for the design reference to load.');
  // Freeze the export to a point in time before starting the network work.
  const snapshot=structuredClone(data),files=fieldFiles(snapshot);
  return verifiedArchive(files,hash,fieldHandover(snapshot,hash,true),{request,onProgress},snapshot);
}
// Callers supply validated metadata. Private register data and original file
// names are omitted from the manifest unless the full snapshot is requested.
export async function verifiedArchive(files,hash,html,{request=fetch,onProgress=()=>{}}={},snapshot=null){
  // The shared writer accepts only generated PDF/image paths even when
  // called outside the register and permit interfaces.
  if(!Array.isArray(files)||files.length>16)throw Error('Invalid archive file list.');
  files=structuredClone(files);
  for(const file of files)validateAttachment(file);
  if(new Set(files.map(f=>f.id)).size!==files.length)throw Error('Repeated archive file ID.');
  const zip=zipWriter(),index=encoder.encode(html);
  zip.add('index.html',index);
  const manifest={
    design:hash,created:new Date().toISOString(),
    notice:'Private preliminary snapshot. Original files checked against stored digests. Neither this manifest nor those checks verify signatures, decisions or authority.',
    sha256:{'index.html':await digest(index)},files:[]
  };
  if(snapshot){
    const records=json(snapshot);
    zip.add('records.json',records);manifest.sha256['records.json']=await digest(records);
  }
  for(const [i,file] of files.entries()){
    onProgress(i+1,files.length);
    const res=await request('/api/files?id='+encodeURIComponent(file.id),{cache:'no-store',mode:'same-origin',redirect:'error'});
    if(res.status!==200)throw Error('Could not retrieve file '+(i+1)+'. Check access to the original and retry.');
    const length=res.headers.get('content-length');
    // Fetch exposes decoded bytes. A compressed Content-Length describes
    // transport size only, and chunked downloads may have no length at all.
    const direct=!res.headers.has('content-encoding');
    if(!res.body||res.headers.get('content-type')?.split(';')[0]!==file.type||direct&&length!==null&&Number(length)!==file.size)
      throw Error('File '+(i+1)+' has unexpected metadata. Check the source and retry.');
    const bytes=new Uint8Array(file.size),reader=res.body.getReader();
    let offset=0;
    try{
      for(;;){
        const chunk=await reader.read();
        if(chunk.done)break;
        if(chunk.value.byteLength>bytes.length-offset){
          await reader.cancel();
          throw Error('File '+(i+1)+' exceeds the recorded size.');
        }
        bytes.set(chunk.value,offset);
        offset+=chunk.value.byteLength;
      }
    }finally{reader.releaseLock()}
    if(offset!==file.size||await digest(bytes)!==file.digest)
      throw Error('File '+(i+1)+' failed verification. Compare it with the original before exporting.');
    const path=fieldArchivePath(file);
    zip.add(path,bytes);
    manifest.files.push(snapshot?{path,...file}:{path,type:file.type,size:file.size,digest:file.digest});
    manifest.sha256[path]=file.digest;
  }
  zip.add('manifest.json',json(manifest));
  return zip.finish();
}
