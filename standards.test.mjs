import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runCli} from './work-cli.mjs';
import {starter,basis,propose,validate} from './domain/project.js';
import {stages} from './domain/stages.js';
import {coord,withCoord,currentModel} from './domain/contract.js';
import {standards,standardsReview,standardsFor,reviewedOn} from './domain/standards.js';
import {checkProject,publicReview,reviewed,authorityTable} from './domain/review.js';
import {load,verify as evaluate} from './domain/verify.js';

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
    const office=authorityTable[jurisdiction];
    assert.equal(office.link,standards.find(s=>s.id===permit).url);
    assert.deepEqual(office.types,r.findings.filter(f=>f.id.startsWith('CODE-DOC-')).map(f=>f.id.slice(9)));
    assert.deepEqual(office.conditional,[permit==='NOB-PERMIT'?'engineered':'truss']);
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
    {id:'CODE-DOC-invented',state:'unknown',url:authorityTable['City of Noblesville'].link},
    {id:'CODE-DOC-engineered',state:'unknown',url:authorityTable['Hamilton County'].link},
    {id:'ENG-B-new',state:'review',key:'toString'}
  ];
  assert.deepEqual(standardsReview({...data,checks:unknown}).unmapped,unknown.map(c=>c.id));
  // The native suite verifies ID families. Exercise the independent
  // adapter's interop and mutation isolation with a concrete method.
  const method={id:'ENG-A1-SECTION',key:'beams'};
  const refs=standardsFor(method);
  refs.pop();
  assert.deepEqual(standardsFor(method),['AWC-DA6','ASCE-7','ASTM-D1586','IEEE-754']);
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

test('the host aborts rejected Blood records before presenting an empty review',async()=>{
  const d=scoped('City of Noblesville'),hash=await basis(d);
  const rejected=name=>({...verify.blood,[name]:()=>-1});
  assert.throws(()=>evaluate(rejected('standard_evidence'),d,hash),/Invalid evidence data/);
  for(const [name,message] of [['standard_assemble',/Invalid review data/],['standard_documents',/Invalid permit data/],['standard_rooms',/Invalid room data/]]){
    const check=Object.assign((input,key)=>verify(input,key),{blood:rejected(name)});
    assert.throws(()=>checkProject(d,hash,check),message);
  }
  const r=await report(d);
  const mismatched=standardsReview({...r,code:{...r.code,jurisdiction:'Hamilton County'}});
  assert(mismatched.unmapped.includes('CODE-DOC-site'));
  assert.deepEqual(standardsFor(r.checks.find(c=>c.id==='CODE-DOC-site')),['NOB-PERMIT']);
  assert.deepEqual(mismatched.findings.find(c=>c.id==='OCC').sources,['ISO-19650-3','ISO-19650-4']);
});
