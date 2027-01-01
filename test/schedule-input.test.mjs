import assert from 'node:assert/strict';
import test from 'node:test';
import {currentModel,coord} from '../domain/contract.js';
import {engineeringReport} from '../domain/engineering.js';
import {farmHouses,farmStarter} from '../domain/farmHouses.js';
import {modelReport} from '../domain/model.js';
import {basis,starter,validate} from '../domain/project.js';
import {applySchedule,scheduleSnapshot} from '../domain/scheduleInput.js';

const house=()=>farmStarter(farmHouses[1]);
const apply=(d,k,id,raw,source='S101 p.1')=>validate(applySchedule(d,k,id,raw,source));
const report=d=>{
  const m=currentModel(d);
  return engineeringReport(coord(d).engineering,d.p,modelReport(m).footprint,m);
};
const state=(d,key)=>report(d).checks.find(c=>c.id==='ENG-'+key).state;
const beam={name:'Porch',member:'BEAM',b:'4',h:'12',span:'10',trib:'10',dead:'20',variable:'40',
  line:'0',point:'0',livePoint:'0',E:'1600000',Fb:'1000',Fv:'100',Fc:'400',seat:'2',
  totalRatio:'240',variableRatio:'360',post:'5000',baseArea:'3',extra:'1500',soil:'1500'};

test('model dimensions use actual inches, preserve adjacent objects and invalidate the old basis',async()=>{
  const d=house(),copy=structuredClone(d),dims={width:' 3.5 ',depth:'11.875'};
  const sized=apply(d,'members','HOP1',dims);
  const members=sized.work.model.members,header=members.find(m=>m.id==='HOP1');
  assert.deepEqual([header.width,header.depth],[3.5,11.875]);
  assert.equal(members[0].width,null);
  assert.notEqual(await basis(sized),await basis(d));
  assert.throws(()=>apply(sized,'members','HOP1',dims),/already/);
  const footed=apply(sized,'footings','FTW1',{width:'24',depth:'8',base:'-36'});
  const {row,member}=scheduleSnapshot(footed,'footings','FTW1');
  assert.deepEqual([row.width,row.depth,row.base,member],[24,8,-36,null]);
  assert.deepEqual(footed.work.model.members,members);
  assert.deepEqual(footed.records,d.records);
  assert.deepEqual(d,copy);
  assert.throws(()=>apply(d,'members','FTW1',dims),/existing object/);
  assert.throws(()=>apply(d,'members','BEAM',{...dims,width:'0'}),/Member width/);
  assert.throws(()=>apply(d,'footings','FTW1',dims),/base/);
  assert.throws(()=>apply(d,'footings','FTW1',{...dims,base:'801.9'}),/Base above floor/);
});

test('a template footing becomes an editable object without inventing a framing plan',()=>{
  const d=starter();
  assert.equal(scheduleSnapshot(d,'members','BEAM'),null);
  const edited=apply(d,'footings','B1',{width:'24',depth:'10',base:'0'});
  assert.equal(edited.work.model.footings[0].base,0);
  assert.equal(edited.work.model.members.length,0);
  assert.equal(d.work,undefined);
});

test('a linked section sizes the selected member and reaches the existing Blood worksheet',()=>{
  const d=house(),original=structuredClone(d);
  const sized=apply(d,'beams','',beam,'  S3.2 p.7  ');
  assert.deepEqual(d,original);
  const entry=scheduleSnapshot(sized,'beams','B1');
  assert.deepEqual([entry.row.source,entry.row.b,entry.member.width,entry.member.depth],['S3.2 p.7',4,4,12]);
  assert.equal(state(sized,'B1-SECTION'),'pass');
  assert.equal(report(sized).results.B1.calculation.total.reaction,3000);
  assert.equal(report(sized).approval,false);
  const changed=apply(sized,'beams','B1',{...beam,span:'14'});
  assert.equal(state(changed,'B1-LENGTH'),'fail');
  assert.equal(changed.work.engineering.beams.length,1);
  assert.equal(changed.work.model.members[0].length,156);
  const detached=structuredClone(sized);
  detached.work.model.members.shift();
  assert.equal(scheduleSnapshot(detached,'beams','B1').member,null);
  entry.member.depth=24;
  entry.row.source='';
  assert.equal(sized.work.model.members[0].depth,12);
  assert.equal(sized.work.engineering.beams[0].source,'S3.2 p.7');
  assert.throws(()=>apply(d,'beams','',{...beam,member:'W1'}),/framing ID/);
  assert.throws(()=>apply(d,'beams','',{...beam,b:''}),/both actual/);
  assert.throws(()=>apply(d,'beams','',{...beam,h:''}),/both actual/);
  const open=apply(d,'beams','',{...beam,b:'',h:''});
  assert.equal(open.work.model.members[0].width,null);
  assert.equal(state(open,'B1-SECTION'),'unknown');
});

test('conflicting member and case sections cannot overwrite each other from either direction',()=>{
  const sized=apply(house(),'beams','',beam);
  const old=structuredClone(sized);
  for(const [width,depth] of [['6','12'],['4','10']]){
    assert.throws(()=>apply(sized,'members','BEAM',{width,depth}),/conflicts with beam case B1/);
    assert.throws(()=>apply(sized,'beams','B1',{...beam,b:width,h:depth}),/conflicts with BEAM/);
  }
  assert.deepEqual(sized,old);
  const open=apply(house(),'beams','',{name:'One load case',member:'BEAM',span:'10'});
  const next=apply(open,'beams','',{...beam,from:'B1'});
  assert.equal(next.work.engineering.beams.at(-1).id,'B2');
  assert.equal(next.work.model.members[0].depth,12);
  assert.throws(()=>apply(next,'beams','B2',beam),/Confirm the saved value/);
  assert.throws(()=>apply(next,'beams','B1',{name:'One load case',span:'10'}),/Confirm the saved value/);
  assert.throws(()=>apply(next,'beams','B1',{...beam,from:'B2'}),/transfer load/);
  assert.throws(()=>apply(sized,'beams','',{...beam,from:'B9'}),/Unknown upstream/);
  assert.equal(apply(sized,'members','HOP1',{width:'4',depth:'6'}).work.model.members[0].depth,12);
});

test('heating, electrical, plumbing and gravity line source data produce distinct calculations',()=>{
  const h=apply(starter(),'thermal','',{name:'Hall',wall:'100',uw:'.06',glass:'30',ug:'.4',
    roof:'120',ur:'.025',inside:'70',outside:'-10',other:'200',capacity:'2400'},'M101 p.1');
  const e=apply(h,'power','',{name:'Branch',va:'1800',volts:'120',amps:'20',distance:'50',
    resistance:'2',drop:'3'},'E101 p.3');
  const w=apply(e,'water','',{name:'Sink',inlet:'50',rise:'20',loss:'3',required:'16',
    flow:'10',diameter:'1.5',velocity:'10'},'P201 p.2');
  const d=apply(w,'utilities','',{name:'Gravity line',ax:'0',ay:'10',bx:'100',by:'10',
    start:'104',end:'103',groundStart:'109',groundEnd:'108',diameter:'4',wall:'.25',slope:'1',cover:'2'},'C101 p.2');
  const {results,approval}=report(d);
  assert.equal(results.H1.calculation.btu,1880);
  assert.equal(results.E1.calculation.loadVolts,117);
  assert.ok(Math.abs(results.W1.calculation.residual-(50-20/2.31-3))<1e-8);
  assert.equal(results.U1.calculation.run,100);
  assert.equal(approval,false);
  assert.equal(d.work.model,null);
  assert.equal(scheduleSnapshot(d,'power','E1').row.source,'E101 p.3');
  assert.equal(scheduleSnapshot(d,'power','W1'),null);
});

test('unknowns, legacy links and explicit zeros survive one-row changes without duplicate or lost data',()=>{
  const piece={name:'Panel',volts:'120',drop:'0'};
  const d=apply(house(),'power','',piece);
  assert.equal(d.work.engineering.power[0].amps,null);
  assert.equal(d.work.engineering.power[0].drop,0);
  assert.equal(report(d).results.E1.state,'unknown');
  assert.throws(()=>apply(d,'power','',{...piece,drop:'0.0'}),/identical/);
  assert.throws(()=>apply(d,'power','E1',piece,'E102 p.9'),/identical/);
  assert.throws(()=>apply(d,'power','E1',{...piece,drop:'  '}),/Confirm the saved value/);
  assert.throws(()=>apply(d,'power','E1',{name:'Panel',volts:'110'}),/Confirm the saved value/);
  assert.throws(()=>apply(d,'power','E9',piece),/existing schedule row/);
  const two=apply(d,'power','',{...piece,name:'Upstairs'});
  const edited=apply(two,'power','E1',{...piece,amps:'15'},'E101 rev 2');
  assert.deepEqual(edited.work.engineering.power[1],two.work.engineering.power[1]);
  assert.equal(edited.work.engineering.power[0].amps,15);
  assert.equal(two.work.engineering.power[0].amps,null);
  const legacy=apply(d,'beams','',{name:'Beam',span:'8'});
  delete legacy.work.engineering.beams[0].member;
  assert.throws(()=>apply(legacy,'beams','',{name:'Beam',span:'8'}),/identical/);
  assert.equal(apply(legacy,'beams','B1',{name:'Beam',span:'9'}).work.engineering.beams[0].span,9);
});

test('reject wrong scope, unsupported fields, spoofed sources and ambiguous scan numbers',()=>{
  const d=starter(),row={name:'Panel',volts:'120'};
  assert.throws(()=>apply({kind:'development'},'power','',row),/Open a house/);
  assert.throws(()=>apply(d,'constructor','',row),/supported schedule/);
  for(const source of ['','   ','X'.repeat(161),'Rev\u202e9','abc\nxyz',null]){
    assert.throws(()=>applySchedule(d,'power','',row,source),/Identify the source/);
  }
  for(const bad of [null,[],{...row,source:'Other'},{...row,id:'E9'},{...row,result:'pass'},
    {...row,volts:120},{...row,volts:null},Object.create(row)]){
    assert.throws(()=>apply(d,'power','',bad),/only the text/);
  }
  assert.throws(()=>apply(d,'power','',{volts:'120'}),/label/);
  assert.throws(()=>apply(d,'power','',{name:'   ',volts:'120'}),/label/);
  assert.throws(()=>apply(d,'power','',{name:'Panel',volts:'  '}),/at least one/);
  assert.throws(()=>apply(d,'power','',{...row,volts:'-1'}),/Supply/);
  for(const volts of ['1O0','240 V','12,0','1e3','Infinity','0x78','1/2']){
    assert.throws(()=>apply(d,'power','',{...row,volts}),/decimal/);
  }
  assert.deepEqual(d,starter());
});
