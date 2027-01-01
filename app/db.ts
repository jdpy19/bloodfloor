import {env} from 'cloudflare:workers';
import {getChatGPTUser} from './chatgpt-auth';
import {digest} from '../domain/project.js';
import {blood,text,outText} from '../domain/blood.js';
import {load} from '../domain/verify.js';
import wasm from '../engine/fieldwork.wasm?module';

// Install the checked ABI before any route can authorize, parse or save.
export const engine=await load(wasm);
export const units=(s:string)=>Array.from({length:s.length},(_,i)=>s.charCodeAt(i));
export const validId=(id:unknown): id is string=>typeof id==='string'&&!!text(id,blood().service_id);
export function json(data:unknown,status=200) {
  return Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer'}});
}
// BF-ACCESS. Only closed error codes cross this boundary. The scanner,
// database and credential provider do not supply response text.
export function problem(key:string,context=''){
  const [status,error]=text(key,(k,m)=>text(context,(p,n)=>outText(320,(o,z)=>blood().service_problem(k,m,p,n,o,z))));
  return json({error},status);
}
export function unavailable(cause?:unknown){
  const code=(cause as {code?:unknown}|undefined)?.code;
  return problem('storage',typeof code==='string'?code:'');
}
export async function owner(req:Request){
  const user=await getChatGPTUser();
  if(user)return digest(new TextEncoder().encode(user.userId));
  const host=new URL(req.url).hostname;
  return text(host,(p,n)=>blood().service_preview(process.env.NODE_ENV==='development',p,n))
    ? 'local-preview' : null;
}

export function writeOK(req:Request){
  const origin=req.headers.get('origin');
  const site=req.headers.get('sec-fetch-site');
  return !!blood().service_write(req.headers.get('x-fieldwork')==='1',
    origin===null||origin===new URL(req.url).origin,site===null||site==='same-origin');
}

// Count actual bytes as they arrive. Content-Length alone does not bound a
// stream. Cancel before copying a chunk that exceeds the declared size or cap.
export async function readBounded(req:Request,limit:number,requireLength=false){
  const raw=req.headers.get('content-length');
  const capacity=text(raw??'',(p,n)=>blood().service_capacity(p,n,raw!==null,requireLength,!!req.body,limit));
  if(capacity===-1)return problem('length');
  if(capacity===-2)return problem('large');
  if(capacity<=0)return problem('empty');
  const bytes=new Uint8Array(capacity);
  const reader=req.body!.getReader();
  let size=0;
  try{
    while(true){
      const chunk=await reader.read();
      if(chunk.done)break;
      if(!blood().service_frame(capacity,size,chunk.value.byteLength,false)){
        await reader.cancel();
        return problem('overflow');
      }
      bytes.set(chunk.value,size);
      size+=chunk.value.byteLength;
    }
  }catch{
    return problem('incomplete');
  }finally{
    reader.releaseLock();
  }
  if(!blood().service_frame(capacity,size,0,raw!==null))return problem('incomplete');
  return bytes.subarray(0,size);
}

export async function readJson(req:Request,limit:number){
  if(!text((req.headers.get('content-type')||'').toLowerCase(),blood().service_json))
    return problem('charset');
  const bytes=await readBounded(req,limit);
  if(bytes instanceof Response)return bytes;
  try{
    const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    if(value&&typeof value==='object'&&!Array.isArray(value))return value as Record<string,unknown>;
  }catch{
    return problem('syntax');
  }
  return problem('object');
}
export async function list(user:string){
  // Select only the current links. Do not send geometry or notes to the project picker.
  const q=await env.DB!.prepare(`
    SELECT project,title,rev,saved,json_extract(data,'$.concept') AS concept,
      json_type(data,'$.work.model') AS geometry,
      CASE WHEN json_extract(data,'$.kind')='development' THEN (
        SELECT json_group_array(json_extract(feature.value,'$.project'))
        FROM json_each(data,'$.development.features') AS feature
        WHERE json_type(feature.value,'$.project')='text'
      ) END AS children
    FROM revisions JOIN (
      SELECT owner,project,MAX(rev) AS rev FROM revisions WHERE owner=? GROUP BY owner,project
    ) USING(owner,project,rev) ORDER BY saved DESC`).bind(user)
    .all<{project:string;title:string;rev:number;saved:string;concept:string|null;geometry:string|null;children:string|null}>();
  return q.results.map(({children,geometry,concept,...row})=>children===null?
    {...row,kind:'house',...(concept?{concept,modeled:geometry==='object'}:{})}:{...row,kind:'development',children:JSON.parse(children)});
}
// BF-HISTORY. Types are immutable. Check the first revision of each
// distinct link under this owner without reading the home into the plan.
export async function ownsHouses(user:string,ids:string[]){
  const row=await env.DB!.prepare(`
    SELECT count(*) AS n FROM revisions
    WHERE owner=? AND project IN (SELECT value FROM json_each(?))
      AND rev=1 AND json_type(data,'$.kind') IS NULL`).bind(user,JSON.stringify(ids)).first<{n:number}>();
  return row!.n===ids.length;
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
  const saved=new Date().toISOString(),rev=blood().service_next(base);
  const q=await env.DB!.prepare('INSERT INTO revisions(owner,project,rev,saved,title,reason,data) SELECT ?,?,?,?,?,?,? WHERE (SELECT COALESCE(MAX(rev),0) FROM revisions WHERE owner=? AND project=?) = ? AND ?>0').bind(user,id,rev,saved,title,reason,data,user,id,base,rev).run();
  return q.meta.changes?{project:id,rev,saved}:null;
}
