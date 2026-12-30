import {blood} from '../domain/blood.js';
import {AsyncLocalStorage} from 'node:async_hooks';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {scan} from './scanner.mjs';
import {accounting,policy} from './storage.mjs';

export {storageOptions} from './storage.mjs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url));
export default new WebAssembly.Module(read('engine/fieldwork.wasm'));
const digest=value=>createHash('sha256').update(value).digest('hex');
const context=new AsyncLocalStorage();
export const getChatGPTUser=()=>context.getStore()?.user;
export const env={
  get DB(){return context.getStore().DB},
  get BUCKET(){return context.getStore().BUCKET}
};

export function storage(filename,options={}){
  const config=policy(options);
  const db=new DatabaseSync(filename);
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  db.exec(read('drizzle/0000_even_newton_destine.sql').toString().replace('CREATE TABLE','CREATE TABLE IF NOT EXISTS'));
  db.exec('CREATE TABLE IF NOT EXISTS files (key TEXT PRIMARY KEY, body BLOB NOT NULL, metadata TEXT NOT NULL)');
  const {usage,healthy,write}=accounting(db,filename,config);
  const exists=db.prepare('SELECT 1 FROM files WHERE key=?');

  // AC-3. Only the HTTP authenticator supplies a principal. The local identity
  // retains its original namespace when the software is upgraded.
  function run(fn,principal){
    const scope=blood().store_principal(!!config.managed,typeof principal==='string'&&!!principal.trim());
    if(!scope)throw Error('Missing authenticated identity.');
    const userId=scope===2?'oidc:'+principal:'local-owner';
    const owner=digest(userId);
    const checked=new Set();
    function requireOwner(id){
      if(id!==owner)throw Error('Storage scope mismatch.');
    }
    // All revision reads bind the verified owner first. The conditional
    // insert also binds the owner in its independent revision predicate.
    const DB={prepare(sql){
      const stmt=db.prepare(sql);
      return {bind(...args){
        requireOwner(args[0]);
        return {
          first:()=>stmt.get(...args),
          all:()=>({results:stmt.all(...args)}),
          run:()=>write(owner,()=>{
            requireOwner(args[7]);
            // A maintenance run could interleave with asynchronous head()
            // checks. Files are immutable and IDs are never reused.
            for(const key of checked)if(!exists.get(key))throw Error('Document no longer available.');
            return {meta:stmt.run(...args)};
          })
        };
      }};
    }};
    function readFile(key,head){
      requireOwner(key.split('/')[0]);
      const stmt=head?'length(body) AS size,metadata':'length(body) AS size,metadata,body';
      const row=db.prepare('SELECT '+stmt+' FROM files WHERE key=?').get(key);
      if(!row)return null;
      const meta=JSON.parse(row.metadata);
      if(head)checked.add(key);
      else if(digest(row.body)!==meta.sha256)throw Error('File integrity error');
      return {...meta,...row};
    }
    const BUCKET={
      head:key=>readFile(key,true),
      get:key=>readFile(key,false),
      put(key,body,meta){
        // Keep a private copy across the asynchronous scan. Persist exactly
        // the bytes verified rather than the caller's mutable buffer.
        const bytes=Buffer.from(body);
        if(digest(bytes)!==meta.sha256)throw Error('Invalid digest');
        requireOwner(key.split('/')[0]);
        const metadata=JSON.stringify({...meta,uploadedAt:Date.now()});
        const persist=()=>write(owner,()=>{
          db.prepare('INSERT INTO files VALUES(?,?,?)').run(key,bytes,metadata);
          return {size:bytes.length};
        });
        return config.clamSocket?scan(config.clamSocket,bytes).then(persist):persist();
      }
    };
    return context.run({DB,BUCKET,user:{userId}},fn);
  }
  async function scanReady(){
    if(!config.clamSocket)return true;
    try{
      await scan(config.clamSocket,Buffer.from('Bloodfloor readiness probe'),2000);
      return true;
    }catch{
      return false;
    }
  }
  return {run,usage,healthy,scanReady,close:()=>db.close()};
}
