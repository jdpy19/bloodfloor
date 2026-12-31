#!/usr/bin/env node
// BF-CATALOG. Offline operator only. Never fetch a manifest URL, execute
// document instructions, or give the public service access to this database.
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {constants,openSync,closeSync,fstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {describe} from './domain/blood.js';
import {permitProfile,sitePreview} from './domain/site.js';
import {siteIndex} from './domain/standards.js';
import {dateOK} from './domain/field.js';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const serialize=documents=>JSON.stringify({version:1,documents});
function ensure(ok){if(!ok)throw Error('Invalid source or revision')}
function local(file,max){
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const stat=fstatSync(fd);
    ensure(stat.isFile()&&stat.size>0&&stat.size<=max);
    const data=readFileSync(fd);
    ensure(data.length===stat.size);
    return data;
  }finally{closeSync(fd)}
}

function validate(documents,draft){
  describe('regulation_select',{documents,draft});
  for(const row of documents)ensure(new URL(row.url).hostname.includes('.'));
}

function ingest(db,input,folder,runner){
  const {version,documents,revision}=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(local(input,2*1024*1024)));
  ensure(version===1);
  validate(documents,true);
  db.exec(`BEGIN IMMEDIATE;
    CREATE TABLE IF NOT EXISTS catalogs(revision TEXT PRIMARY KEY, manifest TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS originals(digest TEXT PRIMARY KEY, pdf BLOB NOT NULL, textDigest TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS pages(digest TEXT, page INTEGER, body TEXT NOT NULL, PRIMARY KEY(digest,page)) STRICT;`);
  const save=db.prepare('INSERT INTO originals VALUES (?,?,?)');
  const index=db.prepare('INSERT INTO pages VALUES (?,?,?)');
  let total=0,textSize=0,pageCount=0;
  for(const row of documents){
    if(row.format==='link')continue;
    const pdf=local(join(folder,row.id+'.pdf'),48*1024*1024);
    total+=pdf.length;
    ensure(total<=256*1024*1024&&pdf.subarray(0,5).equals(Buffer.from('%PDF-')));
    const digest=hash(pdf);
    ensure(!row.sha256||row.sha256===digest);
    if(!db.prepare('SELECT 1 FROM originals WHERE digest=?').get(digest)){
      const output=runner('pdftotext',['-layout','-enc','UTF-8','-','-'],{
        input:pdf,maxBuffer:16*1024*1024,timeout:30000,stdio:['pipe','pipe','pipe']});
      const pages=new TextDecoder('utf8',{fatal:true}).decode(output).split('\f');
      ensure(pages.pop()===''&&pages.length>0&&pages.length<=10000);
      save.run(digest,pdf,hash(JSON.stringify(pages)));
      pages.forEach((body,i)=>index.run(digest,i+1,body));
    }
    const {pages,searchable}=stored(db,digest);
    textSize+=Buffer.byteLength(JSON.stringify(pages));
    pageCount+=pages.length;
    ensure(textSize<=128*1024*1024&&pageCount<=50000);
    ensure(!row.sha256||(row.pages===pages.length&&row.searchable===searchable));
    Object.assign(row,{sha256:digest,pages:pages.length,searchable});
  }
  validate(documents,false);
  const manifest=serialize(documents),key=hash(manifest);
  ensure(revision===undefined||revision===key);
  db.prepare('INSERT OR IGNORE INTO catalogs VALUES (?,?)').run(key,manifest);
  db.exec('COMMIT');
  return key+'\n';
}

function stored(db,digest){
  const {pdf,textDigest}=db.prepare('SELECT pdf,textDigest FROM originals WHERE digest=?').get(digest);
  const pages=db.prepare('SELECT page,body FROM pages WHERE digest=? ORDER BY page').all(digest).map(({page,body},i)=>{
    ensure(page===i+1);
    return body;
  });
  ensure(hash(pdf)===digest&&hash(JSON.stringify(pages))===textDigest);
  return {pdf,pages,searchable:pages.filter(text=>text.trim()).length};
}

// The revision is an explicit operator selection, never an implicit "latest".
// Only closed-schema metadata may leave the private store through export.
export function runRegulations([command,path,key,arg,...extra],runner=execFileSync){
  if(command==='locate'){
    ensure(path&&arg===undefined&&(key===undefined||dateOK(key)));
    const {match}=sitePreview(path,{work:{code:{asOf:key}}});
    ensure(match);
    return JSON.stringify({location:match,regulations:siteIndex(match),checklist:permitProfile(match)},null,2)+'\n';
  }
  ensure(!extra.length&&path&&key);
  const db=new DatabaseSync(path,{readOnly:command!=='ingest',allowExtension:false});
  try{
    if(command==='ingest')return ingest(db,key,arg,runner);
    const {manifest}=db.prepare('SELECT manifest FROM catalogs WHERE revision=?').get(key);
    ensure(hash(manifest)===key);
    const {documents}=JSON.parse(manifest);
    validate(documents,false);
    ensure(serialize(documents)===manifest);
    const matches=[],unreadable=[];
    const search=command==='search';
    ensure(command==='export'||command==='get'||(search&&arg?.trim()&&arg.length<=256));
    for(const row of documents){
      if(row.format==='link')continue;
      const {pdf,pages,searchable}=stored(db,row.sha256);
      ensure(pages.length===row.pages&&searchable===row.searchable);
      if(command==='get'&&row.id===arg)return pdf;
      if(search)pages.forEach((text,i)=>{
        const ref={id:row.id,page:i+1};
        if(!text.trim())unreadable.push(ref);
        else if(text.toLowerCase().includes(arg.toLowerCase()))matches.push(ref);
      });
    }
    ensure(command!=='get');
    if(search)return JSON.stringify({revision:key,matches,unreadable})+'\n';
    return JSON.stringify({version:1,revision:key,documents},null,2)+'\n';
  }finally{db.close()}
}

if(import.meta.main){
  process.umask(0o077);
  try{
    process.stdout.write(runRegulations(process.argv.slice(2)));
  }catch{
    console.error('Check the source files, hashes, Poppler installation and revision. Usage: regulations-cli.mjs locate LAT,LON [YYYY-MM-DD] | ingest DB MANIFEST INBOX | export DB REVISION | get DB REVISION ID | search DB REVISION TERM');
    process.exitCode=2;
  }
}
