// Run from the project root with node --test regression.mjs (Node 22+).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { starter, validate, propose, delta, basis, recordState, tasks } from './domain/project.js';
import { stages } from './domain/stages.js';
import { load } from './domain/verify.js';
import { floor, rooms, openings } from './drawings/sheets.js';

const inspect = await load(await readFile(new URL('./public/fieldwork.wasm', import.meta.url)));
const project = p => {
  const d = starter('Regression house', false);
  return { ...d, p: { ...d.p, ...p } };
};
const report = p => inspect(project(p));
const check = (r, id) => {
  const row = r.checks.find(c => c.id === id);
  assert.ok(row, 'Missing check ' + id);
  return row;
};
const state = (r, id) => check(r, id).state;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' differs from ' + b);

test('Unknown jurisdiction, missing site evidence and incomplete grades never imply approval', () => {
  const r = report({});
  assert.equal(r.approval, false);
  for (const id of ['SCOPE','SITE-left','SITE-right','SITE-front','SITE-rear'])
    assert.equal(state(r,id), 'unknown');
  assert.equal(state(report({ side: 5 }), 'SITE-left'), 'unknown');
  assert.equal(state(report({ accuracy: 0 }), 'SITE-left'), 'unknown');
  assert.equal(report({ startZ: 0, run: 25 }).slope, null);
  assert.equal(report({ startZ: 0, endZ: -2, run: 25 }).slope, -8);
  assert.equal(report({ startZ: -2, endZ: 0, run: 25 }).slope, 8);
  assert.equal(report({ startZ: 20, endZ: 20, run: 25 }).slope, 0);
});

test('Indiana straight stair limits are inclusive and corrections use whole risers', () => {
  const d = project({ rise: 132, risers: 16, tread: 9 });
  const r = inspect(d);
  assert.equal(r.riser, 8.25);
  assert.equal(r.run, 135);
  assert.equal(state(r,'IN-16'), 'pass');
  assert.equal(state(r,'IN-17'), 'pass');
  const high = propose(d, { rise: 133 });
  const issue = check(inspect(high), 'IN-16');
  assert.equal(issue.state, 'fail');
  assert.deepEqual(issue.patch, { risers: 17 });
  const revised = propose(high, issue.patch);
  assert.equal(state(inspect(revised),'IN-16'), 'pass');
  assert.equal(inspect(revised).run, 144);
  assert.deepEqual(delta(high, revised), [{key:'risers', before:16, after:17}]);
  assert.equal(d.p.rise, 132);
  assert.equal(high.p.risers, 16);
});

test('Setback uncertainty distinguishes a clear miss, contact and a full margin', () => {
  for (const [x, accuracy, expected] of [
    [19.25,.5,'fail'], [19.5,.5,'review'], [20,.5,'review'],
    [20.5,.5,'pass'], [20,0,'pass'], [19.99999,0,'fail']
  ]) assert.equal(state(report({ x, side: 20, accuracy }),'SITE-left'),expected);
  const p = { width:720, depth:480, porch:72, x:30, y:20, lotW:100, lotD:80,
    front:14, rear:20, side:10, accuracy:0 };
  for (const id of ['SITE-left','SITE-right','SITE-front','SITE-rear'])
    assert.equal(state(report(p),id),'pass');
  assert.equal(state(report({...p, porch:84}),'SITE-front'),'fail');
  assert.equal(state(report({...p, width:732}),'SITE-right'),'fail');
});

test('Actual footprint includes the porch and rejects boundary contact on all four sides', () => {
  const p = { width:720, depth:480, porch:72, lotW:100, lotD:100, x:20, y:20 };
  near(report(p).footprint, 60*40 + 24*6);
  assert.equal(report(p).lot.fits,true);
  for (const placement of [{x:0},{y:0},{x:40},{y:54},{y:55},{x:120}]) {
    const r = report({...p,...placement});
    assert.equal(r.lot.fits,false);
    assert.equal(state(r,'GEO-03'),'fail');
  }
});

const lot = (points, extra={}) => report({lotW:200,lotD:200,width:720,depth:480,
  porch:72,x:40,y:40,points,...extra});

test('Concave parcels work in either winding and disable rectangular offset claims', () => {
  const ell = [[0,0],[200,0],[200,200],[120,200],[120,100],[0,100]];
  for (const points of [ell,ell.toReversed()]) {
    const r = lot(points);
    assert.equal(r.lot.valid,true);
    assert.equal(r.lot.fits,true);
    near(r.lot.area,28000);
    near(r.lot.perimeter,800);
    assert.equal(r.checks.some(c=>c.id==='SITE-front'),false);
    assert.equal(state(r,'SITE-OFFSET'),'unimplemented');
    assert.equal(lot(points,{y:56}).lot.fits,false);
  }
  // The notch cuts through the north wall but contains no building corner.
  const notch = [[0,0],[70,0],[70,45],[75,45],[75,0],[200,0],[200,200],[0,200]];
  const r = lot(notch);
  assert.equal(r.lot.valid,true);
  assert.equal(r.lot.fits,false);
});

test('Self-intersection, reversed edges and zero-length edges block containment verdicts', () => {
  for (const points of [
    [[0,0],[200,200],[0,200],[180,0]], // crossed with nonzero shoelace area
    [[0,0],[200,0],[140,0],[200,200],[0,200]],
    [[0,0],[200,0],[200,200],[200,200],[0,200]],
    [[0,0],[200,0],[200,200],[0,200],[0,0]]
  ]) {
    const r = lot(points);
    assert.equal(state(r,'GEO-02'),'fail');
    assert.equal(state(r,'GEO-03'),'unknown');
  }
  const splitEdge = [[0,0],[100,0],[200,0],[200,200],[0,200]];
  assert.equal(lot(splitEdge).lot.valid,true);
});

test('Malformed projects and untrusted verdicts are rejected at the verification boundary', () => {
  for (const p of [{width:NaN},{depth:Infinity},{x:'45'},{accuracy:-.1},{run:0},
    {rise:null},{risers:15.25},{tread:9.1},{wall:0},{points:[[0,0],[240,360]]},
    {points:[[0,0],[100,0],[240,Infinity]]},{points:[[0,0],[220,0],[240,80]]}])
    assert.throws(()=>report(p));
  for (const props of [{version:'other'},{approval:true},{name:'  '},{records:[]},
    {records:{unknown:{}}},{jurisdiction:'Approved'},{checks:[]}])
    assert.throws(()=>inspect({...project({}),...props}));
});

test('Agent proposals cannot replace metadata, evidence, parcel vertices or verdicts', () => {
  const original = project({});
  const before = structuredClone(original);
  for (const patch of [null,{},[],{notes:'overwrite'},{records:{}},{points:[]},
    {approval:true},{name:'different'},{jurisdiction:'Other'},{wall:6},
    {width:721,risers:2},{constructor:1},JSON.parse('{"__proto__":{"approval":true}}')])
    assert.throws(()=>propose(original,patch));
  assert.deepEqual(original,before);
});

test('Every milestone can reference the design, and a changed design marks old evidence stale', async () => {
  const ids = stages.flatMap(s=>s.tasks.map(t=>t.id));
  assert.deepEqual(ids,tasks);
  assert.equal(new Set(ids).size,ids.length);
  const d = project({});
  const hash = await basis(d);
  for (const id of ids) {
    assert.equal(recordState(d,id,hash),'open');
    d.records[id] = { note:'Review log 17', by:'Designer', date:'2024-02-29', basis:hash, file:null };
    assert.equal(recordState(d,id,hash),'recorded');
  }
  validate(d);
  assert.equal(await basis(d),hash);
  assert.equal(inspect(d).approval,false);
  const revised = propose(d,{rise:130});
  const nextHash = await basis(revised);
  assert.notEqual(nextHash,hash);
  for (const id of ids) assert.equal(recordState(revised,id,nextHash),'outdated');
  for (const patch of [{note:''},{date:'2025-02-29'},{by:' '},{file:{name:'partial.pdf'}}]) {
    const bad = structuredClone(d);
    Object.assign(bad.records.brief,patch);
    assert.throws(()=>validate(bad));
  }
});

test('Seeded plans keep drawing dimensions, room areas, parcel geometry and stair calculations consistent', () => {
  let seed = 28917;
  function integer(a,b) {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return a + Math.floor((b-a+1) * seed / 2**32);
  }
  for (let i=0; i<150; i++) {
    const lotW=integer(80,500), lotD=integer(80,500);
    const d=project({width:integer(54,72)*12,depth:integer(38,50)*12,porch:integer(10,18)*6,
      hall:integer(14,18)*6,split:integer(36,44)*6,rise:integer(116,136),
      risers:integer(13,18),tread:integer(36,44)/4,pitch:integer(6,12),
      x:integer(0,lotW-1),y:integer(0,lotD-1),lotW,lotD});
    const p=d.p, r=inspect(d);
    const w=p.width/12, h=p.depth/12;
    near(r.lot.area,lotW*lotD);
    near(r.lot.perimeter,2*(lotW+lotD));
    near(r.footprint,w*h + 24*p.porch/12);
    near(r.riser*p.risers,p.rise);
    near(r.run,(p.risers-1)*p.tread);
    assert.equal(state(r,'IN-16'), p.rise/p.risers<=8.25?'pass':'fail');
    const expected=p.x>0 && p.y>0 && p.x+w<lotW && p.y+h+p.porch/12<lotD;
    assert.equal(r.lot.fits,expected);
    const vertices=[[0,0],[lotW,0],[lotW,lotD],[0,lotD]];
    assert.deepEqual(report({...p,points:vertices}).lot,r.lot);
    const svg=floor(p);
    assert.doesNotMatch(svg,/NaN|Infinity|undefined|(?:width|height)="-/);
    const spaces=rooms(p);
    for(const a of spaces) {
      assert.ok(a.w>0 && a.h>0 && a.x>=0 && a.y>=0 && a.x+a.w<=p.width && a.y+a.h<=p.depth);
      assert.ok(svg.includes('data-part="'+a.id+'"'));
      near(r.rooms.find(b=>b.id===a.id).area, a.w*a.h/144);
    }
    for (const [side,windows] of Object.entries(openings(p))) {
      const span=['north','south'].includes(side)?p.width:p.depth;
      let end=0;
      for (const [center,size] of windows) {
        assert.ok(size>0 && center-size/2>=end && center+size/2<=span);
        end=center+size/2;
      }
    }
  }
});

test('Decimal feet at either endpoint of an uncertainty interval use real-world equality', () => {
  for (const [x, side, expected] of [
    [12.2,12.3,'review'], [16.2,16.1,'pass'], [12.19999,12.3,'fail'], [16.19999,16.1,'review']
  ]) assert.equal(state(report({x,side,accuracy:.1}),'SITE-left'),expected);
});

test('Editing a new project or proposed revision leaves other surveys and evidence unchanged', async () => {
  const first = starter(), second = starter();
  first.p.points.push([0,0],[240,0],[240,360],[0,360]);
  assert.deepEqual(second.p.points,[]);
  assert.deepEqual(starter().p.points,[]);
  first.records.boundary = {
    basis:await basis(first), note:'Survey reference', by:'Surveyor', date:'2026-01-01', file:null
  };
  const baseline = structuredClone(first);
  const next = propose(first,{x:35});
  next.p.points[0][0] = 3;
  next.records.boundary.note = 'Updated survey reference';
  assert.deepEqual(first,baseline);
});

test('Evidence files need valid identifiers, sizes, MIME types and digests', async () => {
  const d = project({});
  const file = {
    id:'f7d765e4-d455-4019-a623-beee44027b7e', name:'survey.pdf',
    type:'application/pdf', size:1536, digest:'a'.repeat(64)
  };
  d.records.boundary = {
    basis:await basis(d),note:'Signed survey',by:'Surveyor',date:'2026-01-01',file
  };
  validate(d);
  for (const patch of [{id:'-'.repeat(36)},{size:0},{size:12582913},{type:'text/html'},
    {digest:'0'.repeat(63)},{name:''}]) {
    const bad = structuredClone(d);
    Object.assign(bad.records.boundary.file,patch);
    assert.throws(()=>validate(bad));
  }
});

import {progress} from './domain/stages.js';
import {drawings,showcase,svgFile} from './drawings/deliver.js';
import {handover} from './drawings/handover.js';
import {dxf} from './drawings/cad.js';
import {ifc} from './drawings/bim.js';
import {readParcel} from './drawings/plot.js';
const noted=(hash,values)=>({by:'Test',date:'2026-01-01',note:'Trial',basis:hash,file:null,...values});
test('Field reports compare count, run, rise and spread, with staleness and gap handling',async()=>{
  const d=project({risers:16}),hash=await basis(d);
  const readings={risers:Array(16).fill(7.875),treads:Array(15).fill(10)};
  d.records.final=noted(hash,{readings});
  const inspectField=()=>inspect(d,hash);
  assert.match(check(inspectField(),'FIELD-D').detail,/Totals agree/);
  assert.equal(state(inspectField(),'FIELD-R'),'pass');
  readings.risers[0]=8.25;
  assert.equal(state(inspectField(),'FIELD-R'),'pass');
  assert.match(check(inspectField(),'FIELD-D').detail,/Differences/);
  readings.risers[0]=8.251;
  assert.equal(state(inspectField(),'FIELD-R'),'fail');
  readings.treads[0]=9.624;
  assert.equal(state(inspectField(),'FIELD-T'),'fail');
  readings.treads[0]=9.625;
  assert.equal(state(inspectField(),'FIELD-T'),'pass');
  assert.equal(state(inspect(d,'stale'),'FIELD-T'),'review');
  readings.treads.pop();assert.throws(inspectField);
});
test('Survey accuracy, drainage fall and net escape window dimensions are independent screens',async()=>{
  const d=project({}),hash=await basis(d),r=()=>inspect(d,hash);
  for(const id of ['SUR-07','CIV-39','R310-B2','R310-B3']) assert.equal(state(r(),id),'unknown');
  d.records.boundary=noted(hash,{values:{distance:200,error:.15}});
  d.records.civil=noted(hash,{values:{wall:825.5,out:825}});
  d.records.access=noted(hash,{values:{w2:20,h2:24,s2:44,w3:24,h3:35,s3:44}});
  assert.equal(state(r(),'SUR-07'),'pass');assert.equal(state(r(),'CIV-39'),'pass');
  assert.equal(state(r(),'R310-B2'),'fail');assert.equal(state(r(),'R310-B3'),'pass');
  d.records.boundary.values.error=.151;
  d.records.civil.values.out=825.001;
  d.records.access.values.s3=44.01;
  for(const id of ['SUR-07','CIV-39','R310-B3'])assert.equal(state(r(),id),'fail');
  d.jurisdiction='Other';assert.equal(state(r(),'R310-B2'),'review');
  d.records.civil.values.out='bad';assert.throws(r);
});
test('Unresolved records lead the queue and agent changes cannot relax governing inputs',async()=>{
  const d=project({}),hash=await basis(d);
  d.records.occupancy=noted(hash,{blocked:true});
  assert.equal(progress(d,hash,inspect(d,hash)).next.id,'occupancy');
  for(const patch of [{side:0},{lotW:100},{accuracy:0},{front:null},{endZ:22}])assert.throws(()=>propose(d,patch));
  d.records.occupancy.blocked=false;
  assert.equal(progress(d,hash,inspect(d,hash)).next.id,'brief');
  assert.equal(progress(d,hash,inspect(d,hash)).outstanding,26);
});
test('Nominal upper room areas decrease with slope constraints and match the plan',()=>{
  for(const pitch of [6,9,12]){
    const d=project({pitch}),r=inspect(d),sheet=drawings(d.p)[5];
    assert.equal(sheet.id,'A102');
    for(const room of r.upper){
      assert.ok(sheet.svg.includes('data-part="'+room.id+'"'));
      assert.ok(room.above7<=room.above5&&room.above5<=room.area+1e-7);
      const margin=32*12/pitch;
      near(room.above7,room.w*Math.max(0,Math.min(d.p.depth-margin,room.y+room.h)-Math.max(margin,room.y))/144);
    }
  }
});
test('Six sheets are printable and public output excludes private information',async()=>{
  const d=project({});d.name='Roof </title><script>bad()</script>';d.notes='secret-brief';d.location='private-place';
  const hash=await basis(d);d.records.permit=noted(hash,{note:'private-evidence<script>bad()</script>'});
  const html=showcase(d,2);assert.equal((html.match(/<article /g)||[]).length,6);
  for(const text of [html,...Array.from({length:6},(_,i)=>svgFile(d,2,i)),dxf(d.p),ifc(d.p)]){
    assert.doesNotMatch(text,/secret-brief|private-place|private-evidence|<script>bad|NaN|undefined|Infinity/);
  }
  const privateLog=handover(d,2,inspect(d,hash),hash);
  assert.match(privateLog,/private-evidence/);assert.doesNotMatch(privateLog,/<script>/);
  assert.match(svgFile(d,2,0),/width="36in" height="24in"/);
  assert.match(dxf(d.p),/AC1009/);assert.match(ifc(d.p),/IFC4/);
  assert.throws(()=>svgFile(d,1,6));
});
test('Parcel importer keeps axis orientation, rejects holes, and ignores geographic altitude',()=>{
  const ring=[[-86,40,1],[-85.999,40,3],[-85.999,39.999,8],[-86,40,1]];
  const poly=coordinates=>readParcel(JSON.stringify({type:'Polygon',coordinates}));
  const parcel=poly([ring]);
  assert.deepEqual(parcel.points[0],[0,0]);assert.ok(parcel.lotW>270&&parcel.lotW<290&&parcel.lotD>350);
  assert.throws(()=>poly([ring,ring]));assert.throws(()=>readParcel('[[0,0],[1,1],[1,1],[5,0]]'));
});

test('Lot edge tolerance preserves the scaled two-coordinate norm at one-ULP boundaries',()=>{
  // Compare both sides of the cutoff through the actual Wasm ABI.
  for(let i=0;i<=600;i++){
    const angle=i/600*Math.PI/2;
    const dx=1e-5*Math.cos(angle),dy=1e-5*Math.sin(angle);
    const points=[[0,0],[dx,dy],[240,0],[240,360],[0,360]];
    assert.equal(report({points}).lot.valid,Math.hypot(dx,dy)>=1e-5,'direction '+i);
  }
});
