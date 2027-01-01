import test from 'node:test';
import assert from 'node:assert/strict';
import terrain from '../domain/farmTerrain.json' with {type:'json'};
import {farmEnvelopes,farmHomes,farmBoundary} from '../domain/bakerJamesFarm.js';

const {grid,contours,flow}=terrain;
const node=(c,r)=>grid.z[r*grid.cols+c];

// Independent check of coordinate order and the four supporting grid values.
function estimate([x,y]){
  const u=(x-grid.x)/grid.step,v=(y-grid.y)/grid.step;
  const c=Math.floor(u),r=Math.floor(v);
  const z=[node(c,r),node(c+1,r),node(c,r+1),node(c+1,r+1)];
  if(!z.every(Number.isFinite))return null;
  const a=u-c,b=v-r;
  return (1-b)*((1-a)*z[0]+a*z[1])+b*((1-a)*z[2]+a*z[3]);
}

test('the county study uses one-foot contours in the Option 1 local plane and leaves unsupported nodes blank',()=>{
  assert.equal(terrain.source,'Hamilton County GIS, HamCoTopo 2024');
  assert.equal(terrain.contourIntervalFt,1);
  assert.equal(terrain.horizontalDisplaySimplificationFt,2.5);
  assert.match(terrain.verticalReference,/datum.*survey/);
  assert.deepEqual([grid.x,grid.y,grid.step,grid.cols,grid.rows],[-650,-1200,10,186,145]);
  assert.equal(grid.z.length,grid.cols*grid.rows);
  assert.ok(grid.z.every(z=>z===null||Number.isFinite(z)));
  const known=grid.z.filter(Number.isFinite);
  assert.deepEqual([known.length,Math.min(...known),Math.max(...known)],[19505,789,808]);
  assert.equal(node(0,0),null);
  assert.equal(estimate([1000,100]),null);
  assert.equal(estimate([-590,-130]),789);
  assert.equal(estimate([0,-460]),808);
  for(const [x,y] of farmBoundary){
    assert.ok(x>=grid.x&&x<=grid.x+(grid.cols-1)*grid.step);
    assert.ok(y>=grid.y&&y<=grid.y+(grid.rows-1)*grid.step);
  }
});

test('the estimated surface follows the published contours at supported vertices',()=>{
  assert.equal(contours.length,173);
  assert.deepEqual([...new Set(contours.map(c=>c.z))],Array.from({length:20},(_,i)=>789+i));
  const residuals=[];
  for(const {points,z} of contours){
    assert.ok(points.length>=2);
    for(const point of points){
      assert.ok(point.length===2&&point.every(Number.isFinite));
      const sample=estimate(point);
      if(sample!==null)residuals.push(Math.abs(sample-z));
    }
  }
  // Snapshot registration checks only. They cannot measure accuracy against a survey.
  residuals.sort((a,b)=>a-b);
  assert.equal(residuals.length,2484);
  assert.ok(residuals[Math.floor(.95*residuals.length)]<.41);
  assert.ok(residuals.at(-1)<1.03);
});

test('each proposed house envelope has local support and the western and central lots differ',()=>{
  const centers={F:800.05,H1:801.91,H2:801.63,H3:799.22,H4:798.75,H5:797.54,H6:799.15};
  for(const [id,expected] of Object.entries(centers)){
    assert.ok(Math.abs(estimate(farmHomes[id])-expected)<.01,id);
    const xs=farmEnvelopes[id].map(p=>p[0]),ys=farmEnvelopes[id].map(p=>p[1]);
    for(let c=Math.floor((Math.min(...xs)-grid.x)/10);c<=Math.ceil((Math.max(...xs)-grid.x)/10);c++){
      for(let r=Math.floor((Math.min(...ys)-grid.y)/10);r<=Math.ceil((Math.max(...ys)-grid.y)/10);r++)
        assert.ok(Number.isFinite(node(c,r)),id);
    }
  }
  const relief=points=>Math.max(...points.map(estimate))-Math.min(...points.map(estimate));
  assert.ok(relief(farmEnvelopes.H1)>4);
  assert.ok(relief(farmEnvelopes.H2)<1);
});

test('the 15 published slope arrows retain the source drop and point downhill on the estimated surface',()=>{
  assert.equal(flow.length,15);
  for(const {points:[a,b],run,drop} of flow){
    assert.equal(run,90);
    assert.ok(Math.abs(Math.hypot(a[0]-b[0],a[1]-b[1])-run)<.05);
    assert.ok(drop>0);
    const start=estimate(a),end=estimate(b);
    assert.ok(Number.isFinite(start)&&Number.isFinite(end)&&start>end);
    // The DEM arrows are independent from contour interpolation.
    assert.ok(Math.abs(start-end-drop)<.51);
  }
});
