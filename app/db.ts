import {env} from 'cloudflare:workers';
import {getChatGPTUser} from './chatgpt-auth';
import {digest} from '../domain/project.js';
export const validId=(id:unknown): id is string=>typeof id==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
export function json(data:unknown,status=200) {
  return Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer'}});
}
// Never serialize a provider message, file signature or scanner diagnostic.
export function unavailable(cause?:unknown){
  const code=(cause as {code?:unknown}|undefined)?.code;
  if(code==='STORAGE_LIMIT')return json({error:'Storage limit reached. Keep the draft and contact the administrator.'},507);
  if(code==='DOCUMENT_SCAN_REJECTED')return json({error:'The safety scan rejected this document. Do not open it. Contact the administrator.'},422);
  if(code==='DOCUMENT_SCAN_UNAVAILABLE')return json({error:'Document scanning is unavailable. No file was stored. Retry later.'},503);
  return json({error:'Project storage or verification is unavailable. Keep the draft and retry.'},503);
}
export async function owner(req:Request){
  const user=await getChatGPTUser();
  if(user)return digest(new TextEncoder().encode(user.userId));
  const host=new URL(req.url).hostname;
  return process.env.NODE_ENV==='development' && ['localhost','127.0.0.1','[::1]'].includes(host)
    ? 'local-preview' : null;
}

export function writeOK(req:Request){
  const origin=req.headers.get('origin');
  const site=req.headers.get('sec-fetch-site');
  return req.headers.get('x-fieldwork')==='1' &&
    (origin===null||origin===new URL(req.url).origin) && (site===null||site==='same-origin');
}

// Count actual bytes as they arrive. Content-Length alone does not bound a
// stream. Cancel before copying a chunk that exceeds the declared size or cap.
export async function readBounded(req:Request,limit:number,requireLength=false){
  const raw=req.headers.get('content-length');
  if((raw===null&&requireLength)||(raw!==null&&!/^[0-9]+$/.test(raw)))
    return json({error:'Invalid body length.'},400);
  const capacity=raw===null?limit:Number(raw);
  if(capacity>limit)return json({error:'Request too large.'},413);
  if(!req.body||!capacity)return json({error:'Missing body.'},400);
  const bytes=new Uint8Array(capacity);
  const reader=req.body.getReader();
  let size=0;
  try{
    while(true){
      const chunk=await reader.read();
      if(chunk.done)break;
      if(chunk.value.byteLength>capacity-size){
        await reader.cancel();
        return json({error:'Body exceeds size limit or declared length.'},413);
      }
      bytes.set(chunk.value,size);
      size+=chunk.value.byteLength;
    }
  }catch{
    return json({error:'Incomplete request body.'},400);
  }finally{
    reader.releaseLock();
  }
  if(raw!==null&&size!==capacity)return json({error:'Incomplete request body.'},400);
  return bytes.subarray(0,size);
}

export async function readJson(req:Request,limit:number){
  if(!/^application\/json(?:\s*;\s*charset=(?:utf-8|"utf-8"))?$/i.test(req.headers.get('content-type')||''))
    return json({error:'Expected application/json with UTF-8 encoding.'},415);
  const bytes=await readBounded(req,limit);
  if(bytes instanceof Response)return bytes;
  try{
    const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    if(value&&typeof value==='object'&&!Array.isArray(value))return value as Record<string,unknown>;
  }catch{
    return json({error:'Malformed JSON.'},400);
  }
  return json({error:'Expected a JSON object.'},400);
}
export async function list(user:string){
  const q=await env.DB!.prepare('SELECT project,title,MAX(rev) rev,saved FROM revisions WHERE owner=? GROUP BY project ORDER BY saved DESC').bind(user).all();
  return q.results;
}
export async function history(user:string,id:string){
  const q=await env.DB!.prepare('SELECT project,title,rev,saved,reason FROM revisions WHERE owner=? AND project=? ORDER BY rev DESC').bind(user,id).all();
  return q.results;
}
export async function latest(user:string,id:string,rev=0) {
  const sql='SELECT project,rev,saved,reason,data FROM revisions WHERE owner=? AND project=? '+(rev?'AND rev=? ':'')+'ORDER BY rev DESC LIMIT 1';
  const row=await env.DB!.prepare(sql).bind(user,id,...(rev?[rev]:[])).first<{project:string;rev:number;saved:string;reason:string;data:string}>();
  return row?{...row,data:JSON.parse(row.data)}:null;
}
export async function append(user:string,id:string,base:number,title:string,reason:string,data:string){
  // Conditional append in one SQL statement. Concurrent writers cannot overwrite each other.
  const saved=new Date().toISOString();
  const q=await env.DB!.prepare('INSERT INTO revisions(owner,project,rev,saved,title,reason,data) SELECT ?,?,?,?,?,?,? WHERE (SELECT COALESCE(MAX(rev),0) FROM revisions WHERE owner=? AND project=?) = ?').bind(user,id,base+1,saved,title,reason,data,user,id,base).run();
  return q.meta.changes?{project:id,rev:base+1,saved}:null;
}
