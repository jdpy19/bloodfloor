import test from 'node:test';
import assert from 'node:assert/strict';
import {starter,validate} from './domain/project.js';

import {dateOK} from './domain/field.js';

const evidence={note:'Field note',by:'Owner',date:'2024-02-29',basis:'a'.repeat(64),file:null};
const access={w2:null,h2:null,s2:null,w3:35,h3:20,s3:0};
const review=records=>validate({...starter(),records});

test('evidence preserves missing dimensions and rejects invalid observations or records',()=>{
  assert.equal(dateOK('2024-02-29'),true);
  assert.equal(dateOK('2023-02-29'),false);
  assert.equal(dateOK(null),false);
  const records={access:{...evidence,values:access},final:{...evidence,readings:{risers:[7,7],treads:[10]}}};
  assert.equal(review(records).records,records);
  assert.throws(()=>review({access:{...evidence,values:{...access,s3:-.001}}}),/Sill height/);
  assert.throws(()=>review({access:{...evidence,values:{...access,w3:NaN}}}));
  assert.throws(()=>review({access:{...evidence,values:{...access,h3:undefined}}}));
  assert.throws(()=>review({access:{...evidence,values:{...access,h3:'10'}}}),/Clear height/);
  assert.throws(()=>review({civil:{...evidence,values:access}}),/Unexpected/);
  assert.throws(()=>review({final:{...evidence,readings:{risers:[NaN,7],treads:[10]}}}),/positive riser/);
  assert.throws(()=>review({final:{...evidence,readings:{risers:[0,7],treads:[10]}}}),/positive riser/);
  assert.throws(()=>review({brief:{...evidence,blocked:1}}),/Invalid record status/);
  assert.throws(()=>review({brief:{...evidence,date:'2023-02-29'}}),/valid date/);
  assert.throws(()=>review({brief:{...evidence,basis:''}}),/Invalid evidence revision/);
  assert.throws(()=>review({unrecognized:evidence}),/milestone/);
});

test('references compare the identity of the file independently of property order',()=>{
  const file={id:'f7d765e4-d455-4019-a623-000000000001',type:'application/pdf',name:'Plan A.pdf',size:1024,digest:'b'.repeat(64)};
  const records={brief:{...evidence,file},scope:{...evidence,file:Object.fromEntries(Object.entries(file).reverse())}};
  assert.equal(review(records).records,records);
  records.scope.file.name='Plan B.pdf';
  assert.throws(()=>review(records),/Conflicting file references/);
});
