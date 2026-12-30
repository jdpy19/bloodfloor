// BF-ENGINE and BF-FIELD. These execute the same WebAssembly as the studio.
import assert from 'node:assert/strict';
import test from 'node:test';
import {blood,install,outText,vector,render,bytes,binary} from './domain/blood.js';
import {compareDimension} from './domain/asbuilt.js';
import {readParcel} from './drawings/plot.js';
import {starter} from './domain/project.js';
import {currentModel} from './domain/contract.js';

test('A browser without the Blood module stops before any numerical fallback',()=>{
  const e=blood();
  assert.equal(e.engine_abi(),7);
  assert.throws(()=>install({...e,engine_abi:()=>6}),/refresh/);
  assert.throws(()=>install({...e,rule_release:()=>1}),/refresh/);
  assert.throws(()=>install({engine_abi:()=>7}),/refresh/);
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
test('Image calibration exports compose across the Wasm boundary',()=>{
  const e=blood();
  const scale=e.measure_trace(0,0,0,4);
  assert.equal(e.measure_length(scale,3,10,1,1),e.measure_center(56,480));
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

test('Native text retries a short buffer once and rejects invalid lengths, encodings and terminators',()=>{
  const bytes=(...a)=>(p,n)=>{
    if(a.length<=n)new Uint8Array(blood().memory.buffer,p,n).set(a);
    return a.length;
  };
  assert.equal(render(bytes(226,130,172,0),1),'€');
  assert.equal(render(bytes(65,0,66,0)),'A\0B');
  for(const length of [-1,0,0.5,NaN,Infinity,67108865])assert.throws(()=>render(()=>length),/output length/);
  assert.throws(()=>render(bytes(1,2)),/terminator/);
  assert.throws(()=>render(bytes(255,0)),TypeError);
  assert.throws(()=>render((p,n)=>n+1),/Unstable/);
});

test('Binary transfers preserve all octets and reject overreported lengths',()=>{
  const input=Uint8Array.of(0,255,1,2);
  const copy=bytes(input,(p,n)=>binary(n+1,(q,m)=>{
    new Uint8Array(blood().memory.buffer,q,m).set(new Uint8Array(blood().memory.buffer,p,n));
    return n;
  }));
  assert.deepEqual(copy,input);
  for(const n of [-1,1.5,3])assert.throws(()=>binary(2,()=>n),/binary result/);
});
