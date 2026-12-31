import test from 'node:test';
import assert from 'node:assert/strict';
import {invoke,setUser} from '../tests-runtime.mjs';
import {starter} from '../domain/project.js';
import {sampleDevelopment} from '../domain/development.js';
import {blood} from '../domain/blood.js';

const url='http://127.0.0.1:4173/api/projects';
const read=(id,rev)=>invoke(url+'?id='+id+(rev?'&rev='+rev:''));
const write=(id,base,data)=>invoke(url,{
  method:'POST',headers:{'Content-Type':'application/json','X-Fieldwork':'1'},
  body:JSON.stringify({id,base,data,reason:'Synthetic plan test'})
});

test('A development persists independently of its linked homes and enforces revision conflicts and tenant boundaries',async()=>{
  setUser('planner');
  const site=crypto.randomUUID(),home=crypto.randomUUID();
  const house=starter('Private home title');
  const d={...starter('Plan study'),development:sampleDevelopment()};
  const lot=d.development.features.find(f=>f.kind==='lot');
  lot.project=home;
  lot.notes='Private engineering notes';
  assert.equal((await write(home,0,house)).status,201);
  assert.equal((await write(site,0,d)).status,201);
  const initial=await (await read(site)).json();
  assert.deepEqual(initial.data,d);
  assert.ok(!JSON.stringify(initial).includes(house.name));
  const damaged=structuredClone(d);
  damaged.development.features[0].approved=true;
  assert.equal((await write(site,1,damaged)).status,422);
  const rerouted=structuredClone(d);
  rerouted.development.name='Revised neighborhood';
  assert.equal((await write(site,1,rerouted)).status,201);
  assert.equal((await write(site,1,d)).status,409);
  assert.deepEqual((await (await read(site,1)).json()).data,d);
  assert.deepEqual((await (await read(site)).json()).data,rerouted);
  const untouched=await (await read(home)).json();
  assert.equal(untouched.rev,1);
  assert.deepEqual(untouched.data,house);
  const list=await (await invoke(url)).json();
  assert.deepEqual(list.map(row=>row.project).sort(),[site,home].sort());
  assert.ok(!JSON.stringify(list).includes(lot.notes));
  setUser('other-planner');
  assert.equal((await read(site)).status,404);
  assert.equal((await read(home)).status,404);
  // An imported snapshot may contain a now-unavailable UUID. It gives
  // the importer no access to the referenced owner's records.
  const copy=crypto.randomUUID();
  assert.equal((await write(copy,0,d)).status,201);
  assert.deepEqual((await (await invoke(url)).json()).map(row=>row.project),[copy]);
  assert.equal((await read(home)).status,404);
});

test('A full development sketch fits the existing project request and private backup budgets',async()=>{
  setUser('planner-large');
  const id=crypto.randomUUID();
  const features=Array.from({length:256},(_,i)=>({
    id:String(i).padStart(64,'0'),kind:'sewer',name:'水'.repeat(80),notes:'地'.repeat(500),
    startZ:-908.1123456789012,endZ:-909.2234567890123,
    points:Array.from({length:64},(_,n)=>[-99999.999+n,-99999.999+i])
  }));
  const d={...starter(),development:{name:'北'.repeat(80),features}};
  assert.ok(Buffer.byteLength(JSON.stringify({id,data:d,reason:'林'.repeat(160),base:1}))<=blood().service_limit(2));
  assert.ok(Buffer.byteLength(JSON.stringify(d,null,2))<=4500000);
  assert.equal((await write(id,0,d)).status,201);
  assert.deepEqual((await (await read(id)).json()).data,d);
});
