// BF-CATALOG. The index is reproducible evidence for discovery. A matching
// office, document or date must never grant construction authority.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import catalog from './domain/regulations.json' with {type:'json'};
import {describe} from './domain/blood.js';
import {selectRegulations} from './domain/standards.js';

const link={
  id:'TEST-STATE',level:'state',jurisdiction:'Example State',kind:'Register',
  topic:'Permitting',title:'Example list',edition:'First edition',
  url:'https://agency.example/records',locator:'Part 4',scope:'Sample only',
  checked:'2025-01-10',effective:'',until:'',format:'link',sha256:'',page:0,pages:0,searchable:0
};
const pdf={
  ...link,id:'TEST-COUNTY',level:'county',jurisdiction:'Example County, Example State',
  url:'https://agency.example/source.pdf',effective:'2024-02-29',until:'2025-01-01',
  format:'pdf',page:2,pages:3,searchable:2,sha256:'a3'.repeat(32)
};
const city={...pdf,id:'TEST-CITY',level:'city',jurisdiction:'Sample City, Example State',searchable:0};
const select=(documents,query='',office='',day='2024-03-01')=>selectRegulations({documents},query,office,day);
const invalid=/Invalid Blood output length/;

test('the offline index binds every document to its revision and exposes all three Indiana levels',()=>{
  const {documents}=catalog;
  const revision=createHash('sha256').update(JSON.stringify({version:1,documents})).digest('hex');
  assert.deepEqual(catalog,{version:1,revision,documents});
  assert.deepEqual(select(documents).map(r=>r.source),documents);
  for(const [id,level,office] of [
    ['IN-IRC','state','Indiana'],
    ['HAM-UDO','county','Hamilton County, Indiana'],
    ['NOB-UDO','city','Noblesville, Indiana']
  ]){
    const rows=select(documents,'',office);
    assert.ok(rows.some(r=>r.source.id===id));
    assert.ok(rows.every(r=>r.source.jurisdiction===office && r.source.level===level));
  }
  const [icc]=select(documents,'IN-ICC');
  assert.equal(icc.source.format,'link');
  assert.equal(icc.source.searchable,0);
  assert.equal(select(documents,'675 IAC 14-4.4','Indiana','2019-12-25')
    .find(r=>r.source.id==='IN-IRC').period,'Before the listed start date');
});

test('new authorities are data and each filter is independent of parent geography',()=>{
  const documents=[link,pdf,city];
  assert.deepEqual(select(documents,'','Unknown'),[]);
  assert.deepEqual(select(documents,'','Example County'),[]);
  assert.deepEqual(select(documents,'Test-City',pdf.jurisdiction),[]);
  for(const row of documents){
    for(const query of ['','  pArT 4  ',row.id.toLowerCase(),row.level,row.topic,row.scope,row.kind,row.title,row.edition]){
      assert.deepEqual(select(documents,query,row.jurisdiction).map(r=>r.source),[row]);
    }
  }
  assert.deepEqual(select(documents,'ExAmPlE sTaTe').map(r=>r.source),documents);
  assert.deepEqual(select(documents,'agency.example'),[]);
});

test('the project date annotates every edition with an inclusive start and exclusive end',()=>{
  const period=(day,row=pdf)=>select([row],'','',day)[0].period;
  for(const day of ['',null,'2023-02-29','2024-04-31','2024-03-01T00:00:00Z']){
    assert.equal(period(day),'Project date unconfirmed');
  }
  assert.equal(period('2024-02-28'),'Before the listed start date');
  assert.equal(period('2024-02-29'),'Check amendments and applicability');
  assert.equal(period('2024-12-31'),'Check amendments and applicability');
  assert.equal(period('2025-01-01'),'Past the listed end date');
  assert.equal(period('2025-01-10',link),'Effective date unconfirmed');
  assert.equal(period('2025-01-10',{...link,until:'2025-01-10'}),'Past the listed end date');
  assert.equal(period('2025-01-10',{...pdf,until:''}),'Check amendments and applicability');
});

test('Blood rejects duplicate IDs, unknown fields and invalid records even when filtered out',()=>{
  const rows=Array.from({length:512},(_,i)=>({...link,id:'IDX-'+i}));
  assert.equal(select(rows).length,512);
  for(const docs of [[],null,{},[null],[link,city,{...pdf,id:link.id}],[...rows,pdf]]){
    assert.throws(()=>select(docs,'hidden'),invalid);
  }
  for(const patch of [
    {id:''},{id:'a'},{id:'../A'},{id:'A'.repeat(65)},{level:'township'},{scope:' '},
    {title:'b'.repeat(481)},{topic:5},{fullText:'private'},{approval:true},{edition:undefined},
    {checked:''},{checked:'1900-02-29'},{effective:null},{until:0},{until:'2024-02-29'},
    {until:'2024-02-28'},{effective:'2024-01-32'},{until:'2025-13-01'},
    {format:'html'},{page:0},{page:4},{pages:10001},{pages:-1},{page:1.5},
    {searchable:4},{searchable:-1},{searchable:null},{searchable:undefined},
    {sha256:null},{sha256:''},{sha256:'A'.repeat(64)},{sha256:'1'.repeat(63)}
  ]){
    assert.throws(()=>select([link,{...pdf,...patch}],'',link.jurisdiction),invalid,JSON.stringify(patch));
  }
  for(const patch of [{searchable:1},{page:1},{pages:1},{sha256:pdf.sha256}]){
    assert.throws(()=>select([{...link,...patch}]),invalid);
  }
  const limit={...pdf,id:'A'.repeat(64),title:'b'.repeat(480),page:10000,pages:10000,searchable:10000};
  assert.equal(select([limit]).length,1);
  const documents=[{...pdf,sha256:'',pages:0,searchable:0}];
  assert.throws(()=>select(documents),invalid);
  assert.deepEqual(JSON.parse(describe('regulation_select',{documents,draft:true})),[[0,'Project date unconfirmed']]);
});

const view=rows=>describe('standards_view',{
  codes:true,meta:{jurisdiction:'Project office',asOf:'2024-03-01'},rows,
  offices:[link.jurisdiction,pdf.jurisdiction,city.jurisdiction],query:'',office:''
});

test('unsafe source links fail validation and cannot be rendered by bypassing the selector',()=>{
  const boundary='https://agency.example/'.padEnd(1024,'a');
  const hostname='agency-2.'+'a'.repeat(63)+'.gov';
  const maxHost=('a'.repeat(63)+'.').repeat(3)+'b'.repeat(61);
  for(const url of [boundary,'https://'+hostname,'https://'+maxHost+'/a']){
    assert.equal(select([{...link,url}]).length,1);
  }
  for(const url of [
    '',boundary+'a','javascript:alert(1)','http://agency.example/','https:///file',
    'https://user:pass@agency.example/file','https://agency.example\\file',
    'https://agency.example/a b','https://agency.example/#token',
    'https://localhost/doc','https://127.0.0.1/','https://[::1]/','https://agency.example:80/',
    'https://.../','https://.example/','https://a..b/','https://a.example./',
    'https://-abc.example/path','https://abc-.example/path','https://a.-b.example/path',
    'https://agency.c','https://agency.123','https://'+'a'.repeat(64)+'.gov/',
    'https://'+maxHost+'b/a','https://agency.example?language_id=1',
    'https://agency.example/file?language_id=1','https://agency.example/file?token=private',
    'https://agency.example/file?language_id=1&token=private'
  ]){
    const source={...link,url};
    assert.throws(()=>select([source]),invalid,url);
    assert.throws(()=>view([{source,period:''}]),invalid,url);
  }
});

test('the native browser preserves page links, capture evidence and limits on extracted text',()=>{
  const tree=JSON.parse(view(select([link,pdf,city])));
  assert.equal(tree[0],'section');
  const cards=tree.slice(2).filter(node=>node[0]==='details');
  assert.deepEqual(cards.map(node=>node[1].key),[link.id,pdf.id,city.id]);
  const [reference,indexed,scan]=cards.map(node=>JSON.stringify(node));
  assert.match(reference,/Link only/);
  assert.ok(reference.includes(link.url));
  assert.doesNotMatch(reference,/#page=|SHA-256/);
  assert.match(indexed,/PDF indexed/);
  assert.ok(indexed.includes(pdf.url+'#page=2'));
  assert.ok(indexed.includes(pdf.sha256));
  assert.match(indexed,/2 of 3 pages have extracted text/);
  assert.match(indexed,/Ends before/);
  assert.match(scan,/PDF · read visually/);
  assert.match(scan,/0 of 3 pages have extracted text/);
  assert.match(view([]),/No matching sources/);
  assert.match(view([]),/No result authorizes construction/);
});
