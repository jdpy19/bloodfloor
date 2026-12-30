// BF-HISTORY and BF-AGENT. Exercise the shipped Wasm boundary with records
// large enough to grow linear memory, and exact JSON numbers and labels.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldRows} from './domain/field.js';
import {progress} from './domain/stages.js';
import {starter} from './domain/project.js';
import {blood,text,revisionDiff,install} from './domain/blood.js';
import {canonical} from './domain/contract.js';
import {matchesRevision} from './domain/proposals.js';

test('History preserves both register prefixes through canonical serialization',()=>{
  const preserved=(old,next)=>text(JSON.stringify(canonical([old,next])),blood().revision_history);
  const events=Array.from({length:500},(_,id)=>({id,note:'ü'.repeat(460)}));
  const old={events,plans:[{title:'A',date:'2025-03-01'}]};
  const next={events:[...events],plans:[{date:'2025-03-01',title:'A'},{title:'B'}]};
  assert.equal(preserved(old,next),1);
  assert.equal(preserved(old,{...next,plans:[]}),0);
  assert.equal(preserved(old,{...next,events:events.toReversed()}),0);
  next.events[499]={...events[499],note:'changed'};
  assert.equal(preserved(old,next),0);
  assert.equal(text('{',blood().revision_history),0);
});

test('Revision envelope carries a single operation on one exact revision',()=>{
  const id={project:'sample',base:3,design:'c'.repeat(64)};
  const draft={...id,changes:{x:10}};
  assert.equal(matchesRevision(draft,id),1);
  for(const packet of [{...draft,base:'3'},{...draft,project:'other'},{...draft,objects:[]},{...draft,design:'other'},{...draft,extra:undefined},{...id,note:'no changes'},null,[]])
    assert.ok(!matchesRevision(packet,id));
});

test('Edited labels and numeric values survive the revision wire exactly',()=>{
  const before={id:'F',name:'Room "B" ↗',z:5e-324},after={...before,name:'水 \\ 🏠',z:1.0000000000000002};
  assert.deepStrictEqual(revisionDiff(1,{levels:[before]},{levels:[after]}),[
    {key:'levels.F.name',before:before.name,after:after.name,unit:''},
    {key:'levels.F.z',before:before.z,after:after.z,unit:''}
  ]);
  assert.deepStrictEqual(revisionDiff(3,[{id:'A',state:'pass'},{id:'A',state:'fail'},{id:'B',state:'review'}],
    [{id:'A',state:'pass'},{id:'C',state:'unknown'}]),[
    {id:'A',before:'fail',after:'pass'},{id:'C',before:'new',after:'unknown'},{id:'B',before:'review',after:'removed'}
  ]);
});

test('Only changed dimensions are reported and their original zero signs survive JSON',()=>{
  const a={x:-0,y:0,z:1,w:-0},b={x:0,y:-0,z:-0,w:1};
  assert.deepStrictEqual(revisionDiff(0,a,b),[{key:'z',before:1,after:-0},{key:'w',before:-0,after:1}]);
});

test('Malformed register input and a rejected rollup cannot look complete',()=>{
  assert.throws(()=>fieldRows({events:[{ticket:2,due:''}],plans:[]},'test'),/Invalid field register/);
  const e=blood();
  try{
    install({...e,history_progress:()=>0});
    assert.throws(()=>progress(starter(),'test',{checks:[]}),/Invalid stage register/);
  }finally{install(e)}
});
