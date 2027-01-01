import test from 'node:test';
import assert from 'node:assert/strict';
import {farmCoordination} from '../domain/farmCoordination.js';
import {seedModel,patchModel,modelReport} from '../domain/model.js';
import {farmHouses,farmStarter} from '../domain/farmHouses.js';
import {starter} from '../domain/project.js';

const find=(items,id)=>items.find(r=>r.id===id);
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' vs '+y);
const has=(report,code)=>report.issues.some(i=>i.code===code);
function fixture(){
  const m=seedModel(starter().p);
  // Label the open strip at the foot of the northbound flight.
  m.spaces.push({id:'Z17',name:'Stair hall',level:'L1',x:404,y:420,w:50,d:54});
  return m;
}

test('wall runs, chains and hosted openings preserve IDs, directions and saved dimensions',()=>{
  const m=fixture();
  m.levels.reverse();
  m.openings.reverse();
  const before=structuredClone(m),r=farmCoordination(m);
  assert.deepEqual(m,before);
  assert.deepEqual(JSON.parse(JSON.stringify(r)),r);
  assert.equal(r.approval,false);
  assert.match(r.limits,/2 in/);
  assert.deepEqual(r.levels.map(l=>l.id),['L1','L2']);
  assert.equal(r.walls.length,m.walls.length);
  assert.equal(r.openings.length,m.openings.length);
  for(const run of r.walls){
    close(run.chain.reduce((s,d)=>s+d.length,0),run.length);
    assert.deepEqual(run.chain.filter(d=>d.id).map(d=>d.id),
      r.openings.filter(o=>o.host===run.id).map(o=>o.id));
    assert.equal(run.chain.length,2*run.openings+1);
    assert.equal(run.thickness,find(m.assemblies,run.assembly).thickness);
  }
  const wall=find(r.walls,'W2');
  assert.deepEqual([wall.endX,wall.endY],[720,477]);
  assert.deepEqual(wall.chain.map(d=>d.id),[null,'O4',null,'O6',null,'O5',null]);
  assert.deepEqual(wall.chain.map(d=>d.length),[78,84,177,42,179.4,96,63.6]);
  const vertical=find(r.walls,'W3');
  assert.deepEqual([vertical.endX,vertical.endY],[3,474]);
  assert.deepEqual(find(r.walls,'W11').chain,[{id:null,length:116}]);
  assert.deepEqual(find(r.openings,'O21'),{...find(m.openings,'O21'),level:'L1',axis:'X',side:'Interior',
    end:117,head:80,rooms:['Z1','Z2']});
  assert.deepEqual(find(r.rooms,'Z2').windows,['O8']);
  assert.deepEqual(find(r.rooms,'Z13').doors,['O26','O27']);
  const change=patchModel(m,{collection:'openings',id:'O1',changes:{offset:72.125,w:44.375,sill:31.7,h:49.1}});
  const edited=farmCoordination(change);
  assert.equal(find(edited.openings,'O1').head,80.8);
  assert.equal(find(edited.openings,'O1').end,116.5);
  assert.equal(find(edited.walls,'W1').chain[2].length,197.5);
  assert.equal(find(r.openings,'O1').end,162);
});

test('level rollups separate plate uses from room zones and count overlapping edits once per use',()=>{
  const m=fixture();
  m.floors.push({...m.floors[0],id:'GAR',x:720,use:'Garage',w:240,d:360});
  const r=farmCoordination(m);
  assert.deepEqual(r.levels.map(l=>[l.enclosedSqFt,l.porchSqFt,l.garageSqFt]),[[2400,144,600],[2400,0,0]]);
  assert.deepEqual([r.totals.enclosedSqFt,r.totals.porchSqFt,r.totals.garageSqFt],[4800,144,600]);
  close(r.totals.roomSqFt,m.spaces.reduce((s,r)=>s+r.w*r.d/144,0));
  assert.equal(r.totals.wallIn,m.walls.reduce((s,w)=>s+w.length,0));
  for(const key of ['walls','rooms','openings'])assert.equal(r.totals[key],r[key].length);
  m.floors.push({...m.floors[0],id:'EDIT',x:-12,y:120,w:24,d:120});
  m.spaces.push({...m.spaces[0],id:'DUP'});
  const edited=farmCoordination(m);
  assert.equal(edited.totals.enclosedSqFt,4810);
  assert.equal(edited.totals.roomSqFt,r.totals.roomSqFt);
  assert.ok(has(edited,'BLD-01')&&has(edited,'BLD-02')&&has(edited,'opening-room'));
  m.spaces[0].x=0;
  assert.ok(has(farmCoordination(m),'room-wall'));
});

test('the footing schedule keeps a zero base, explicit unknowns and absence separate',()=>{
  const m=fixture(),r=farmCoordination(m);
  assert.equal(r.foundation.count,4);
  assert.equal(r.foundation.lengthIn,2376);
  assert.equal(r.foundation.incomplete,4);
  assert.deepEqual(r.foundation.footings[0].missing,['base','width','depth']);
  assert.deepEqual(r.issues.map(i=>i.code),['footings']);
  for(const f of m.footings)Object.assign(f,{base:0,width:16,depth:8});
  const complete=farmCoordination(m);
  assert.equal(complete.foundation.status,'Footing dimensions entered');
  assert.equal(complete.foundation.incomplete,0);
  assert.equal(complete.foundation.footings[0].base,0);
  assert.equal(complete.approval,false);
  assert.deepEqual(complete.issues,[]);
  m.footings[0].width=null;
  assert.deepEqual(farmCoordination(m).foundation.footings[0].missing,['width']);
  m.footings=[];
  assert.equal(farmCoordination(m).foundation.status,'No footings modeled');
});

test('routes cross open zones, interior passages and stair ends, never windows or elevated openings',()=>{
  const m=fixture();
  find(m.openings,'O19').type='Passage';
  assert.ok(farmCoordination(m).rooms.every(r=>r.access));
  find(m.openings,'O20').type='Window';
  const isolated=farmCoordination(m);
  assert.deepEqual(isolated.rooms.filter(r=>!r.access).map(r=>r.name),['Study']);
  assert.ok(has(isolated,'room-access'));
  find(m.openings,'O20').type='Door';
  find(m.spaces,'Z17').y+=2;
  assert.ok(farmCoordination(m).rooms.every(r=>r.access));
  find(m.spaces,'Z17').y+=.001;
  const gap=farmCoordination(m);
  assert.ok(has(gap,'stair-room'));
  assert.ok(gap.rooms.every(r=>r.access===(r.level==='L1')));
  m.stairs[0].dir='East';
  assert.ok(has(farmCoordination(m),'stair-room'));
  find(m.openings,'O12').type='Door';
  find(m.openings,'O12').sill=0;
  find(m.openings,'O6').sill=.25;
  const raised=farmCoordination(m);
  assert.ok(raised.rooms.every(r=>!r.access));
  assert.ok(has(raised,'BLD-05'));
});

test('missing room associations, stacked openings, collisions and invalid model data remain visible',()=>{
  const m=fixture();
  const door=find(m.openings,'O6');
  m.openings.push({...door,id:'TRANSOM',type:'Window',sill:80,h:8});
  const stacked=farmCoordination(m);
  assert.equal(has(stacked,'BLD-05'),false);
  assert.equal(find(stacked.walls,'W2').chain[4].length,-42);
  find(m.openings,'TRANSOM').sill=79;
  assert.ok(has(farmCoordination(m),'BLD-05'));
  m.spaces=m.spaces.filter(s=>s.id!=='Z2');
  const cut=farmCoordination(m);
  assert.deepEqual(cut.issues.filter(i=>i.code==='opening-room').map(i=>i.id),['O8','O21']);
  m.spaces=[];
  assert.ok(has(farmCoordination(m),'zones'));
  m.openings[0].host='ABSENT';
  assert.throws(()=>farmCoordination(m),/Wall/);
  m.openings[0].w=NaN;
  assert.throws(()=>farmCoordination(m),/fields/);
});

test('a partial room face or a deleted bedroom window needs review after editing',()=>{
  const m=fixture();
  const study=find(m.spaces,'Z4');
  study.d=55;
  const partial=farmCoordination(m);
  assert.ok(partial.issues.some(i=>i.id==='O20'&&i.code==='opening-room'));
  assert.equal(find(partial.rooms,'Z4').access,false);
  m.openings=m.openings.filter(o=>!['O12','O16'].includes(o.id));
  m.openings.push({...find(m.openings,'O24'),id:'GLAZING',type:'Window',offset:250,sill:32,h:36});
  const removed=farmCoordination(m);
  assert.deepEqual(find(removed.rooms,'Z9').windows,['GLAZING']);
  assert.ok(removed.issues.some(i=>i.id==='Z9'&&i.code==='bedroom-window'));
});

test('the eight saved house studies reconcile with Blood quantities and every room has a traced route',()=>{
  assert.equal(farmHouses.length,8);
  for(const home of farmHouses){
    const model=JSON.parse(JSON.stringify(farmStarter(home))).work.model;
    const r=farmCoordination(model),{quantities}=modelReport(model);
    assert.deepEqual(r.issues.map(i=>i.code),['footings'],home.name);
    assert.ok(r.rooms.length&&r.rooms.every(room=>room.access),home.name);
    assert.equal(r.openings.length,model.openings.length);
    for(const o of r.openings){
      assert.equal(o.rooms.length,o.side==='Interior'?2:1,home.name+' '+o.id);
    }
    for(const run of r.walls){
      close(run.chain.reduce((n,d)=>n+d.length,0),run.length);
      assert.ok(run.chain.every(d=>d.length>=0),home.name+' '+run.id);
    }
    const check=(label,actual)=>{
      const rows=quantities.filter(q=>q.label===label);
      // The engine rounds each assembly or footing quantity to 4 decimals.
      assert.ok(rows.length&&Math.abs(rows.reduce((n,q)=>n+q.value,0)-actual)<=rows.length*.00005+1e-7,
        home.name+' '+label);
    };
    check('Gross floor',r.totals.enclosedSqFt+r.totals.garageSqFt+r.totals.porchSqFt);
    check('Gross wall length',r.totals.wallIn/12);
    check('Opening area',r.openings.reduce((n,o)=>n+o.w*o.h/144,0));
    check('Footing centerline',r.foundation.lengthIn/12);
  }
});
