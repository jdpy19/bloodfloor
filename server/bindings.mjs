import {AsyncLocalStorage} from 'node:async_hooks';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const read=name=>readFileSync(new URL('../'+name,import.meta.url));
export default new WebAssembly.Module(read('engine/fieldwork.wasm'));
const context=new AsyncLocalStorage();
export const getChatGPTUser=()=>context.getStore()?.user;
export const env={
  get DB(){return context.getStore().DB},
  get BUCKET(){return context.getStore().BUCKET}
};

// The HTTP gate authenticates the sole owner before entering this context.
export function storage(filename){
  const db=new DatabaseSync(filename);
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  db.exec(read('drizzle/0000_even_newton_destine.sql').toString().replace('CREATE TABLE','CREATE TABLE IF NOT EXISTS'));
  db.exec('CREATE TABLE IF NOT EXISTS files (key TEXT PRIMARY KEY, body BLOB NOT NULL, metadata TEXT NOT NULL)');
  const DB={prepare(sql){
    const stmt=db.prepare(sql);
    return {bind(...args){
      return {
        first:()=>stmt.get(...args),
        all:()=>({results:stmt.all(...args)}),
        run:()=>({meta:stmt.run(...args)})
      };
    }};
  }};
  function readFile(key,head){
    const stmt=head?'length(body) AS size,metadata':'length(body) AS size,metadata,body';
    const row=db.prepare('SELECT '+stmt+' FROM files WHERE key=?').get(key);
    if(!row)return null;
    const meta=JSON.parse(row.metadata);
    if(!head&&createHash('sha256').update(row.body).digest('hex')!==meta.sha256)throw Error('File integrity error');
    return {...row,...meta};
  }
  const BUCKET={
    head:key=>readFile(key,true),
    get:key=>readFile(key,false),
    put(key,body,meta){
      if(createHash('sha256').update(body).digest('hex')!==meta.sha256)throw Error('Invalid digest');
      db.prepare('INSERT INTO files VALUES(?,?,?)').run(key,body,JSON.stringify(meta));
      return {size:body.length};
    }
  };
  const scope={DB,BUCKET,user:{userId:'local-owner'}};
  return {run:fn=>context.run(scope,fn),close:()=>db.close()};
}
