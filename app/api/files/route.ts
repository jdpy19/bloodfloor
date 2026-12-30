import {env} from 'cloudflare:workers';
import {json,problem,owner,units,readBounded,unavailable,validId,writeOK} from '../../db';
import {blood,text,vector,outVector,render} from '../../../domain/blood.js';
import {digest} from '../../../domain/project.js';

export const dynamic='force-dynamic';

const media=(type:unknown)=>typeof type==='string'?text(type,blood().service_type):0;
function filename(value:string|null){
  const [length,...chars]=vector(units(value??''),(p,n)=>outVector(181,(o,m)=>blood().service_filename(p,n,o,m)));
  return String.fromCharCode(...chars.slice(0,length))||'document';
}

export async function GET(req:Request){
  try{
    const user=await owner(req);
    const query=new URL(req.url).searchParams;
    const id=query.get('id');
    if(!user||!validId(id)||query.getAll('id').length!==1)return problem('download');
    const f=await env.BUCKET!.get(user+'/'+id);
    if(!f)return problem('missing');
    const kind=media(f.httpMetadata?.contentType);
    const inline=query.get('inline')==='1';
    const headers=JSON.parse(text(f.customMetadata?.name??'',(p,n)=>
      render((o,m)=>blood().service_headers(kind,inline,p,n,o,m),1280)));
    return new Response(f.body as unknown as ReadableStream,{headers:{...headers,'Content-Length':String(f.size)}});
  }catch(error){
    return unavailable(error);
  }
}

export async function POST(req:Request){
  try{
    const user=await owner(req);
    if(!user||!writeOK(req))return problem('upload');
    const type=req.headers.get('content-type')||'';
    const kind=media(type);
    if(!kind)return problem('media');
    const bytes=await readBounded(req,blood().service_limit(1),true);
    if(bytes instanceof Response)return bytes;
    // These prefix checks catch format mistakes. They do not establish file safety.
    if(!vector(bytes.subarray(0,12),(p,n)=>blood().service_signature(kind,p,n)))
      return problem('signature');
    const id=crypto.randomUUID(),sha=await digest(bytes);
    const name=filename(new URL(req.url).searchParams.get('name'));
    const saved=await env.BUCKET!.put(user+'/'+id,bytes,{sha256:sha,httpMetadata:{contentType:type},customMetadata:{digest:sha,name:encodeURIComponent(name)}});
    const actual=typeof saved?.size==='number'?saved.size:NaN;
    const receipt=text(JSON.stringify({id,name,digest:sha,size:bytes.byteLength,type}),(p,n)=>
      render((o,m)=>blood().service_receipt(p,n,actual,o,m),1024));
    return json(JSON.parse(receipt),201);
  }catch(error){
    return unavailable(error);
  }
}
