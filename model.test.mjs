import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,designFields,checkInputs,starter,validate} from './domain/project.js';
import {indexModel,modelTypes,roomLabels,seedModel,validateModel,patchModel,modelReport,roofHeight,stairBox,repeatMember} from './domain/model.js';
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

test('BF-MODEL dimensional catalog drives inclusive validation and shared outlines',()=>{
  const m=base(),{outline}=indexModel(m);
  assert.deepEqual(outline('L1').map(p=>p.id),['F1']);
  assert.deepEqual(outline('L1',true).map(p=>p.id),['F1','F3']);
  const schema=JSON.parse(JSON.stringify(modelTypes));
  assert.equal(schema.members.count.max,125);
  assert.equal(schema.footings.base.min,-1200);
  for(const [kind,fields] of Object.entries(schema)){
    for(const [key,{min,max}] of Object.entries(fields)){
      if(!Number.isFinite(min))continue;
      const row=kind==='members'?member:m[kind][0];
      const study=kind==='members'?{...m,members:[member]}:m;
      for(const endpoint of [min,max])assert.doesNotThrow(()=>patch(kind,row.id,{[key]:endpoint},study));
      for(const invalid of [min-.0001,max+.0001])assert.throws(()=>patch(kind,row.id,{[key]:invalid},study));
    }
  }
});

test('BF-MODEL report preserves every bearing ID, caps conflict text and rounds quantities once',()=>{
  const m=base();
  m.footings=[];
  for(const w of m.walls)w.support='Bearing';
  const bearing=check(m,'10');
  for(const id of ['W1','W2','W3','W4','W9','W10','W11','W12'])assert.match(bearing.detail,new RegExp('\\b'+id+'\\b'));
  m.members=Array.from({length:6},(_,i)=>({...member,id:'M'+i,count:i===5?25:125,x:900,length:1}));
  const report=modelReport(m);
  assert.match(report.checks.find(c=>c.id==='BLD-08').detail,/M0 beyond plan, M0 beyond plan.*and 659 more/);
  assert.equal(report.quantities.find(q=>q.id==='M0').value,10.4167);
  assert.throws(()=>patch('members','M5',{count:26},m),/650/);
  assert.deepEqual(modelReport(m),report);
});

test('BF-MODEL reordered adjacent supports and plate joints keep gaps above tolerance visible',()=>{
  const m=base(),footing=m.footings[0];
  m.walls[0].support='Bearing';
  m.footings[0]={...footing,x:360,length:360};
  m.footings.push({...footing,id:'B8',length:360});
  assert.equal(check(m,'10'),undefined);
  m.footings.at(-1).length-=0.00000009;
  assert.equal(check(m,'10'),undefined);
  m.footings.at(-1).length-=0.00000002;
  assert.match(check(m,'10').detail,/W1/);
  const plate=m.floors[0];
  m.floors[0]={...plate,x:360,w:360};
  m.floors.push({...plate,id:'F8',w:360});
  assert.equal(check(m,'03').state,'pass');
  m.floors.at(-1).w-=0.000001;
  assert.equal(check(m,'03').state,'fail');
});

test('section and schedule retain signed flights, cut footings and fractional room areas',()=>{
  const m=base();
  for(const f of m.footings)Object.assign(f,{base:-12,width:12,depth:9});
  m.levels[1].z=-126.1;
  Object.assign(m.stairs[0],{dir:'West',risers:17,tread:9.75});
  Object.assign(m.spaces[0],{w:163.25,d:104.375});
  const pages=modelSheets(m),section=svg(pages,'A401');
  assert.match(section,/17 risers at -7\.418″ · 16 treads at 9\.75″/);
  assert.match(section,/data-entity="B3"><rect [^>]*width="12" height="9"/);
  assert.doesNotMatch(section,/data-entity="B1"/);
  assert.match(svg(pages,'Q005'),/163\.25″ × 104\.375″<\/text><text [^>]*>118\.328<\/text>/);
});

test('BF-MODEL room aliases, wall links and unknown footing sizes survive seeding',()=>{
  const m=base(),labels=roomLabels();
  assert.deepEqual(labels.map(row=>row[1]),m.spaces.map(r=>r.name));
  assert.throws(()=>{labels[0][1]='Changed'},TypeError);
  assert.throws(()=>labels.pop(),TypeError);
  assert.equal(m.openings.length,29);
  for(const opening of m.openings)assert.ok(m.walls.some(w=>w.id===opening.host));
  for(const footing of m.footings){
    assert.equal(footing.level,'L1');
    assert.deepEqual([footing.width,footing.depth,footing.base],[null,null,null]);
  }
  for(const patch of [{width:'720'},{risers:14.5},{height:Infinity}])assert.throws(()=>seedModel({...defaults,...patch}));
});

test('BF-MODEL field catalog, unknown measurements and polygon arity share the template contract',()=>{
  assert.equal(designFields.tread[4],.25);
  assert.throws(()=>checkInputs({...defaults,width:720.25}),/whole inches/);
  assert.throws(()=>checkInputs({...defaults,front:Infinity}),/Front minimum/);
  assert.throws(()=>checkInputs({...defaults,points:[[0,0],[240,0],[240,360,12]]}),/Invalid lot vertex/);
  assert.throws(()=>validate({...starter(),jurisdiction:42}),/Invalid jurisdiction/);
  assert.throws(()=>validate({...starter(),name:null}),/Check project format/);
});

test('hosted openings are ordered along their wall independently of model order',()=>{
  const model=base();
  model.openings.reverse();
  const wall=model.openings.find(o=>model.openings.some(a=>a.host===o.host&&a.offset!==o.offset)).host;
  const expected=model.openings.filter(o=>o.host===wall).sort((a,b)=>a.offset-b.offset);
  assert.deepEqual(indexModel(model).hosted(wall),expected);
  assert.deepEqual(indexModel(model).hosted('absent'),[]);
});
