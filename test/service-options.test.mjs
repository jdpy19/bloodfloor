import test from 'node:test';
import assert from 'node:assert/strict';
import {farmHouses,farmStarter} from '../domain/farmHouses.js';
import {serviceOptions} from '../domain/serviceOptions.js';
import {addEngineeringRow,engineeringReport} from '../domain/engineering.js';
import {starter} from '../domain/project.js';

const home=id=>farmStarter(farmHouses.find(h=>h.id===id));
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' differs from '+y);
const brick=()=>home('brick-manor');

test('all eight homes use their own shell and service rooms, with unsupported waste stacks visible',()=>{
  const over=[],offset=[],v=[];
  for(const h of farmHouses){
    const d=farmStarter(h),initial=structuredClone(d);
    const {sections,approval,study,btu,far,amps,managedAmps}=serviceOptions(d);
    assert.equal(approval,false);
    assert.equal(sections.length,3);
    assert.ok(sections.every(s=>s.rows.every(r=>r.length===s.columns.length&&r.every(cell=>typeof cell==='string'))));
    assert.doesNotMatch(JSON.stringify(sections),/undefined|NaN|Infinity/);
    assert.ok(d.work.model.spaces.some(s=>s.name===far.name&&s.id===far.room));
    if(sections[1].summary.includes('Over'))over.push(h.name);
    if(sections[2].summary.includes('separate riser'))offset.push(h.name);
    if(h.id==='meadow-house')assert.match(sections[2].summary,/No upper wet rooms/);
    if(h.id==='cedar-house')assert.match(sections[2].summary,/Laundry RM8 and Bath RM22/);
    assert.ok(managedAmps<amps);
    const output=engineeringReport(study,d.p);
    for(const id of ['H1','H2','E1','E2','W1','W2']){
      assert.notEqual(output.results[id].state,'pass');
    }
    assert.deepEqual(d,initial);
    v.push(btu);
  }
  assert.equal(new Set(v).size,8);
  assert.deepEqual(over,['Brick Manor','Cedar House','Garden House','Modern Farmhouse']);
  assert.deepEqual(offset,['Orchard Cottage','Woodland House']);
});

test('Brick Manor excludes the porch, splits ceilings once, and carries winter load into electric demand',()=>{
  const d=brick(),trial=serviceOptions(d);
  const {zones,study,btu,va,amps,managedAmps}=trial;
  assert.deepEqual(zones.map(z=>z.area),[2863,2183]);
  assert.deepEqual(study.thermal.map(r=>r.roof),[680,2183]);
  assert.deepEqual(study.thermal.map(r=>r.glass),[397.75,167.25]);
  const envelope=(2168+11/12+1331+5/12)*.06+565*.30+2863*(.025+.03);
  const infiltration=(2863*118+2183*96)/12*.2/60;
  near(btu,(envelope+1.08*(infiltration+.30*150))*70);
  near(zones[0].cfm+zones[1].cfm,btu/32.4);
  assert.deepEqual(zones.map(z=>z.duct),[214,120]);
  near(va,2*5046+4500+21500+7500+btu/3.412/2/.95);
  near(amps,va/240);
  near(managedAmps,(va-9500)/240);
  assert.match(trial.sections[1].summary,/175.8 A/);
  const cold=serviceOptions(d,{outside:-10}),mild=serviceOptions(d,{outside:10});
  near(cold.btu,btu*8/7);
  near(mild.btu,btu*6/7);
  assert.ok(cold.amps>amps&&mild.amps<amps);
  assert.deepEqual(mild.mains,cold.mains);
});

test('the Garden House path exposes the small bore velocity and pressure deficits separately',()=>{
  const {study,mains,far,sections}=serviceOptions(home('garden-house'));
  assert.equal(far.room,'RM22');
  const first=mains[0],second=mains[1];
  const velocity=14*231/1728/60/(Math.PI*(1/24)**2);
  near(first.velocity,velocity);
  near(second.velocity,velocity/1.25**2);
  const loss=.025*(far.length+25)*12*velocity**2/(2*32.174*2.31);
  near(first.residual,45-(128/12+6)/2.31-12-loss);
  near(study.water[1].loss,12+loss/1.25**5);
  assert.ok(first.velocity>5&&first.residual<20);
  assert.ok(second.velocity<5&&second.residual>20);
  assert.deepEqual(sections[2].rows.map(r=>r[3]),['Outside target','Within target']);
});

test('edits recompute nominal opening loss or withhold unsupported scenarios without touching live records',()=>{
  const d=brick(),initial=serviceOptions(d);
  for(const kind of ['thermal','power','water'])d.work.engineering=addEngineeringRow(d.work.engineering,kind);
  const copy=structuredClone(d),active=serviceOptions(d);
  assert.ok(active.sections.every(s=>s.summary.includes('Reconcile')));
  assert.deepEqual(initial.study,active.study);
  assert.deepEqual(d,copy);
  const m=d.work.model;
  m.openings[0].h+=2;
  near(serviceOptions(d).btu,initial.btu+60*2/144*(.30-.06)*70);
  const held={sections:[],approval:false};
  m.openings[0].h+=80;
  assert.deepEqual(serviceOptions(d),held);
  m.openings[0].h-=82;
  m.spaces[0].name='Equipment';
  assert.deepEqual(serviceOptions(d),held);
  for(const outside of [null,'0',11,NaN])assert.deepEqual(serviceOptions(copy,{outside}),held);
  assert.deepEqual(serviceOptions(starter()),held);
  assert.deepEqual(serviceOptions({...copy,work:null}),held);
});
