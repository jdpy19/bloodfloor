import test from 'node:test';
import assert from 'node:assert/strict';
import {engineeringDraft,engineeringPanel,editEngineeringRow,engineeringSchema,formatEngineeringValue,engineeringReport,seedEngineering,addEngineeringRow,validateEngineering} from './domain/engineering.js';
const params={width:720,depth:480,porch:72,lotW:240,lotD:360,x:84,y:90,points:[]};
const fresh=()=>seedEngineering(params);
function add(k,patch,d=fresh()){
  const next=addEngineeringRow(d,k);
  Object.assign(next[k].at(-1),{name:'Test case',source:'Synthetic measurements only'},patch);
  return next;
}
const run=(d,p=params,rects)=>engineeringReport(d,p,rects);
function check(v,key){
  const row=v.checks.find(c=>c.id==='ENG-'+key);
  assert.ok(row,key+' is missing');
  return row.state;
}
const calc=(d,id)=>run(d).results[id].calculation;
const near=(v,n,tol=1e-8)=>assert.ok(Math.abs(v-n)<=tol*Math.max(1,Math.abs(n)),String(v)+' differs from '+n);
const caseB={span:10,trib:10,b:4,h:12,dead:20,variable:40,line:0,point:0,livePoint:0,
  E:1600000,Fb:1000,Fv:100,Fc:400,seat:2,totalRatio:240,variableRatio:360,post:5000,baseArea:3,extra:1500,soil:1500};
test('Empty engineering data has no inferred loads or professional releases',()=>{
  const d=fresh(),r=run(d);
  assert.equal(r.approval,false);
  assert.ok(r.checks.every(c=>['unknown','review'].includes(c.state)));
  assert.equal(r.site.coordinates,null);
  assert.deepEqual(fresh(),d);
  assert.equal(r.checks.length,new Set(r.checks.map(c=>c.id)).size);
});
test('Bounded schema blocks invalid units, malformed types, cycles, extra reactions and injected results',()=>{
  const b=add('beams',caseB);
  for(const bad of [{approval:true},{id:'../BAD'},{from:'B1'},{from:'B2'},{variable:'30'},{E:Infinity},{E:NaN},{span:0},{seat:-1},{name:1}]){
    const d=structuredClone(b);Object.assign(d.beams[0],bad);assert.throws(()=>validateEngineering(d));
  }
  const child=add('beams',{from:'B1'},b);
  const cycle=structuredClone(child);cycle.beams[0].from='B2';assert.throws(()=>validateEngineering(cycle));
  const third=add('beams',{from:'B1'},add('beams',{from:'B1'},child));assert.throws(()=>validateEngineering(third));
  assert.throws(()=>addEngineeringRow(fresh(),'constructor'));
  assert.throws(()=>run(add('disturbance',{count:1.5})));
  assert.throws(()=>run(add('drainage',{after:1.1})));
  assert.throws(()=>run({...fresh(),v:'x'}));
});
const member={id:'M1',level:'L1',type:'Beam',width:4,depth:12,length:128,count:1};
const linked=d=>engineeringReport(d,params,undefined,{members:[member]});
test('Independent uniform benchmark, service limits, soil and reported provenance',()=>{
  const d=add('beams',{...caseB,member:'M1'}),r=linked(d),m=r.results.B1.calculation;
  near(m.S,96);near(m.I,576);near(m.total.reaction,3000);near(m.total.moment,90000);
  near(m.stress,937.5);near(m.shear,93.75);near(m.bearing,375);near(m.pressure,1500);
  near(m.total.deflection,.146484375);near(m.variable.deflection,.09765625);
  assert.equal(r.results.B1.state,'pass');
  d.beams[0].source='';assert.equal(linked(d).results.B1.state,'review');
  d.beams[0].soil=1499.99;assert.equal(check(run(d),'B1-SOIL'),'fail');
  d.beams[0].E=null;assert.equal(check(run(d),'B1-TOTAL'),'unknown');
});
test('Reactions transfer independently of entry order and distinguish variable deflection',()=>{
  const b=add('beams',caseB);
  const d=add('beams',{...caseB,dead:0,variable:0,from:'B1'},b);
  const m=calc(d,'B2');near(m.total.reaction,1500);near(m.total.moment,90000);near(m.total.deflection,.1171875);
  near(m.variable.reaction,1000);near(m.variable.deflection,.078125);
  d.beams.reverse();assert.deepEqual(calc(d,'B2'),m);
  d.beams[1].dead=null;assert.equal(check(run(d),'B2-TRANSFER'),'unknown');
});
test('A mixed batch preserves row IDs through missing survey data, overlap and subtotal checks',()=>{
  const triangle={xA:0,yA:0,zA:0,fA:1,xB:18,yB:0,zB:0,fB:-1,xC:0,yC:12,zC:0,fC:-1};
  let d=add('grades',{...triangle,xB:null,yC:null});
  d=add('grades',triangle,d);
  d=add('grades',{...triangle,xA:1,yA:1},d);
  d=add('disturbance',{kind:'Other disturbed area',count:1,area:.75},d);
  d=add('disturbance',{},d);
  const r=run(d);
  assert.deepEqual(Object.keys(r.results),['P1','G1','G2','G3','D1','D2']);
  assert.equal(r.checks.find(v=>v.id==='ENG-G1-INPUT').detail,'Enter b · east, c · south.');
  assert.equal(r.checks.find(v=>v.id==='ENG-G3-MESH').detail,'Interior overlaps G2. Remove duplicate coverage.');
  assert.deepEqual(r.summary,{disturbance:{acres:.75,complete:false,threshold:'incomplete'}});
  assert.equal(check(r,'D-CSGP'),'unknown');
});
test('A full transfer chain has both terminal loads and rejects excess rows and invalid references',()=>{
  let d=add('beams',caseB);
  for(let i=1;i<30;i++)d=add('beams',{...caseB,from:'B'+i},d);
  d.beams.reverse();
  const r=run(d);
  assert.equal(r.results.B1.calculation.total.reaction,3000);
  near(r.results.B30.calculation.total.reaction,5999.999994412065,1e-15);
  near(r.results.B30.calculation.variable.reaction,3999.9999962747097,1e-15);
  assert.throws(()=>addEngineeringRow(d,'beams'),/Too many rows/);
  d.beams[29].from='B999';
  assert.throws(()=>run(d),/Unknown upstream beam for B1/);
  d.beams[29].from='B30';
  assert.throws(()=>run(d),/cannot transfer load/);
});
test('Winter transmission, demand and flowing pressure retain separate measurements',()=>{
  let d=add('thermal',{wall:1000,uw:.05,glass:250,ug:.4,roof:2000,ur:.025,inside:70,outside:10,other:4000,capacity:16000});
  d=add('power',{va:2400,volts:120,distance:100,resistance:1,drop:3,amps:20},d);
  d=add('water',{inlet:60,rise:23.1,loss:15,required:35,flow:12,diameter:1,velocity:3},d);
  const r=run(d);
  near(r.results.H1.calculation.UA,200);near(r.results.H1.calculation.btu,16000);assert.equal(check(r,'H1-HEAT'),'pass');
  near(r.results.E1.calculation.amps,20);near(r.results.E1.calculation.loadVolts,116);assert.equal(check(r,'E1-DROP'),'fail');
  near(r.results.W1.calculation.residual,35);near(r.results.W1.calculation.velocity,4.90197,1e-5);assert.equal(check(r,'W1-SPEED'),'fail');
  d.thermal[0].ug=0;assert.equal(check(run(d),'H1-BASIS'),'unknown');
});
test('Grid translation, irregular parcels, uncertainty band, footprint contact and edge crossing',()=>{
  const d=fresh();
  Object.assign(d.boundary,{name:'survey',source:'synthetic',east:100,north:500,grid:'test',datum:'test',limit:84,margin:.01});
  let r=run(d);
  assert.deepEqual(r.site.coordinates[2],[340,140]);near(r.site.distance,84);near(r.site.area,86400);
  assert.equal(check(r,'P1-OFFSET'),'review');
  d.boundary.margin=0;assert.equal(check(run(d),'P1-OFFSET'),'pass');
  d.boundary.limit=85;assert.equal(check(run(d),'P1-OFFSET'),'fail');
  const p={...params,points:[[0,0],[100,0],[100,95],[103,95],[103,0],[240,0],[240,360],[0,360]]};
  assert.equal(check(run(d,p),'P1-FOOTPRINT'),'fail');
  assert.equal(check(run(d,{...p,points:p.points.toReversed()}),'P1-FOOTPRINT'),'fail');
  assert.equal(check(run(d,{...p,points:[[0,0],[140,180],[0,180],[200,0]]}),'P1-LOT'),'fail');
  assert.equal(check(run(d,{...params,x:0}),'P1-FOOTPRINT'),'fail');
  assert.equal(check(run(d,params,[]),'P1-FOOTPRINT'),'unknown');
  assert.equal(run(d,params,[{x:12,y:24,w:48,d:36}]).site.distance,85);
});
test('Buffered segments include interior, zero-length, tangent, diagonal and porch intrusion',()=>{
  const d=add('easements',{ax:99,ay:140,bx:130,by:140,radius:5,margin:0});
  assert.equal(check(run(d),'X1-EXCLUSION'),'fail');
  assert.equal(check(run(d,params,[{x:0,y:0,w:720,d:480}]),'X1-EXCLUSION'),'pass');
  Object.assign(d.easements[0],{ax:95,ay:94,bx:100,by:98,radius:0});assert.equal(check(run(d),'X1-EXCLUSION'),'fail');
  Object.assign(d.easements[0],{ax:81,ay:86,bx:81,by:86,radius:5});assert.equal(check(run(d),'X1-EXCLUSION'),'pass');
  d.easements[0].margin=.1;assert.equal(check(run(d),'X1-EXCLUSION'),'review');
  Object.assign(d.easements[0],{ax:64,ay:110,bx:102,by:72,radius:1,margin:0});
  near(calc(d,'X1').distance,0);
  Object.assign(d.easements[0],{ay:90,by:52});
  near(calc(d,'X1').distance,Math.sqrt(200));
});
test('Triangle clipping separates cut and fill, suppresses overlap and permits shared edges',()=>{
  const t={xA:0,yA:0,zA:0,fA:1,xB:18,yB:0,zB:0,fB:-1,xC:0,yC:12,zC:0,fC:-1};
  const d=add('grades',t);let m=calc(d,'G1');
  near(m.area,108);near(m.cut,5/3);near(m.fill,1/3);
  const adjacent=add('grades',{...t,xA:18,yA:12},d);
  near(run(adjacent).summary.earthwork.area,216);
  const overlap=add('grades',{...t,xA:1,yA:1},d);
  assert.equal(check(run(overlap),'G2-MESH'),'fail');assert.equal(run(overlap).summary.earthwork,undefined);
  d.grades[0].xB=0;assert.equal(check(run(d),'G1-SIZE'),'fail');
});
test('Gravity fall and crown cover use horizontal distance, pipe wall and both surface levels',()=>{
  const d=add('utilities',{ax:0,ay:0,bx:60,by:80,start:900,end:899,groundStart:906,groundEnd:904,diameter:11,wall:1,slope:1,cover:4});
  let m=calc(d,'U1');near(m.run,100);near(m.slope,1);near(m.cover,4);
  assert.equal(run(d).results.U1.state,'pass');
  d.utilities[0].end=901;assert.equal(check(run(d),'U1-SLOPE'),'fail');
  Object.assign(d.utilities[0],{bx:0,by:0});assert.equal(check(run(d),'U1-RUN'),'fail');
});
test('Unrouted peak and IDEM common-plan assumptions use independent datasets',()=>{
  let d=add('drainage',{duration:20,tc:15,acres:5,intensity:4,before:.2,after:.65,capacity:11});
  d=add('disturbance',{kind:'Single-family lots in development',count:1,area:2},d);
  d=add('disturbance',{kind:'Single-family lots in development',count:2,area:.2},d);
  d=add('disturbance',{kind:'Other disturbed area',count:1,area:.1},d);
  const r=run(d);near(r.summary.disturbance.acres,1);assert.equal(r.summary.disturbance.threshold,'reached');
  assert.equal(check(r,'D-CSGP'),'review');
  near(r.results.Q1.calculation.existing,4);near(r.results.Q1.calculation.proposed,13);assert.equal(check(r,'Q1-PEAK'),'fail');
  d.disturbance[2].area=null;
  assert.equal(check(run(d),'D-CSGP'),'unknown');
  d.drainage[0].duration=1;assert.equal(check(run(d),'Q1-STORM'),'unknown');
});
test('Recheck section and span on framing edits without inferring support conditions or loads',()=>{
  const d=add('beams',{...caseB,member:'M1'});
  const compare=patch=>engineeringReport(d,params,undefined,{members:[{...member,...patch}]});
  const r=compare({});
  assert.equal(check(r,'B1-SECTION'),'pass');
  assert.equal(check(r,'B1-LENGTH'),'pass');
  assert.equal(r.results.B1.member.id,'M1');
  assert.equal(check(compare({length:120}),'B1-LENGTH'),'pass');
  assert.equal(check(compare({length:119.9}),'B1-LENGTH'),'fail');
  assert.equal(check(compare({width:3.5}),'B1-SECTION'),'fail');
  assert.equal(check(compare({depth:11.875}),'B1-SECTION'),'fail');
  assert.equal(check(compare({depth:null}),'B1-SECTION'),'unknown');
  assert.equal(check(compare({width:3.5,depth:null}),'B1-SECTION'),'fail');
  assert.equal(check(compare({count:3}),'B1-GROUP'),'review');
  assert.equal(check(compare({type:'Truss'}),'B1-TYPE'),'review');
  assert.equal(check(compare({id:'M2'}),'B1-MEMBER'),'fail');
  assert.equal(check(run(d),'B1-MEMBER'),'unknown');
  assert.deepEqual(compare({depth:36,length:600}).results.B1.calculation,r.results.B1.calculation);
  d.beams[0].span=null;
  const unfinished=linked(d);
  assert.equal(check(unfinished,'B1-LENGTH'),'unknown');
  assert.equal(unfinished.results.B1.calculation,undefined);
});
test('Unlinked and legacy cases are identified and preserve old snapshots',()=>{
  const d=add('beams',caseB);
  assert.equal(check(linked(d),'B1-MEMBER'),'review');
  delete d.beams[0].member;
  const old=structuredClone(d);
  assert.equal(check(linked(d),'B1-MEMBER'),'review');
  assert.deepEqual(d,old);
  for(const id of ['../M2',null,3,'m1','NEW ID'])assert.throws(()=>validateEngineering(add('beams',{member:id})));
});
test('Blood adapter preserves missing survey rings and rejects invalid projected coordinates and footprints',()=>{
  const {points,...rectangle}=params;
  assert.deepEqual(run(fresh(),rectangle),run(fresh()));
  for(const patch of [{x:Infinity},{y:'12'},{points:[[0,0],[3e8,0],[0,10]]},{points:[[0,0],[undefined,2],[3,4]]}]){
    assert.throws(()=>run(fresh(),{...params,...patch}),/Invalid site projection/);
  }
  for(const patch of [{w:0},{x:NaN},{d:1e8},{y:null}]){
    assert.throws(()=>run(fresh(),params,[{x:1,y:2,w:12,d:12,...patch}]),/Invalid ground rectangle/);
  }
});
test('Incomplete common plans keep a known trigger without inventing missing inputs',()=>{
  const d=add('disturbance',{kind:'Other disturbed area',count:1,area:1},add('disturbance',{}));
  const report=run(d);
  assert.deepEqual(report.summary.disturbance,{acres:1,complete:false,threshold:'reached'});
  assert.equal(check(report,'D-CSGP'),'review');
  assert.equal(check(report,'D1-INPUT'),'unknown');
  assert.equal(report.approval,false);
});
test('Three-deep transfers, missing inputs and beam case order stay consistent',()=>{
  let d=add('beams',caseB);
  d=add('beams',{...caseB,from:'B1'},d);
  d=add('beams',{...caseB,from:'B2'},d);
  d.beams.reverse();
  const solved=run(d);
  assert.deepEqual(Object.keys(solved.results),['B1','B2','B3','P1']);
  assert.equal(solved.results.B3.calculation.total.reaction,5250);
  near(solved.results.B3.calculation.variable.reaction,3500,1e-15);
  d.beams[2].trib=null;
  const pending=run(d);
  assert.equal(check(pending,'B3-TRANSFER'),'unknown');
  assert.equal(check(pending,'B2-TRANSFER'),'unknown');
  assert.equal(check(pending,'B1-INPUT'),'unknown');
});
// Captured from 0.4.0 (Node 24.24.0, x86-64 Linux). The middle divisor in
// each row gives equality. The neighbors are the adjacent binary64 values.
// A tolerance on the result could hide a change in the actual judgment.
test('Beam deflection decisions preserve both sides of a one-bit limit',()=>{
  for(const [span,h,load,displacement,ratios] of [
    [8.82,10.82,'total',0.12092820285924497,[875.2300745194487,875.2300745194489,875.230074519449]],
    [9.54,11.54,'variable',0.09095359172237882,[1258.6638727740594,1258.6638727740597,1258.6638727740599]]
  ]){
    for(const [i,ratio] of ratios.entries()){
      const report=run(add('beams',{...caseB,span,h,[load+'Ratio']:ratio}));
      assert.equal(report.results.B1.calculation[load].deflection,displacement);
      assert.equal(check(report,'B1-'+load.toUpperCase()),['pass','pass','fail'][i]);
    }
  }
});

test('Blood formats worksheet labels as grouped 5-place decimals, preserving small negative signs',()=>{
  for(const value of [0,-0,1.005,-0.00000001,0.000015,1234567.891231,2**36,1.124e21,Number.MAX_VALUE]){
    const expected=Number(value.toFixed(5)).toLocaleString('en-US',{maximumFractionDigits:5});
    assert.equal(formatEngineeringValue(value),expected);
  }
});

test('BF-ENGINE editor and native workbook use identical limits for every numeric column',()=>{
  for(const [name,{fields}] of Object.entries(engineeringSchema)){
    const data=name==='boundary'?fresh():addEngineeringRow(fresh(),name);
    const row=name==='boundary'?data.boundary:data[name][0];
    for(const [key,f] of Object.entries(fields)){
      if(f.text)continue;
      for(const value of [f.lo,f.hi]){
        assert.equal(f.accepts(value),1);
        row[key]=value;
        assert.equal(validateEngineering(data),data);
      }
      for(const value of [f.lo-1,f.hi+1,NaN,Infinity]){
        assert.equal(f.accepts(value),0);
        row[key]=value;
        assert.throws(()=>validateEngineering(data));
      }
      row[key]=null;
    }
  }
  const full=add('beams',{id:'B999999'});
  assert.throws(()=>addEngineeringRow(full,'beams'),/Invalid or repeated ID/);
  assert.throws(()=>validateEngineering(add('power',{name:'🏡'.repeat(81)})));
  assert.throws(()=>validateEngineering(add('disturbance',{kind:'Not an option'})));
  assert.equal(run(add('power',{name:'\ufeff'})).results.E1.state,'unknown');
});

test('Engineering editor keeps missing values distinct from measurements and labels',()=>{
  for(const raw of ['+.00005','-.5E+2','1.','-0','-0e+5','1.e-3','  03.1  ','5e-324','1.0000000000000002']){
    assert.equal(engineeringDraft(raw,false),Number(raw));
  }
  assert.equal(engineeringDraft('  ',false),null);
  assert.equal(engineeringDraft('  M1  ',true),'M1');
  assert.equal(engineeringDraft('  ',true),'');
  for(const raw of ['12ft','1/2','2e','+','..2','0b10','0x0A','e2','NaN','1E-','+2e1e2']){
    assert.ok(Number.isNaN(engineeringDraft(raw,false)),raw);
  }
  const d=addEngineeringRow(fresh(),'beams');
  for(const value of [Infinity,NaN,undefined,{},[]]){
    assert.throws(()=>editEngineeringRow(d,'beams','B1','edit','span',value));
  }
});
test('Worksheet transitions retain graph dependencies and do not write to a fallback case',()=>{
  const one=addEngineeringRow(fresh(),'beams');
  delete one.beams[0].member;
  const d=addEngineeringRow(one,'beams');
  assert.equal(engineeringPanel(d,'civil','beams','B1').section,'boundary');
  assert.equal(engineeringPanel(d,'engineering','beams','B99').row.id,'B1');
  assert.equal(engineeringPanel(d,'engineering','beams','B2').row.id,'B2');
  assert.equal(engineeringPanel(d,'engineering','thermal','').row,null);
  assert.throws(()=>editEngineeringRow(d,'beams','B99','discard'));
  assert.throws(()=>editEngineeringRow(d,'boundary','P1','discard'));
  assert.throws(()=>editEngineeringRow(d,'beams','B1','edit','id','B3'));
  assert.throws(()=>editEngineeringRow(d,'beams','B1','invalid'));
  const ref=editEngineeringRow(d,'beams','B2','edit','from','B1');
  assert.equal(ref.beams[1].from,'B1');
  assert.equal(d.beams[1].from,'');
  assert.equal(Object.hasOwn(ref.beams[0],'member'),false);
  assert.throws(()=>editEngineeringRow(ref,'beams','B1','discard'),/Unknown upstream beam/);
  assert.throws(()=>editEngineeringRow(ref,'beams','B1','edit','from','B2'),/transfer load to itself/);
  const linked=editEngineeringRow(ref,'beams','B1','edit','member','M2');
  assert.equal(linked.beams[0].member,'M2');
  const changed=editEngineeringRow(linked,'beams','B2','edit','point',-0);
  assert.equal(changed.beams[1].point,-0);
  assert.equal(editEngineeringRow(changed,'beams','B1','edit','point',0).beams[1].point,-0);
  assert.equal(editEngineeringRow(changed,'beams','B2','discard').beams.length,1);
  assert.equal(editEngineeringRow(changed,'boundary','P1','edit','east',-0).boundary.east,-0);
});
