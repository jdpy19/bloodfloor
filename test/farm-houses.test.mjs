import test from 'node:test';
import assert from 'node:assert/strict';
import {farmHouses,farmHouse,farmStarter} from '../domain/farmHouses.js';
import {bakerJamesFarm,farmPlacement} from '../domain/bakerJamesFarm.js';
import {validate,replaceDimensions,designKey} from '../domain/project.js';
import {currentModel} from '../domain/contract.js';
import {modelReport} from '../domain/model.js';
import {verifier} from '../domain/verify.js';
import {readParcel} from '../drawings/plot.js';
import {describe} from '../domain/blood.js';

const verify=verifier();
const lots=bakerJamesFarm().features.filter(f=>f.kind==='lot');

test('the eight gallery studies drive distinct editable plans, roof lines and porches',()=>{
  assert.deepEqual(farmHouses.map(c=>c.name),[
    'Stone Cottage','Brick Manor','Cedar House','Orchard Cottage',
    'Garden House','Woodland House','Meadow House','Modern Farmhouse'
  ]);
  const plans=new Set(),pictures=new Set();
  for(const concept of farmHouses){
    const home=farmStarter(concept),{width,depth,porch,pitch,risers,tread}=concept.dimensions;
    assert.equal(home.name,concept.name);
    assert.equal(home.concept,concept.id);
    assert.ok(home.notes.includes(concept.material));
    assert.equal(home.sample,true);
    assert.equal(home.site,undefined);
    assert.ok(home.work.model);
    assert.deepEqual(validate(JSON.parse(JSON.stringify(home))),home);
    const model=currentModel(home);
    const plates=modelReport(model).footprint;
    assert.ok(plates.length>2);
    assert.equal(Math.max(...plates.map(r=>r.x+r.w)),width);
    assert.equal(Math.max(...plates.map(r=>r.y+r.d)),depth+porch);
    assert.equal(model.floors.find(f=>f.use==='Porch').d,porch);
    assert.equal(model.roofs[0].pitch,pitch);
    assert.equal(model.stairs[0].risers,risers);
    assert.equal(model.stairs[0].tread,tread);
    const result=verify(home,'');
    assert.equal(result.checks.some(c=>c.state==='fail'),false,concept.name);
    assert.equal(result.approval,false);
    pictures.add(concept.image);
    plans.add(JSON.stringify(model.spaces));
    const changed=validate(replaceDimensions(home,{width:732}));
    assert.deepEqual(currentModel(changed),model);
    assert.notEqual(changed.p.width,home.p.width);
    assert.equal(farmStarter(concept).p.width,width);
  }
  assert.equal(plans.size,8);
  assert.equal(pictures.size,8);
});

test('all seven sample assignments and the alternate house use valid local lot geometry',()=>{
  assert.equal(farmHouse('F').id,'modern-farmhouse');
  assert.equal(farmHouse('H1').id,'brick-manor');
  assert.equal(farmHouse('H2').id,'cedar-house');
  assert.equal(new Set(lots.map(lot=>farmHouse(lot.id).id)).size,7);
  assert.equal(farmHouse('not-a-lot'),undefined);
  assert.equal(farmHouse('constructor'),undefined);
  const grid=n=>Math.round(n*1000)/1000;
  for(const row of lots){
    const parcel=readParcel(JSON.stringify(row.points));
    const lot={points:parcel.points.map(point=>point.map(grid)),lotW:grid(parcel.lotW),lotD:grid(parcel.lotD)};
    for(const concept of farmHouses){
      const title=row.name+' · '+concept.name;
      const home=farmStarter(concept,title),{width,depth}=home.p;
      assert.equal(home.name,title);
      const patch=JSON.parse(describe('studio_parcel',{lot,width,depth}));
      Object.assign(home.p,patch,farmPlacement(row,home.p));
      const result=verify(validate(home),'');
      assert.equal(result.checks.some(c=>c.state==='fail'),false,title);
      assert.equal(result.checks.find(c=>c.id==='GEO-03').state,'pass',title);
      assert.equal(result.checks.find(c=>c.id==='SUR-07').state,'unknown',title);
      assert.equal(result.approval,false);
    }
  }
});

test('invalid building dimensions fail before a concept can become a new draft',()=>{
  const concept=farmHouses[0];
  assert.throws(()=>farmStarter({...concept,dimensions:{...concept.dimensions,width:0}}),/Building width/);
  assert.throws(()=>farmStarter(concept,''),/format/);
});

test('only sample homes reference a known gallery ID and its choice belongs to the design',()=>{
  const home=farmStarter(farmHouses[0]);
  assert.throws(()=>validate({...home,sample:false}),/Unknown sample concept/);
  assert.throws(()=>validate({...home,concept:'../stone-cottage.webp'}),/Unknown sample concept/);
  const changed=validate({...home,concept:farmHouses[1].id});
  assert.notEqual(designKey(home),designKey(changed));
});
