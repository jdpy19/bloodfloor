import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load,verify} from './domain/verify.js';
import {basis,digest,validate,starter,propose,tasks} from './domain/project.js';
import {modelReport,repeatMember,roofRise} from './domain/model.js';
import {seedEngineering,engineeringReport,addEngineeringRow,validateEngineering} from './domain/engineering.js';
import {coord,currentModel,withCoord} from './domain/contract.js';
import {permitPreview} from './domain/permit.js';
import {progress} from './domain/stages.js';
import {inspectBuilding} from './domain/intake.js';
import {compareDimension} from './domain/asbuilt.js';
import {previewProposal} from './domain/proposals.js';
import {checkProject,publicReview} from './domain/review.js';
import {appendField,fieldHandover,fieldRows} from './domain/field.js';
import {verifiedArchive} from './domain/fieldArchive.js';

const wasm=readFileSync(new URL('./public/fieldwork.wasm',import.meta.url));
const inspect=await load(new WebAssembly.Module(wasm));
const initial=()=>currentModel(starter());
const scoped=()=>{
  const d={...starter(),jurisdiction:'Hamilton County'};
  return withCoord(d,{code:{...coord(d).code,scope:'new',asOf:'2024-01-01'}});
};
const file=n=>({id:'b402b99c-879a-4256-b5e7-'+String(n).padStart(12,'0'),size:128,type:'application/pdf',name:'Private name '+n,digest:n.toString(16).repeat(64)});
const plan=(basis,n,replaces=null)=>({basis,file:file(n),edition:'Revision '+n,date:'2024-01-01',title:'Private set '+n,pages:[{page:1,code:'A',title:'Plan A'}],replaces});
const observation=basis=>({basis,by:'QA',date:'2024-01-01',note:'Synthetic measurement',file:null});
const member={id:'J1',level:'L1',axis:'Y',length:72,x:12,y:14,z:97,width:3,depth:9,count:2,spacing:18,spec:'Test only',type:'Beam'};
const find=(report,id)=>{
  const result=report.checks.find(c=>c.id===id);
  assert.ok(result,'Missing '+id);
  return result;
};
test('memory and version failures stop verification before any simulated pass',async()=>{
  await assert.rejects(load(Uint8Array.of(0,97,115,109,1,0,0,0)),/refresh/);
  assert.throws(()=>verify({blood_alloc:()=>0},starter()),/memory for polygon/);
  const d=starter(),hash=await basis(d);
  d.records.final={...observation(hash),readings:{risers:[7,7],treads:[10]}};
  const e=inspect.blood;
  let requests=0;
  const fallback={...e,blood_alloc:(a,b)=>++requests===1?e.blood_alloc(a,b):0};
  assert.throws(()=>verify(fallback,d,hash),/memory for measurements/);
  assert.equal(requests,2);
  assert.equal(inspect(d,hash).approval,false);
});
test('milestone metadata uses the same typed identifiers and hashes as the register',async()=>{
  const d=scoped(),h=await basis(d),reference=file(1);
  d.work.field.plans.push(plan(h,1));
  d.records.boundary={...observation(h),file:reference};
  validate(d);
  for(const change of [{id:[reference.id]},{digest:[reference.digest]},{name:'folder/test.pdf'},{size:11},{type:'image/png'},{digest:'d'.repeat(64)}]){
    const bad=structuredClone(d);
    Object.assign(bad.records.boundary.file,change);
    assert.throws(()=>validate(bad),/uploaded document|Conflicting/);
  }
  assert.throws(()=>validate(null));
  for(const name of ['final','brief','civil'])assert.throws(()=>validate({...d,records:{[name]:null}}));
  assert.throws(()=>validate(withCoord(d,{code:null})));
  assert.throws(()=>validate({...d,records:Object.create({brief:observation(h)})}));
});
test('archive rejects ambiguous file references before any download and checks response length',async()=>{
  const h=await basis(starter());
  let requests=0;
  const options={request:async()=>{requests++;return new Response('data',{headers:{'content-type':'application/pdf','content-length':'99999999'}})}};
  for(const files of [null,[file(1),file(1)],Array.from({length:17},(_,i)=>file(i)),[{...file(1),id:'-'.repeat(36)}]]){
    await assert.rejects(verifiedArchive(files,h,'index',options));
  }
  assert.equal(requests,0);
  await assert.rejects(verifiedArchive([file(1)],h,'index',options),/unexpected metadata/);
  assert.equal(requests,1);
});
test('mixed rail inputs do not hide failed readings, exceptions and outdated room profiles stay open',async()=>{
  const d=scoped(),h=await basis(d);
  const reading={basis:h,reference:'Private detail',exception:false};
  d.work.code.readings={
    'railOne.ST1':{...reading,value:31},
    'railTwo.ST1':{...reading,value:27},
    'nosing.ST1':{...reading,value:null,exception:true}
  };
  const room={basis:h,reference:'Private profile',type:'flat',window:null};
  d.work.code.rooms={Z1:{...room,type:'manual'},Z2:{...room,basis:'a'.repeat(64)},Z13:room};
  const report=checkProject(d,h,inspect);
  assert.equal(find(report,'CODE-railOne.ST1').state,'fail');
  assert.equal(find(report,'CODE-railTwo.ST1').state,'review');
  assert.match(find(report,'CODE-railOne.ST1').detail,/Conflicting/);
  assert.equal(find(report,'CODE-nosing.ST1').state,'review');
  assert.match(find(report,'CODE-ROOM-Z1').detail,/manually/);
  assert.match(find(report,'CODE-ROOM-Z2').detail,/Recheck/);
  assert.equal(find(report,'CODE-ROOM-Z13').state,'fail');
  assert.doesNotMatch(JSON.stringify(publicReview(report)),/Private detail|Private profile/);
});
test('only the current set counts as linked and a superseding PDF invalidates old references',async()=>{
  const d=scoped(),h=await basis(d);
  assert.equal(permitPreview({...starter(),jurisdiction:'Hamilton County'},h).files.length,0);
  d.work.field.plans.push(plan(h,1));
  d.work.code.documents.site={set:file(1).id,page:1};
  assert.equal(find(checkProject(d,h,inspect),'CODE-DOC-site').linked,true);
  assert.match(find(checkProject(d,'d'.repeat(64),inspect),'CODE-DOC-site').detail,/another design/);
  const f=appendField(d.work.field,h,{kind:'review',title:'Inspection',owner:'Reviewer',note:'Check sheet',plan:file(1).id,page:1,due:'2024-01-02'});
  f.plans.push(plan(h,2,file(1).id));
  d.work.field=f;
  assert.equal(find(checkProject(d,h,inspect),'CODE-DOC-site').linked,false);
  const handover=fieldHandover(f,'d'.repeat(64));
  for(const fragment of ['Superseded','Recheck design','Recheck · Overdue','Due 2024','PDF page 1'])assert.ok(handover.includes(fragment));
  const revised=appendField(f,h,{ticket:1,plan:file(2).id,page:1,note:'Relink to latest',owner:'Reviewer'});
  assert.equal(fieldRows(revised,h)[0].stale,false);
  const {plans,events}=revised;
  assert.equal(fieldRows({plans:plans.map(p=>({...p,basis:'a'.repeat(64)})),events},h)[0].stale,true);
  const invalid=structuredClone(d);
  invalid.work.code.documents.site.page=9;
  assert.throws(()=>validate(invalid),/indexed plan/);
});
test('a complete stage log cannot grant a construction release or remove manual blockers',async()=>{
  const d=scoped(),h=await basis(d);
  for(const key of tasks)d.records[key]=observation(h);
  d.records.boundary={...observation(h),values:{distance:200,error:.04},blocked:true};
  assert.equal(find(inspect(d,h),'SUR-07').state,'review');
  d.records.boundary.blocked=false;
  assert.equal(progress(d,h,inspect(d,h)).next,null);
  const report=checkProject(d,h,inspect);
  assert.equal(report.allowedToBuild,false);
  assert.equal(report.approval,false);
  assert.ok(report.gates.every(g=>!g.missing.length));
  assert.ok(report.gates[0].blockers.length);
  const other={...d,jurisdiction:'Other'};
  assert.equal(find(inspect(other,h),'IN-16').state,'review');
});
test('an AI scalar preview preserves the site and a whole-model import enumerates object additions and removals',async()=>{
  const d=scoped(),identity={base:2,project:'study',design:await basis(d)};
  const preview=changes=>previewProposal(d,'study',2,{...identity,changes},inspect);
  const result=await preview({risers:16});
  assert.equal(result.changes[0].key,'Risers');
  assert.equal(result.result.allowedToBuild,false);
  assert.deepEqual(result.updated.p.points,d.p.points);
  await assert.rejects(preview({risers:15}),/no changes/i);
  const model=initial();
  model.members.push(member);
  model.spaces.pop();
  const incoming=await inspectBuilding(d,model,inspect);
  assert.deepEqual(incoming.changes.map(r=>r.action),['add','remove']);
  assert.throws(()=>propose(incoming.updated,{width:744}),/edited building/);
  assert.equal(propose(incoming.updated,{x:64}).p.x,64);
  assert.equal(compareDimension(model,{id:'W1',key:'length',observed:'1100000',tolerance:'1'}).state,'unmeasured');
});
test('detect wall overlaps, crossing partitions and stacked stairs across roof levels',()=>{
  const m=initial();
  const partition={...m.walls[0],id:'P1',side:'Interior',x:345,y:160,length:40};
  m.walls.push({...partition,id:'P2',axis:'Y',x:350,y:155},partition,{...partition,id:'P3',x:350});
  m.roofs.push({...m.roofs[0],id:'R2',shape:'Gable Y'});
  m.stairs.push({...m.stairs[0],id:'ST2'});
  const report=modelReport(m);
  assert.equal(find(report,'BLD-03').state,'fail');
  const detail=find(report,'BLD-09').detail;
  assert.match(detail,/P2 \/ P1/);
  assert.match(detail,/roof intersection/);
  assert.match(detail,/stacked flights/);
  assert.equal(roofRise(m.roofs[1]),270);
});
test('a partial low roof overlapping only the middle of a window triggers review',()=>{
  const m=initial();
  const opening=m.openings[0];
  m.roofs.push({...m.roofs[0],id:'R2',level:'L1',shape:'Flat',pitch:0,x:opening.offset+10,y:0,w:12,d:36,knee:75});
  assert.match(find(modelReport(m),'BLD-05').detail,/O1 above R2/);
});
test('model checks cannot claim adequate framing with unsized intersections or unsupported upper walls',()=>{
  const m=initial();
  m.members.push(member,{...member,id:'J2',width:null,depth:null});
  assert.deepEqual(repeatMember(member,1),{...member,x:30});
  const conflict=modelReport(m);
  assert.match(find(conflict,'BLD-09').detail,/depth unconfirmed/);
  assert.equal(find(conflict,'BLD-08').state,'unknown');
  m.members.pop();
  m.footings.forEach(f=>Object.assign(f,{base:-12,width:12,depth:9}));
  m.walls.forEach(w=>w.support=w.side==='Interior'?'Partition':'Bearing');
  const report=modelReport(m);
  assert.equal(find(report,'BLD-11').state,'review');
  assert.ok(!report.checks.some(c=>c.id==='BLD-10'));
  assert.equal(report.quantities.find(q=>q.id==='B1'&&q.unit==='yd³').value,1.6667);
  m.walls[0].support='Partition';
  assert.match(find(modelReport(m),'BLD-10').detail,/W5/);
  m.members[0]={...member,x:800};
  assert.match(find(modelReport(m),'BLD-08').detail,/beyond plan/);
});
test('missing vertical circulation, walls, room geometry and overlapping floor plates remain visible',async()=>{
  const m=initial();
  const d=withCoord(scoped(),{model:m});
  m.stairs=[];m.spaces=[];m.openings=[];m.walls=[];
  m.floors.push({...m.floors[0],id:'F4'});
  const report=checkProject(d,await basis(d),inspect);
  for(const id of ['CODE-VERTICAL','CODE-USES','CODE-EXIT'])assert.equal(find(report,id).state,'unknown');
  assert.equal(find(report,'OVERLAP-L1').state,'fail');
  m.floors.forEach(f=>f.use='Porch');
  m.stairs.push({...initial().stairs[0],level:'L2',to:'L1'});
  const next=modelReport(m);
  assert.match(find(next,'BLD-01').detail,/no enclosed/);
  assert.match(find(next,'BLD-06').detail,/outside/);
  assert.match(find(next,'BLD-06').detail,/next level/);
});
test('empty worksheets and incomplete survey inputs never imply a successful analysis',()=>{
  let e=seedEngineering();
  const {p}=starter();
  for(const key in e)if(Array.isArray(e[key]))e=addEngineeringRow(e,key);
  assert.throws(()=>validateEngineering({...e,beams:[null]}));
  const blank=engineeringReport(e,p);
  assert.ok(Object.values(blank.results).every(r=>r.state==='unknown'&&!r.calculation));
  Object.assign(e.easements[0],{ax:0,ay:0,bx:0,by:10,radius:1,margin:0});
  Object.assign(e.disturbance[0],{kind:'Other disturbed area',count:1,area:.5});
  const study=engineeringReport(e,p,[]);
  assert.equal(find(study,'ENG-X1-SHAPE').state,'unknown');
  assert.equal(study.summary.disturbance.threshold,'below-entered');
  assert.equal(find(study,'ENG-D-CSGP').state,'review');
  for(const points of [[[0,0]],[[0,0],[1,1],[2,2]],[[0,0],[5,0],[5,0],[0,5]]]){
    const invalid=engineeringReport(e,{...p,points});
    assert.equal(invalid.site.valid,false);
    assert.equal(find(invalid,'ENG-P1-LOT').state,'fail');
  }
  const d=starter();
  d.p.points=[[0,0],[.000001,0],[240,0],[240,360],[0,360]];
  assert.equal(inspect(d).lot.valid,false);
});
test('beam and heating estimates reject inconsistent geometry, missing limits and zero loading',()=>{
  const e=addEngineeringRow(addEngineeringRow(seedEngineering(),'beams'),'thermal');
  const {p}=starter(),b=e.beams[0];
  Object.assign(b,{span:10,trib:10,b:4,h:12,dead:20,variable:40,line:0,point:0,livePoint:0});
  Object.assign(e.thermal[0],{wall:30,glass:5,roof:60,uw:.1,ug:.2,ur:.3,inside:60,outside:60,other:0});
  const first=engineeringReport(e,p);
  for(const key of ['BEARING','SOIL','TOTAL','VARIABLE'])assert.equal(find(first,'ENG-B1-'+key).state,'unknown');
  assert.equal(first.results.H1.state,'unknown');
  b.seat=120;
  assert.equal(find(engineeringReport(e,p),'ENG-B1-GEOMETRY').state,'fail');
  Object.assign(b,{seat:3,dead:0,variable:0});
  assert.equal(find(engineeringReport(e,p),'ENG-B1-LOAD').state,'unknown');
});
test('reversing wall entry order preserves the intersection and missing foundation warnings',()=>{
  const m=initial(),wall={...m.walls[0],side:'Interior',x:345,y:160,length:40};
  m.walls.push({...wall,id:'P1'}, {...wall,id:'P2',axis:'Y',x:350,y:155});
  m.footings=[];
  const report=modelReport(m);
  assert.match(find(report,'BLD-09').detail,/P1 \/ P2/);
  assert.match(find(report,'BLD-11').detail,/Missing footings/);
});
test('closing a current ticket can complete the field log without granting authority to build',async()=>{
  const d=scoped(),h=await basis(d);
  for(const key of tasks)d.records[key]=observation(h);
  const open=appendField(d.work.field,h,{kind:'punch',title:'Review paint',note:'Patch first',owner:'Painter'});
  const html=fieldHandover(open,null);
  assert.match(html,/Recheck/);
  assert.doesNotMatch(html,/PDF page|Due |null/);
  d.work.field=appendField(open,h,{ticket:1,status:'closed',owner:'Painter',note:'Corrected',reference:'Record 1'});
  const report=checkProject(d,h,inspect);
  assert.equal(report.gates.find(g=>g.name==='Site and framing').status,'records present');
  assert.equal(report.allowedToBuild,false);
});
test('archive limits decoded bytes during transfer and accepts correct compressed originals',async()=>{
  const h=await basis(starter()),bytes=new Uint8Array(128).fill(76);
  const original={...file(1),digest:await digest(bytes)};
  const headers={'content-type':original.type};
  let cancelled=false;
  const oversized=new ReadableStream({
    start(controller){controller.enqueue(bytes);controller.enqueue(Uint8Array.of(99))},
    cancel(){cancelled=true}
  });
  const run=request=>verifiedArchive([original],h,'index',{request});
  await assert.rejects(run(()=>new Response(oversized,{headers})),/exceeds the recorded size/);
  assert.equal(cancelled,true);
  await assert.rejects(run(()=>new Response(null,{headers})),/unexpected metadata/);
  // Fetch decodes the body before handing the stream to the caller.
  const zip=await run(()=>new Response(bytes,{headers:{...headers,'content-encoding':'gzip','content-length':'24'}}));
  assert.equal(zip.type,'application/zip');
});
