import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync,globSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const wasm=readFileSync('engine/fieldwork.wasm');
assert.deepEqual(wasm,readFileSync('public/fieldwork.wasm'),'Browser and server engines differ.');
assert.equal(createHash('sha256').update(wasm).digest('hex'),'663106169b3a087d285f27d407f6a5007f12f2f33bc136c075893ba19166a2ec','Rebuild, review and update the expected engine digest.');
assert(WebAssembly.validate(wasm));
const module=new WebAssembly.Module(wasm);
assert.deepEqual(WebAssembly.Module.imports(module),[],'Engine must be self-contained');
const abi=globSync('engine/*.blood').flatMap(path=>Array.from(
  readFileSync(path,'utf8').matchAll(/^@export\("([^"]+)"\)/gm),m=>m[1]));
const api=JSON.parse(readFileSync('engine/package.blood','utf8').match(/symbols:\s*(\[[^\]]*\])/)[1]);
assert.deepEqual(api.sort(),abi.sort(),'Review the Blood export manifest');
assert.deepEqual(WebAssembly.Module.exports(module).map(e=>e.name).sort(),
  [...api,'memory','__wasm_call_ctors','blood_alloc','blood_free','__blood_last_trap_ptr'].sort());
const notices=WebAssembly.Module.customSections(module,'license');
assert.equal(notices.length,1);
const licenses=new TextDecoder().decode(notices[0]);
assert.match(licenses,/Arm Limited[\s\S]*Permission is hereby granted[\s\S]*SOFTWARE\./);
assert.match(licenses,/Sun Microsystems/i);
const lock=JSON.parse(readFileSync('package-lock.json'));
for(const [name,entry] of Object.entries(lock.packages)){
  if(name){
    assert.match(entry.resolved,/^https:\/\/registry\.npmjs\.org\//);
    assert.match(entry.integrity,/^sha512-/);
  }
}
for(const name of ['modern-farmhouse','modern-farmhouse-study']){
  assert.match(readFileSync('public/'+name+'.pdf','latin1').slice(0,8),/^%PDF-/);
}
assert(!readFileSync('dist/studio.js','utf8').includes('node:sqlite'));
const folder=mkdtempSync(join(tmpdir(),'bloodfloor-kit-'));
try{
  execFileSync('unzip',['-q','public/fieldwork-kit.zip','-d',folder]);
  const cwd=join(folder,'fieldwork-kit');
  const node=(...args)=>execFileSync(process.execPath,args,{cwd,encoding:'utf8'});
  const tests=globSync('*.test.mjs',{cwd});
  assert(tests.length>0);
  node('--test','regression.mjs',...tests);
  const sample=node('cli.mjs','sample');
  writeFileSync(join(cwd,'sample.json'),sample);
  const decision=spawnSync(process.execPath,['cli.mjs','release','check','sample.json'],{cwd,encoding:'utf8'});
  assert.equal(decision.status,1);
  for(const field of ["approval","allowedToBuild","released"])assert.equal(JSON.parse(decision.stdout)[field],false);
}finally{rmSync(folder,{recursive:true,force:true})}
console.log('Engine, sample sheets, package integrity, standalone CLI tests and release refusal verified.');
