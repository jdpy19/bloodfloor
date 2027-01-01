import test from 'node:test';
import assert from 'node:assert/strict';
import {start,q,all,click,settled,until,save,change,field,modal} from './dom.mjs';
import {setUser} from '../tests-runtime.mjs';
import {starter} from '../domain/project.js';
import {farmHouses,farmStarter,farmHouse} from '../domain/farmHouses.js';
import {bakerJamesFarm} from '../domain/bakerJamesFarm.js';
import {developmentProject} from '../domain/developmentProject.js';

const param=key=>new URL(location.href).searchParams.get(key);
const read=async id=>(await fetch('/api/projects'+(id?'?id='+id:''))).json();
const post=(id,data,base=0)=>fetch('/api/projects',{
  method:'POST',headers:{'Content-Type':'application/json','X-Fieldwork':'1'},
  body:JSON.stringify({id,base,data,reason:'Home design study'})
});
async function seed(data){
  const id=crypto.randomUUID();
  assert.equal((await post(id,data)).status,201);
  return id;
}
function link(home){
  const farm=bakerJamesFarm();
  farm.features.find(f=>f.id==='H1').project=home;
  return developmentProject(farm);
}

test('the gallery shows all eight watercolors and starts an independent, editable Meadow House',async()=>{
  await start('','',{project:''});
  const gallery=q('.houseLibrary'),cards=all('button',gallery);
  assert.equal(q('a',gallery).href,'https://bakerjamesfarm.com/developer/homes/');
  assert.match(gallery.textContent,/proposed dimensions below exclude the porch/);
  assert.equal(cards.length,8);
  for(const [i,concept] of farmHouses.entries()){
    const image=q('img',cards[i]);
    assert.equal(image.getAttribute('src'),concept.image);
    assert.equal(image.alt,concept.alt);
    assert.equal(q('strong',cards[i]).textContent,concept.name);
    assert.equal(q('small',cards[i]).textContent,concept.dimensions.width/12+' × '+concept.dimensions.depth/12+' ft');
    assert.ok(cards[i].textContent.includes(concept.material));
  }
  const meadow=farmHouses.find(c=>c.id==='meadow-house');
  await click(/Meadow House/,gallery);
  await settled();
  assert.match(q('.housePath').textContent,/Standalone house/);
  assert.equal(param('parent'),null);
  assert.equal(q('.projectName').textContent,meadow.name);
  assert.equal(q('.hdArt img').getAttribute('src'),meadow.image);
  assert.equal(q('.hdArt img').alt,meadow.alt);
  await click('View reference elevation study');
  assert.equal(q('img.reference',modal()).getAttribute('src'),meadow.image);
  assert.equal(q('h3',modal()).textContent,meadow.name);
  assert.ok(modal().textContent.includes(meadow.material));
  assert.match(modal().textContent,/assumed dimensions/);
  await click('View front elevation');
  assert.equal(modal(),null);
  assert.equal(param('sheet'),'A201');
  assert.equal(q('[aria-label="Drawing sheet"]').value,'A201');
  await click('Edit model');
  const form=q('form.mePanel');
  await change(field(/^Support/,form),'Bearing');
  await click('Apply changes',form);
  await settled();
  await save('Study wall bearing');
  const id=param('project'),record=await read(id);
  assert.equal(record.data.work.model.walls[0].support,'Bearing');
  assert.equal(record.data.concept,meadow.id);
  assert.equal(record.data.development,undefined);
  const [row]=await read();
  assert.equal(row.concept,meadow.id);
  assert.equal(row.modeled,true);
  assert.equal(row.kind,'house');
  assert.equal(row.notes,undefined);
  assert.equal(row.p,undefined);
  for(const patch of [{sample:false},{concept:'https://example.org/external.webp'},{concept:null}]){
    assert.equal((await post(id,{...record.data,...patch},1)).status,422);
  }
  assert.deepEqual(await read(id),record);
  await click('All projects');
  await settled();
  await until(()=>q('.projectList'));
  await click(/^Meadow House/,q('.projectList'));
  await settled();
  assert.equal(param('project'),id);
  assert.equal(q('.hdArt img').getAttribute('src'),meadow.image);
});

test('a new illustrated development coexists with the legacy demo and resumes its own seven homes',async()=>{
  const user=crypto.randomUUID();
  setUser(user);
  const prior={...starter(),concept:'brick-manor'};
  const original=await seed(prior),old=await seed(link(original));
  await start('','',{user,project:''});
  assert.match(q('.farmChoice').textContent,/Open demo/);
  assert.equal(all('.projectList button').length,1);
  await click(q('.farmChoice'));
  await until(()=>q('.devDrawing .placedHome'));
  const parent=param('project'),rows=await read();
  assert.notEqual(parent,old);
  assert.equal(rows.length,10);
  assert.equal(rows.find(r=>r.project===old).concept,undefined);
  assert.equal(rows.find(r=>r.project===original).modeled,false);
  const features=(await read(parent)).data.development.features.filter(f=>f.kind==='lot');
  assert.equal(features.length,7);
  for(const {project,id,name} of features){
    const row=rows.find(r=>r.project===project);
    assert.equal(row.concept,farmHouse(id).id);
    assert.equal(row.title,name+' · '+farmHouse(id).name);
  }
  await click(/^Lot 2/,q('.devIndex'));
  await click('Open home');
  await until(()=>q('.hdArt img'));
  await settled();
  assert.equal(param('parent'),parent);
  assert.equal(q('.hdArt img').getAttribute('src'),farmHouse('H1').image);
  assert.equal(q('.housePath > span').textContent,features[1].name);
  await click('All projects');
  await settled();
  await until(()=>q('.projectList'));
  assert.equal(all('.projectList button').length,2);
  assert.match(q('.farmChoice').textContent,/Resume development/);
  await click(q('.farmChoice'));
  await until(()=>q('.devDrawing .placedHome'));
  assert.equal(param('project'),parent);
  assert.equal((await read()).length,10);
  await click('All projects');
  await until(()=>q('.freshStudy'));
  await click('Start a fresh Option 1 study');
  await until(()=>q('.placedHome'));
  assert.notEqual(param('project'),parent);
  assert.equal((await read()).length,18);
  assert.equal((await read(parent)).rev,1);
  assert.deepEqual((await read(old)).data,link(original));
});

test('a direct home link selects the requested parent and restores the linked lot on return',async()=>{
  const user=crypto.randomUUID();
  setUser(user);
  const data=farmStarter(farmHouse('H1'),'Renamed home');
  const house=await seed(data),parent=await seed(link(house));
  const other=link(house);
  other.name=other.development.name='Another neighborhood';
  other.development.features[1].name='Different lot';
  await seed(other);
  await start('&parent='+parent+'&view=concept&sheet=A201','',{project:house,user});
  await settled();
  assert.equal(param('parent'),parent);
  assert.equal(param('sheet'),'A201');
  await click('Terrain');
  assert.ok(q('.gradeMissing'));
  assert.equal(q('.terrainStudy'),null);
  await click('House plans',q('.wsBand'));
  assert.equal(q('.projectName').textContent,data.name);
  assert.equal(q('.housePath > span').textContent,'Lot 2 · H1');
  await click(bakerJamesFarm().name,q('.housePath'));
  await until(()=>q('.devEditor .gradeMissing'));
  assert.match(q('.devEditor h3').textContent,/Lot 2 · H1/);
  assert.deepEqual((await read(house)).data,data);
});

test('an unrelated parent in a home URL cannot supply lot context',async()=>{
  const user=crypto.randomUUID();
  setUser(user);
  const house=await seed(farmStarter(farmHouse('H1'))),parent=await seed(link(house));
  const unrelated=await seed(developmentProject(bakerJamesFarm()));
  await start('&parent='+unrelated,'',{project:house,user});
  await settled();
  assert.equal(param('parent'),parent);
  assert.equal(q('.housePath > span').textContent,'Lot 2 · H1');
});

test('a lot unlinked between list and parent reads cannot supply a different lot name',async t=>{
  const user=crypto.randomUUID();
  setUser(user);
  const data=farmStarter(farmHouse('H1'),'Independent house');
  const house=await seed(data),parent=await seed(link(house));
  const original=globalThis.fetch;
  let updated=false;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const response=await original(url,options);
    if(!updated&&url==='/api/projects'){
      updated=true;
      assert.equal((await post(parent,developmentProject(bakerJamesFarm()),1)).status,201);
    }
    return response;
  });
  await start('&parent='+parent,'',{project:house,user});
  await settled();
  assert.equal(updated,true);
  assert.equal(q('.housePath > span').textContent,'Standalone house');
  assert.equal(param('parent'),null);
  assert.deepEqual((await read(house)).data,data);
});
