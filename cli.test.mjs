import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli, coordinate } from './work-cli.mjs';
import { load } from './domain/verify.js';
import { blood } from './domain/blood.js';
import { fileURLToPath } from 'node:url';
import { starter, basis, policy, tasks } from './domain/project.js';
import { currentModel, coord, proposeObjects, withCoord } from './domain/contract.js';
import { addEngineeringRow } from './domain/engineering.js';

const entry = fileURLToPath(new URL('./cli.mjs', import.meta.url));
const input = starter();
const objects = [{ collection:'levels', id:'L1', changes:{ name:'Kitchen Level' } }];
const modified = proposeObjects(input, objects);
async function agent(d) {
  return {
    project:'f4bdaeb7-ce71-43a0-a214-bdd99029718f', base:4, design:await basis(d),
    model:d.p, building:currentModel(d), custom:!!d.work?.model, jurisdiction:d.jurisdiction, policy
  };
}
function run(args, source = input) {
  return runCli(args, () => JSON.stringify(source));
}
async function check(action, source=input, status=0, more=[]) {
  const r = await run([...action.split(' '),'-',...more],source);
  assert.equal(r.status,status,r.stderr);
  return JSON.parse(r.stdout);
}
async function invalid(args, source, msg) {
  const r = await run(args, source);
  assert.equal(r.status,2);
  assert.equal(r.stdout,'');
  assert.match(r.stderr,msg);
}
test('CLI reuses the Blood instance that validated the input for both review paths',async()=>{
  const engine=blood();
  for(const args of [['verify','-'],['release','check','-']]){
    const result=await run(args);
    assert.equal(result.status,1,result.stderr);
    assert.equal(JSON.parse(result.stdout).approval,false);
    assert.ok(blood()===engine,'Do not reload the module between validation and review');
  }
});

test('CLI help, sample and legacy commands remain usable', async()=>{
  const help = await run(['--help']);
  assert.match(help.stdout,/drawings generate/);
  assert.equal(help.status,0);
  assert.deepEqual(JSON.parse((await run(['sample'])).stdout),input);
  assert.ok((await check('verify',input,1)).lot.valid);
  const patch = await check('propose',input,0,['{"risers":16}']);
  assert.equal(patch.design,await basis(input));
  assert.equal(patch.changes.risers,16);
  const r=await run(['export','svg','-','A101']);
  assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/<svg/);
});
test('House tools accept legacy sketches and refuse development parents, including mixed agent packets',async()=>{
  const development={name:'Plan',features:[]};
  const parent={kind:'development',name:development.name,development};
  await invalid(['verify','-'],parent,/export that house/);
  await invalid(['drawings','generate','-'],{...parent,...await agent(input)},/export that house/);
  assert.ok((await check('verify',{...input,development},1)).lot.valid);
});
test('CLI model and clash checks use edited plates and strict fails on unresolved items',async()=>{
  const baseline=await check('model validate');
  assert.equal(baseline.custom,false);
  assert.equal((await check('model validate',modified)).custom,true);
  assert.ok(baseline.quantities.length>0);
  await check('model validate',input,1,['--strict']);
  const overlap=structuredClone(modified);
  const floors=overlap.work.model.floors;
  floors.push({...floors[0],id:'DUP'});
  const result=await check('clashes detect',overlap,1);
  assert.ok(result.conflicts.includes('BLD-01'));
  assert.ok(result.conflicts.includes('OVERLAP-L1'));
  assert.ok((await check('verify',overlap,1)).checks.some(c=>c.id==='CUSTOM'));
  await invalid(['model','validate','-'],{...input,work:{approval:true}},/field/);
});
test('CLI codes, permit packet and release always retain the limits of the review',async()=>{
  const city={...input,jurisdiction:'City of Noblesville'};
  const codes=await check('codes verify',city,1);
  assert.equal(codes.inScope,false);
  assert.ok(codes.checks.some(c=>c.id==='CODE-SCOPE'));
  const permit=await check('permit review',city);
  assert.ok(permit.checks.some(c=>c.id==='CODE-DOC-site'));
  assert.equal(permit.gates.length,2);
  const release=await check('release check',modified,1);
  assert.equal(release.design,await basis(modified));
  assert.equal(release.released,false);
  assert.equal(release.allowedToBuild,false);
  assert.equal(release.approval,false);
  assert.equal(release.gates.length,5);
  assert.ok(release.gates[0].missing.length>0);
});
test('CLI analyses recompute only their own comparison results',async()=>{
  let engineering=addEngineeringRow(coord(input).engineering,'power');
  engineering=addEngineeringRow(engineering,'beams');
  Object.assign(engineering.power[0],{name:'Shop',source:'Example',va:2400,volts:120,amps:15,distance:50,resistance:1,drop:3});
  const d=withCoord(input,{engineering});
  const power=await check('systems analyze',d,1);
  assert.equal(power.results.E1.calculation.amps,20);
  assert.equal(power.results.B1,undefined);
  assert.ok(power.checks.some(c=>c.id==='ENG-E1-CURRENT'&&c.state==='fail'));
  const structure=await check('structural analyze',d);
  assert.equal(structure.results.B1.state,'unknown');
  assert.equal(structure.results.E1,undefined);
  const civil=await check('civil analyze',d);
  assert.equal(civil.site.area,86400);
  assert.equal(civil.site.fits,true);
  assert.ok(civil.checks.every(c=>c.tab==='civil'));
});
test('CLI object proposals preserve agent identity, reject stale edits and cannot alter evidence',async()=>{
  const packet=await agent(input);
  const r=await run(['proposal','create','-',JSON.stringify({objects})],packet);
  assert.equal(r.status,0,r.stderr);
  const patch=JSON.parse(r.stdout);
  assert.deepEqual(patch,{project:packet.project,base:4,design:packet.design,objects});
  assert.equal(JSON.parse(r.stderr).diff[0].key,'levels.L1.name');
  assert.deepEqual(await check('proposal create',packet,0,[r.stdout]),patch);
  await invalid(['proposal','create','-',JSON.stringify({...patch,base:0})],packet,/Stale/);
  await invalid(['proposal','create','-',JSON.stringify({...patch,design:'1'.repeat(64)})],packet,/Stale/);
  await invalid(['proposal','create','-','{"changes":{"records":{}}}'],packet,/Cannot change/);
  await invalid(['proposal','create','-','{"objects":[],"changes":{}}'],packet,/either/);
  await invalid(['proposal','create','-','-'],packet,/stdin/);
  const changed=await check('proposal create',await agent(modified),0,['{"x":40}']);
  assert.deepEqual(changed.changes,{x:40});
  await invalid(['proposal','create','-','{"risers":17}'],await agent(modified),/edited building/);
});
test('CLI drawings use the edited building and reject misleading template exports',async()=>{
  const packet=await agent(modified);
  const r=await run(['drawings','generate','-'],packet);
  assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/Kitchen Level/i);
  assert.match(r.stdout,/No approval/i);
  for (const format of ['html','ifc','dxf','svg']) {
    await invalid(['export',format,'-',...(format==='svg'?['A101']:[])],modified,/edited buildings/);
  }
  await invalid(['export','ifc','-'],packet,/edited buildings/);
  await invalid(['drawings','generate','-'],{...packet,custom:false},/disagrees/);
  await invalid(['model','validate','-'],{...packet,building:null},/Missing edited/);
});
test('CLI field report remains private and incomplete packets cannot claim full review',async()=>{
  const r=await run(['field','export','-']);
  assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/Private field register/);
  assert.ok(r.stdout.includes(await basis(input)));
  for(const pair of [['release','check'],['field','export'],['structural','analyze']]){
    await invalid([...pair,'-'],await agent(input),/private backup/);
  }
});
test('CLI exposes custom floor-plan layers and a private-data-minimized gallery',async()=>{
  const data=JSON.stringify(modified);
  for(const [action,expected] of [['dxf',/AC1009/],['gallery',/Bloodfloor Studio/]]){
    const result=spawnSync(process.execPath,[entry,'drawings',action,'-'],{input:data,encoding:'utf8',maxBuffer:8000000});
    assert.equal(result.status,0,result.stderr);
    assert.match(result.stdout,expected);
    if(action==='gallery')assert(!result.stdout.includes('Kitchen Level'));
  }
});
test('CLI process preserves stdout, stderr and status for proposals and failed checks',async()=>{
  for(const args of [['sample'],['proposal','create','-','{"x":40}'],['release','check','-'],['verify','-','--base','1']]){
    const result=spawnSync(process.execPath,[entry,...args],{input:JSON.stringify(input),encoding:'utf8',maxBuffer:8*1024*1024,timeout:15000});
    assert.ifError(result.error);
    assert.equal(result.signal,null);
    const {status,stdout,stderr}=result;
    assert.deepEqual({status,stdout,stderr},await run(args));
  }
});
test('CLI accepts BOM-prefixed files and rejects ambiguous or outdated proposal targets',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'fieldwork-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'draft.json');
  writeFileSync(file,'\uFEFF'+JSON.stringify(input));
  const packet=await agent(input);
  const args=['--project',packet.project,'--base','4'];
  const result=await run(['propose',file,'-',...args],{risers:16});
  assert.equal(result.status,0,result.stderr);
  const patch=JSON.parse(result.stdout);
  assert.equal(patch.project,packet.project);
  assert.equal(patch.base,4);
  assert.deepEqual(await check('propose',packet,1,[result.stdout,...args,'--strict']),patch);
  await invalid(['propose','-',JSON.stringify({...patch,base:5})],packet,/Stale/);
  await invalid(['propose','-','-'],input,/stdin/);
  await invalid(['propose','-','{"x":84}'],input,/no changes/);
  await invalid(['verify','-',...args.slice(0,2)],input,/together/);
  await invalid(['verify','-',...args.slice(0,3),'5'],packet,/mismatch/);
  await invalid(['verify','-',...args.slice(0,3),'4.0'],packet,/mismatch/);
  await invalid(['verify','-','--project','sample','--base','4'],packet,/mismatch/);
  for(const [field,value,message] of [['project','unsigned',/project ID/],['base',-1,/revision/],['design','x',/digest/],['policy','v0',/policy/],['custom',1,/flag/]]){
    await invalid(['verify','-'],{...packet,[field]:value},message);
  }
  delete packet.jurisdiction;
  delete packet.building;
  const reduced=await check('verify',packet,1);
  assert.equal(reduced.evidence,null);
});
test('CLI malformed JSON errors omit private source fragments and malformed commands fail closed',async()=>{
  const malformed=await runCli(['verify','-'],()=>'{"notes":Private-source-fragment}');
  assert.equal(malformed.status,2);
  assert.equal(malformed.stdout,'');
  assert.match(malformed.stderr,/Invalid JSON/);
  assert.doesNotMatch(malformed.stderr,/Private-source-fragment/);
  await invalid(['verify','-'],[],/JSON object/);
  await invalid(['export','svg','-','BAD'],input,/sheet ID/);
  await invalid(['export','x','-'],input,/local design review/);
  await invalid(['custom','command'],input,/local design review/);
  const verify=await load(readFileSync(new URL('./public/fieldwork.wasm',import.meta.url)));
  await assert.rejects(coordinate('not supported',{d:input,id:await agent(input),agent:false},verify,false),/Unknown command/);
});
test('CLI strict exports, coordinated proposals and permit review flag unresolved checks',async()=>{
  const declaration=await run(['propose','-',JSON.stringify({changes:{x:40}}),'--strict'],modified);
  assert.equal(declaration.status,1,declaration.stderr);
  assert.deepEqual(JSON.parse(declaration.stdout).changes,{x:40});
  assert.equal(JSON.parse(declaration.stderr).approval,false);
  for(const [action,expected] of [['export html',/<html/i],['export ifc',/ISO-10303-21/],['export dxf',/AC1009/],
                                 ['drawings dxf',/AC1009/],['drawings gallery',/Bloodfloor Studio/],['drawings generate',/Modern Farmhouse/]]){
    const result=await run([...action.split(' '),'-','--strict']);
    assert.equal(result.status,1,result.stderr);
    assert.match(result.stdout,expected);
  }
  const complete=structuredClone(modified),h=await basis(complete);
  for(const task of tasks)complete.records[task]={note:'Synthetic evidence',date:'2024-01-01',by:'Test',basis:h,file:null};
  const permit=await check('permit review',complete,1,['--strict']);
  assert.ok(permit.gates.every(g=>!g.missing.length&&g.blockers.length>0));
});

test('CLI rejects untyped project and revision identifiers before invoking a check',async()=>{
  const source=await agent(input);
  for(const [change,expected] of [[{project:null},/Invalid project ID/],[{base:'4'},/Invalid base revision/],[{design:42},/Invalid design digest/]]){
    await invalid(['model','validate','-'],{...source,...change},expected);
  }
  const standard=await check('standards review',input,1);
  assert.equal(standard.approval,false);
});
