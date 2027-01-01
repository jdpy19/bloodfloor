import assert from 'node:assert/strict';
import test from 'node:test';
import {suggestValues} from '../domain/inputSuggestions.js';
import {applySurvey} from '../domain/surveyInput.js';
import {applySchedule} from '../domain/scheduleInput.js';
import {starter,validate} from '../domain/project.js';

const corners='1000 5000\n1200 5000\n1200 4800\n1000 4800';
const survey='Projected grid and units: Grid A ft\nVertical datum and benchmark: NAVD 88 BM7\n'+
  'Origin easting: 1000 ft\nOrigin northing: 5000 ft\nEasting, Northing (ft)\n'+corners;
const triangle='1000,5000,800.5,801\n1200,5000,802,801\n1200,4800,799.75,801';
const grade='Easting, Northing, Existing Z, Finished Z (ft)\n'+triangle;

test('control, corners and isolated elevation triangles are strings until the reviewer applies them',()=>{
  const values=suggestValues('boundary',survey);
  assert.deepEqual(values,{grid:'Grid A ft',datum:'NAVD 88 BM7',east:'1000',north:'5000',points:corners});
  for(const incompatible of ['Grid A m','Grid A US survey feet','Grid A ftUS','Grid A metric','Grid A ft (metres)']){
    assert.deepEqual(suggestValues('boundary',survey.replace('Grid A ft',incompatible)),{});
  }
  assert.deepEqual(suggestValues('boundary','Grid: Grid A ft\n'+survey),{});
  const t=suggestValues('grades',grade);
  assert.deepEqual(t,{points:triangle});
  const original=starter();
  const parcel=validate(applySurvey(original,'boundary','',values,'Plat p.1'));
  const terrain=validate(applySurvey(parcel,'grades','',t,'C1 p.2'));
  assert.deepEqual(terrain.p.points,[[0,0],[200,0],[200,200],[0,200]]);
  assert.equal(terrain.work.engineering.grades[0].zC,799.75);
  assert.equal(original.work,undefined);
});

test('matching measured sections, worksheet labels, keys and declared units stay discipline-specific',()=>{
  const dims='Actual width: 3.5 in\nActual depth: 11.875 in';
  assert.deepEqual(suggestValues('members',dims),{width:'3.5',depth:'11.875'});
  assert.deepEqual(suggestValues('footings','Footing width: 24″\nDepth [in] = 8\nBase above floor: -36 inches'),
    {width:'24',depth:'8',base:'-36'});
  assert.deepEqual(suggestValues('beams',dims+'\nMember ID: BEAM\nFrom: B3\nDead load: 12 psf\nE: 1600000 psi'),
    {b:'3.5',h:'11.875',member:'BEAM',from:'B3',dead:'12',E:'1600000'});
  const circuit='Supply: 240 V\nDesign demand: 4800 VA\nDesign current limit: 25 A';
  const values=suggestValues('power',circuit);
  assert.deepEqual(values,{volts:'240',va:'4800',amps:'25'});
  const d=applySchedule(starter(),'power','',{...values,name:'Panel A'},'E1 p.2');
  assert.equal(d.work.engineering.power[0].volts,240);
  assert.equal(d.work.engineering.power[0].distance,null);
  assert.deepEqual(suggestValues('thermal','Label: Hall A\nIndoor design: 70 °F\r\nOutdoor design temperature (°F): -7\nWall U: .06 U\nDelivered heating: 2000 Btu/hr'),
    {name:'Hall A',inside:'70',outside:'-7',uw:'.06',capacity:'2000'});
  assert.deepEqual(suggestValues('water','Flowing inlet\t50 psi\nDESIGN FLOW: 13 US gpm\nClear ID | 1.25 in.'),
    {inlet:'50',flow:'13',diameter:'1.25'});
  assert.deepEqual(suggestValues('utilities','Upstream invert: 810.5 ft\nEnd invert: 806 feet\nMinimum downward slope: 2%\nInside diameter: 8"'),
    {start:'810.5',end:'806',slope:'2',diameter:'8'});
});

test('a duplicate label or alias suppresses that field even when the second value is invalid',()=>{
  assert.deepEqual(suggestValues('power','Supply: 240 V\nVoltage: 240 V\nvolts: 120 V\nName: East panel'),{name:'East panel'});
  assert.deepEqual(suggestValues('power','Supply: 240 V\nSupply: 23O V\nDesign demand: 1000 VA'),{va:'1000'});
  assert.deepEqual(suggestValues('power','Volts (mV): 480\nVoltage: 120 V'),{});
  assert.deepEqual(suggestValues('power','Name: first | name: second\nLabel: Main'),{});
  assert.deepEqual(suggestValues('beams','Member: ../../BEAM\nUpstream beam ID: B01'),{});
  assert.deepEqual(suggestValues('power','Supply: 120 V\nVoltage (V): 240 V'),{});
  assert.deepEqual(suggestValues('power','Name (in): 10\nDesign current limit [A]: 25 amps'),{amps:'25'});
});

test('ambiguous numbers, unit conversions and text that could change meaning get no suggestion',()=>{
  for(const line of ['3.','3','3 1/2 in','3.5 cm','3O in','3.5 in 4 in','3,500 in','3.5 in ± 1','1e3 in','+ in',
    '3.5 in rev. 1','4 in x 8 in','3.5\u202e in','1/2 in','2..5 in','- 3 in','3.5\" (nom.)','3\u200b5 in']){
    assert.deepEqual(suggestValues('members','Actual width: '+line),{},line);
  }
  for(const text of ['width (in): 3.5 ft','depth [cm]: 8 in','height: 11 in',': depth 3 in','Width: ','a'.repeat(121)+': 4 in',
    'Member width: '+'1'.repeat(161)+' in','width:3 in\n'+' '.repeat(30000),'\u0000width: 24 in',null]){
    assert.deepEqual(suggestValues('members',text),{});
  }
  for(const k of ['constructor',null,'__proto__','not-a-discipline'])assert.deepEqual(suggestValues(k,'Name: Hall'),{});
  assert.deepEqual(suggestValues('power','Supply: 120 kV\nDesign demand: 2 kVA\nCurrent limit: 25 mA'),{});
});

test('only complete contiguous survey tables are suggested without dropping a malformed line',()=>{
  const tabbed=corners.replaceAll(' ','\t');
  for(const prefix of ['','E, N [ft]\n','Easting Northing (feet)\r']){
    assert.deepEqual(suggestValues('boundary',prefix+tabbed),{points:tabbed});
  }
  assert.deepEqual(suggestValues('grades',triangle),{points:triangle});
  const [a,b,c]=triangle.split('\n');
  const adjacent=[triangle,a,c,'1000,4800,800,801'].join('\n');
  assert.deepEqual(suggestValues('grades',adjacent),{points:adjacent});
  assert.deepEqual(suggestValues('grades',adjacent.replace('800.5','801.5')),{});
  assert.deepEqual(suggestValues('grades',[triangle,b,c,a].join('\n')),{});
  assert.deepEqual(suggestValues('grades',[a,a,b].join('\n')),{});
  assert.deepEqual(suggestValues('boundary','Easting (ft), Northing (ft)\n'+corners),{points:corners});
  assert.deepEqual(suggestValues('grades','E, N, EG, FG (ft)\n'+triangle),{points:triangle});
  for(const text of ['Easting Northing (m)\n'+corners,'Other notes\n'+corners,'E N (ft)\nE N (ft)\n'+corners,
    corners+'\nE N (ft)\n'+corners,corners+'\n1000 5000',corners+'\n1O00 4000',corners+'\n1000.0001 4000',
    corners+'\n1 2 3',corners+'\n---','1 1\n3 3',corners+'\n100,400',triangle,
    Array.from({length:501},(_,i)=>i+' 0').join('\n')]){
    assert.deepEqual(suggestValues('boundary',text),{},text.slice(0,60));
  }
  assert.deepEqual(suggestValues('grades',triangle+'\n1000,4800,800,801'),{});
  assert.deepEqual(suggestValues('grades',triangle+'\n1000,4800,800,801\n1000,4700,800,801'),{});
  assert.deepEqual(suggestValues('grades',triangle.replace('802','8O2')),{});
  assert.deepEqual(suggestValues('grades',grade.replace('Existing Z, Finished Z','Finished Z, Existing Z')),{});
});
