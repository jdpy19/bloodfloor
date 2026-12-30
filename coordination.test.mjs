import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {starter,validate,basis,propose} from './domain/project.js';
import {coord,withCoord,currentModel} from './domain/contract.js';
import {checkProject,publicReview} from './domain/review.js';
import {previewProposal} from './domain/proposals.js';
import {inspectBuilding} from './domain/intake.js';
import {load} from './domain/verify.js';
import {reviewRequest,receiveComment} from './drawings/review.js';
import {documentSet,modelSheets} from './drawings/documents.js';
import {showcase} from './drawings/deliver.js';
import {appendField} from './domain/field.js';

const verify=await load(readFileSync(new URL('./public/fieldwork.wasm',import.meta.url)));
const sample=starter();
const scoped=(jurisdiction='Hamilton County')=>withCoord({...sample,jurisdiction},{code:{...coord(sample).code,scope:'new',asOf:'2025-04-01'}});
const apply=(d,patch)=>withCoord(d,{code:{...coord(d).code,...patch}});
const review=async d=>checkProject(d,await basis(d),verify);
const c=(r,id)=>r.checks.find(x=>x.id===id);

test('old snapshots acquire private extensions without changing design identity, and policy cannot be set by a project',async()=>{
  const full=withCoord(sample,{});
  assert.equal(await basis(sample),await basis(full));
  assert.throws(()=>validate({...full,approval:true}));
  assert.throws(()=>validate(withCoord(full,{approval:true})));
  assert.throws(()=>validate(apply(full,{policy:'override'})));
  const r=await review(sample);
  assert.equal(r.summary.fail,1);
  assert.equal(r.allowedToBuild,false);
  assert.equal(r.gates.length,5);
  assert.equal(r.gates.flatMap(g=>g.missing).length,27);
  const blockers=r.gates.flatMap(g=>g.blockers);
  assert.equal(new Set(blockers).size,blockers.length);
  assert.equal(blockers.length,r.checks.filter(x=>x.state!=='pass').length);
  assert(!r.gates[1].blockers.includes('LOG-INSPECTION'));
  assert(r.gates[4].blockers.includes('OCC'));
});
test('code scope, dates, authoritative profiles, duplicated flight and conditional checks',async()=>{
  const d=scoped(),r=await review(d);
  assert.equal(r.code.scope,true);
  assert.equal(r.summary.fail,1);
  assert.equal(c(r,'CODE-ST1-rise').state,'fail');
  assert.ok(c(r,'CODE-DOC-application'));
  assert.equal(c(r,'CODE-DOC-truss').conditional,true);
  assert.equal(c(r,'CODE-DOC-engineered'),undefined);
  const city=await review(scoped('City of Noblesville'));
  assert.equal(c(city,'CODE-DOC-engineered').conditional,true);
  assert.equal(c(city,'CODE-DOC-truss'),undefined);
  for(const asOf of ['','2019-12-25','2027-01-01'])assert.equal((await review(apply(d,{asOf}))).code.scope,false);
  assert.throws(()=>validate(apply(d,{asOf:'2026-02-29'})));
  const m=currentModel(d);
  m.levels.push({...m.levels[0],id:'L3',z:300},{...m.levels[0],id:'L4',z:432});
  const tall=await review(withCoord(d,{model:m}));assert.equal(tall.code.scope,false);assert(c(tall,'CODE-STORIES'));
});
test('Blood compares real limits, handles a rail alternative and never carries observations to an edited design',async()=>{
  const d=scoped(),hash=await basis(d),value=n=>({basis:hash,reference:'Private ref 301',exception:false,value:n});
  const readings={exitWidth:value(32),exitHeight:value(77.999),'rail.ST1':value(38),'railOne.ST1':value(31.5),'nosing.ST1':value(1.25)};
  const observed=apply(d,{readings});
  const r=await review(observed);
  for(const k of ['exitWidth','rail.ST1','railOne.ST1','nosing.ST1'])assert.equal(c(r,'CODE-'+k).state,'pass');
  assert.equal(c(r,'CODE-railTwo.ST1'),undefined);
  assert.equal(c(r,'CODE-exitHeight').state,'fail');
  assert.equal(await basis(observed),hash);
  const updated=propose(observed,{risers:16});
  const v=await review(updated);
  assert.equal(c(v,'CODE-ST1-rise').state,'pass');
  assert.equal(c(v,'CODE-exitWidth').state,'review');
  assert(!JSON.stringify(publicReview(v)).includes('Private ref'));
  assert.throws(()=>validate(apply(d,{readings:{exitWidth:value('32')}})));
});
test('custom rooms require net clear openings and a current source',async()=>{
  const d=scoped(),z=currentModel(d).spaces[0];
  const room={type:'bedroom',window:[24,35,44],basis:await basis(d),reference:'Private source Z'};
  const check=async window=>c(await review(apply(d,{rooms:{[z.id]:{...room,window}}})),'CODE-ESC-'+z.id).state;
  assert.equal(await check(room.window),'pass');
  assert.equal(await check([20,24,44]),'fail');
  assert.equal(await check([24,35,44.001]),'fail');
  for(const window of [[null,35,44],[24,null,44],[24,35,null]]){
    assert.equal(await check(window),'unknown');
  }
  await assert.rejects(check(['24',35,44]));
});
test('AI edits apply atomically in preview, bind the revision and block claims of authorization',async()=>{
  const d=scoped(),design=await basis(d);
  const envelope={base:1,project:'sample',design,objects:[{collection:'stairs',id:'ST1',changes:{risers:16}}]};
  const preview=x=>previewProposal(d,'sample',1,x,verify);
  const r=await preview(envelope);
  assert.equal(c(r.result,'CODE-ST1-rise').state,'pass');
  assert.equal(r.result.approval,false);
  assert.equal(currentModel(d).stairs[0].risers,15);
  assert.equal(currentModel(r.updated).stairs[0].risers,16);
  assert(!c(r.result,'IN-16'));
  assert.throws(()=>propose(r.updated,{risers:17}));
  for(const bad of [{approval:true},{project:'x'},{base:0},{changes:{x:90}},{design:'a'.repeat(64)},{objects:[...envelope.objects,{collection:'records',id:'ST1',changes:{approved:true}}]}])await assert.rejects(preview({...envelope,...bad}));
  assert.equal(await basis(d),design);
});
test('complete model imports preserve site and registers, update sheets and retain explicit draft status',async()=>{
  const d=scoped(),incoming=currentModel(d);
  incoming.openings[0].w=42.5;
  const before=JSON.stringify(d);
  const p=await inspectBuilding(d,incoming,verify);
  assert.equal(JSON.stringify(d),before);
  assert.deepEqual(p.updated.p,d.p);
  assert.deepEqual(coord(p.updated).field,coord(d).field);
  assert.equal(p.changes[0].kind,'openings');
  await assert.rejects(inspectBuilding(d,{...incoming,reviewed:true},verify));
  await assert.rejects(inspectBuilding(d,currentModel(d),verify));
  const id={name:'Test <script> & X',hash:p.result.design,revision:2};
  const html=documentSet(incoming,id);
  assert(html.includes('Test &lt;script&gt; &amp; X'));
  assert(!html.includes('Test <script>'));
  const all=modelSheets(incoming,id);
  assert(all.length>=20&&all.every(s=>s.svg.includes('Rev 2')&&s.svg.includes(id.hash.slice(0,12))&&s.svg.includes('NOT FOR CONSTRUCTION')));
  assert.equal(all.length,new Set(all.map(s=>s.code)).size);
});
test('untrusted offline review responses create open items only, scoped to the referenced revision',async()=>{
  const d=scoped(),hash=await basis(d),f=coord(d).field;
  const input={author:'Reviewer test',title:'Coordination',note:'Compare with A301',format:'fieldwork-comment/1',base:7,project:'sample',design:hash};
  const receive=patch=>receiveComment('sample',7,hash,f,{...input,...patch});
  assert.equal(receive({}).events[0].status,'open');
  for(const patch of [{status:'closed'},{author:''},{base:6},{design:'1'.repeat(64)},{project:'other'}])assert.throws(()=>receive(patch));
  const r=await review(withCoord(d,{field:receive({})})),html=reviewRequest('sample',7,r);
  assert(!/Reviewer test|Compare with A301/.test(html));
  assert(html.includes(hash));
  assert.doesNotThrow(()=>new Function(html.match(/<script>(.*?)<\/script>/s)[1]));
});
test('concept showcase omits private log and engineering metadata, records remain tied to a design',async()=>{
  const d=scoped(),h=await basis(d),w=coord(d);
  const field=appendField(w.field,h,{kind:'issue',status:'hold',title:'Private title',note:'Private ticket',owner:'Private author'});
  const next=withCoord(d,{field});
  assert.equal(showcase(d,4),showcase(next,4));
  const r=await review(next);
  assert.equal(c(r,'LOG-HOLDS').state,'fail');
  assert(r.gates[2].blockers.includes('LOG-HOLDS'));
  assert(!JSON.stringify(publicReview(r)).includes('Private author'));
  const changed=propose(next,{x:d.p.x+1});
  assert.equal(c(await review(changed),'LOG-CURRENT').state,'fail');
});
test('all 512 extremal combinations of the nine building parameters create a valid linked model',async()=>{
  const {fields}=await import('./domain/project.js');
  const {validateModel}=await import('./domain/model.js');
  for(let i=0;i<512;i++){
    const d=starter();
    Object.entries(fields).slice(0,9).forEach(([key,f],j)=>d.p[key]=f[2+((i>>j)&1)]);
    const model=currentModel(validate(d));
    validateModel(model);
    if(i%17===0)assert(modelSheets(model).every(s=>!s.svg.includes('NaN')));
  }
});
test('open field discrepancies fail the combined report until closed and reopen after a design change',async()=>{
  const d=scoped(),hash=await basis(d);
  const issue=appendField(coord(d).field,hash,{kind:'issue',owner:'Tester',note:'Observed a variance',title:'Length discrepancy'});
  const opened=await review(withCoord(d,{field:issue}));
  assert.equal(opened.field.discrepancies,1);
  assert.equal(c(opened,'LOG-OUTSTANDING').state,'fail');
  const closed=appendField(issue,hash,{ticket:1,status:'closed',owner:'Tester',note:'Compared corrected dimensions',reference:'QA 101'});
  const linked=withCoord(d,{field:closed});
  assert.equal(c(await review(linked),'LOG-OUTSTANDING').state,'pass');
  assert.equal(c(await review(propose(linked,{x:120})),'LOG-OUTSTANDING').state,'fail');
});

test('Blood applies published egress limits at their exact endpoints and withholds optional nosings',async()=>{
  const d=scoped(),hash=await basis(d);
  const specs=[
    ['exitWidth',32],['exitHeight',78],['hall',36],['head.ST1',80],['rail.ST1',34,38],
    ['nosing.ST1',.75,1.25],['stairClear.ST1',36],['railOne.ST1',31.5],['railTwo.ST1',27]
  ];
  for(const [id,lo,hi] of specs){
    const at=async value=>{
      const readings={[id]:{basis:hash,value,reference:'Test dimension',exception:false}};
      const r=await review(apply(d,{readings}));
      return c(r,'CODE-'+id).state;
    };
    assert.equal(await at(lo),'pass',id);
    assert.equal(await at(lo-0.000001),'fail',id);
    if(hi!=null){
      assert.equal(await at(hi),'pass',id);
      assert.equal(await at(hi+0.000001),'fail',id);
    }
  }
  assert.equal(c(await review(propose(d,{tread:11})),'CODE-nosing.ST1'),undefined);
  assert.equal(c(await review(propose(d,{tread:10.75})),'CODE-nosing.ST1').state,'unknown');
});
