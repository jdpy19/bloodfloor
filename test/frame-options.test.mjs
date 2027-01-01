import test from 'node:test';
import assert from 'node:assert/strict';
import {farmStarter,farmHouses,farmHouse} from '../domain/farmHouses.js';
import {frameOptions} from '../domain/frameOptions.js';
import {indexModel,stairBox} from '../domain/model.js';
import {addEngineeringRow} from '../domain/engineering.js';

const home=id=>farmStarter(farmHouse(id));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);

test('all original structures use independent, reversible trials with unblocked entry and separate reaction paths',()=>{
  const designs=[];
  for(const h of farmHouses){
    const d=farmStarter(h),before=structuredClone(d);
    const {approval,sections,porch:p,header:l,floorBay:j}=frameOptions(d);
    assert.equal(approval,false);
    assert.equal(sections.length,3);
    for(const s of sections){
      assert.ok(s.rows.length&&s.notes.length);
      for(const row of s.rows)assert.ok(row.length===s.columns.length&&row.every(c=>typeof c==='string'&&c.length));
    }
    const m=d.work.model,i=indexModel(m);
    const {HOOD,BEAM}=i.byId;
    const door=m.openings.find(o=>o.type==='Door'&&i.byId[o.host].side==='South');
    const west=i.byId[door.host].x+door.offset,east=west+door.w;
    assert.ok(p.stations.every(x=>x+p.post/2<west||x-p.post/2>east));
    near(p.stations[0],BEAM.x);
    near(p.stations.at(-1),BEAM.x+BEAM.length);
    assert.ok(p.supports.every(s=>s.y===BEAM.y));
    near(p.supports.reduce((v,s)=>v+s.force,0),p.run*(p.trib*50+25));
    near(p.trib,HOOD.d**2/(24*(BEAM.y-HOOD.y)));
    assert.ok(p.pressure<=1500);
    assert.ok(BEAM.z+p.trial.row.h+9<=p.low+p.lift);
    assert.ok(BEAM.z+p.trial.row.h+9>p.low+p.lift-1);

    assert.equal(l.member.length,Math.max(...m.members.filter(f=>f.level==='GROUND'&&f.type==='Header').map(f=>f.length)));
    assert.equal(l.stock,l.member.length+9);
    const hole=i.byId[l.member.id.slice(1)];
    assert.ok(hole.offset>=4.5&&hole.offset+hole.w+4.5<=l.wall.length);
    assert.ok(i.hosted(l.wall.id).every(o=>o===hole||o.offset+o.w<=hole.offset-4.5||o.offset>=hole.offset+hole.w+4.5));
    assert.ok(l.trial.row.b<=i.thickness(l.wall)&&l.member.z+l.trial.row.h<=i.byId.GROUND.height);
    near(l.trial.c.total.line,55*l.trib+55*l.floor+(l.floor?240:40));
    designs.push([p.span,p.trib,l.member.id,l.trib,j.span].join('/'));
    for(const {trial:t} of [p,l,j]){
      assert.ok(t.ratio<=1&&!t.exceeded);
      assert.equal(t.row.source,'');
      assert.equal(t.row.member,'');
      assert.ok(t.alternatives.filter(a=>a.row.h<t.row.h).every(a=>a.ratio>1));
      near(t.c.total.reaction,(t.c.total.line*t.row.span+t.c.total.point)/2);
      near(t.c.total.moment,12*t.row.span*(t.c.total.line*t.row.span/8+t.c.total.point/4));
      near(t.c.bearing,t.c.total.reaction/(t.row.b*t.row.seat));
      near(t.c.stress,t.c.total.moment/(t.row.b*t.row.h*t.row.h/6));
    }
    assert.deepEqual(d,before);
  }
  assert.equal(new Set(designs).size,8);
});

test('joist strips lie inside the named upper plate and avoid stairs and openings at both seats',()=>{
  for(const h of farmHouses){
    const d=farmStarter(h),m=d.work.model,i=indexModel(m);
    const {floorBay:j}=frameOptions(d);
    const x=j.axis==='X',u=x?'y':'x',v=x?'x':'y',w=x?'d':'w',t=x?'w':'d';
    const a=i.byId[j.a],b=i.byId[j.b],f=i.byId[j.plate];
    assert.equal(f.level,'UPPER');
    assert.ok(j.remaining>0);
    assert.ok(a[u]>=f[u]&&b[u]<=f[u]+f[w]);
    assert.ok(f[v]<=j.station-8&&f[v]+f[t]>=j.station+8);
    for(const wall of [a,b]){
      assert.equal(wall.axis,j.axis);
      assert.ok(wall[v]<=j.station-8&&wall[v]+wall.length>=j.station+8);
      assert.ok(i.hosted(wall.id).every(o=>wall[v]+o.offset>=j.station+8||wall[v]+o.offset+o.w<=j.station-8));
    }
    for(const r of m.stairs.map(stairBox)){
      assert.ok(r[u]+r[w]<=a[u]||r[u]>=b[u]||r[v]+r[t]<=j.station-8||r[v]>=j.station+8);
    }
    near(j.trial.c.total.line,55*16/12);
  }
});

test('the 55 ft porch uses seven separate bays and double reactions at intermediate supports',()=>{
  const d=home('F');
  const {porch:p}=frameOptions(d);
  assert.equal(p.bays,7);
  near(p.span,55/7);
  near(p.force,2*p.supports[0].force);
  near(p.pressure,p.force/2.25+500);
  assert.equal(p.side,18);
  assert.equal(p.trial.c.total.point,0);
  const high=frameOptions(d,{roofPsf:60}).porch;
  assert.equal(high.side,24);
  near(high.pressure,high.force/4+500);
});

test('the 13 ft front gable concentrates the front roof reaction and retains a failed high-load header',()=>{
  const d=home('H1');
  const low=frameOptions(d,{roofPsf:20}),normal=frameOptions(d),high=frameOptions(d,{roofPsf:60});
  assert.equal(low.porch.bays,1);
  near(low.porch.force,low.porch.supports[0].force);
  near(low.porch.trial.c.total.point,40*13*36/11);
  near(low.porch.trial.c.total.line,25);
  assert.equal(low.porch.trial.row.h,9);
  assert.equal(normal.porch.trial.row.h,10.5);
  assert.equal(high.porch.trial.row.h,12);
  assert.ok(high.header.trial.exceeded);
  assert.match(high.sections[2].rows[0][2],/Over limit.*shear/);
  assert.equal(high.approval,false);
  assert.deepEqual(low.floorBay,high.floorBay);
});

test('invalid loads, unsupported geometry and edited supports withhold results',()=>{
  const d=home('H2');
  function held(r){
    assert.equal(r.approval,false);
    assert.equal(r.sections[0].rows.length,0);
    assert.equal(r.porch,undefined);
  }
  for(const roofPsf of ['30',null,19.99,60.01,NaN,Infinity])held(frameOptions(d,{roofPsf}));
  held(frameOptions(null));
  held(frameOptions({concept:d.concept}));
  held(frameOptions({...d,p:null}));
  const broken=structuredClone(d);
  broken.work.model.members[0]=null;
  held(frameOptions(broken));
  const saved=JSON.parse(JSON.stringify(d));
  saved.work.model.members[0]=Object.fromEntries(Object.entries(saved.work.model.members[0]).reverse());
  assert.deepEqual(frameOptions(saved),frameOptions(d));
  saved.work.model.members[0].width=3.5;
  held(frameOptions(saved));
  d.work.model.footings.pop();
  held(frameOptions(d));
});

test('stored load cases remain independent and prompt reconciliation',()=>{
  const d=home('H4'),prior=frameOptions(d);
  d.work.engineering=addEngineeringRow(d.work.engineering,'beams');
  const before=structuredClone(d),trial=frameOptions(d);
  assert.match(trial.sections[0].summary,/Reconcile/);
  assert.deepEqual(trial.porch,prior.porch);
  assert.deepEqual(d,before);
});
