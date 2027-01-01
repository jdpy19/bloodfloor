import test from 'node:test';
import assert from 'node:assert/strict';
import {bakerJamesFarm,farmEnvelopes,farmPlacement} from '../domain/bakerJamesFarm.js';
import {farmHouse,farmStarter} from '../domain/farmHouses.js';
import {farmFootprintGrade,farmGrade} from '../domain/farmGrade.js';
import {analyzeFeature} from '../domain/developmentAnalysis.js';
import {engineeringReport,seedEngineering} from '../domain/engineering.js';
import {starter} from '../domain/project.js';
import {readParcel} from '../drawings/plot.js';

const lots=bakerJamesFarm().features.filter(f=>f.kind==='lot');
const [,hill,gentle]=lots;
const flat={x:-1000,y:-1500,step:3000,cols:2,rows:2,z:[0,0,0,0]};
const near=(actual,expected,eps=1e-7)=>assert.ok(Math.abs(actual-expected)<eps,actual+' vs '+expected);

test('all proposed envelope sections share one site surface with the child civil worksheet',()=>{
  assert.equal(lots.length,7);
  for(const lot of lots){
    const initial=structuredClone(lot);
    const g=farmGrade(lot);
    const {low,high,slope,relief,run,pad,center,profile,section,triangles,area,cut,fill}=g;
    assert.equal(g.approval,false);
    assert.deepEqual(g.outline,farmEnvelopes[lot.id]);
    assert.ok(low<center&&center<high&&cut>0&&fill>0);
    assert.equal(pad,Math.round(center*10)/10);
    assert.equal(relief,high-low);
    near(area,analyzeFeature({kind:'lot',points:farmEnvelopes[lot.id]}).area);
    near(run,Math.hypot(...section[0].map((n,k)=>n-section[1][k])));
    near(slope,100*relief/run);
    assert.deepEqual(profile[0],[0,low]);
    assert.deepEqual(profile.at(-1),[run,high]);
    assert.ok(profile.length>2);
    profile.slice(1).forEach(([distance,z],i)=>{
      assert.ok(distance>profile[i][0]&&z>=low&&z<=high);
    });
    const child=starter(lot.name,false);
    Object.assign(child.p,readParcel(JSON.stringify(lot.points)));
    assert.equal(triangles.length,48);
    const [ox,oy]=[0,1].map(k=>Math.min(...lot.points.map(p=>p[k])));
    const vertices=new Map();
    for(const triangle of triangles){
      assert.match(triangle.source,/proposed envelope .*contour interpolation/);
      for(const key of 'ABC'){
        const x=triangle['x'+key]+ox,y=triangle['y'+key]+oy;
        assert.equal(triangle['f'+key],pad);
        vertices.set([x,y].map(n=>n.toFixed(3)).join(),triangle['z'+key]);
      }
    }
    assert.equal(vertices.size,35);
    assert.deepEqual(section.map(pt=>vertices.get(pt.map(n=>n.toFixed(3)).join())),[low,high]);
    const report=engineeringReport({...seedEngineering(),grades:triangles},child.p);
    assert.deepEqual(report.summary.earthwork,{area,cut,fill});
    assert.deepEqual(lot,initial);
  }
});

test('uneven H1 differs from H2 and changing the lot trial pad changes only quantities and finished z',()=>{
  const g=farmGrade(hill),h=farmGrade(gentle);
  near(g.slope,8.95,0.01);
  near(h.slope,1.16,0.01);
  near(g.cut,36.69,0.01);
  near(g.fill,21.43,0.01);
  assert.ok(g.profile.some(([d,z])=>Math.abs(z-g.low-g.relief*d/g.run)>0.1));
  const raised=farmGrade({...hill,padZ:g.pad+1});
  assert.ok(raised.cut<g.cut&&raised.fill>g.fill);
  near((raised.fill-raised.cut)-(g.fill-g.cut),g.area/27);
  assert.deepEqual(raised.profile,g.profile);
  assert.deepEqual(raised.section,g.section);
  assert.equal(hill.padZ,null);
  const lowered=farmGrade({...hill,padZ:raised.pad},g.low);
  assert.equal(lowered.fill,0);
  assert.equal(farmGrade(hill,g.high).cut,0);
});

test('flat land at zero stays known and one foot of uniform depth yields area / 27 yd³',()=>{
  const g=farmGrade(hill,null,flat);
  assert.ok(g.run>0);
  for(const k of ['low','high','relief','slope','pad','center','cut','fill'])assert.equal(g[k],0);
  assert.ok(g.profile.every(([,z])=>z===0));
  near(farmGrade(hill,1,flat).fill,g.area/27);
  near(farmGrade(hill,-1,flat).cut,g.area/27);
  assert.equal(farmGrade({...hill,padZ:7},0,flat).pad,0);
});

test('an eight-foot ramp across the H1 parallelogram splits into equal wedges at mid-height',()=>{
  const [[x,y],[bx,by],,[dx,dy]]=farmEnvelopes.H1;
  // Affine height is zero at the first and fourth corners, eight at the other two.
  const cross=(u,v)=>(u-x)*(dy-y)-(v-y)*(dx-x);
  const height=(u,v)=>8*cross(u,v)/cross(bx,by);
  const z=[height(-1000,-1500),height(2000,-1500),height(-1000,1500),height(2000,1500)];
  const g=farmGrade(hill,4,{...flat,z});
  near(g.low,0);
  near(g.high,8);
  for(const [d,z] of g.profile)near(z,8*d/g.run);
  // Each wedge covers half the plan with two feet of mean depth.
  near(g.fill,g.area/27);
  near(g.cut,g.area/27);
});

test('edited parcels, unsupported samples and invalid pad inputs suppress the entire estimate',()=>{
  const edited=structuredClone(hill);
  edited.points[1][0]+=0.001;
  for(const lot of [undefined,null,{kind:'road'},edited])assert.equal(farmGrade(lot),null);
  for(const pad of [Infinity,NaN,'801',50001])assert.equal(farmGrade(hill,pad),null);
  assert.equal(farmGrade(hill,null,null),null);
  for(const patch of [{x:NaN},{y:Infinity},{cols:1.5},{rows:1.2},{cols:1},{rows:1},
    {step:0},{step:NaN},{z:null},{z:[0,0]},{x:-120},{y:-440},{x:-3140},{y:-3430},
    {z:[null,0,0,0]},{z:[0,0,NaN,0]},{z:[0,0,0,50001]}]){
    assert.equal(farmGrade(hill,null,{...flat,...patch}),null);
  }
});

function template(lot){
  const {p}=farmStarter(farmHouse(lot.id));
  const parcel=readParcel(JSON.stringify(lot.points));
  const snap=n=>Math.round(n*1000)/1000;
  return Object.assign(p,{lotW:snap(parcel.lotW),lotD:snap(parcel.lotD),
    points:parcel.points.map(pt=>pt.map(snap))},farmPlacement(lot,p));
}

test('all linked templates use actual placed body and porch rectangles without grading adjacent yard',()=>{
  for(const lot of lots){
    const p=template(lot),initial=structuredClone(p);
    const g=farmFootprintGrade(lot,p);
    assert.equal(g.approval,false);
    assert.equal(g.outline.length,8);
    assert.equal(g.triangles.length,104);
    assert.ok(g.triangles.every(t=>t.source.includes('template and porch')));
    assert.equal(g.pad,farmGrade(lot).pad);
    near(g.area,(p.width*p.depth+288*p.porch)/144);
    const [ox,oy]=[0,1].map(k=>Math.min(...lot.points.map(pt=>pt[k])));
    const [x,y]=g.outline[0];
    near(x-ox,p.x);
    near(y-oy,p.y);
    near(g.outline[1][0]-x,p.width/12);
    near(g.outline[2][1]-y,p.depth/12);
    near(g.outline[4][0]-g.outline[5][0],24);
    near(g.outline[4][1]-g.outline[3][1],p.porch/12);
    const {area,cut,fill}=g;
    assert.deepEqual(engineeringReport({...seedEngineering(),grades:g.triangles},p).summary.earthwork,
      {area,cut,fill});
    assert.deepEqual(p,initial);
  }
});

test('moving and resizing a template or editing its parent pad updates its own grade study',()=>{
  const p=template(hill);
  const g=farmFootprintGrade(hill,p),moved=farmFootprintGrade(hill,{...p,x:p.x+10});
  near(moved.outline[0][0]-g.outline[0][0],10);
  assert.notEqual(moved.center,g.center);
  const resized=farmFootprintGrade(hill,{...p,depth:p.depth+12});
  near(resized.area-g.area,p.width/12);
  const raised=farmFootprintGrade({...hill,padZ:g.pad+1},p);
  assert.ok(raised.fill>g.fill&&raised.cut<g.cut);
  near((raised.fill-raised.cut)-(g.fill-g.cut),g.area/27);
  const level=farmFootprintGrade(hill,p,1,flat);
  near(level.fill,g.area/27);
  assert.equal(level.cut,0);
});

test('no footprint study for edited parent or child boundaries, invalid template, poor fit or terrain gap',()=>{
  const p=template(hill);
  for(const lot of [null,{...hill,points:hill.points.slice(1)}])assert.equal(farmFootprintGrade(lot,p),null);
  const changed=structuredClone(p);
  changed.points[0][0]+=0.001;
  for(const invalid of [null,changed,{...p,width:20},{...p,points:[]},{...p,x:0}]){
    assert.equal(farmFootprintGrade(hill,invalid),null);
  }
  assert.equal(farmFootprintGrade(hill,p,null,{...flat,z:[0,0,0,null]}),null);
});
