import test from 'node:test';
import assert from 'node:assert/strict';
import { starter } from './domain/project.js';
import { currentModel } from './domain/contract.js';
import { patchModel } from './domain/model.js';
import { fieldDay, fieldRows, seedField } from './domain/field.js';
import { appendAsBuilt, compareDimension, dimensionOptions } from './domain/asbuilt.js';

const model=currentModel(starter()),hash='a'.repeat(64);
const input={id:'L1',key:'height',observed:'108.1',tolerance:'.1',by:'Field tester',reference:'Survey 02 / spec 9',date:fieldDay()};
const compare=patch=>compareDimension(model,{...input,...patch});
test('As-built review compares both inclusive limits exactly and supports signed coordinates',()=>{
  assert.equal(compare({}).state,'within');
  assert.equal(compare({}).difference,'+0.1');
  assert.equal(compare({observed:107.9}).difference,'-0.1');
  assert.equal(compare({observed:'107.9'}).state,'within');
  assert.equal(compare({observed:'107.899999'}).state,'outside');
  assert.equal(compare({observed:108,tolerance:0}).difference,'0');
  assert.equal(compare({key:'z',observed:'-.125',tolerance:.1}).state,'outside');
  assert.equal(compare({observed:'-1'}).state,'unmeasured');
  assert.equal(compare({}).approval,false);
});
test('Unusable model inputs, ratios and counts never become linear measurements',()=>{
  const options=dimensionOptions(model);
  assert.ok(options.some(c=>c.collection==='walls'&&c.dimensions.some(d=>d.key==='length')));
  assert.ok(options.every(c=>c.dimensions.every(d=>!['pitch','risers','count'].includes(d.key))));
  const footing=options.find(c=>c.collection==='footings');
  for(const data of [{id:footing.id,key:'base'},{id:'DOES_NOT_EXIST'},{key:'__proto__'},{key:'name'},
      {observed:''},{observed:null},{observed:false},{observed:'0x44'},{observed:Infinity},{tolerance:-1},{tolerance:''},{tolerance:'0.0000001'}]){
    assert.equal(compare(data).state,'unmeasured');
    assert.throws(()=>appendAsBuilt(model,seedField(),hash,{...input,...data}));
  }
});
test('Edited components drive review tickets without mutating the model or closing work',()=>{
  const field=seedField(),first=appendAsBuilt(model,field,hash,{...input,status:'closed',kind:'permit',basis:'b'.repeat(64)});
  assert.equal(field.events.length,0);
  const e=first.events[0];
  assert.equal(e.kind,'asbuilt');assert.equal(e.status,'open');assert.equal(e.basis,hash);
  assert.equal(e.owner,input.by);assert.equal(e.reference,input.reference);
  assert.ok(e.note.includes('levels.L1.height')&&e.note.includes('108.1 in')&&e.note.includes('+0.1 in')&&e.note.includes(hash));
  const edited=patchModel(model,{collection:'levels',id:'L1',changes:{height:109}});
  const next='b'.repeat(64),second=appendAsBuilt(edited,first,next,input);
  assert.equal(first.events.length,1);assert.equal(second.events[1].kind,'issue');
  assert.equal(second.events[1].status,'open');assert.equal(second.events[1].ticket,2);
  assert.ok(second.events[1].note.includes('-0.9 in'));
  assert.equal(model.levels[0].height,108);
  assert.equal(fieldRows(second,next).find(r=>r.ticket===1).stale,true);
});
test('As-built entries require the design, responsible person, date and external source',()=>{
  for(const patch of [{date:''},{date:'9999-12-31'},{date:'2025-02-29'},{reference:' '},{by:''}]){
    assert.throws(()=>appendAsBuilt(model,seedField(),hash,{...input,...patch}));
  }
  assert.throws(()=>appendAsBuilt(model,seedField(),'',input));
});
test('The ABI accepts entered decimal text only and keeps signed zero in the report',()=>{
  const zero=compare({key:'z',observed:' -0.000000 ',tolerance:'+.0'});
  assert(Object.is(zero.observed,-0));
  assert.equal(zero.difference,'0');
  assert.equal(compare({observed:'+0000108.1',tolerance:'+.100000'}).state,'within');
  for(const observed of ['1.','+','-.','1e-6','1.00.1','1000000.000001','00000108']){
    assert.equal(compare({observed}).state,'unmeasured');
  }
  for(const by of [null,'A\n','A\rB'])assert.throws(()=>appendAsBuilt(model,seedField(),hash,{...input,by}),/measurer/);
});

test('The native picker preserves signed values and ticket text retains escaped attribution',()=>{
  const edited=structuredClone(model);
  edited.levels[0].z=-0;
  const selected=dimensionOptions(edited).find(v=>v.id===edited.levels[0].id);
  assert(Object.is(selected.dimensions.find(d=>d.key==='z').value,-0));
  const by='  Reviewer "A" 🚜  ';
  const event=appendAsBuilt(model,seedField(),hash,{...input,by}).events[0];
  assert.equal(event.owner,by.trim());
  assert(event.note.includes('Measured by '+by.trim()+' on '+input.date));
  assert(!event.note.includes('closed'));
});
