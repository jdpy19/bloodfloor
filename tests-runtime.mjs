// Native Node TypeScript execution keeps V8 coverage attached to the actual route files.
// Replace only environment bindings, the Wasm loader and authenticated identity.
import {registerHooks} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const stub=source=>'data:text/javascript,'+encodeURIComponent(source);
const bindings={
  'cloudflare:workers':stub('export const env={}'),
  './chatgpt-auth':stub(`
    let current=null;
    export function setUser(id){current=id}
    export async function getChatGPTUser(){return current?{userId:current}:null}
  `),
  'fieldwork.wasm?module':stub("export default new WebAssembly.Module(Buffer.from('"+readFileSync('engine/fieldwork.wasm').toString('base64')+"','base64'))")
};
const hooks=registerHooks({resolve(specifier,context,next){
  if(specifier.endsWith('/db'))return next(specifier+'.ts',context);
  const key=specifier.endsWith('/fieldwork.wasm?module')?'fieldwork.wasm?module':specifier;
  if(Object.hasOwn(bindings,key))return {url:bindings[key],shortCircuit:true};
  return next(specifier,context);
}});
const projects=await import('./app/api/projects/route.ts');
const files=await import('./app/api/files/route.ts');
const mcp=await import('./app/mcp/route.ts');
const {env}=await import(bindings['cloudflare:workers']);
const {setUser}=await import(bindings['./chatgpt-auth']);
hooks.deregister();

const db=new DatabaseSync(':memory:');
db.exec(readFileSync('drizzle/0000_even_newton_destine.sql','utf8'));
env.DB={prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {
 first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:stmt.run(...args)})
}}}}};
const objects=new Map();
env.BUCKET={
  async put(key,body,headers){
    if(createHash('sha256').update(body).digest('hex')!==headers.sha256)throw Error('Checksum mismatch');
    const object={...headers,body:body.slice(),size:body.byteLength};
    objects.set(key,object);
    return object;
  },
  async get(key){return objects.get(key)},
  async head(key){return objects.get(key)}
};

export async function invoke(url,opts={}){
  const req=new Request(url,opts);
  const method=({'/api/projects':projects,'/api/files':files,'/mcp':mcp})[new URL(url).pathname];
  return method[req.method](req);
}
export {env,setUser};
