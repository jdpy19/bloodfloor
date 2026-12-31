import assert from 'node:assert/strict';
import test from 'node:test';
import {analyzeFeature,lotsOverlap,summarizeDevelopment} from './domain/developmentAnalysis.js';
import {blood,frame,outVector,vector} from './domain/blood.js';

const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const square=rect(0,0,12,12);
const route=[[0,0],[3,4],[8,4]];
const line={kind:'sewer',points:route,startZ:818,endZ:817.75};
const lot=points=>({kind:'lot',points,project:null});

test('horizontal runs and signed average endpoint slopes preserve unknowns and exact zero',()=>{
  assert.deepEqual(analyzeFeature(line),{area:null,length:10,slope:-2.5});
  assert.equal(analyzeFeature({...line,kind:'grade',startZ:807.75}).slope,100);
  assert.equal(analyzeFeature({...line,endZ:818}).slope,0);
  for(const patch of [{startZ:null},{endZ:null},{kind:'electric'},{kind:'road'}]){
    assert.equal(analyzeFeature({...line,...patch}).slope,null);
  }
  assert.equal(analyzeFeature({kind:'road',points:[[1.001,-1.001],[1.004,-1.005]]}).length,0.005);
  assert.equal(analyzeFeature({kind:'grade',points:[[0,0],[1,1]]}).length,Math.SQRT2);
});

test('lot and retention areas use simple unclosed rings on the decimal grid, independent of winding',()=>{
  const points=[[0,0],[6,0],[6,2],[2,2],[2,4],[0,4]];
  assert.deepEqual(analyzeFeature(lot(points)),{area:16,length:null,slope:null});
  assert.equal(analyzeFeature({kind:'retention',points:points.toReversed()}).area,16);
  assert.equal(analyzeFeature(lot(rect(-100000,-100000,200000,200000))).area,40000000000);
  // Absolute products are near 1e16 in grid units. A half-cell triangle
  // must survive cancellation even at the far corner of the work area.
  assert.equal(analyzeFeature(lot([[100000,100000],[99999.999,100000],[100000,99999.999]])).area,0.0000005);
  const many=Array.from({length:64},(_,x)=>[x,x%2]);
  assert.ok(analyzeFeature({...line,points:many}).length>63);
  assert.throws(()=>analyzeFeature({...line,points:[...many,[64,0]]}),/2–64/);
});

test('invalid topology refuses duplicate vertices, backtracking, crossings and T contacts',()=>{
  for(const points of [[[0,0],[0,0]],[[0,0],[1,1],[0,0]]]){
    assert.throws(()=>analyzeFeature({...line,points}),/duplicate/);
  }
  for(const points of [
    [[0,0],[3,3],[1,1]],[[0,0],[3,3],[0,3],[3,0]],[[0,0],[4,0],[3,4],[3,0]]
  ]){
    for(const kind of ['lot','road'])assert.throws(()=>analyzeFeature({kind,points}),/crossings/);
  }
  for(const points of [route.slice(0,2),[[NaN,1],[2,1],[3,0]],[[0,0],[0.0001,1],[2,0]],[[0,0],[2,1],[100001,1]]]){
    assert.throws(()=>analyzeFeature(lot(points)),/local feet/);
  }
  assert.throws(()=>analyzeFeature({...line,kind:'unknown'}),/local feet/);
  assert.equal(analyzeFeature({...line,points:[[0,0],[2,0],[5,0]]}).length,5);
});

test('exact lot overlap distinguishes shared boundaries, interior contact and concave notches',()=>{
  const notch=[[0,0],[12,0],[12,12],[8,12],[8,4],[4,4],[4,12],[0,12]];
  const cases=[
    [square,rect(12,0,6,5),false],
    [square,rect(12,12,1,1),false],
    [square,rect(13,11,1,1),false],
    [square,[[12,3],[13,2],[13,4]],false],
    [square,rect(3,3,1,1),true],
    [square,square,true],
    [square,[[0,0],[3,0],[12,0],[12,12],[0,12]],true],
    [square,rect(11.999,0,1,12),true],
    [square,[[0,6],[6,0],[12,6],[6,12]],true],
    [square,rect(-1,3,14,1),true],
    [notch,rect(4,4,4,8),false],
    [notch,rect(4,3.999,4,8),true],
    [notch,rect(3,12,8,2),false],
    [notch,rect(3,11,8,2),true],
    [notch,[[4,10],[6,6],[8,10]],false],
    [notch,[[4,10],[6,3],[8,10]],true]
  ];
  for(const [a,b,expected] of cases){
    for(const left of [a,a.toReversed()])for(const right of [b,b.toReversed()]){
      assert.equal(lotsOverlap(lot(left),lot(right)),expected,JSON.stringify({left,right}));
      assert.equal(lotsOverlap(lot(right),lot(left)),expected,JSON.stringify({left,right}));
    }
  }
});

test('development summary counts linked lots and reports lengths and retention surface, independent of storage',()=>{
  assert.deepEqual(summarizeDevelopment({features:[]}),{road:0,sewer:0,electric:0,retention:0,lots:0,linked:0});
  const features=[line,{kind:'road',points:route},{kind:'electric',points:route},{...line,kind:'grade'},
    {...line,points:[[0,1],[0,6]]},lot(square),{...lot(rect(-8,0,8,8)),project:'43b70015-c0b3-4bfa-9cb8-033b4a7e50cc'},
    {kind:'retention',points:square,storage:null,required:null}];
  assert.deepEqual(summarizeDevelopment({features}),{road:10,sewer:15,electric:10,retention:144,lots:2,linked:1});
});

test('triangular lots agree with an independent separating-axis test on a small grid',()=>{
  // Repeated grid sites intentionally create shared vertices and segments.
  let seed=8743;
  const coordinate=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>28)-8;
  function triangle(){
    for(;;){
      const points=Array.from({length:3},()=>[coordinate(),coordinate()]);
      const [[x,y],[s,t],[u,v]]=points;
      if((s-x)*(v-y)!==(u-x)*(t-y))return points;
    }
  }
  function separates(a,b){
    return a.some(([x,y],i)=>{
      const [s,t]=a[(i+1)%3];
      const project=([u,v])=>(s-x)*v-(t-y)*u;
      const left=a.map(project),right=b.map(project);
      return Math.max(...left)<=Math.min(...right)||Math.max(...right)<=Math.min(...left);
    });
  }
  for(let i=0;i<1000;i++){
    const a=triangle(),b=triangle();
    assert.equal(lotsOverlap(lot(a),lot(b)),!separates(a,b)&&!separates(b,a),JSON.stringify({a,b}));
  }
});

test('malformed geometry frames are refused before numerical work',()=>{
  const e=blood();
  assert.equal(vector(square.flat(),(p,n)=>e.development_overlap(p,n,p,n-1)),1);
  vector(route.flat(),(p,n)=>outVector(2,(q,m)=>{
    assert.equal(e.development_feature(0,p,n,0,0,q,m),1);
  }));
  for(const row of [[1,5],[-1,5,0],[5,Infinity,0],[1,0,0],[0,5,2]]){
    assert.throws(()=>frame('development_summary',row,6),/Invalid studio input/);
  }
});
