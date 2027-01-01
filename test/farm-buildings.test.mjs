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
    const bedrooms=review.rooms.filter(r=>/bedroom/i.test(r.name));
    assert.ok(bedrooms.length>=2);
    for(const r of bedrooms)assert.ok(r.windows.some(id=>/verify net escape/.test(index.byId[id].detail)),c.name);
    const entries=review.openings.filter(o=>o.side!=='Interior'&&o.type==='Door');
    assert.equal(entries.length,1);
    const [door]=entries,wall=index.byId[door.host],porch=index.byId.PORCH;
    assert.equal(door.side,'South');
    assert.equal(door.level,'GROUND');
    assert.equal(door.sill,0);
    assert.equal(wall.x+door.offset+door.w/2,porch.x+porch.w/2);
    assert.equal(wall.y+index.thickness(wall)/2,porch.y);
    assert.ok(door.w<porch.w);
  }
  for(const values of [programs,envelopes,specs])assert.equal(values.size,8);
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
