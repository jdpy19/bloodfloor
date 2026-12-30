// BF-ENGINE and BF-FIELD. These execute the same WebAssembly as the studio.
import assert from 'node:assert/strict';
import test from 'node:test';
import {blood,install,outText,vector} from './domain/blood.js';
import {compareDimension} from './domain/asbuilt.js';
import {readParcel} from './drawings/plot.js';
import {starter} from './domain/project.js';
import {currentModel} from './domain/contract.js';

test('A browser without the Blood module stops before any numerical fallback',()=>{
  const e=blood();
  assert.equal(e.engine_abi(),5);
  assert.throws(()=>install({...e,engine_abi:()=>4}),/refresh/);
  assert.throws(()=>install({...e,rule_release:()=>1}),/refresh/);
  assert.throws(()=>install({engine_abi:()=>5}),/refresh/);
  assert.equal(blood(),e);
  const host=globalThis.process;
  try{
    install(undefined);
    globalThis.process=undefined;
    assert.throws(blood,/not been loaded/);
  }finally{
    globalThis.process=host;
    install(e);
  }
  assert.equal(blood(),e);
});
test('Interchange frees slices on exceptional paths and refuses unterminated text',()=>{
  assert.throws(()=>vector([1],()=>{}, {blood_alloc:()=>0}),/Insufficient memory/);
  assert.throws(()=>outText(8,()=>-1),/Invalid Blood text/);
  assert.throws(()=>outText(8,(p,n)=>{
    new Uint8Array(blood().memory.buffer,p,n).fill(65);
    return 0;
  }),/Invalid Blood text/);
  let released;
  const host={...blood(),blood_free(p,n){released=n;blood().blood_free(p,n)}};
  assert.throws(()=>vector([],()=>{throw Error('interrupted')},host),/interrupted/);
  assert.equal(released,8);
});
test('Image calibration measures lengths, rounds ties and leaves missing references unknown',()=>{
  const e=blood();
  assert.equal(e.measure_center(51,480),6);
  assert.equal(e.measure_center(39,480),0);
  assert.equal(e.measure_trace(42,37,39,41),5);
  assert.equal(e.measure_trace(12,12,12,12),0);
  assert.equal(e.measure_length(4,3,10,1,0),7.5);
  assert.equal(e.measure_length(4,3,10,1,1),8);
  assert.equal(e.measure_length(4,3,10,12,1),90);
  assert.ok(Number.isNaN(e.measure_length(0,1,10,12,0)));
});
test('Exact decimal comparison respects negative coordinates and very small model exponents',()=>{
  const m=currentModel(starter());
  const change=(z,observed,tolerance)=>{
    m.levels[0].z=z;
    return compareDimension(m,{id:'L1',key:'z',observed,tolerance});
  };
  assert.equal(change(-99.99,900.01,1000).difference,'+1000');
  assert.equal(change(2e-7,0,0).difference,'-0.0000002');
  assert.equal(change(5e-324,0,0).difference,'-0.'+'0'.repeat(323)+'5');
  assert.equal(change(-5e-324,1,1).state,'outside');
  assert.equal(change(5e-324,1,1).state,'within');
  assert.equal(change(0,1000001,1).state,'unmeasured');
});

test('Fresh GeoJSON keeps a wall touching the east boundary outside the allowed footprint',()=>{
  const {points,lotW}=readParcel(JSON.stringify({type:'Polygon',coordinates:[
    [[-86,38.003],[-85.999,38.003],[-85.999,38.004],[-86,38.004],[-86,38.003]]
  ]}));
  assert.equal(lotW,288.15054608373714);
  const check=x=>vector(points.flat(),(p,n)=>blood().rule_lot(p,n,x,90,720,480,72));
  assert.equal(check(228.15054608373714),0);
  assert.equal(check(228.1505460837),1);
  assert.equal(check(228.1505460838),0);
});
