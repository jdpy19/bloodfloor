import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync,globSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const wasm=readFileSync('engine/fieldwork.wasm');
assert.deepEqual(wasm,readFileSync('public/fieldwork.wasm'),'Browser and server engines differ.');
assert.equal(createHash('sha256').update(wasm).digest('hex'),'287e2ba263e5000cba4bade59ced2b20fb826dc43faa88a57948e355fa493dad','Rebuild, review and update the expected engine digest.');
assert(WebAssembly.validate(wasm));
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
