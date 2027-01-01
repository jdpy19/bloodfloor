import test from 'node:test';
import assert from 'node:assert/strict';
import {farmPlacement,farmStudyPlacement,bakerJamesFarm,farmDrives} from '../domain/bakerJamesFarm.js';
import {farmStarter,farmHouse} from '../domain/farmHouses.js';
import {farmModelGrade} from '../domain/farmGrade.js';
import {routeGap,gapLabel,corridorReview} from '../domain/farmAccess.js';
import {readParcel} from '../drawings/plot.js';
import {reviewSheets} from '../drawings/documents.js';

const box=[[0,0],[10,0],[10,10],[0,10]];
test('all segments count, including tangencies, a crossing with both ends outside and positive sub-tenth gaps',()=>{
  for(const [points,expected] of [
    [[[-5,5],[20,5]],0],[[[5,-2],[5,20]],0],[[[-2,0],[10,0]],0],
    [[[-10,10],[10,-10]],0],[[[15,13],[13,14]],5],[[[-3,2],[-3,10]],3],
    [[[2,20],[4,20],[4,5]],0],[[[-9,1],[1,-9]],Math.sqrt(32)]
  ]){
    for(const line of [points,points.toReversed()])assert.ok(Math.abs(routeGap(line,[box])-expected)<1e-9);
  }
  assert.deepEqual([0,.001,.1,1.99,null].map(gapLabel),['Contact','<0.1','0.1','2.0','—']);
});

function home(lot){
  const {p,work:{model}}=farmStarter(farmHouse(lot.id));
  Object.assign(p,readParcel(JSON.stringify(lot.points)),farmPlacement(lot,p));
  return {p,model};
}
test('fresh placements separate seven drive and lateral pairs from plates and compare local pad trials on both sites',()=>{
  const plan=bakerJamesFarm(),buildings=new Map(),before=new Map();
  const sums=[0,0,0,0];
  for(const lot of plan.features.filter(f=>f.kind==='lot')){
    const {p,model}=home(lot);
    const a=farmModelGrade(lot,p,model);
    const q={...p,...farmStudyPlacement(lot,p)};
    const b=farmModelGrade(lot,q,model);
    assert.equal(a.driveConflict,true);
    assert.equal(b.driveConflict,false);
    assert.ok(b.driveGap>20);
    assert.ok(Math.abs(b.approach.run-70)<.002);
    assert.ok(Math.abs(b.approach.slope-100*(b.approach.to-b.approach.from)/b.approach.run)<1e-6);
    assert.ok(b.approach.to>b.pad);
    assert.ok(Math.abs(a.area-b.area)<1e-6);
    assert.equal(b.approval,false);
    lot.project=lot.id;
    before.set(lot.id,{outlines:a.outlines,rev:1});
    buildings.set(lot.id,{outlines:b.outlines,rev:2});
    [a.cut,a.fill,b.cut,b.fill].forEach((v,i)=>sums[i]+=v);
  }
  assert.deepEqual(sums.map(Math.round),[192,175,143,137]);
  const original=corridorReview(plan,before);
  assert.equal(original.conflicts,7);
  assert.ok(original.rows.every(r=>r.lateral===0));
  const revised=corridorReview(plan,buildings);
  assert.equal(revised.conflicts,0);
  assert.equal(revised.count,7);
  assert.deepEqual(revised.rows.map(r=>[r.id,gapLabel(r.drive),gapLabel(r.lateral)]),[
    ['F','22.6','21.2'],['H1','28.2','26.6'],['H2','20.4','20.3'],['H3','21.2','20.7'],
    ['H4','22.9','21.2'],['H5','25.4','21.7'],['H6','28.4','22.1']]);
  assert.deepEqual(farmStudyPlacement({...plan.features[0],points:box},{}),{});
});

test('live changes affect the route report, including road edges, absent laterals and missing survey control',()=>{
  const plan=bakerJamesFarm(),lot=plan.features[0];
  lot.project='home';
  const buildings=new Map([['home',{outlines:[box],rev:3}]]);
  const sewer=plan.features.find(f=>f.id==='lateral-F');
  const road=plan.features.find(f=>f.id==='approach');
  plan.features=plan.features.filter(f=>f.kind!=='road'||f===road);
  const basin=plan.features.find(f=>f.id==='detention');
  Object.assign(road,{width:20,points:[[-5,-10],[20,-10]]});
  Object.assign(sewer,{points:[[-10,-1],[20,-1],[5,3]],startZ:0});
  Object.assign(basin,{storage:9,required:10});
  const r=()=>corridorReview(plan,buildings);
  assert.deepEqual(r().rows[0].contacts,[sewer.name,road.name]);
  assert.equal(r().deficits,1);
  assert.equal(r().missingInverts,12);
  sewer.endZ=0;
  assert.equal(r().missingInverts,11);
  plan.features=plan.features.filter(f=>f!==sewer);
  road.width=null;
  assert.equal(r().missingWidths,1);
  assert.equal(r().rows[0].lateral,null);
  assert.deepEqual(r().rows[0].contacts,[]);
  buildings.get('home').observed=true;
  assert.equal(r().count,0);
});

test('a drive can cross a building without either endpoint being inside',()=>{
  const lot=bakerJamesFarm().features[1],{p,model}=home(lot);
  p.y-=45;
  const study=farmModelGrade(lot,p,model);
  assert.equal(study.driveConflict,false);
  assert.equal(study.driveGap,0);
  const site=reviewSheets(model,{concept:farmHouse(lot.id).id,lot,placement:p}).find(s=>s.code==='C101');
  assert.match(site.svg,/drive touches or crosses/);
  assert.ok(farmDrives.H1.every(([x,y])=>study.outlines.every(([a,,b])=>x<a[0]||x>b[0]||y<a[1]||y>b[1])));
});
