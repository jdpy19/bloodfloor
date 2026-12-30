import {env} from 'cloudflare:workers';
import {json,owner,readBounded,unavailable,validId,writeOK} from '../../db';
import {digest} from '../../../domain/project.js';

export const dynamic='force-dynamic';
const limit=12*1024*1024;
const signatures:Record<string,(s:string)=>boolean>={
  'application/pdf':s=>s.startsWith('%PDF-'),
  'image/png':s=>s.startsWith('\x89PNG\r\n\x1a\n'),
  'image/jpeg':s=>s.startsWith('\xff\xd8\xff'),
  'image/webp':s=>s.startsWith('RIFF')&&s.endsWith('WEBP')
};

function filename(value:string|null){
  // Keep a complete Unicode suffix and limit the encoded R2 metadata size.
  let result=(value||'').replace(/[\u0000-\u001f\u007f/\\\u202a-\u202e\u2066-\u2069]/g,'_').trim().slice(-180);
  result=result.replace(/^[\udc00-\udfff]/,'_');
  while(encodeURIComponent(result).length>768)result=result.slice(12).replace(/^[\udc00-\udfff]/,'_');
  return !result||/^\.+$/.test(result)?'document':result;
}

export async function GET(req:Request){
  try{
    const user=await owner(req);
    const query=new URL(req.url).searchParams;
    const id=query.get('id');
    if(!user||!validId(id)||query.getAll('id').length!==1)return json({error:'No access.'},403);
    const f=await env.BUCKET!.get(user+'/'+id);
    if(!f)return json({error:'Missing document.'},404);
    const type=f.httpMetadata?.contentType;
    const inline=type==='application/pdf'&&query.get('inline')==='1';
    const name=(f.customMetadata?.name||'evidence').replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
    return new Response(f.body as unknown as ReadableStream,{headers:{
      'Content-Type':type&&Object.hasOwn(signatures,type)?type:'application/octet-stream',
      'Content-Security-Policy':inline?"frame-ancestors 'self'; default-src 'none'; object-src 'self' blob:; base-uri 'none'; form-action 'none'":"sandbox; default-src 'none'; frame-ancestors 'none'",
      'Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer',
      'Content-Length':String(f.size),
      'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store',
      'Content-Disposition':(inline?'inline':'attachment')+"; filename*=UTF-8''"+name
    }});
  }catch(error){
    return unavailable(error);
  }
}

export async function POST(req:Request){
  try{
    const user=await owner(req);
    if(!user||!writeOK(req))return json({error:'Sign in to add evidence.'},403);
    const type=req.headers.get('content-type')||'';
    if(!Object.hasOwn(signatures,type))return json({error:'Use a JPG, PNG, WebP or PDF up to 12 MiB.'},415);
    const bytes=await readBounded(req,limit,true);
    if(bytes instanceof Response)return bytes;
    // These prefix checks catch format mistakes. They do not establish file safety.
    if(bytes.byteLength<12||!signatures[type](String.fromCharCode(...bytes.subarray(0,12))))
      return json({error:'Document signature does not match the file type.'},422);
    const id=crypto.randomUUID(),sha=await digest(bytes);
    const name=filename(new URL(req.url).searchParams.get('name'));
    const saved=await env.BUCKET!.put(user+'/'+id,bytes,{sha256:sha,httpMetadata:{contentType:type},customMetadata:{digest:sha,name:encodeURIComponent(name)}});
    if(!saved||saved.size!==bytes.byteLength)return unavailable();
    return json({id,name,digest:sha,size:bytes.byteLength,type},201);
  }catch(error){
    return unavailable(error);
  }
}
