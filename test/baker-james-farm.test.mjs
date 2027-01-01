import test from 'node:test';
import assert from 'node:assert/strict';
import {bakerJamesFarm,farmBoundary,farmDrives,farmEnvelopes,farmHomes,farmPlacement} from '../domain/bakerJamesFarm.js';
import {validateDevelopment} from '../domain/development.js';
import {analyzeFeature,summarizeDevelopment} from '../domain/developmentAnalysis.js';
import {starter,validate} from '../domain/project.js';
import {readParcel} from '../drawings/plot.js';
import {describe} from '../domain/blood.js';
import {verifier} from '../domain/verify.js';

const acres=points=>Number((analyzeFeature({kind:'lot',points}).area/43560).toFixed(2));

test('PD–01 retains seven mapped parcels, a single approach, the complete loop and unknown grades',()=>{
  const plan=validateDevelopment(bakerJamesFarm());
  const lots=plan.features.filter(row=>row.kind==='lot');
  assert.equal(plan.name,'Baker James Farm · Option 1');
  assert.deepEqual(lots.map(lot=>lot.id),['F','H1','H2','H3','H4','H5','H6']);
  assert.equal(acres(farmBoundary),45.24);
  // The deed budget and GIS areas on the source sheet differ.
  assert.deepEqual(lots.map(lot=>acres(lot.points)),[17.71,5.10,3.07,2.26,3.76,3.63,2.68]);
  assert.ok(lots.every(row=>row.project===null&&row.padZ===null));
  const roads=plan.features.filter(row=>row.kind==='road');
  assert.equal(roads.length,3);
  const [approach,west,east]=roads;
  assert.deepEqual(approach.points.at(-1),west.points[0]);
  assert.deepEqual(west.points.at(-1),east.points[0]);
  assert.deepEqual(east.points.at(-1),approach.points.at(-1));
  assert.equal(Math.round(analyzeFeature(approach).length),1103);
  assert.equal(Math.round(analyzeFeature(west).length+analyzeFeature(east).length),2130);
  const totals=summarizeDevelopment(plan);
  assert.equal(Math.round(totals.retention),130680);
  assert.equal(Math.round(totals.sewer),4198);
  const sewer=plan.features.filter(row=>row.kind==='sewer');
  assert.equal(sewer.filter(row=>row.id.startsWith('lateral-')).length,7);
  assert.ok(sewer.every(row=>analyzeFeature(row).slope===null));
  const basin=plan.features.find(row=>row.kind==='retention');
  assert.equal(basin.storage,null);
  assert.equal(basin.required,null);
});

test('all seven lots accept separate house templates centered on the source envelopes',()=>{
  const check=verifier();
  for(const row of bakerJamesFarm().features.filter(row=>row.kind==='lot')){
    const home=starter(row.name,false),p=home.p;
    const lot=readParcel(JSON.stringify(row.points));
    const grid=n=>Math.round(n*1000)/1000;
    lot.points=lot.points.map(pt=>pt.map(grid));
    lot.lotW=grid(lot.lotW);
    lot.lotD=grid(lot.lotD);
    const patch=JSON.parse(describe('studio_parcel',{lot,width:p.width,depth:p.depth}));
    Object.assign(p,patch,farmPlacement(row,p),{risers:16});
    validate(home);
    assert.equal(check(home,'').checks.find(c=>c.id==='GEO-03').state,'pass',row.id);
    assert.equal(farmEnvelopes[row.id].length,4);
    assert.equal(Math.round(analyzeFeature({kind:'road',points:farmDrives[row.id]}).length),70);
    const [cx,cy]=farmHomes[row.id];
    assert.ok(Math.abs(p.x+p.width/24+Math.min(...row.points.map(pt=>pt[0]))-cx)<0.001);
    assert.ok(Math.abs(p.y+p.depth/24+Math.min(...row.points.map(pt=>pt[1]))-cy)<0.001);
    assert.equal(p.accuracy,null);
  }
});

test('editing a lot cancels the sample placement and leaves a fresh development untouched',()=>{
  const plan=bakerJamesFarm(),original=structuredClone(plan);
  const lot=plan.features[0],p=starter().p;
  assert.deepEqual(farmPlacement({...lot,id:'toString'},p),{});
  lot.points[0][0]+=0.001;
  assert.deepEqual(farmPlacement(lot,p),{});
  assert.deepEqual(bakerJamesFarm(),original);
  const entry=plan.features.find(row=>row.id==='approach');
  entry.points.at(-1)[0]+=1;
  assert.deepEqual(plan.features.find(row=>row.id==='collector-farm'),original.features.find(row=>row.id==='collector-farm'));
});
