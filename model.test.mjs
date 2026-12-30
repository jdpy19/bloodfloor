import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,designFields,checkInputs} from './domain/project.js';
import {seedModel,validateModel,patchModel,modelReport,roofHeight,stairBox,repeatMember} from './domain/model.js';
import {modelDxf} from './drawings/model-cad.js';
import {modelSheets,documentSet} from './drawings/documents.js';

const base=()=>seedModel(defaults);
const check=(m,id)=>modelReport(m).checks.find(c=>c.id==='BLD-'+id);
const patch=(collection,id,changes,m=base())=>patchModel(m,{collection,id,changes});
const member={id:'J01',level:'L1',axis:'X',length:216,x:12,y:12,z:110,count:4,spacing:16,type:'Joist',width:1.5,depth:9.25,spec:'Design pending'};
const svg=(sheets,code)=>sheets.find(p=>p.code===code).svg;

test('starter model is reproducible, JSON-safe and unresolved',()=>{
  const m=base(),r=modelReport(m);
  assert.deepEqual(JSON.parse(JSON.stringify(m)),m);
  assert.deepEqual(m,base());
  assert.equal(r.approval,false);
  assert.deepEqual(r.footprint,[{x:0,y:0,w:720,d:480},{x:216,y:480,w:288,d:72}]);
  assert.deepEqual(r.flights,[{id:'ST1',rise:126,riser:8.4,run:140}]);
  assert.equal(r.quantities.find(q=>q.id==='SLB').value,2400);
  assert.equal(r.quantities.find(q=>q.id==='RF').value,3000);
  assert.equal(check(m,'08').state,'unknown');
  assert.equal(check(m,'11').state,'unknown');
  assert.equal(check(m,'12').state,'review');
  assert.equal(r.checks.filter(c=>c.state==='fail').length,0);
});

test('legacy low, high and mixed dimensional limits yield bounded model and sheets',()=>{
  for(let mask=0;mask<16;mask++){
    const choices=Object.entries(designFields).map(([key,f],i)=>[key,f[2+((mask>>(i%4))&1)]]);
    const p=checkInputs({...defaults,...Object.fromEntries(choices)}),m=seedModel(p);
    assert.equal(m.floors[0].w,p.width);
    assert.equal(m.floors[0].d,p.depth);
    assert.equal(stairBox(m.stairs[0]).d,p.tread*(p.risers-1));
    assert.doesNotMatch(JSON.stringify(modelSheets(m)),/NaN|undefined|Infinity|\[object Object\]/);
  }
});

test('only known fields and bounded data can be patched, without changing input',()=>{
  const original=base();
  const updated=patch('walls','W1',{length:333},original);
  assert.equal(updated.walls[0].length,333);
  assert.deepEqual(original,base());
  for(const changes of [{id:'W2'},{length:-1},{length:'30'},{length:NaN},{x:Infinity},{axis:'Z'},{side:'West'},{assembly:'W1'},{level:null},{approved:true},{},[],null,JSON.parse('{"__proto__":{"polluted":true}}')]){
    assert.throws(()=>patch('walls','W1',changes));
  }
  assert.throws(()=>patch('__proto__','W1',{x:1}));
  assert.throws(()=>patch('constructor','W1',{x:1}));
  assert.throws(()=>patch('walls','FAKE',{x:1}));
  assert.throws(()=>patch('stairs','ST1',{risers:15.5}));
  assert.throws(()=>patch('stairs','ST1',{to:'L1'}));
  for(const name of ['  ','a'.repeat(51),'bad\ninput','bad\ud800','bad\u202e'])assert.throws(()=>patch('levels','L1',{name}));
  assert.equal(patch('levels','L1',{name:'Main 🏡'}).levels[0].name,'Main 🏡');
  assert.throws(()=>validateModel({...original,approval:true}));
  assert.throws(()=>validateModel({...original,version:2}));
  assert.throws(()=>validateModel({...original,levels:[]}));
  assert.throws(()=>validateModel({...original,members:[{...member,id:'W2'}]}));
  assert.throws(()=>validateModel({...original,members:Array.from({length:6},(_,i)=>({...member,id:'J'+i,count:124}))}));
});

test('wall gaps, nonrectangular plate coverage, overlapping zones, vertical interferences and missing support',()=>{
  const m=base();
  const f=m.floors[0];
  m.floors[0]={...f,w:300};
  m.floors.push({...f,id:'F4',x:300,w:420});
  assert.equal(check(m,'03').state,'pass');
  m.floors[3].x+=1;
  assert.equal(check(m,'03').state,'fail');
  assert.equal(check(patch('walls','W1',{length:700}),'04').state,'fail');
  assert.equal(check(patch('spaces','Z1',{d:195}),'02').state,'fail');
  assert.equal(check(patch('levels','L2',{z:119}),'01').state,'fail');
  assert.match(check(patch('walls','W9',{support:'Bearing'}),'10').detail,/W9/);
  assert.equal(check(patch('stairs','ST1',{x:120}),'06').state,'fail');
});

test('hosted opening collisions check horizontal and vertical intervals and adjacent walls',()=>{
  assert.equal(check(patch('openings','O2',{offset:162}),'05').state,'pass');
  for(const changes of [{offset:161.999},{offset:708},{h:90},{type:'Door'},{offset:235}])
    assert.equal(check(patch('openings','O2',changes),'05').state,'fail',JSON.stringify(changes));
  assert.equal(check(patch('openings','O2',{offset:90,sill:0,h:30}),'05').state,'pass');
});

test('roof profiles, coverage and stair directions share one coordinate convention',()=>{
  const r=base().roofs[0];
  assert.equal(roofHeight(r,10,0),52);
  assert.equal(roofHeight(r,10,240),232);
  assert.equal(roofHeight(r,-1,10),null);
  assert.equal(roofHeight({...r,shape:'Gable Y'},360,15),322);
  assert.equal(check(patch('roofs','R1',{shape:'Flat'}),'07').state,'fail');
  assert.equal(check(patch('roofs','R1',{w:719}),'07').state,'fail');
  assert.equal(check(patch('roofs','R1',{shape:'Flat',pitch:0}),'07').state,'pass');
  const m=patch('stairs','ST1',{dir:'West'});
  assert.equal(stairBox(m.stairs[0]).w,140);
  assert.match(svg(modelSheets(m),'A401'),/West to east/);
});

test('repeated framing can conflict with stairs or a different story at the same global elevation',()=>{
  const m={...base(),members:[member]};
  assert.equal(repeatMember(member,3).y,60);
  assert.equal(check(m,'08').state,'pass');
  assert.equal(modelReport(m).quantities.find(q=>q.id==='J01').value,72);
  assert.equal(check(patch('members','J01',{width:null},m),'08').state,'unknown');
  assert.equal(check(patch('members','J01',{spacing:1},m),'08').state,'fail');
  assert.match(check(patch('members','J01',{x:380,y:300},m),'08').detail,/ST1/);
  m.members.push({...member,id:'J02',level:'L2',z:-16});
  assert.match(check(m,'08').detail,/J01 \/ J02/);
  assert.equal(check(patch('members','J02',{z:-6.75},m),'08').state,'pass');
});

test('coordinated sheets regenerate affected views and retain physical print calibration',()=>{
  const all=modelSheets(base());
  const edited=modelSheets(patch('openings','O4',{w:73.5}));
  assert.equal(all.length,new Set(all.map(s=>s.code)).size);
  for(const {svg} of all){
    assert.match(svg,/width="36in" height="24in"/);
    assert.match(svg,/PRELIMINARY · NOT FOR CONSTRUCTION/);
    assert.match(svg,/4 in print check/);
    assert.ok(svg.endsWith('</svg>'));
  }
  for(const code of ['A101','A201','Q003'])assert.notEqual(svg(all,code),svg(edited,code));
  for(const code of ['A102','A202','A203','A204','A302','A401','S101','S201','S202'])assert.equal(svg(all,code),svg(edited,code));
  assert.match(svg(edited,'Q003'),/73.5″ × 54″/);
  assert.match(svg(all,'S201'),/NO FRAMING ENTERED/);
  assert.match(svg(modelSheets({...base(),members:[member]}),'S201'),/J01 × 4/);
});

test('offline set escapes untrusted content and leaves exactly one fixed navigation script',()=>{
  const m=patch('levels','L1',{name:'</svg><script>alert("A&B")</script>'});
  m.openings[0].detail='<image onerror="bad"/>';
  const html=documentSet(m);
  assert.match(html,/&lt;script&gt;alert\(&quot;A&amp;B&quot;/);
  assert.doesNotMatch(html,/<image |<script>alert/);
  assert.equal(html.match(/<script>/g).length,1);
  assert.equal(html.match(/<article /g).length,modelSheets(m).length);
  assert.match(html,/size:36in 24in/);
  assert.match(html,/Content-Security-Policy/);
  assert.equal(html,documentSet(m));
});

function dxfRecords(m){
  const raw=modelDxf(m);
  assert.doesNotMatch(raw,/[^ -~\r\n]/);
  const lines=raw.split('\r\n');
  assert.equal(lines.pop(),'');
  assert.equal(lines.length%2,0);
  const records=[];
  for(let i=0;i<lines.length;i+=2){
    const code=Number(lines[i]);
    assert.ok(Number.isInteger(code));
    if(!code)records.push({});
    records.at(-1)[code]=lines[i+1];
  }
  assert.equal(records.filter(o=>o[0]==='EOF').length,1);
  assert.equal(records.at(-1)[0],'EOF');
  return records;
}

test('edited model exports R12 plans with named stories, opening cuts and true inch geometry',()=>{
  const m=patch('openings','O4',{w:73.5});
  m.members.push(member);
  const raw=modelDxf(m);
  assert.equal(raw,modelDxf(m));
  assert.match(raw,/AC1009/);
  assert.match(raw,/1 UNIT = 1 INCH/);
  assert.match(raw,/PRELIMINARY - NOT FOR CONSTRUCTION OR PERMIT/);
  assert.ok(raw!==modelDxf(base()));
  const records=dxfRecords(m);
  const layers=new Map(records.filter(r=>r[0]==='LAYER').map(r=>[r[2],Number(r[62])]));
  assert.ok(layers.get('L1-A-WALL')>0);
  for(const layer of ['L2-A-WALL','L2-A-ROOF','L1-S-FRAME','L1-S-BASE']){
    assert.ok(layers.get(layer)<0);
    assert.ok(records.some(r=>r[8]===layer));
  }
  for(const r of records.filter(r=>r[8]))assert.ok(layers.has(r[8]));
  const lines=records.filter(r=>r[0]==='LINE');
  const hasLine=(layer,x,y,X,Y)=>lines.some(r=>r[8]===layer&&+r[10]===x&&+r[20]===y&&+r[11]===X&&+r[21]===Y);
  assert.ok(hasLine('L1-A-GLAZ',78,-477,151.5,-477));
  assert.ok(records.some(r=>r[8]==='L1-A-WALL'&&r[0]==='VERTEX'&&+r[10]===151.5&&+r[20]===-480));
  assert.ok(hasLine('L1-S-FRAME',12,-60,228,-60));
  assert.ok(hasLine('L2-A-ROOF',0,-240,720,-240));
  assert.ok(lines.some(r=>r[8]==='A-STATUS'&&r[11]-r[10]===120));
  assert.equal(records.filter(r=>r[0]==='SEQEND').length,records.filter(r=>r[0]==='POLYLINE').length);
});

test('CAD labels cannot inject group codes, formatting or additional entities',()=>{
  const m=base();
  const before=dxfRecords(m);
  m.levels[0].name='Départ %%U\\P <%field%> 🏡';
  m.spaces[0].name='Roof\u2028 0\u2029ENDSEC';
  const after=dxfRecords(m);
  assert.deepEqual(after.map(r=>r[0]),before.map(r=>r[0]));
  assert.doesNotMatch(modelDxf(m),/%%|\\P|<%/);
  assert.match(modelDxf(m),/Depart/);
  m.levels[0].name='Floor\r\n  0\r\nEOF';
  assert.throws(()=>modelDxf(m));
});
