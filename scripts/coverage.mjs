import {spawnSync} from 'node:child_process';
import {globSync} from 'node:fs';
import assert from 'node:assert/strict';

// Enumerate runtime sources independently of imports. A new, untested module must
// fail the build even if the test runner never loaded it.
const files=globSync(['app/**/*.{ts,jsx}','server/**/*.mjs','scripts/backup.mjs','scripts/cleanup.mjs','domain/**/*.js','drawings/**/*.js','*cli.mjs']).sort();
const tests=globSync(['test/*.test.mjs','*.test.mjs','regression.mjs','test-api.mjs']).sort();
assert(files.includes('app/client.jsx')&&files.includes('app/api/projects/route.ts'));
const run=spawnSync(process.execPath,[
  '--test','--test-reporter=spec','--experimental-test-coverage',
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
