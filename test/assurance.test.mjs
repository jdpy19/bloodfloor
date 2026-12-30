import test from 'node:test';
import assert from 'node:assert/strict';
import {checkTrace,recordPaths} from '../scripts/assurance.mjs';
import {execFileSync} from 'node:child_process';

const data=()=>({
  decisions:[{id:'BF-TEST',concern:'Loss',choice:'Verify',residual:'Review',basis:{NIST:'CP-9'},files:['server/b.mjs'],tests:['test/b.test.mjs']}],
  standards:[],sources:{NIST:['Controls','https://csrc.nist.gov/']},
  paths:new Set(['server/b.mjs','test/b.test.mjs']),changed:['server/b.mjs'],
  records:[{decision:'BF-TEST',reason:'Check the backup before publishing it.',files:['server/b.mjs'],tests:['test/b.test.mjs']}]
});
test('BF-CHANGE requires a decision, a trustworthy link, tests and evidence for changes',()=>{
  assert.deepEqual(checkTrace(data()).links.get('server/b.mjs'),['BF-TEST']);
  for(const mutate of [
    d=>d.paths.add('domain/new.js'),
    d=>{d.paths.add('package.json');d.decisions[0].files.push('package.json');d.changed.push('package.json')},
    d=>d.records.splice(0),d=>d.records[0].files.push('other.mjs'),
    d=>d.records[0].reason='ok',d=>d.records[0].tests=['README.md'],d=>d.paths.delete('test/b.test.mjs'),
    d=>d.decisions[0].basis={},d=>d.decisions[0].basis.unknown='source',d=>d.decisions[0].residual='',
    d=>d.sources.NIST[1]='http://example.invalid',d=>d.decisions.push(d.decisions[0]),d=>d.standards.push({id:'NIST'})
  ]){
    const d=data();
    mutate(d);
    assert.throws(()=>checkTrace(d));
  }
});
test('BF-CHANGE file lookup shows responsible controls, residual risks and verification paths',()=>{
  const {decisions,references}=JSON.parse(execFileSync(process.execPath,['scripts/standards.mjs','server/recovery.mjs'],{encoding:'utf8'}));
  assert.equal(decisions[0].id,'BF-DR');
  assert.match(references.GCM[1],/^https:\/\/csrc\.nist\.gov/);
  assert(decisions[0].tests.includes('test/recovery.test.mjs'));
});
test('BF-CHANGE only new dated records count toward change evidence',()=>{
  const old='assurance/changes/2026-12-29-first.json', fresh='assurance/changes/2026-12-30-revision.json';
  const prior=new Set([old]);
  assert.deepEqual(recordPaths([fresh,'README.md'],prior),[fresh]);
  assert.throws(()=>recordPaths([old,fresh],prior),/immutable/);
  assert.throws(()=>recordPaths(['assurance/changes/no-date.json'],prior),/dated/);
});
