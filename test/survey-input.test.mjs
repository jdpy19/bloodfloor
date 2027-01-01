import test from 'node:test';
import assert from 'node:assert/strict';
import {applySurvey,surveySnapshot} from '../domain/surveyInput.js';
import {validate,starter,basis} from '../domain/project.js';
import {farmStarter,farmHouses} from '../domain/farmHouses.js';
import {developmentProject,validateStoredProject} from '../domain/developmentProject.js';
import {addEngineeringRow,engineeringReport} from '../domain/engineering.js';

const lots=[
  {kind:'lot',name:'Lot 1',id:'L1',notes:'Keep notes',project:'80d81231-2993-42cc-bbfb-ad9c2bc0bc76',padZ:800,points:[[0,0],[180,0],[180,200],[0,200]]},
  {kind:'lot',name:'Lot 2',id:'L2',notes:'',project:null,padZ:null,points:[[200,0],[400,0],[400,200],[200,200]]}
];
const parent=()=>developmentProject({name:'Survey example',features:structuredClone(lots)});
const record={grid:'Test grid · international ft',datum:'Test datum · BM7',
  east:'1000',north:'5000',points:'1000 5000\n1200 5000\n1200 4800\n1000 4800'};
const house=(data=starter(),patch={})=>applySurvey(data,'boundary','',{...record,...patch},'C101 p.2 Rev B');
const grade=(d,points,id='')=>applySurvey(d,'grades',id,{points},'C201 p.4 Rev D');
const triangle='1000 5000 0 1\n1018 5000 0 1\n1000 4988 0 1';
const adjacent='1018 4988 0 -2\n1018 5000 0 1\n1000 4988 0 1';

test('surveyed house uses the source grid without shifting the building or preserving a stale location',async()=>{
  const first={...starter(),site:{latitude:40,longitude:-86},jurisdiction:'Other'};
  const previous=structuredClone(first);
  const next=house(first,{east:'1234567.891',north:'8765432.109',
    points:'1234567.891, 8765432.109\r\n\n1234767.991,8765432.109\n1234767.991\t8765232.109\n1234667.891 8765222.109\n1234567.891 8765232.109'});
  assert.deepEqual(first,previous);
  assert.equal(next.jurisdiction,'Unconfirmed');
  assert.equal('site' in next,false);
  assert.equal(next.p.x,first.p.x);
  assert.equal(next.p.y,first.p.y);
  assert.deepEqual(next.p.points,[[0,0],[200.1,0],[200.1,200],[100,210],[0,200]]);
  assert.equal(next.p.lotW,200.1);
  assert.equal(next.p.lotD,210);
  assert.notEqual(await basis(next),await basis(first));
  const {site,approval}=engineeringReport(next.work.engineering,next.p);
  assert.equal(approval,false);
  assert.ok(site.fits);
  assert.deepEqual(site.coordinates[3],[1234667.891,8765222.109]);
  assert.deepEqual(surveySnapshot(next,'boundary',''),{
    points:next.p.points,control:{grid:record.grid,datum:record.datum,east:1234567.891,north:8765432.109,source:'C101 p.2 Rev B'}
  });
  assert.deepEqual(validate(JSON.parse(JSON.stringify(next))),next);
});

test('replacing a parcel invalidates prior site readings even when its extents match',()=>{
  const d=house();
  const readings={front:25,rear:15,side:5,accuracy:.25,startZ:850,endZ:849,run:20};
  Object.assign(d.p,readings);
  const next=house(validate(d),{points:'1000 5000\n1200 5000\n1195 4800\n1000 4800'});
  for(const key of Object.keys(readings)){
    assert.equal(next.p[key],null,key);
    assert.equal(d.p[key],readings[key]);
  }
  assert.equal(next.p.x,d.p.x);
  assert.equal(next.p.y,d.p.y);
});

test('survey revisions preserve the custom model, civil criteria and matching control',()=>{
  const draft=farmStarter(farmHouses[1]),d=house(draft);
  Object.assign(d.work.engineering.boundary,{limit:25,margin:.15,name:'Original label'});
  const updated=house(d,{points:'1000 5000\n1200 5000\n1200 4700\n1000 4700'});
  assert.equal(updated.p.lotD,300);
  assert.deepEqual(updated.work.model,draft.work.model);
  assert.deepEqual(updated.work.engineering.boundary,d.work.engineering.boundary);
  assert.throws(()=>house(d,{datum:'New datum'}),/control differs/);
  assert.throws(()=>house(d,{east:'999'}),/control differs/);
  assert.throws(()=>house(d,{points:'1000 5000\n1150 5000\n1150 4800\n1000 4800'}),/placement/);
});

test('ambiguous numbers, unsupported control, invalid rings and excessive input are rejected before application',()=>{
  const d=starter();
  assert.throws(()=>applySurvey(d,'other','',record,'Source'),/Choose boundary/);
  for(const patch of [{grid:''},{datum:'\u202eBad'},{datum:'\nBM7'},{grid:'a'.repeat(161)}])
    assert.throws(()=>house(d,patch),/projected grid/);
  for(const east of ['1,000','1e3','0x12','  ','1000.0005',1000])
    assert.throws(()=>house(d,{east}),/decimal feet/);
  assert.throws(()=>house(d,{north:'100000001'}),/origin/);
  assert.throws(()=>house(d,{points:' '}),/coordinate table/);
  assert.throws(()=>house(d,{points:'1'.repeat(30001)}),/coordinate table/);
  assert.throws(()=>house(d,{points:'0 0\n'.repeat(501)}),/vertex rows/);
  assert.throws(()=>house(d,{points:'1000 5000 800'}),/Expected 2/);
  assert.throws(()=>house(d,{points:'1000,,5000'}),/Expected 2/);
  assert.throws(()=>house(d,{east:'999.95'}),/minimum easting/);
  assert.throws(()=>house(d,{points:'1000 5000\n1200 4800\n1000 4800\n1200 5000'}),/ring/);
  assert.throws(()=>house(d,{points:record.points+'\n1000 5000'}),/ring/);
  assert.throws(()=>house(d,{points:'1000 5000\n1019 5000\n1019 4800'}),/Lot width/);
});

test('development imports retain a fixed offset, lot link, neighboring features and previously saved data',()=>{
  const draft=parent();
  const update=raw=>applySurvey(draft,'boundary','L1',raw,'Sheet 1');
  const next=update({...record,points:'999.991 5000.101\n1200 5000\n1200 4800\n1000 4800'});
  assert.deepEqual(draft.development.features,lots);
  assert.deepEqual(next.development.features[1],lots[1]);
  const points=[[-.009,-.101],[200,0],[200,200],[0,200]];
  assert.deepEqual(next.development.features[0],{...lots[0],points});
  assert.deepEqual(surveySnapshot(next,'boundary','L1'),{points});
  assert.equal(surveySnapshot(next,'boundary','gone'),null);
  assert.deepEqual(validateStoredProject(JSON.parse(JSON.stringify(next))),next);
  assert.throws(()=>applySurvey(draft,'boundary','missing',record,'Sheet 2'),/existing development lot/);
  assert.throws(()=>update({...record,points:record.points.replaceAll('1200','1201')}),/overlap/);
  assert.throws(()=>update({...record,points:'0 0\n'.repeat(65)}),/vertex rows/);
  assert.throws(()=>grade(draft,triangle),/individual house/);
});

test('grade import writes signed elevations to Blood and tracks revisions by stable row ID',async()=>{
  const d=house(),first=grade(d,triangle);
  const {grades}=first.work.engineering;
  assert.equal(d.work.engineering.grades.length,0);
  assert.deepEqual(grades[0],{id:'G1',name:'Survey triangle G1',source:'C201 p.4 Rev D',
    xA:0,yA:0,zA:0,fA:1,xB:18,yB:0,zB:0,fB:1,xC:0,yC:12,zC:0,fC:1});
  const report=engineeringReport(first.work.engineering,first.p);
  assert.deepEqual(report.summary.earthwork,{area:108,cut:0,fill:4});
  assert.equal(report.approval,false);
  const next=grade(first,adjacent);
  assert.notEqual(await basis(next),await basis(first));
  assert.deepEqual(surveySnapshot(first,'grades','G1'),surveySnapshot(next,'grades','G1'));
  assert.deepEqual(surveySnapshot(first,'grades','G2').grades,[null]);
  assert.deepEqual(grade(d,triangle+'\n'+adjacent),next);
  assert.deepEqual(surveySnapshot(next,'grades','').grades,next.work.engineering.grades);
  const changed=grade(next,adjacent.replace('-2','-1.25'),'G2');
  assert.equal(changed.work.engineering.grades[1].fA,-1.25);
  assert.equal(next.work.engineering.grades[1].fA,-2);
  assert.deepEqual(grade(changed,adjacent+'\n'+triangle,'G2,G1'),next);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(next))),next);
});

test('invalid or inconsistent elevations cannot create partial grade changes',()=>{
  assert.throws(()=>grade(starter(),triangle),/origin/);
  const d=house(),first=grade(d,triangle);
  assert.throws(()=>grade(d,'1000 5000 1 2'),/three E/);
  assert.throws(()=>grade(d,'1000 5000 0\n1000 5000 0 2'),/Expected 4/);
  assert.throws(()=>grade(d,'0 0 1 1\n'.repeat(361)),/vertex rows/);
  assert.throws(()=>grade(d,triangle,'G1'),/existing grade ID/);
  assert.throws(()=>grade(first,triangle+'\n'+adjacent,'G1,G1'),/existing grade ID/);
  assert.throws(()=>grade(first,triangle,'G1,G2'),/existing grade ID/);
  assert.throws(()=>grade(first,triangle),/overlapping/);
  assert.throws(()=>grade(first,adjacent.replace('1018 5000 0','1018 5000 1')),/Shared vertices/);
  assert.throws(()=>grade(first,adjacent.replace('1018 5000 0 1','1018 5000 0 0')),/Shared vertices/);
  assert.throws(()=>grade(first,'1009 4994 0 1\n1018 4994 0 1\n1018 4988 0 1'),/Split adjoining/);
  assert.throws(()=>grade(d,triangle.replace('4988','5000')),/zero area/);
  assert.throws(()=>grade(first,adjacent.replace('1018 4988 0','1018 4988 -50001')),/elevation/);
  assert.equal(first.work.engineering.grades.length,1);
  const other=structuredClone(first);
  other.work.engineering=addEngineeringRow(other.work.engineering,'grades');
  assert.throws(()=>grade(other,adjacent),/missing levels/);
  first.work.engineering.grades[0].xA=.0011;
  assert.throws(()=>grade(first,adjacent),/horizontal coordinates/);
});

test('explicit unit conflicts block both imported boundaries and grades on manually entered control',()=>{
  for(const units of ['m','meters','metre','US survey foot','U.S. survey feet','ftUS','us-ft','foot_US','survey ft','km','mm']){
    assert.throws(()=>house(starter(),{grid:'Local grid ('+units+')'}),/international feet/);
  }
  assert.throws(()=>house(starter(),{datum:'BM1 · 200.7m'}),/international feet/);
  const d=house();
  d.work.engineering.boundary.grid='Historic ftUS';
  assert.throws(()=>grade(d,triangle),/international feet/);
});
