import {spawnSync} from 'node:child_process';
import {appendFileSync,globSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

// Enumerate runtime sources independently of imports. A new, untested module must
// fail the build even if the test runner never loaded it.
const files=globSync(['app/**/*.{ts,jsx}','server/**/*.mjs','scripts/backup.mjs','scripts/cleanup.mjs','domain/**/*.js','drawings/**/*.js','*cli.mjs']).sort();
const tests=globSync(['test/*.test.mjs','*.test.mjs','regression.mjs','test-api.mjs']).sort();
assert(files.includes('app/client.jsx')&&files.includes('app/api/projects/route.ts'));
const run=spawnSync(process.execPath,[
  '--test','--test-concurrency=2','--test-reporter=spec','--experimental-test-coverage',
  '--test-coverage-lines=100','--test-coverage-branches=100','--test-coverage-functions=100',
  ...files.map(f=>'--test-coverage-include='+f),...tests
],{encoding:'utf8',env:{...process.env,NO_COLOR:'1'},maxBuffer:8*1024*1024});
if(run.error)throw run.error;
process.stdout.write(run.stdout);
process.stderr.write(run.stderr);
if(run.status!==0)process.exit(run.status??1);
const report=run.stdout.split('start of coverage report').at(-1);
const covered=Array.from(report.matchAll(/([^/\s]+\.(?:ts|jsx|js|mjs))\s+\|\s+[0-9]/gm),m=>m[1]).sort();
assert.deepEqual(covered,files.map(f=>f.split('/').at(-1)).sort(),'A runtime source file is missing from coverage.');
console.log('Coverage checked for '+files.length+' runtime modules.');

// BF-BUILD. Use the full coverage inventory so moving code between host
// directories cannot improve the reported Blood share.
const engine=globSync('engine/*.blood').filter(f=>f!=='engine/package.blood');
const lines=s=>s.split('\n').length-Number(s.endsWith('\n'));
// Report both physical lines and UTF-8 bytes for the same files. The byte
// count makes differences in formatting density visible across languages.
const host=files.map(file=>readFileSync(file,'utf8'));
const hostLines=host.reduce((n,source)=>n+lines(source),0);
const hostBytes=host.reduce((n,source)=>n+Buffer.byteLength(source),0);
let bloodBytes=0;
const bloodLines=engine.reduce((n,f)=>{
  const source=readFileSync(f,'utf8');
  const runtime=source.replace(/^test "[^\n]+\{[\s\S]*?^\}\n?/gm,'');
  assert.doesNotMatch(runtime,/^test\s/m,'Review test block boundaries in '+f);
  bloodBytes+=Buffer.byteLength(runtime);
  return n+lines(runtime);
},0);
const share=100*bloodLines/(hostLines+bloodLines);
console.log('Runtime source lines, Blood '+bloodLines+' ('+share.toFixed(2)+'%), JS/TS '+hostLines+'.');
const byteShare=100*bloodBytes/(hostBytes+bloodBytes);
console.log('Runtime source bytes, Blood '+bloodBytes+' ('+byteShare.toFixed(2)+'%), JS/TS '+hostBytes+'.');

// BF-BUILD. Only publish aggregates after every coverage check succeeds.
if(process.env.GITHUB_ACTIONS==='true' && process.env.GITHUB_STEP_SUMMARY){
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,[
    '### Bloodfloor runtime source',
    '',
    '| Measure | Blood | JS, JSX and TS | Blood share |',
    '| --- | ---: | ---: | ---: |',
    '| Physical lines | '+bloodLines+' | '+hostLines+' | '+share.toFixed(2)+'% |',
    '| UTF-8 bytes | '+bloodBytes+' | '+hostBytes+' | '+byteShare.toFixed(2)+'% |',
    '',
    'The source inventory excludes tests, dependencies, generated files and build tools. It measures source size. See docs/BLOOD.md for coverage and equivalence methods.',
    ''
  ].join('\n'));
}
