import test from 'node:test';
import assert from 'node:assert/strict';
import {bakerJamesFarm,farmEnvelopes,farmPlacement} from '../domain/bakerJamesFarm.js';
import {farmHouse,farmStarter} from '../domain/farmHouses.js';
import {modelReport,seedModel} from '../domain/model.js';
import {farmFootprintGrade,farmGrade,farmModelGrade,farmModelOutlines,padComparison} from '../domain/farmGrade.js';
import {analyzeFeature} from '../domain/developmentAnalysis.js';
import {engineeringReport,seedEngineering} from '../domain/engineering.js';
import {starter} from '../domain/project.js';
import {reviewSheets} from '../drawings/documents.js';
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
  const {p}=starter(lot.name);
  Object.assign(p,farmHouse(lot.id).dimensions);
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

function plates(...boxes){
  const m=seedModel(template(hill));
  m.floors=boxes.map(([x,y,w,d],i)=>({...m.floors[0],id:'F'+(i+1),x,y,w,d}));
  return m;
}

test('multi-plate grade includes porch and garage once, excludes upper plates and follows the placed model',()=>{
  const p=template(hill),model=seedModel(p);
  const garage={...model.floors[0],x:p.width,w:144,d:216,id:'GARAGE',use:'Garage'};
  model.floors.push(garage);
  model.levels.reverse();
  const original=structuredClone({p,model});
  const g=farmModelGrade(hill,p,model);
  assert.ok(g);
  assert.equal(g.approval,false);
  assert.equal(g.outlines.length,3);
  assert.deepEqual(g.outlines,farmModelOutlines(hill,p,model));
  assert.ok(g.triangles.every(t=>t.source.includes('model ground plates')));
  near(g.area,p.width*p.depth/144+2*p.porch+12*18);
  near(g.outline[2][0]-g.outline[0][0],p.width/12+12);
  near(g.outline[2][1]-g.outline[0][1],(p.depth+p.porch)/12);
  const expected=engineeringReport({...seedEngineering(),grades:g.triangles},p,modelReport(model).footprint);
  const {cut,fill,area}=g;
  assert.deepEqual(expected.summary.earthwork,{cut,fill,area});
  assert.equal(expected.site.fits,true);
  const raised=farmModelGrade({...hill,padZ:g.pad+1},p,model);
  near((raised.fill-raised.cut)-(g.fill-g.cut),g.area/27);
  const moved=farmModelOutlines(hill,{...p,x:p.x+4},model);
  near(moved[0][0][0]-g.outlines[0][0][0],4);
  assert.deepEqual({p,model},original);
});

test('section traces mapped ground through a 30 ft court and grades only the disjoint plates',()=>{
  const p=template(hill);
  const g=farmModelGrade(hill,p,plates([0,0,240,120],[600,0,240,120]),1,flat);
  near(g.area,400);
  near(g.fill,400/27);
  assert.equal(g.cut,0);
  assert.equal(g.gaps.length,1);
  const [[a,b]]=g.gaps;
  near(a,g.run*2/7);
  near(b,g.run*5/7);
  assert.ok(g.profile.some(([d])=>d>a&&d<b));
  for(const row of g.triangles){
    assert.ok(['A','B','C'].every(k=>row['x'+k]<=p.x+20+1e-9)||
      ['A','B','C'].every(k=>row['x'+k]>=p.x+50-1e-9));
  }
  const joined=farmModelGrade(hill,p,plates([0,0,240,120],[240,0,240,120]),1,flat);
  assert.deepEqual(joined.gaps,[]);
  near(joined.area,g.area);
  near(joined.fill,g.fill);
});

test('reject ambiguous levels, overlap, mismatched parcel, invalid fit, unsupported court or mesh',()=>{
  const p=template(hill),m=plates([0,0,240,120]);
  const ambiguous=structuredClone(m);
  ambiguous.levels[1].z=ambiguous.levels[0].z;
  for(const invalid of [null,ambiguous,plates(),plates([0,0,240,120],[239,0,240,120])]){
    assert.equal(farmModelGrade(hill,p,invalid),null);
    assert.equal(farmModelOutlines(hill,p,invalid),null);
  }
  assert.equal(farmModelGrade(hill,template(gentle),m),null);
  assert.equal(farmModelGrade(hill,{...p,x:0},m),null);
  const full=farmModelGrade(hill,p,plates([0,0,1200,720]),1,flat);
  assert.equal(full.triangles.length,120);
  near(full.area,6000);
  const tinyX=plates([0,0,240,120],[.001,120,240,120]);
  const tinyY=plates([0,0,240,120],[240,.001,240,120]);
  for(const model of [tinyX,tinyY,plates([0,0,1200,1200])]){
    assert.equal(farmModelGrade(hill,p,model),null);
  }
  // A finer test grid has a missing station in the open court, between
  // mesh vertices. No section may silently bridge an unsupported interval.
  const court=plates([0,0,240,120],[600,0,240,120]);
  const [[[x,y]]]=farmModelOutlines(hill,p,court);
  const grid={x:x-1,y:y-1,cols:73,rows:13,step:1,z:Array(73*13).fill(0)};
  assert.ok(farmModelGrade(hill,p,court,1,grid));
  for(const bad of [null,50001]){
    grid.z[6*73+36]=bad;
    assert.equal(farmModelGrade(hill,p,court,1,grid),null);
  }
});

test('all seven linked concepts use every ground plate on the farm and agree with the custom Blood worksheet',()=>{
  for(const lot of lots){
    const {work:{model,engineering}}=farmStarter(farmHouse(lot.id));
    const before=structuredClone(engineering);
    const p=template(lot);
    const g=farmModelGrade(lot,p,model);
    assert.ok(g,lot.id);
    const {footprint}=modelReport(model);
    assert.equal(g.outlines.length,footprint.length);
    near(g.area,footprint.reduce((n,r)=>n+r.w*r.d/144,0));
    const {area,cut,fill}=g;
    const projected=engineeringReport({...seedEngineering(),grades:g.triangles},p,footprint,model);
    assert.deepEqual(projected.summary.earthwork,{area,cut,fill});
    const trial=farmModelGrade({...lot,padZ:g.pad+.5},p,model);
    near((trial.fill-trial.cut)-(fill-cut),area/54);
    assert.deepEqual(engineering,before);
  }
});

test('source drives are checked against each proposed model and edits can move the footprint away',()=>{
  for(const lot of lots){
    const {work:{model}}=farmStarter(farmHouse(lot.id));
    assert.equal(farmModelGrade(lot,template(lot),model).driveConflict,true,lot.id);
  }
  const house=farmStarter(farmHouse('H1')),p=template(hill);
  assert.equal(farmModelGrade(hill,{...p,x:p.x+20},house.work.model).driveConflict,false);
  assert.equal(farmGrade(hill).driveConflict,undefined);
});

test('half-foot comparisons integrate the same mesh and leave the original study unchanged',()=>{
  const house=farmStarter(farmHouse('H1')),p=template(hill);
  const g=farmModelGrade(hill,p,house.work.model);
  const before=structuredClone(g);
  const rows=padComparison(hill,g);
  assert.deepEqual(rows.map(r=>r.pad),[801.4,801.9,802.4]);
  for(const {cut,fill,pad,area} of rows){
    const independent=farmModelGrade(hill,p,house.work.model,pad);
    assert.deepEqual({cut,fill,area},{cut:independent.cut,fill:independent.fill,area:g.area});
    near((fill-cut)-(g.fill-g.cut),(pad-g.pad)*area/27);
  }
  assert.deepEqual(g,before);
  for(const pad of [-50000,50000]){
    const edge=farmGrade(hill,pad,flat);
    assert.equal(padComparison(hill,edge).length,2);
  }
});

test('C101 uses the linked footprint, separate lot pad and source access line for all seven sites',()=>{
  for(const lot of lots){
    const house=farmStarter(farmHouse(lot.id)),model=house.work.model,placement=template(lot);
    const read=(site,p)=>reviewSheets(model,{concept:house.concept,lot:site,placement:p});
    const sheets=read(lot,placement),civil=sheets.find(sheet=>sheet.code==='C101');
    assert.match(sheets[0].svg,/C101/);
    assert.match(civil.svg,/source drive ends inside/);
    assert.match(civil.svg,/DATUM UNVERIFIED/);
    assert.doesNotMatch(civil.svg,/NaN|undefined|Infinity/);
    if(lot===hill){
      assert.match(civil.svg,/2,941 ft²/);
      assert.match(civil.svg,/Interpolated center at 801.9 ft/);
      assert.match(civil.svg,/>89<.*>50</);
      const raised=read({...lot,padZ:802.4},placement).find(s=>s.code==='C101');
      assert.match(raised.svg,/Lot pad at 802.4 ft/);
      assert.match(raised.svg,/>63<.*>78</);
      assert.match(read(lot,{...placement,x:placement.x+20}).find(s=>s.code==='C101').svg,/new placement/);
      assert.equal(read(lot,{...placement,x:9999}).some(s=>s.code==='C101'),false);
      assert.equal(read({...lot,id:'OTHER'},placement).some(s=>s.code==='C101'),false);
    }
  }
});
