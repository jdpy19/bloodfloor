import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,writeFileSync,rmSync,symlinkSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {runRegulations} from './regulations-cli.mjs';
import index from './domain/regulations.json' with {type:'json'};

const link=index.documents.find(d=>d.format==='link');
const source={...link,id:'US-TEST',format:'pdf',page:2};
const fixture=Buffer.from('%PDF-1.6\nfixture');
const extract=(name,args,{input})=>{
  assert.equal(name,'pdftotext');
  assert.equal(args.at(-1),'-');
  assert.equal(args.at(-2),'-');
  assert(input.equals(fixture));
  return Buffer.from('private SETBACKS\f\fDrawing reference\f');
};
function setup(t){
  const root=mkdtempSync(join(tmpdir(),'bf-reg-'));
  t.after(()=>rmSync(root,{force:true,recursive:true}));
  const db=join(root,'archive.sqlite'),manifest=join(root,'input.json'),pdf=join(root,source.id+'.pdf');
  const set=records=>writeFileSync(manifest,JSON.stringify({version:1,documents:records}));
  const ingest=(runner=extract)=>runRegulations(['ingest',db,manifest,root],runner).trim();
  const read=(op,key,...args)=>runRegulations([op,db,key,...args]);
  const sql=stmt=>{
    const conn=new DatabaseSync(db);
    try{conn.exec(stmt)}finally{conn.close()}
  };
  set([link,source]);
  writeFileSync(pdf,fixture);
  return {db,root,manifest,pdf,set,ingest,read,sql};
}

test('catalogs keep immutable revisions, private originals and page locations separate from public metadata',t=>{
  const {manifest,ingest,read,set}=setup(t);
  const rev=ingest();
  assert.equal(ingest(assert.fail),rev);
  const out=read('export',rev);
  assert.doesNotMatch(out,/private SETBACKS|fixture|Drawing reference/);
  const data=JSON.parse(out);
  assert.equal(data.revision,rev);
  assert.equal(data.documents[1].pages,3);
  assert.equal(data.documents[1].searchable,2);
  writeFileSync(manifest,out);
  assert.equal(ingest(assert.fail),rev);
  assert.deepEqual(JSON.parse(read('search',rev,'setback')),{
    revision:rev,matches:[{id:source.id,page:1}],unreadable:[{id:source.id,page:2}]
  });
  assert.deepEqual(JSON.parse(read('search',rev,"%' OR 1=1")).matches,[]);
  assert(Buffer.from(read('get',rev,source.id)).equals(fixture));
  for(const args of [['get',rev,link.id],['get',rev,'../US-TEST'],['export','unknown'],['search',rev,' '],['search',rev,'X'.repeat(257)],['approve',rev],['search',rev,'A','B']]){
    assert.throws(()=>read(...args));
  }
  set([link,{...source,title:'New edition'}]);
  const second=ingest(assert.fail);
  assert.notEqual(second,rev);
  assert.equal(read('export',rev),out);
  assert.match(read('export',second),/New edition/);
});

test('invalid input, partial extraction, drift and damaged archives fail closed',t=>{
  const {ingest,read,sql,set,pdf,manifest}=setup(t);
  const rev=ingest();
  const out=JSON.parse(read('export',rev));
  const pinned=out.documents[1];
  for(const broken of [{...pinned,sha256:'0'.repeat(64)},{...pinned,pages:4},{...pinned,searchable:1},{...source,page:4},{...source,id:'../PATH'},{...source,approval:true}]){
    set([broken]);
    assert.throws(()=>ingest());
  }
  writeFileSync(manifest,JSON.stringify({...out,revision:'0'.repeat(64)}));
  assert.throws(()=>ingest());
  writeFileSync(manifest,Buffer.from([255]));
  assert.throws(()=>ingest());
  set([source]);
  writeFileSync(pdf,'<html>');
  assert.throws(()=>ingest());
  unlinkSync(pdf);
  symlinkSync(manifest,pdf);
  assert.throws(()=>ingest());
  unlinkSync(pdf);
  writeFileSync(pdf,'%PDF-NEW');
  assert.throws(()=>ingest(()=>Buffer.from('no page terminator')));
  assert.throws(()=>ingest(()=>Buffer.from('only one page\f')));
  assert.throws(()=>ingest(()=>{throw Error('timeout')}));
  writeFileSync(pdf,fixture);
  assert.deepEqual(JSON.parse(read('export',rev)),out);
  sql("UPDATE pages SET body='corrupt' WHERE page=1");
  assert.throws(()=>read('search',rev,'setback'));
  assert.throws(()=>ingest());
  sql("UPDATE pages SET body='private SETBACKS' WHERE page=1");
  assert.deepEqual(JSON.parse(read('export',rev)),out);
  sql("UPDATE originals SET pdf=x'01'");
  assert.throws(()=>read('export',rev));
  assert.throws(()=>read('get',rev,source.id));
  sql("UPDATE catalogs SET manifest='{}'");
  assert.throws(()=>read('export',rev));
});

test('offline CLI returns a revision and refuses wrong selections without disclosing private inputs',t=>{
  const {db,manifest,root,set}=setup(t);
  set([link]);
  const call=(...args)=>spawnSync(process.execPath,['regulations-cli.mjs',...args],{encoding:'utf8'});
  const saved=call('ingest',db,manifest,root);
  assert.equal(saved.status,0,saved.stderr);
  const key=saved.stdout.trim();
  assert.match(key,/^[a-f0-9]{64}$/);
  assert.deepEqual(JSON.parse(call('export',db,key).stdout).documents,[link]);
  const failed=call('export',db,'secret-key');
  assert.equal(failed.status,2);
  assert.equal(failed.stdout,'');
  assert.doesNotMatch(failed.stderr,/secret-key|bf-reg-/);
});
