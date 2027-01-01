import test from 'node:test';
import assert from 'node:assert/strict';
import {farmStarter,farmHouse} from '../domain/farmHouses.js';
import {farmPlacement,farmStudyPlacement,bakerJamesFarm} from '../domain/bakerJamesFarm.js';
import {farmModelGrade,terrain} from '../domain/farmGrade.js';
import {readParcel} from '../drawings/plot.js';
import {routeGap} from '../domain/farmAccess.js';
import {siteOptions} from '../domain/siteOptions.js';

const plan=bakerJamesFarm(),buildings=new Map();
for(const lot of plan.features.filter(l=>l.kind==='lot')){
  const {p,work:{model}}=farmStarter(farmHouse(lot.id));
  Object.assign(p,readParcel(JSON.stringify(lot.points)),farmStudyPlacement(lot,p));
  const {outlines,pad}=farmModelGrade(lot,p,model);
  lot.project=lot.id;
  buildings.set(lot.id,{p,model,outlines,pad});
}
const study=settings=>siteOptions(plan,buildings,settings);
const byId=(lines,id)=>lines.find(l=>l.id===id);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);
const at=([x,y],[u,v])=>x===u&&y===v;
const onCourt=(court,pt)=>routeGap([pt,pt.map(n=>n+.001)],[court.points.slice(0,4)])===0;

test('the seven courts clear house plates and feed the actual entry porches without mutating the project',()=>{
  const snapshot=structuredClone([plan,buildings]);
  const {approval,access,drainage,sewer}=study();
  assert.equal(approval,false);
  for(const {sections,lines} of [access,drainage,sewer]){
    assert.ok(sections.every(s=>s.notes.length&&s.rows.every(row=>row.length===s.columns.length&&row.every(cell=>typeof cell==='string'))));
    assert.equal(new Set(lines.map(l=>l.id)).size,lines.length);
  }
  assert.equal(access.lines.length,21);
  assert.equal(access.sections[1].rows[1][7],'4.8');
  assert.equal(access.sections[1].rows[4][7],'4.4');
  assert.equal(access.sections[1].rows[5][8],'2.9');
  assert.ok(byId(drainage.lines,'drain-H6').points.every(([x])=>x>=390));
  assert.match(drainage.sections[0].notes.join(' '),/2.6 ft fill/);
  const all=[...buildings.values()].flatMap(b=>b.outlines);
  for(const [id,b] of buildings){
    const drive=byId(access.lines,'drive-'+id),court=byId(access.lines,'court-'+id),walk=byId(access.lines,'walk-'+id);
    const inlet=byId(drainage.lines,'drain-'+id);
    assert.ok(routeGap(drive.points,all)>6);
    assert.ok(routeGap(court.points,all)>10);
    assert.ok(onCourt(court,drive.points[1])&&onCourt(court,walk.points[0])&&onCourt(court,inlet.points[0]));
    assert.ok(drive.slope<0&&walk.slope>0);
    assert.equal(drive.endZ,b.pad-.5);
    assert.equal(walk.startZ,drive.endZ);
    assert.equal(walk.endZ,b.pad);
    assert.ok(routeGap(walk.points.slice(0,-1),all)>2);
    assert.equal(routeGap(walk.points,[b.outlines.at(-1)]),0);
    near(walk.points.at(-1)[1],b.outlines.at(-1)[2][1]);
    const mark=access.sections[1].rows.find(row=>row[0]===id)[5];
    const door=b.model.openings.find(o=>o.id===mark);
    assert.equal(door.type,'Door');
    const wall=b.model.walls.find(w=>w.id===door.host);
    assert.equal(wall.side,'South');
    near(walk.points.at(-1)[0],b.outlines[0][0][0]+(wall.x+door.offset+door.w/2)/12);
  }
  assert.ok(byId(access.lines,'drive-H4').points.every(([x])=>x+6 < -195.134));
  assert.deepEqual([plan,buildings],snapshot);
  byId(access.lines,'walk-F').points[0][0]=0;
  byId(sewer.lines,'tie').points[0][0]=0;
  assert.deepEqual(study(),siteOptions(...snapshot));
  assert.notEqual(byId(study().access.lines,'walk-F').points[0][0],0);
  assert.notEqual(byId(study().sewer.lines,'tie').points[0][0],0);
});

test('detention separates active storage from freeboard and connected storm routes from sanitary lines',()=>{
  const {drainage:{lines,basin}}=study();
  near(basin.storage,180*320*5+10*(180+320)*25/2+100*125/3);
  near(basin.runoff,328413.38064366666);
  assert.ok(basin.margin>0);
  assert.equal(study({rainIn:0}).drainage.basin.margin,basin.storage);
  const wet=study({rainIn:12}).drainage;
  assert.ok(wet.basin.margin<0);
  near(wet.basin.runoff,6*basin.runoff);
  assert.match(wet.sections[0].summary,/shortfall/);
  const trunks=lines.filter(l=>l.kind==='trunk');
  assert.equal(trunks.length,2);
  assert.equal(lines.filter(l=>l.kind==='drain').length,7);
  for(const t of trunks){
    near(t.slope,-.3);
    assert.equal(t.endZ,790);
    assert.equal(t.points.at(-1)[0],-355);
  }
  for(const l of lines.filter(l=>l.kind==='drain')){
    assert.ok(l.slope<0);
    assert.ok(trunks.some(t=>t.points.some((p,i)=>at(p,l.points[1])&&l.endZ===t.inverts[i])));
  }
});

test('seven services meet the five descending mains at actual junctions including the relocated H4 tie',()=>{
  const {sewer}=study(),mains=sewer.lines.filter(l=>l.kind==='main');
  assert.equal(mains.length,5);
  assert.equal(sewer.crossing.count,6);
  near(sewer.crossing.gap,2.373068397209636);
  const laterals=sewer.lines.filter(l=>l.kind==='lateral');
  assert.equal(laterals.length,7);
  for(const pipe of mains){
    for(let i=1;i<pipe.points.length;i++)assert.ok(pipe.inverts[i]<pipe.inverts[i-1]);
    if(pipe.id==='tie')assert.equal(pipe.endZ,780);
    else assert.ok(mains.some(other=>at(other.points[0],pipe.points.at(-1))&&other.startZ===pipe.endZ));
  }
  for(const l of laterals){
    near(l.slope,-2);
    near(l.drop,l.endZ-l.tie-2/12);
    assert.ok(l.drop>0);
    assert.ok(mains.some(t=>t.points.some((p,i)=>at(p,l.points[1])&&l.tie===t.inverts[i])));
    assert.equal(routeGap(l.points,buildings.get(l.lot).outlines),0);
  }
  assert.equal(byId(laterals,'service-H6').points[1][1],-318);
  near(-195.134-byId(laterals,'service-H4').points[1][0],20.57);
  assert.equal(byId(mains,'tie').cover,null);
  near(byId(mains,'west').cover,9.140872744794388);
  assert.ok(sewer.maximum>780.3&&sewer.maximum<780.4);
  const high=study({receiverFt:785}).sewer;
  near(high.maximum,sewer.maximum);
  assert.match(high.sections[1].summary,/Insufficient fall at F/);
  assert.match(high.sections[0].notes.join(' '),/Revise/);
  const extreme=study({receiverFt:820}).sewer.sections[0];
  assert.match(extreme.summary,/Below 3 ft/);
  assert.match(extreme.notes.join(' '),/exceed ground/);
  assert.match(sewer.sections[0].summary,/Minimum spare fall 0.34 ft/);
  assert.equal(byId(study({receiverFt:750}).sewer.lines,'tie').endZ,750);
});

test('withhold proposals outside reference geometry, controls and supported settings',()=>{
  for(const rainIn of [-1,12.01,null,NaN,'2'])assert.equal(study({rainIn}),null);
  for(const receiverFt of [749,821,null,Infinity,'780'])assert.equal(study({receiverFt}),null);
  for(const change of [
    p=>p.features.pop(),p=>p.features[0].padZ=0,p=>p.features[0].points[0][0]+=1,
    p=>p.features.at(-1).startZ=0,p=>p.features[0].project=null,
    (_,b)=>b.delete('F'),(_,b)=>b.get('H1').observed=true,(_,b)=>b.get('H1').outlines=null,
    (_,b)=>b.get('H2').model.openings[0].offset++,
    (_,b)=>b.get('H2').outlines[0][0][0]++,
    (_,b)=>b.get('H1').model=null,(_,b)=>b.get('F').p=null,
    (_,b)=>b.get('H4').p.y++,
    (p,b)=>Object.assign(b.get('F').p,farmPlacement(p.features[0],b.get('F').p))
  ]){
    const [p,b]=structuredClone([plan,buildings]);
    change(p,b);
    assert.equal(siteOptions(p,b),null);
  }
});

test('never convert a missing sample at a pad center into a zero elevation',()=>{
  const {grid}=terrain,saved=grid.z;
  try{
    grid.z=saved.map(()=>null);
    assert.equal(study(),null);
  }finally{grid.z=saved}
});
