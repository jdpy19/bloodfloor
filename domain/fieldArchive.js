import {blood,bytes as transfer,binary,text} from './blood.js';
// Small, uncompressed ZIPs with just ASCII paths. At most sixteen 12 MiB
// originals and three generated reports fit comfortably in ZIP32 fields.
import {validateAttachment,fieldArchivePath,fieldFiles,fieldHandover,tradeIndex} from './field.js';
const encoder=new TextEncoder();
// Blood writes the bounded ZIP32 structures. The host keeps payloads as
// Blob parts, so the output never needs a contiguous 192 MiB Wasm buffer.
function zipWriter(){
  const local=[],directory=[];
  let offset=0,length=0;
  return {
    add(path,data){
      const header=text(path,(p,n)=>transfer(data,(d,m)=>binary(80,(o,z)=>blood().field_zip_local(p,n,d,m,o,z))));
      const entry=transfer(header,(p,n)=>binary(96,(o,z)=>blood().field_zip_entry(p,n,offset,o,z)));
      const record=new Blob([header,data]);
      local.push(record);directory.push(entry);
      offset+=record.size;length+=entry.length;
    },
    finish(){
      const end=binary(22,(p,n)=>blood().field_zip_end(local.length,offset,length,p,n));
      return new Blob([...local,...directory,end],{type:'application/zip'});
    }
  };
}
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const json=data=>encoder.encode(JSON.stringify(data,null,2));
export async function fieldArchive(data,hash,{request=fetch,onProgress=()=>{}}={}){
  if(typeof hash!=='string'||!text(hash,blood().retention_owner))throw Error('Wait for the design reference to load.');
  // Freeze the export to a point in time before starting the network work.
  const snapshot=structuredClone(data),files=fieldFiles(snapshot);
  return verifiedArchive(files,hash,fieldHandover(snapshot,hash,true),{request,onProgress},snapshot);
}
// BF-FIELD. The same Blood call selects whole PDFs and renders their links.
// Omit the private snapshot so neither records nor filenames enter the ZIP.
export async function tradeArchive(data,hash,options){
  const snapshot=structuredClone(data);
  const {sets,html}=tradeIndex(snapshot,hash,options?.context);
  if(!sets.length)throw Error('Add a current PDF set for this design before exporting trade sheets.');
  return verifiedArchive(sets.map(i=>snapshot.plans[i].file),hash,html,options);
}
// Callers supply validated metadata. Private register data and original file
// names are omitted from the manifest unless the full snapshot is requested.
export async function verifiedArchive(files,hash,html,{request=fetch,onProgress=()=>{}}={},snapshot=null){
  // The shared writer accepts only generated PDF/image paths even when
  // called outside the register and permit interfaces.
  files=structuredClone(files);
  validateAttachment(files,true);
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
    const length=res.headers.get('content-length');
    // Fetch exposes decoded bytes. A compressed Content-Length describes
    // transport size only, and chunked downloads may have no length at all.
    const decision=blood().field_download(res.status,!!res.body,res.headers.get('content-type')?.split(';')[0]===file.type,
      length!==null,res.headers.has('content-encoding'),Number(length),file.size);
    if(decision===1)throw Error('Could not retrieve file '+(i+1)+'. Check access to the original and retry.');
    if(decision)throw Error('File '+(i+1)+' has unexpected metadata. Check the source and retry.');
    const bytes=new Uint8Array(file.size),reader=res.body.getReader();
    let offset=0;
    try{
      for(;;){
        const chunk=await reader.read();
        if(chunk.done)break;
        if(!blood().service_frame(bytes.length,offset,chunk.value.byteLength,false)){
          await reader.cancel();
          throw Error('File '+(i+1)+' exceeds the recorded size.');
        }
        bytes.set(chunk.value,offset);
        offset+=chunk.value.byteLength;
      }
    }finally{reader.releaseLock()}
    if(!blood().service_frame(file.size,offset,0,true)||await digest(bytes)!==file.digest)
      throw Error('File '+(i+1)+' failed verification. Compare it with the original before exporting.');
    const path=fieldArchivePath(file);
    zip.add(path,bytes);
    manifest.files.push(snapshot?{path,...file}:{path,type:file.type,size:file.size,digest:file.digest});
    manifest.sha256[path]=file.digest;
  }
  zip.add('manifest.json',json(manifest));
  return zip.finish();
}
