import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareInput,inputStatus,inputStatuses,serviceSources,linkedSurvey,attachOriginal} from '../domain/inputReview.js';
import {validateInputs,restoreWithInputs} from '../domain/inputLog.js';
import {canonical} from '../domain/contract.js';
import {scheduleSnapshot} from '../domain/scheduleInput.js';
import {projectDay,starter,basis,digest} from '../domain/project.js';
import {developmentProject,validateStoredProject} from '../domain/developmentProject.js';
import {farmStarter,farmHouses} from '../domain/farmHouses.js';

const lot={kind:'lot',name:'East',id:'L2',project:null,notes:'',padZ:null,points:[[0,0],[150,0],[150,220],[0,220]]};
const plan=()=>developmentProject({name:'Local grid',features:[structuredClone(lot)]});
const control={grid:'Local grid · ft',datum:'Construction datum / BM 09',east:'1000',north:'5000',
  points:'1010 4990\n1210 4990\n1210 4790\n1010 4790'};
const data=(kind,target,values)=>({kind,target,values,document:'Survey set',edition:'R2',sheet:'C-01',page:3,
  reviewer:'Review team',checked:projectDay(),method:'manual',digest:null,file:null});
const boundary=()=>data('boundary','L2',control);

test('rebase project grid coordinates once for a linked house, keep both originals and flag drift',async()=>{
  const d=plan();
  assert.equal(await linkedSurvey(d,lot),null);
  const {draft,metrics}=await prepareInput(d,boundary());
  assert.equal(metrics[0].value,40000);
  const link=await linkedSurvey(draft,draft.development.features[0]);
  assert.deepEqual([link.values.east,link.values.north],['1010.000','4990.000']);
  const home=starter(),child=(await prepareInput(home,data('boundary','',link.values))).draft;
  assert.deepEqual(child.p.points,[[0,0],[200,0],[200,200],[0,200]]);
  assert.notEqual(await basis(child),await basis(home));
  assert.equal(await inputStatus(child,child.inputs[0]),'Matches draft');
  for(const key of ['east','north','grid','datum']){
    await assert.rejects(prepareInput(draft,data('boundary','L2',{...control,[key]:'22'})),/same projected grid/);
  }
  const again=(await prepareInput(draft,{...boundary(),edition:'R3'})).draft;
  assert.equal(await inputStatus(again,again.inputs[0]),'Replaced');
  const restored=restoreWithInputs(again,d);
  assert.equal(await linkedSurvey(restored,lot),null);
  assert.equal(await inputStatus(restored,restored.inputs[1]),'Recheck');
  assert.equal(restoreWithInputs(d,home),home);
  assert.deepEqual(d,plan());
});

test('a source is distinct from approval, geometry context and file identity',async()=>{
  const record=data('power','',{name:'Workshop',volts:'240',va:'4800',amps:'25',distance:'100',resistance:'0.2',drop:'3'});
  const file={id:crypto.randomUUID(),name:'power.pdf',digest:'f'.repeat(64),size:513,type:'application/pdf'};
  const proposal=await prepareInput(starter(),{...record,method:'text',digest:file.digest});
  assert.equal(proposal.metrics[0].value,20);
  assert.ok(proposal.checks.length);
  const first=proposal.draft;
  assert.throws(()=>attachOriginal(first,{...file,digest:'a'.repeat(64)}),/differs/);
  const d=attachOriginal(first,file);
  const item=d.inputs[0];
  assert.equal(item.target,'E1');
  assert.equal(await inputStatus(d,item),'Matches draft');
  assert.equal(await basis(d),await basis(first));
  const change={...record,edition:'R3',target:item.target,values:{...record.values,va:'7200'}};
  const next=await prepareInput(d,change);
  assert.ok(next.checks.some(c=>c.state==='fail'));
  assert.equal(await inputStatus(next.draft,item),'Replaced');
  d.work.field.plans=[{file:{...file,id:'first'},replaces:null},{file:{...file,digest:'1'.repeat(64)},replaces:'first'}];
  assert.equal(await inputStatus(d,item),'Source replaced');
  d.work.field.plans=[];
  d.work.engineering.power=[];
  assert.equal(await inputStatus(d,item),'Recheck');
  assert.equal(first.inputs[0].file,null);
  for(const mutate of [
    r=>r.inputs=null,r=>r.inputs=[],r=>r.inputs[0].values={watts:'0'},r=>r.inputs[0].values=null,
    r=>r.inputs[0].reviewer=' ',r=>r.inputs[0].checked='2099-01-01',r=>r.inputs[0].checked='not-a-date',
    r=>r.inputs[0].method='approved',r=>r.inputs[0].digest=null,r=>r.inputs[0].digest='0'.repeat(64),
    r=>r.inputs[0].edition='',r=>r.inputs[0].sheet='a\nb',r=>r.inputs[0].page=0,
    r=>r.inputs[0].page=5001,r=>r.inputs[0].stamp='f',r=>r.inputs[0].approval=true,
    r=>r.inputs[0].kind='__proto__',r=>r.inputs[0].target='',r=>r.inputs[0].document='',r=>r.inputs[0]=null
  ]){
    const x=structuredClone(d);
    mutate(x);
    assert.throws(()=>validateStoredProject(x));
  }
  assert.throws(()=>validateStoredProject({...plan(),inputs:d.inputs}));
  assert.throws(()=>validateInputs({inputs:Array.from({length:33},()=>({...item,file:{...file,id:crypto.randomUUID()}}))}),/32 source/);
});

test('linked sections stay reviewable when a field changes and grade batches keep stable IDs',async()=>{
  const home=farmStarter(farmHouses[0]);
  const id=home.work.model.members[0].id;
  const member=await prepareInput(home,data('members',id,{width:'3.5',depth:'11.875'}));
  assert.deepEqual(member.metrics,[]);
  assert.equal(await inputStatus(member.draft,member.draft.inputs[0]),'Matches draft');
  member.draft.work.model.members[0].depth=14;
  assert.equal(await inputStatus(member.draft,member.draft.inputs[0]),'Recheck');
  const base=(await prepareInput(starter(),data('boundary','',{...control,east:'1010',north:'4990'}))).draft;
  const g=await prepareInput(base,data('grades','',{points:'1010 4990 0 1\n1028 4990 0 1\n1010 4978 0 1'}));
  assert.equal(g.metrics[2].value,4);
  assert.equal(g.draft.inputs[1].target,'G1');
  const updated=await prepareInput(g.draft,data('grades','G1',{points:'1010 4990 2 1\n1028 4990 2 1\n1010 4978 2 1'}));
  assert.equal(updated.metrics[1].value,4);
  assert.equal(await inputStatus(updated.draft,updated.draft.inputs[1]),'Replaced');
});

test('service records recheck after site or building changes even when the calculations are unchanged',async()=>{
  const fixtures=[
    data('thermal','',{name:'North wing',inside:'68'}),
    data('power','',{name:'Feeder',volts:'240'}),
    data('water','',{name:'Cold branch',rise:'20'}),
    data('utilities','',{name:'Drain',start:'785'})
  ];
  let house=farmStarter(farmHouses[1]);
  for(const entry of fixtures)house=(await prepareInput(house,entry)).draft;
  const matched=fixtures.map(()=>'Matches draft');
  assert.deepEqual(await inputStatuses(house),matched);
  const copy=structuredClone(house);
  copy.notes='Independent annotation';
  assert.deepEqual(await inputStatuses(copy),matched);
  copy.work.engineering.thermal[0].inside=71;
  assert.deepEqual(await inputStatuses(copy),['Recheck',...matched.slice(1)]);
  for(const change of [d=>d.p.y++,d=>d.work.engineering.boundary.datum='Revised datum',
    d=>d.work.engineering.grades.push({id:'G2'}),d=>d.work.engineering.easements.push({id:'X1'})]){
    const moved=structuredClone(house);
    change(moved);
    assert.deepEqual(await inputStatuses(moved),['Matches draft','Recheck','Recheck','Recheck']);
  }
  const old=structuredClone(house);
  house.work.model.openings[0].w++;
  assert.deepEqual(await inputStatuses(house),fixtures.map(()=>'Recheck'));
  const repeated={...fixtures[1],target:'E1'};
  const checked=(await prepareInput(house,repeated)).draft;
  assert.equal(checked.work.engineering.power.length,1);
  assert.equal(await inputStatus(checked,checked.inputs[1]),'Replaced');
  assert.equal(await inputStatus(checked,checked.inputs.at(-1)),'Matches draft');
  await assert.rejects(prepareInput(checked,repeated),/already recorded/);
  // The same reviewer can correct an intervening manual edit on the same date.
  const changed=structuredClone(checked);
  changed.work.engineering.power[0].volts=120;
  const restored=(await prepareInput(changed,repeated)).draft;
  assert.equal(restored.work.engineering.power[0].volts,240);
  assert.equal(await inputStatus(restored,restored.inputs.at(-1)),'Matches draft');
  const corrected=(await prepareInput(checked,{...repeated,edition:'R3'})).draft;
  const rows=await serviceSources(corrected,corrected.work.engineering);
  assert.deepEqual(rows[1],{kind:'power',id:'E1',sheet:'C-01',edition:'R3',page:3,status:'Matches draft'});
  assert.equal(rows[0].status,'Recheck');
  assert.equal(rows[3].status,'Recheck');
  assert.equal(corrected.work.engineering.power.length,1);
  assert.equal(corrected.inputs[1].edition,'R2');
  // Recreate a record written before service context was part of the fingerprint.
  const {stamp,file,...entry}=old.inputs[1];
  old.inputs[1].stamp=await digest(new TextEncoder().encode(JSON.stringify(canonical([entry,scheduleSnapshot(old,'power','E1')]))));
  assert.equal(await inputStatus(old,old.inputs[1]),'Recheck');
  assert.equal(validateStoredProject(old),old);
  const renewed=(await prepareInput(old,repeated)).draft;
  assert.equal(await inputStatus(renewed,renewed.inputs.at(-1)),'Matches draft');
});

test('template width invalidates service reviews and an existing model section can receive its first source',async()=>{
  const house=(await prepareInput(starter(),data('thermal','',{name:'Zone',inside:'68'}))).draft;
  house.p.width+=12;
  assert.equal(await inputStatus(house,house.inputs[0]),'Recheck');
  const measured=data('members','HOP1',{width:'4',depth:'12'});
  const first=(await prepareInput(farmStarter(farmHouses[1]),measured)).draft;
  const second=(await prepareInput(first,{...measured,edition:'R3'})).draft;
  assert.deepEqual(second.work.model,first.work.model);
  assert.deepEqual(await inputStatuses(second),['Replaced','Matches draft']);
});
