import test from 'node:test';
import assert from 'node:assert/strict';
import {farmHouses} from '../domain/farmConcepts.js';
import {farmBuilding} from '../domain/farmBuildings.js';
import {farmCoordination} from '../domain/farmCoordination.js';
import {indexModel,modelReport,patchModel,roofRise,stairBox,validateModel} from '../domain/model.js';
import {modelDxf} from '../drawings/model-cad.js';
import {modelSheets} from '../drawings/documents.js';

const area=r=>r.w*r.d;
const total=rects=>rects.reduce((sum,r)=>sum+area(r),0);
const intersection=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*
  Math.max(0,Math.min(a.y+a.d,b.y+b.d)-Math.max(a.y,b.y));

// An exact partition requires disjoint items, every item contained, and
// equality of the two areas. Equal totals alone can hide holes and clashes.
function partition(plates,items,label){
  for(const [i,item] of items.entries()){
    assert.equal(plates.reduce((n,p)=>n+intersection(p,item),0),area(item),label);
    for(const other of items.slice(i+1))assert.equal(intersection(item,other),0,label);
  }
  assert.equal(total(items),total(plates),label);
}

test('each house has its own footprint, room connectivity and exterior specification',()=>{
  const programs=new Set(),envelopes=new Set(),specs=new Set();
  for(const c of farmHouses){
    const m=farmBuilding(c),index=indexModel(m),review=farmCoordination(m);
    const {width,depth}=c.dimensions;
    const base=index.outline('GROUND');
    assert.ok(base.length>=2);
    assert.ok(total(base)<width*depth,c.name);
    assert.equal(Math.min(...base.map(f=>f.x)),0);
    assert.equal(Math.min(...base.map(f=>f.y)),0);
    assert.equal(Math.max(...base.map(f=>f.x+f.w)),width);
    assert.equal(Math.max(...base.map(f=>f.y+f.d)),depth);
    envelopes.add(JSON.stringify(base.map(f=>[f.x/width,f.y/depth,f.w/width,f.d/depth])));
    programs.add(review.rooms.map(r=>r.doors.length).sort().join(','));
    specs.add(index.byId.SKIN.spec);
    assert.deepEqual(review.issues.map(i=>i.code),['footings'],c.name);
    assert.ok(review.rooms.every(r=>r.access));
    const bedrooms=review.rooms.filter(r=>/bedroom|nursery/i.test(r.name));
    assert.ok(bedrooms.length>=2);
    for(const r of bedrooms)assert.ok(r.windows.some(id=>/verify net escape/.test(index.byId[id].detail)),c.name);
    const entries=review.openings.filter(o=>o.side!=='Interior'&&['Door','Slider'].includes(o.type));
    assert.equal(entries.length,3,c.name);
    assert.equal(new Set(entries.flatMap(o=>o.rooms)).size,3,c.name);
    assert.ok(entries.every(o=>o.level==='GROUND'&&o.sill===0&&o.rooms.length===1));
    const door=entries.find(o=>o.side==='South'&&o.type==='Door'),wall=index.byId[door.host],porch=index.byId.PORCH;
    const garden=entries.find(o=>o.type==='Slider'),service=entries.find(o=>o!==door&&o.type==='Door');
    assert.match(index.byId[garden.rooms[0]].name,/dining room|living room|family room|conservatory|sunroom|breakfast room|winter garden/i);
    assert.match(index.byId[service.rooms[0]].name,/boot room|butlery|mudroom|service hall|pantry|utility/i);
    for(const opening of [garden,service])assert.match(opening.detail,/threshold and landing|threshold, landing/);
    assert.equal(door.side,'South');
    assert.equal(door.level,'GROUND');
    assert.equal(door.sill,0);
    assert.equal(wall.x+door.offset+door.w/2,porch.x+porch.w/2);
    assert.equal(wall.y+index.thickness(wall)/2,porch.y);
    assert.ok(door.w<porch.w);
  }
  for(const values of [programs,envelopes,specs])assert.equal(values.size,8);
});

test('bedrooms and a guest bath are reachable without crossing private spaces or going outside',()=>{
  for(const c of farmHouses){
    const {rooms,openings}=farmCoordination(farmBuilding(c));
    const bedroom=/bedroom|nursery/i,bath=/bath|powder|washroom|en suite/i;
    const arrivals=rooms.filter(r=>r.name==='Entry hall'||r.name==='Landing');
    const reached=new Set(arrivals.map(r=>r.id));
    // Only follow scheduled interior doors. A private destination cannot
    // provide a shortcut to any other room, even if it has two doors.
    for(const id of reached){
      const room=rooms.find(r=>r.id===id);
      if(bedroom.test(room.name)||bath.test(room.name)||/dressing/i.test(room.name))continue;
      for(const o of openings)if(room.doors.includes(o.id)&&o.side==='Interior')
        for(const next of o.rooms)reached.add(next);
    }
    for(const r of rooms.filter(r=>bedroom.test(r.name)))assert.ok(reached.has(r.id),c.name+' '+r.name);
    assert.ok(rooms.some(r=>r.level==='GROUND'&&bath.test(r.name)&&reached.has(r.id)),c.name);
    const primary=rooms.find(r=>r.name==='Primary bedroom'),suite=rooms.find(r=>r.name==='Primary bath');
    assert.equal(suite.doors.length,1,c.name);
    assert.ok(primary.doors.includes(suite.doors[0]),c.name);
    const food=rooms.filter(r=>/dining|kitchen|breakfast|pantry|butlery/i.test(r.name));
    for(const r of rooms.filter(r=>bath.test(r.name)))
      assert.ok(!food.some(f=>f.doors.some(id=>r.doors.includes(id))),c.name+' '+r.name);
  }
});

test('window schedules preserve front bay axes, counter clearance and bathroom privacy intent',()=>{
  for(const c of farmHouses){
    const model=farmBuilding(c),{rooms,openings}=farmCoordination(model);
    const index=indexModel(model);
    const front=level=>openings.filter(o=>o.level===level&&o.side==='South')
      .map(o=>index.byId[o.host].x+o.offset+o.w/2).sort((a,b)=>a-b);
    const ground=front('GROUND'),upper=front('UPPER');
    assert.ok(upper.every(axis=>ground.includes(axis)),c.name);
    if(c.id==='garden-house')assert.deepEqual(upper,[84,234,384,534,684]);
    for(const room of rooms)for(const id of room.windows){
      const window=index.byId[id];
      if(/bath|powder|washroom|en suite/i.test(room.name)){
        assert.equal(window.sill,54,c.name+' '+room.name);
        assert.match(window.detail,/obscure/);
      }
      if(/kitchen|scullery|laundry|pantry|utility/i.test(room.name))assert.equal(window.sill,42,c.name+' '+room.name);
    }
  }
});

test('rooms, solid wall runs and stair occupy exactly the enclosed area on both levels',()=>{
  for(const c of farmHouses){
    const m=farmBuilding(c),index=indexModel(m),report=modelReport(m);
    const footprint=index.outline('GROUND',true);
    for(const {id} of m.levels){
      const plates=index.outline(id);
      const walls=index.on('walls',id).map(index.wallDepth);
      partition(plates,[...walls,...index.on('spaces',id),...m.stairs.map(stairBox)],c.name+' '+id);
    }
    partition(footprint,m.roofs,c.name+' roofs');
    partition(index.outline('UPPER'),index.on('roofs','UPPER'),c.name+' upper roofs');
    assert.equal(report.approval,false);
    assert.deepEqual(report.checks.filter(c=>c.state!=='pass').map(c=>[c.id,c.state]),[
      ['BLD-08','unknown'],['BLD-11','unknown'],['BLD-12','review']
    ]);
    const shell=index.on('walls','GROUND').filter(w=>w.side!=='Interior');
    assert.equal(m.footings.length,shell.length);
    for(const wall of shell){
      const f=index.byId['FT'+wall.id];
      for(const key of ['x','y','length','level','axis'])assert.equal(f[key],wall[key]);
      assert.deepEqual([f.base,f.width,f.depth],[null,null,null]);
    }
    for(const o of m.openings){
      const host=index.byId[o.host];
      if(host.side==='Interior')continue;
      const h=index.byId['H'+o.id];
      assert.equal(h.axis,host.axis);
      assert.equal(h.x,host.x+(h.axis==='X'?o.offset:0));
      assert.equal(h.y,host.y+(h.axis==='Y'?o.offset:0));
      assert.deepEqual([h.length,h.z,h.width,h.depth],[o.w,o.h+o.sill,null,null]);
    }
  }
});

test('object edits are isolated and invalid model inputs cannot become gallery defaults',()=>{
  assert.throws(()=>farmBuilding({id:'constructor'}),/Unknown Baker James Farm/);
  const [cottage]=farmHouses;
  assert.throws(()=>farmBuilding({...cottage,dimensions:{...cottage.dimensions,depth:300}}),/catalog dimensions/);
  for(const c of farmHouses){
    const first=farmBuilding(c);
    assert.deepEqual(validateModel(JSON.parse(JSON.stringify(first))),first);
    const changed=patchModel(first,{collection:'spaces',id:first.spaces[0].id,changes:{name:'New study'}});
    assert.equal(changed.spaces[0].name,'New study');
    assert.deepEqual(first,farmBuilding(c));
    first.openings[0].offset=-1;
    assert.throws(()=>validateModel(first));
    assert.ok(farmBuilding(c).openings[0].offset>=0);
  }
});

test('the CAD export and paginated drawing schedules include every home and every object',()=>{
  for(const c of farmHouses){
    const m=farmBuilding(c),sheets=modelSheets(m,{name:c.name});
    const codes=sheets.map(s=>s.code);
    assert.equal(new Set(codes).size,codes.length);
    for(const code of ['A101','A102','A201','A202','A203','A204','A301','A302','A401','S101','S201','S202'])
      assert.ok(codes.includes(code),c.name+' '+code);
    for(const sheet of sheets){
      assert.match(sheet.svg,/<\/svg>$/);
      assert.doesNotMatch(sheet.svg,/NaN|undefined|Infinity|\[object Object\]/);
    }
    const schedules=sheets.filter(s=>s.code.startsWith('Q')).map(s=>s.svg).join('');
    const dxf=modelDxf(m);
    assert.match(dxf,/AC1009/);
    assert.match(dxf,/ENDSEC\r\n  0\r\nEOF\r\n$/);
    assert.doesNotMatch(dxf,/NaN|undefined|Infinity/);
    for(const key of ['levels','floors','walls','openings','members','footings','spaces','roofs','assemblies']){
      for(const {id} of m[key]){
        assert.ok(schedules.includes('>'+id+'<'),c.name+' schedule '+id);
        if(key!=='assemblies')assert.ok(dxf.includes(id),c.name+' DXF '+id);
      }
    }
    assert.ok(sheets.some(sheet=>sheet.title.includes(m.stairs[0].id)));
  }
});

test('the manor cross ridge steps above both steep front gables',()=>{
  const manor=farmBuilding(farmHouses.find(c=>c.id==='brick-manor'));
  const [,west,center,east]=manor.roofs;
  const height=r=>r.knee+roofRise(r);
  assert.equal(height(center),204);
  for(const wing of [west,east]){
    assert.equal(wing.pitch,12);
    assert.ok(height(wing)<height(center));
  }
});

test('upper windows under low north eaves reserve space for an unsized header',()=>{
  let count=0;
  for(const c of farmHouses){
    const m=farmBuilding(c),index=indexModel(m);
    for(const o of m.openings.filter(o=>o.type==='Window')){
      const w=index.byId[o.host];
      if(w.level!=='UPPER'||w.side!=='North')continue;
      const start=w.x+o.offset;
      const roof=m.roofs.find(r=>r.level===w.level&&r.shape==='Gable X'&&r.y===w.y-index.thickness(w)/2&&
        r.x<=start&&start+o.w<=r.x+r.w&&r.knee<84+12);
      if(!roof)continue;
      count++;
      const header=index.byId['H'+o.id];
      assert.equal(roof.knee-header.z,12,c.name+' '+o.id);
      assert.equal(header.depth,null);
      assert.match(o.detail,/verify header space/);
    }
  }
  assert.equal(count,5);
});
