// BF-PERMIT, BF-TRACE. Use independent office and source expectations at
// known interior locations. All attachments are synthetic and kept in memory.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {describe} from './domain/blood.js';
import {basis,starter} from './domain/project.js';
import {coord,categories} from './domain/contract.js';
import {resolveSite} from './domain/site.js';
import {checkProject,publicReview,permitReview} from './domain/review.js';
import {load} from './domain/verify.js';
import {permitPreview,permitArchive} from './domain/permit.js';
import {regulations} from './domain/standards.js';

const verify=await load(readFileSync('public/fieldwork.wasm'));
const sources=new Map(regulations.documents.map(r=>[r.id,r.url]));
const indy='MAR-INDY-PLAN';
const points=[
  ['Hamilton County',40.145903,-85.929366,'HAM-PERMIT'],
  ['Arcadia',40.174168,-86.019960,'HAM-ARC-FORMS'],
  ['Atlanta',40.214245,-86.025904,'HAM-ATL-CONS'],
  ['Carmel',39.963498,-86.121736,'HAM-CAR-APPLY'],
  ['Cicero',40.123729,-86.023775,'HAM-CIC-PERMIT'],
  ['Fishers',39.943503,-85.942549,'HAM-FIS-BLD'],
  ['Noblesville',40.044708,-86.001106,'NOB-PERMIT'],
  ['Sheridan',40.158901,-86.185070,'HAM-SHE-UDO'],
  ['Westfield',40.029443,-86.146302,'HAM-WES-SUBMIT'],
  ['Beech Grove',39.715943,-86.087834,'MAR-BEECH-OFFICE'],
  ['Clermont',39.814250,-86.322301,indy],
  ['Crows Nest',39.857207,-86.167486,indy],
  ['Cumberland',39.777956,-85.966654,indy,'2026-12-31'],
  ['Cumberland',39.777956,-85.966654,'MAR-CUMB-CODE','2027-01-01'],
  ['Homecroft',39.669533,-86.128918,indy],
  ['Indianapolis',39.703277,-86.200089,indy],
  ['Lawrence',39.867710,-85.980592,'MAR-LAW-OFFICE'],
  ['Meridian Hills',39.890217,-86.157617,indy],
  ['North Crows Nest',39.867070,-86.162441,indy],
  ['Rocky Ripple',39.847914,-86.175010,indy],
  ['Southport',39.660858,-86.115977,'MAR-SOUTH-REVIEW'],
  ['Speedway',39.791169,-86.242860,'MAR-SPEED-PERMIT'],
  ['Spring Hill',39.834491,-86.193465,indy],
  ['Warren Park',39.785404,-86.053868,indy],
  ['Williams Creek',39.900755,-86.150401,indy],
  ['Wynnedale',39.832592,-86.200272,indy]
];
const original=Buffer.from('%PDF-1.7\nSynthetic test fixture\n%%EOF\n');
const sha=createHash('sha256').update(original).digest('hex');
const file={id:'bfb00001-b084-4a02-8871-4c5dd44bd178',name:'private-file.pdf',type:'application/pdf',size:original.length,digest:sha};
const path='files/'+file.id+'.pdf';
const page=7;
const plan=hash=>({title:'private-set',edition:'private-edition',date:'2025-03-10',basis:hash,replaces:null,
  file,pages:[{page,code:'A101',title:'private-sheet'}]});
const avoidFetch={request:()=>assert.fail('Unexpected original file request')};
async function fixture(latitude,longitude,asOf='2026-12-30'){
  const d={...starter(),site:{latitude,longitude},notes:'private-brief'};
  d.work=coord(d);
  const code=d.work.code;
  code.scope='new';
  code.asOf=asOf;
  d.jurisdiction=resolveSite(d).candidate;
  const hash=await basis(d);
  d.work.field.plans=[plan(hash)];
  // Link every possible category to the same PDF. Only the specific office
  // collection may enter the transmittal, and its file must appear just once.
  code.documents=Object.fromEntries(Object.keys(categories).map(key=>[key,{set:file.id,page}]));
  return {d,hash};
}

for(const [place,lat,lon,lead,when='2026-12-30'] of points){
  test('permit packet, source and review agree for '+place+' on '+when,async()=>{
    const {d,hash}=await fixture(lat,lon,when);
    const office=lead==='HAM-PERMIT'?place:lead==='NOB-PERMIT'?'City of Noblesville':
      lead===indy?'Indianapolis, Indiana':place+', Indiana';
    assert.equal(d.jurisdiction,office);
    const report=checkProject(d,hash,verify),code=report.code;
    assert.equal(report.allowedToBuild,false);
    assert.equal(code.jurisdiction,office);
    assert.equal(code.permits.confirmed,true);
    assert.equal(code.permits.approval,false);
    assert.ok(code.location.sources.includes(lead));
    const link=sources.get(lead);
    assert.ok(link);
    assert.equal(code.office,link);
    const actions=code.permits.groups.flatMap(g=>g.items);
    assert.ok(actions.some(r=>r.region===place+', Indiana'));
    for(const row of actions){
      assert.ok(code.location.sources.includes(row.source),row.source);
      assert.equal(row.url,sources.get(row.source));
    }
    const docs=code.checks.filter(c=>c.category);
    assert.ok(docs.length>0);
    assert.deepEqual(docs.map(c=>c.category).sort(),[...new Set(actions.map(r=>r.category).filter(Boolean))].sort());
    for(const doc of docs){
      const required=actions.some(r=>r.category===doc.category&&r.mode==='required');
      assert.equal(doc.conditional,!required);
    }
    assert.ok(docs.every(c=>c.linked&&c.url===link&&c.state!=='pass'));
    const index=publicReview(report).standards;
    assert.deepEqual(index.unmapped,[]);
    assert.equal(index.permits.count,actions.length);
    assert.ok(index.permits.open>0);
    if(!['HAM-PERMIT','NOB-PERMIT'].includes(lead)){
      assert.ok(index.findings.every(r=>!r.sources.some(s=>['NOB-PERMIT','NOB-INSPECT','HAM-PERMIT'].includes(s))));
    }
    assert.doesNotMatch(JSON.stringify(index),/private-(brief|file|set|edition|sheet)|bfb00001/);
    const preview=permitPreview(d,hash);
    assert.equal(preview.link,link);
    assert.equal(preview.authority,office);
    assert.deepEqual(preview.files,[file]);
    assert.equal(preview.rows.length,docs.length);
    for(const [i,row] of preview.rows.entries()){
      assert.equal(row.category,lead==='HAM-PERMIT'&&docs[i].category==='site'?'Scaled site plan':categories[docs[i].category]);
      assert.equal(row.conditional,docs[i].conditional);
      assert.equal(row.status,'Included');
      assert.equal(row.path,path);
      assert.equal(row.page,page);
    }
    let requests=0;
    const result=await permitArchive(d,hash,{request:url=>{
      requests++;
      assert.equal(url,'/api/files?id='+file.id);
      return new Response(original,{headers:{'content-type':file.type}});
    }});
    assert.equal(requests,1);
    assert.equal(result.type,'application/zip');
    const text=await result.text();
    assert.ok(text.includes('href="'+link+'"'));
    assert.ok(text.includes('href="'+path+'#page='+page+'"'));
    assert.match(text,/No submission or approval/);
    assert.doesNotMatch(text,/private-|records\.json/);
    const render=url=>describe('permit_transmittal',[office,url,when,hash,preview.rows,[[path,file.size,sha]]]);
    assert.ok(render(link).includes(link));
    assert.throws(()=>render(sources.get(lead===indy?'HAM-PERMIT':indy)));
    assert.throws(()=>render(link+'-unverified'));
  });
}

test('changed map location, mismatched office and invalidated sheet editions prevent a mapped transfer',async()=>{
  const {d,hash}=await fixture(39.943503,-85.942549);
  const location={...d,site:{latitude:39.963498,longitude:-86.121736}};
  for(const moved of [location,{...d,jurisdiction:'City of Noblesville'},{...d,site:{latitude:39.79139145,longitude:-86.22568755}}]){
    assert.deepEqual(permitPreview(moved,hash),{files:[],rows:[]});
    await assert.rejects(()=>permitArchive(moved,hash,avoidFetch),/Link at least one/);
  }
  const shifted={...d,site:{...d.site,latitude:d.site.latitude+0.00001}};
  await assert.rejects(()=>permitArchive(shifted,hash,avoidFetch),/design changed/);
  const freshHash=await basis(shifted);
  assert.ok(permitPreview(shifted,freshHash).rows.every(r=>r.status==='Stale design'));
  await assert.rejects(()=>permitArchive(shifted,freshHash,avoidFetch),/Link at least one/);
  d.work.field.plans.push({...plan(hash),replaces:file.id,file:{...file,id:'bfb00002-b084-4a02-8871-4c5dd44bd178',digest:'1'.repeat(64)}});
  assert.ok(permitPreview(d,hash).rows.every(r=>r.status==='Superseded'));
  await assert.rejects(()=>permitArchive(d,hash,avoidFetch),/Link at least one/);
});

test('a change in Cumberland routing cannot reuse a previously confirmed Indianapolis packet',async()=>{
  const {d,hash}=await fixture(39.777956,-85.966654,'2026-12-31');
  assert.equal(d.jurisdiction,'Indianapolis, Indiana');
  for(const asOf of ['','2027-01-01']){
    d.work.code.asOf=asOf;
    assert.deepEqual(permitPreview(d,hash),{files:[],rows:[]});
    await assert.rejects(()=>permitArchive(d,hash,avoidFetch),/Link at least one/);
  }
});

test('a removed PDF page never substitutes another sheet from the same current file',async()=>{
  const {d,hash}=await fixture(39.943503,-85.942549);
  d.work.field.plans[0].pages[0].page=page+1;
  const preview=permitPreview(d,hash);
  assert.ok(preview.rows.length>0);
  assert.ok(preview.rows.every(row=>row.status==='Missing sheet'&&!row.path));
  assert.deepEqual(preview.files,[]);
  const review=permitReview(d,hash);
  assert.ok(review.rows.length>0&&review.rows.every(r=>r.status!==2&&!r.sheet&&!r.include));
  const steps=review.permits.groups.flatMap(g=>g.items).filter(r=>r.category);
  assert.ok(steps.length>0&&steps.every(r=>r.status==='Missing sheet'));
  await assert.rejects(()=>permitArchive(d,hash,avoidFetch),/Link at least one/);
  assert.throws(()=>checkProject(d,hash,verify),/indexed plan sheet/);
});

test('a mapped ZIP excludes the deed and all unlinked files while retaining both selected whole PDFs',async()=>{
  const {d,hash}=await fixture(39.943503,-85.942549);
  const bytes=Buffer.from('%PDF-1.7\nConstruction drawing test\n%%EOF\n');
  const construction={...file,id:'bfb00003-b084-4a02-8871-4c5dd44bd178',
    digest:createHash('sha256').update(bytes).digest('hex'),size:bytes.length};
  const deed={...file,id:'bfb00004-b084-4a02-8871-4c5dd44bd178',digest:'2'.repeat(64)};
  const omitted={...file,id:'bfb00005-b084-4a02-8871-4c5dd44bd178',digest:'3'.repeat(64)};
  d.work.field.plans.push(...[deed,omitted,construction].map(pdf=>({...plan(hash),file:pdf})));
  d.work.code.documents.construction={set:construction.id,page};
  d.work.code.documents.deed={set:deed.id,page};
  const requested=[];
  const archive=await permitArchive(d,hash,{request:url=>{
    requested.push(url);
    return new Response(url.endsWith(file.id)?original:bytes,{headers:{'Content-Type':file.type}});
  }});
  assert.deepEqual(requested,[file,construction].map(f=>'/api/files?id='+f.id));
  const text=await archive.text();
  for(const pdf of [file,construction])assert.ok(text.includes('href="files/'+pdf.id+'.pdf#page=7"'));
  for(const pdf of [deed,omitted])assert.ok(!text.includes(pdf.id));
});
