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

test('removing the nursery glazing and its header still requires a sleeping-room review',()=>{
  const m=farmStarter(farmHouses.find(h=>h.id==='modern-farmhouse')).work.model;
  const nursery=farmCoordination(m).rooms.find(r=>r.name==='Nursery');
  assert.ok(nursery.windows.length);
  m.openings=m.openings.filter(o=>!nursery.windows.includes(o.id));
  const headers=nursery.windows.map(id=>'H'+id);
  m.members=m.members.filter(row=>!headers.includes(row.id));
  const review=farmCoordination(m);
  assert.ok(review.issues.some(i=>i.id===nursery.id&&i.code==='bedroom-window'));
  assert.ok(!has(review,'header-orphan'));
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

function manor(){
  return farmStarter(farmHouses.find(h=>h.id==='brick-manor')).work.model;
}
const issue=(r,code,id)=>r.issues.find(i=>i.code===code&&i.id===id);

test('gallery references expose absent and displaced headers, even after a valid opening edit',()=>{
  const m=manor();
  const r=farmCoordination(m);
  assert.equal(r.galleryLinks,true);
  assert.deepEqual(r.framing,{count:m.members.length,incomplete:m.members.length});
  const opening=r.openings.find(o=>o.side==='North');
  const h=find(m.members,'H'+opening.id);
  const moved=patchModel(m,{collection:'openings',id:opening.id,changes:{offset:opening.offset+1}});
  assert.ok(issue(farmCoordination(moved),'header-alignment',h.id).message.includes(opening.id));
  const reset=patchModel(moved,{collection:'members',id:h.id,changes:{x:h.x+1}});
  assert.ok(!has(farmCoordination(reset),'header-alignment'));
  for(const changes of [{count:2,spacing:24},{z:h.z-1},{type:'Beam'},{level:'UPPER'},{axis:'Y'},{length:h.length+1},{y:h.y+.01}]){
    const edit=patchModel(m,{collection:'members',id:h.id,changes});
    assert.ok(issue(farmCoordination(edit),'header-alignment',h.id));
  }
  h.x+=1e-9;
  Object.assign(h,{depth:6,width:4});
  const sized=farmCoordination(m);
  assert.equal(sized.framing.incomplete,m.members.length-1);
  assert.ok(!has(sized,'header-alignment'));
  assert.equal(sized.approval,false);
  const removed=structuredClone(m);
  removed.members=removed.members.filter(row=>row.id!==h.id);
  assert.ok(issue(farmCoordination(removed),'header-missing',opening.id));
  m.openings=m.openings.filter(row=>row.id!==opening.id);
  assert.ok(issue(farmCoordination(m),'header-orphan',h.id));
});

test('a footing reference must follow its ground exterior wall after edits',()=>{
  const m=manor(),f=m.footings[0],wall=find(m.walls,f.id.slice(2));
  for(const changes of [{level:'UPPER'},{axis:f.axis==='X'?'Y':'X'},{length:f.length-.125},{x:f.x+2},{y:f.y-2}]){
    const edit=patchModel(m,{collection:'footings',id:f.id,changes});
    assert.ok(issue(farmCoordination(edit),'footing-alignment',f.id));
  }
  const removed=structuredClone(m);
  removed.footings.shift();
  assert.ok(issue(farmCoordination(removed),'footing-missing',wall.id));
  m.openings=m.openings.filter(o=>o.host!==wall.id);
  m.walls=m.walls.filter(w=>w.id!==wall.id);
  assert.ok(issue(farmCoordination(m),'footing-orphan',f.id));
});

test('a porch extension requires separate changes to its edge beam and canopy',()=>{
  const m=manor();
  const porch=find(m.floors,'PORCH'),beam=find(m.members,'BEAM'),hood=find(m.roofs,'HOOD');
  assert.equal(porch.w,156);
  porch.d+=12;
  const extended=farmCoordination(m);
  assert.equal(extended.totals.uncoveredSqFt,13);
  assert.equal(extended.totals.unassignedSqFt,0);
  assert.ok(issue(extended,'porch-beam',porch.id));
  assert.ok(issue(extended,'porch-canopy',porch.id));
  assert.match(issue(extended,'roof-gap',porch.level).message,/13 ft²/);
  beam.y+=12;
  hood.d+=12;
  const aligned=farmCoordination(m);
  assert.equal(aligned.totals.uncoveredSqFt,0);
  assert.deepEqual(aligned.issues.map(i=>i.code),['footings']);
  assert.equal(aligned.approval,false);
  for(const changes of [{type:'Joist'},{count:2,spacing:8}]){
    const edit=patchModel(m,{collection:'members',id:beam.id,changes});
    assert.ok(issue(farmCoordination(edit),'porch-beam',porch.id));
  }
  hood.level='UPPER';
  assert.ok(issue(farmCoordination(m),'porch-canopy',porch.id));
  m.members=m.members.filter(row=>row.id!==beam.id);
  m.roofs=m.roofs.filter(row=>row.id!==hood.id);
  const bare=farmCoordination(m);
  assert.ok(has(bare,'porch-beam')&&has(bare,'porch-canopy'));
  m.floors=m.floors.filter(row=>row.id!==porch.id);
  assert.ok(!has(farmCoordination(m),'porch-missing'));
  m.roofs.push(hood);
  assert.ok(has(farmCoordination(m),'porch-missing'));
  m.members.push(beam);
  assert.ok(has(farmCoordination(m),'porch-missing'));
});

test('coverage compares unions, so equal area elsewhere cannot conceal a gap',()=>{
  const m=manor(),original=farmCoordination(m);
  assert.deepEqual(original.levels.map(l=>[l.unassignedSqFt,l.uncoveredSqFt]),[[0,0],[0,0]]);
  const porch=find(m.floors,'PORCH'),hood=find(m.roofs,'HOOD');
  hood.x+=12;
  const shifted=farmCoordination(m);
  assert.equal(shifted.totals.uncoveredSqFt,porch.d/12);
  assert.ok(issue(shifted,'roof-projection','GROUND'));
  assert.ok(issue(shifted,'roof-gap','GROUND'));
  hood.x-=12;
  const r=m.spaces[0];
  r.w-=1;
  m.spaces.push({...r,id:'COPY'});
  const gap=farmCoordination(m);
  close(gap.totals.unassignedSqFt,r.d/144);
  assert.ok(issue(gap,'zone-gap',r.level));
  assert.ok(has(gap,'BLD-02'));
  r.w+=.999;
  assert.match(issue(farmCoordination(m),'zone-gap',r.level).message,/less than 0.01/);
  const legacy=farmCoordination(fixture());
  assert.equal(legacy.galleryLinks,false);
  assert.match(legacy.limits,/excludes the open porch/);
});

test('overlapping model runs and roof plates remain visible even when the footprint is fully covered',()=>{
  const m=manor();
  const wall=m.walls.find(w=>w.side==='Interior'&&w.level==='GROUND');
  m.walls.push({...wall,id:'DUPW'});
  const roof=m.roofs.find(r=>r.level==='UPPER');
  m.roofs.push({...roof,id:'DUPR'});
  const r=farmCoordination(m);
  assert.equal(r.totals.unassignedSqFt,0);
  assert.equal(r.totals.uncoveredSqFt,0);
  assert.match(issue(r,'wall-overlap',wall.id).message,/DUPW/);
  assert.match(issue(r,'roof-overlap',roof.id).message,/DUPR/);
  m.roofs.at(-1).level='GROUND';
  assert.ok(issue(farmCoordination(m),'roof-overlap','DUPR'));
  const legacy=fixture();
  legacy.floors.find(f=>f.use==='Porch').id='PORCH';
  assert.equal(farmCoordination(legacy).galleryLinks,false);
});

test('an aligned header still needs space inside the wall, below the ceiling and under each roof profile',()=>{
  const m=manor(),wall=find(m.members,'HOP49'),eave=find(m.members,'HOP51'),dormer=find(m.members,'HOP57');
  Object.assign(wall,{width:8,depth:12});
  Object.assign(eave,{width:8,depth:12});
  Object.assign(dormer,{depth:6});
  assert.deepEqual(farmCoordination(m).issues.map(i=>i.code),['footings']);
  // Each adverse change is independent. The window itself still fits.
  wall.width+=.125;
  wall.depth+=.125;
  eave.depth+=.125;
  const review=farmCoordination(m);
  assert.match(issue(review,'header-width',wall.id).message,/8\.125 in/);
  assert.match(issue(review,'header-height',wall.id).message,/96\.125 in/);
  assert.match(issue(review,'header-roof',wall.id).message,/R4/);
  assert.match(issue(review,'header-roof',eave.id).message,/R3 at 84 in/);
  assert.ok(!issue(review,'header-height',eave.id));
  assert.ok(!issue(review,'header-roof',dormer.id));
  assert.ok(!has(review,'header-alignment'));
  // No stated width means only the axis can be checked.
  eave.width=null;
  assert.ok(!issue(farmCoordination(m),'header-roof',eave.id));
  eave.depth=16;
  assert.ok(issue(farmCoordination(m),'header-roof',eave.id));
  // A roof that merely abuts the end of a header has no shared footprint.
  const roof=find(m.roofs,'R4');
  roof.y=wall.y+wall.length;
  assert.ok(!issue(farmCoordination(m),'header-roof',wall.id));
});

test('porch runs are distinct from spans and full section edges can foul a sloping canopy',()=>{
  for(const home of farmHouses){
    const m=farmStarter(home).work.model;
    const report=farmCoordination(m),support=report.porchSupport;
    assert.equal(support.runIn,find(m.floors,'PORCH').w);
    assert.equal(support.axisClearIn,find(m.roofs,'HOOD').shape==='Gable X'?7.5:6);
    assert.match(support.message,/Clear spans and supports are unverified/);
    assert.equal(report.approval,false);
  }
  const m=farmStarter(farmHouses.find(h=>h.id==='modern-farmhouse')).work.model;
  const b=find(m.members,'BEAM');
  assert.equal(farmCoordination(m).porchSupport.runIn,660);
  // The axis is 6 inches in from the edge. A 4 inch section leaves
  // only 4 inches of run to the eave at a pitch of 3 in 12.
  Object.assign(b,{width:4,depth:7});
  assert.ok(!has(farmCoordination(m),'porch-beam-height'));
  b.depth=7.125;
  assert.match(issue(farmCoordination(m),'porch-beam-height','BEAM').message,/97 in/);
  b.width=null;
  assert.ok(!has(farmCoordination(m),'porch-beam-height'));
  b.depth=8;
  assert.ok(has(farmCoordination(m),'porch-beam-height'));
  b.y+=1;
  assert.equal(farmCoordination(m).porchSupport,null);
  const porch=find(m.floors,'PORCH');
  porch.d=find(m.roofs,'HOOD').d=5;
  b.y=porch.y-1;
  assert.ok(has(farmCoordination(m),'porch-axis'));
});
