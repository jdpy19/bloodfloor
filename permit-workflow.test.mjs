// BF-PERMIT. Thresholds screen applicability only. Require independent
// confirmation even if linked evidence exists for every checklist entry.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runCli} from './work-cli.mjs';
import {starter,basis,validate,policy} from './domain/project.js';
import {coord,categories,currentModel} from './domain/contract.js';
import {resolveSite,permitRevision,permitProfile} from './domain/site.js';
import {checkProject,publicReview,permitReview,officeFor} from './domain/review.js';
import {describe} from './domain/blood.js';
import {load} from './domain/verify.js';
import {regulations} from './domain/standards.js';
import {runRegulations} from './regulations-cli.mjs';
import profiles from './domain/permits.json' with {type:'json'};

const verify=await load(readFileSync('public/fieldwork.wasm'));
const make=(facts={},latitude=39.867710,longitude=-85.980592)=>{
  const d={...starter(),site:{latitude,longitude}};
  d.work=coord(d);
  Object.assign(d.work.code,{asOf:'2026-10-01',scope:'new',permit:{facts,evidence:{}}});
  d.jurisdiction=resolveSite(d).candidate;
  return d;
};
const items=report=>report.groups.flatMap(group=>group.items);
const review=async d=>permitReview(d,await basis(d)).permits;
const active=(d,id)=>permitProfile(resolveSite(d),d.work.code.permit.facts).steps.find(r=>r.source===id);

test('all jurisdictions have distinct profiles with validated IDs, modes, stages and source locators',()=>{
  assert.equal(profiles.length,27);
  assert.equal(new Set(profiles.map(p=>p.lead)).size,27);
  const docs=new Map(regulations.documents.map(d=>[d.id,d]));
  assert.deepEqual(new Set(profiles.map(p=>p.name)),new Set(regulations.documents.map(d=>d.jurisdiction)));
  for(const p of profiles){
    assert(p.office&&p.note&&p.items.length);
    assert.equal(docs.get(p.lead).jurisdiction,p.name);
    for(const [id,stage,category,mode,action,locator] of p.items){
      assert(docs.has(id),id);
      assert(['site','permit','build','closeout'].includes(stage));
      assert(!category||Object.hasOwn(categories,category));
      assert(['required','conditional','review'].includes(mode));
      assert(action.length>10&&locator.length>1);
      if(docs.get(id).kind==='Coverage gap')assert.equal(mode,'review');
    }
  }
  const pin=createHash('sha256');
  for(const f of ['domain/permits.json','domain/routing.json','domain/boundaries.json','engine/jurisdiction.blood','engine/local_permits.blood'])pin.update(readFileSync(f));
  assert.equal(permitRevision,pin.digest('hex'),'Review and update the permit policy pin in domain/site.js');
});

test('independent state and Lawrence disturbance boundaries, shared projects and unknowns',()=>{
  for(const [feet,common,local,state] of [
    [undefined,undefined,/Confirm/,/Confirm/],[0,'no',/Below 200/,/Below area/],
    [199.99,'yes',/larger project/,/triggered/],[200,'no',/City stormwater/,/Below area/],
    [43559,'no',/City stormwater/,/Below area/],[43560,'no',/Individual lot/,/triggered/],
    [90000,undefined,/Individual lot/,/triggered/]
  ]){
    const d=make({...feet!==undefined&&{disturbed:feet},...common&&{common}});
    assert.match(active(d,'MAR-LAW-DRAIN').trigger,local);
    assert.match(active(d,'IN-STORM').trigger,state);
  }
  const d=make({septic:'yes',well:'no',highway:'yes',flood:'yes',trusses:'yes'},40.145903,-85.929366);
  for(const id of ['IN-OSS','HAM-OSS-APP','IN-FLOOD','IN-DRIVE'])assert.match(active(d,id).trigger,/reported/);
  assert.match(active(d,'HAM-WELL').trigger,/exclusion/);
  assert.equal(active(d,'MAR-LAW-DRAIN'),undefined);
});

test('untrusted inputs cannot select a remote office, supply findings or inject evidence',()=>{
  const d=make();
  const {site,...noPin}=d;
  assert.throws(()=>validate(noPin),/jurisdiction/);
  for(const facts of [{septic:1},{disturbed:-1},{disturbed:NaN},{disturbed:1e10},{well:'maybe'},{approval:true}]){
    assert.throws(()=>validate(make(facts)));
  }
  for(const item of [{},{reference:'x'},{approval:true}]){
    d.work.code.permit.evidence={'IN-RULES-1':item};
    assert.throws(()=>validate(d));
  }
  d.work.code.permit.evidence={};
  d.work.code.permit.approval=true;
  assert.throws(()=>validate(d));
  assert.throws(()=>describe('permit_profile',{}));
  assert.throws(()=>describe('permit_progress',{steps:[]}));
  assert.throws(()=>describe('permit_print',{hash:'bad'}));
});

test('a reference follows the precise design, rules, catalog and sheet, never authorizes work or leaks the reference',async()=>{
  const d=make({well:'yes'});
  const old=await review(d),first=items(old).find(r=>r.source==='IN-WELL');
  const hash=await basis(d);
  const ref={basis:hash,catalog:regulations.revision,rules:permitRevision,reference:'Private note 108203',sheet:''};
  d.work.code.permit.evidence[first.key]=ref;
  assert.equal(await basis(d),hash);
  const report=checkProject(d,hash,verify);
  const stored=publicReview(report).standards.permits;
  assert.equal(stored.open,old.open-1);
  assert.equal(stored.allowedToBuild,false);
  assert(report.checks.some(c=>c.id==='CODE-LOCAL'&&c.state==='unknown'));
  assert.deepEqual(publicReview(report).standards.unmapped,[]);
  const printed=describe('permit_print',{hash,workflow:stored,route:resolveSite(d),asOf:d.work.code.asOf});
  assert.match(printed,/Reference recorded/);
  assert.match(printed,/Occupancy and closeout/);
  assert(!printed.includes(ref.reference)&&!JSON.stringify(publicReview(report)).includes(ref.reference));
  for(const prop of ['rules','catalog','basis','sheet']){
    const prior=ref[prop];
    ref[prop]='a'.repeat(64);
    assert.equal(items(await review(d)).find(r=>r.key===first.key).status,'Recheck evidence');
    ref[prop]=prior;
  }
  d.work.code.permit.facts.highway='no';
  assert.notEqual(await basis(d),hash);
  assert.equal((await review(d)).open,old.open);
  stored.groups[0].items[0].url='javascript:alert(1)';
  assert.throws(()=>describe('permit_print',{hash,workflow:stored,route:resolveSite(d),asOf:d.work.code.asOf}));
});

test('the four local gaps retain a manual hold and the county and consolidated city actions',async()=>{
  for(const [lat,lon] of [[39.857207,-86.167486],[39.867070,-86.162441],[39.785404,-86.053868],[39.832592,-86.200272]]){
    const d=make({},lat,lon);
    const r=await review(d);
    assert.equal(r.gap,true);
    assert.match(r.summary,/Town code missing/);
    assert.equal(r.allowedToBuild,false);
    for(const match of [/GAP$/,/^MAR-INDY-/,/^MAR-HEALTH-/])assert(items(r).some(t=>match.test(t.source)));
  }
  const incomplete=JSON.parse(runRegulations(['locate','39.777956,-85.966654']));
  assert.equal(incomplete.location.candidate,'');
  assert(incomplete.checklist.steps.every(t=>!/^MAR-INDY-|MAR-CUMB-(PERMIT|PRIOR)/.test(t.source)));
  const before=JSON.parse(runRegulations(['locate','39.777956,-85.966654','2026-12-31']));
  const after=JSON.parse(runRegulations(['locate','39.777956,-85.966654','2027-01-01']));
  assert.equal(before.location.candidate,'Indianapolis, Indiana');
  assert.equal(after.location.candidate,'Cumberland, Indiana');
  assert(after.checklist.steps.some(t=>t.source==='MAR-CUMB-PERMIT'));
  assert(after.checklist.steps.every(t=>!t.source.startsWith('MAR-INDY-')));
});

test('the same private checklist and trigger badges render through the Blood view in the standalone kit',async()=>{
  const d=make({disturbed:200,common:'no'}),hash=await basis(d);
  const {code}=checkProject(d,hash,verify);
  const workflow=code.permits,editKey=items(workflow)[0].key;
  const rendered=describe('code_view',{workflow,editKey,ready:true,route:code.location,checks:code.checks,entries:[{key:'head',title:'Headroom'}],
    jurisdiction:d.jurisdiction,plans:[],facts:d.work.code.permit.facts,evidence:{[editKey]:{reference:'Private permit file'}},proof:'Review 271'});
  assert.match(rendered,/City stormwater application/);
  assert.match(rendered,/Private permit file/);
  assert.match(rendered,/Record reference/);
  assert.match(rendered,/Printable checklist/);
});

test('a mapped office needs both a source and a document list, even with a known name',async()=>{
  const d=make();
  const profile=permitProfile(resolveSite(d));
  const office=partial=>officeFor(d.jurisdiction,verify.blood,partial);
  assert.ok(profile.link&&profile.types.length);
  assert.equal(office(profile),profile);
  assert.equal(office({...profile,link:''}),undefined);
  assert.equal(office({...profile,types:[]}),undefined);
  assert.equal(office(undefined),undefined);
  const unlocated={...starter(),jurisdiction:d.jurisdiction};
  const review=permitReview(unlocated,await basis(unlocated));
  assert.equal(review.office,undefined);
  assert.equal(review.permits,undefined);
  assert.deepEqual(review.rows,[]);
});

test('a legacy project without a plan register shows missing documents for the selected office',async()=>{
  const legacy={...starter(),jurisdiction:'City of Noblesville'};
  const review=permitReview(legacy,await basis(legacy));
  assert.ok(review.rows.length>0);
  assert.deepEqual(review.rows.map(row=>row.key),review.office.types);
  assert.ok(review.rows.every(row=>!row.sheet&&!row.include));
  assert.equal(review.permits,undefined);
});

test('redacted agent review cannot activate a mapped permit office without a pin',async()=>{
  const d=make();
  const agent={project:'sample',base:0,model:d.p,policy,design:await basis(d),
    building:currentModel(d),custom:false,jurisdiction:d.jurisdiction};
  const inspect=async input=>runCli(['standards','review','-'],()=>JSON.stringify(input));
  const full=JSON.parse((await inspect(d)).stdout);
  assert.equal(full.jurisdiction,d.jurisdiction);
  assert.deepEqual(full.permits,await review(d));
  assert.match((await inspect(agent)).stderr,/private backup/);
  const result=await runCli(['verify','-'],()=>JSON.stringify(agent));
  assert.ok(result.stdout,result.stderr);
  const reduced=JSON.parse(result.stdout);
  assert.ok(reduced.checks.length>0);
  assert.ok(reduced.checks.every(c=>!c.id.startsWith('CODE-INDEX-')));
  assert.equal(reduced.permits,undefined);
  assert.equal(reduced.design,agent.design);
  assert.equal((await runCli(['verify','-'],()=>JSON.stringify({...agent,jurisdiction:[d.jurisdiction]}))).status,2);
});
