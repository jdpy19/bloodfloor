import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runCli} from './work-cli.mjs';
import {starter,basis,propose,validate} from './domain/project.js';
import {stages} from './domain/stages.js';
import {coord,withCoord,currentModel} from './domain/contract.js';
import {standards,standardsReview,standardsFor,reviewedOn} from './domain/standards.js';
import {checkProject,publicReview,reviewed} from './domain/review.js';
import {load} from './domain/verify.js';

const verify=await load(readFileSync(new URL('./public/fieldwork.wasm',import.meta.url)));
const sample=starter('Sensitive draft name');
const scoped=jurisdiction=>withCoord({...sample,jurisdiction},{code:{...coord(sample).code,scope:'new',asOf:'2025-01-01'}});
const report=async d=>checkProject(d,await basis(d),verify);
const registry=async d=>standardsReview(await report(d));

test('each reference has a fixed identity, edition, scope, limitations and evidence across all phases',()=>{
  assert.equal(reviewed,reviewedOn);
  const names=new Set(stages.map(s=>s.name));
  const ids=new Set(standards.map(s=>s.id));
  assert.equal(ids.size,standards.length);
  for(const source of standards){
    assert.match(source.id,/^[A-Z0-9-]+$/);
    assert.match(source.url,/^https:\/\//);
    for(const k of ['title','kind','authority','edition','reference','scope','limitations','evidence'])assert.ok(source[k].trim().length,source.id+' '+k);
    for(const k of ['implementation','tests','stages'])assert.ok(source[k].length);
    for(const s of source.stages)assert(names.has(s));
  }
  assert.deepEqual(new Set(standards.flatMap(s=>s.stages)),names);
  assert.equal(standards.find(s=>s.id==='ASTM-D1586').kind,'External review');
  assert.match(standards.find(s=>s.id==='ISO-16739-1').limitations,/No claim/);
});

test('automated findings, private reports and CLI use identical mappings without inventing authority',async()=>{
  const used=new Set();
  for(const d of [sample,scoped('City of Noblesville'),scoped('Hamilton County'),withCoord(sample,{model:currentModel(sample)})]){
    const r=await report(d), result=standardsReview(r);
    assert.deepEqual(result.unmapped,[]);
    assert.equal(result.design,await basis(d));
    assert.equal(result.profileInScope,r.code.scope);
    assert.equal(result.approval,false);
    assert.equal(result.allowedToBuild,false);
    assert.equal(result.findings.length,r.checks.length);
    for(const f of result.findings){
      assert.equal(f.state,r.checks.find(c=>c.id===f.id).state);
      for(const id of f.sources)used.add(id);
    }
    assert.deepEqual(publicReview(r).standards,result);
    assert.doesNotMatch(JSON.stringify(result),/Sensitive draft name/);
    const cli=await runCli(['standards','review','-'],()=>JSON.stringify(d));
    assert.equal(cli.status,1);
    const {project,base,...out}=JSON.parse(cli.stdout);
    assert.deepEqual(out,result);
    assert.equal(project,'sample');
    assert.equal(base,0);
  }
  assert.deepEqual(used,new Set(standards.map(s=>s.id)));
});

test('only the selected office supplies local document and occupancy references',async()=>{
  for(const [jurisdiction,permit,inspection] of [['City of Noblesville','NOB-PERMIT','NOB-INSPECT'],['Hamilton County','HAM-PERMIT','HAM-PERMIT']]){
    const r=await registry(scoped(jurisdiction));
    const refs=id=>r.findings.find(f=>f.id===id).sources;
    assert.deepEqual(refs('CODE-DOC-site'),[permit]);
    assert(refs('OCC').includes(inspection));
    assert(refs('CODE-ST1-rise').includes('IN-STAIRS'));
    assert(refs('SUR-07').includes('IN-SURVEY'));
  }
  const unsupported=await registry(scoped('Other'));
  assert.equal(unsupported.profileInScope,false);
  assert(!unsupported.findings.flatMap(f=>f.sources).some(x=>/^(NOB|HAM)-/.test(x)));
});

test('source gaps remain explicit and agent packets cannot override the embedded profile',async()=>{
  const data=await report(sample);
  const unknown=[
    {id:'NEW-01',state:'pass'},
    {id:'CODE-DOC-new',state:'unknown',url:'https://wrong.example/'},
    {id:'ENG-B-new',state:'review',key:'toString'}
  ];
  assert.deepEqual(standardsReview({...data,checks:unknown}).unmapped,unknown.map(c=>c.id));
  assert(standardsFor({id:'CODE-ROOM-Z18'}).includes('IRC-2018'));
  assert(standardsFor({id:'CODE-ESC-BED_A'}).includes('IRC-2018'));
  assert(standardsFor({id:'SITE-OFFSET'}).includes('NIST-FOOT'));
  assert.throws(()=>validate({...sample,standards:[]}));
  const agent={project:'sample',base:0,model:sample.p,design:await basis(sample),policy:data.policy,standards:{approval:true}};
  assert.equal((await runCli(['standards','review','-'],()=>JSON.stringify(agent))).status,2);
  const fixed=propose(sample,{risers:16});
  const run=(...options)=>runCli(['standards','review','-',...options],()=>JSON.stringify(fixed));
  assert.equal((await run()).status,0);
  const strict=await run('--strict');
  assert.equal(strict.status,1);
  assert.equal(JSON.parse(strict.stdout).allowedToBuild,false);
});
