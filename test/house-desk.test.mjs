import test from 'node:test';
import assert from 'node:assert/strict';
import {start,q,all,click,change,btn,aria,field,modal,close,settled,save,view,downloads,window} from './dom.mjs';
import {setUser} from '../tests-runtime.mjs';
import {farmHouses,farmStarter} from '../domain/farmHouses.js';
import {applySchedule} from '../domain/scheduleInput.js';
import {farmCoordination} from '../domain/farmCoordination.js';
import {reviewSheets} from '../drawings/documents.js';
import {basis} from '../domain/project.js';

const param=key=>new URL(location.href).searchParams.get(key);
const desk=()=>q('.houseDesk');
const choose=name=>click(name,desk());
const panel=()=>q('form.mePanel');
const collection=()=>field(/^Collection/,panel()).value;
const object=()=>field(/^Object/,panel()).value;
const roomList=()=>field(/^Inspect room/,desk());
const viewport=()=>aria('Drawing viewport').firstChild;
async function loadHouse(data,query=''){
  const user=crypto.randomUUID(),project=crypto.randomUUID();
  setUser(user);
  const response=await fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json','X-Fieldwork':'1'},
    body:JSON.stringify({id:project,base:0,data,reason:'Coordinate model and schedules'})});
  assert.equal(response.status,201);
  await start(query,'',{project,user});
  await settled();
  assert.equal(!!desk(),!!data.work?.model);
  return project;
}
async function download(button,filename,type){
  await choose(button);
  const file=downloads.get(filename);
  assert.equal(file.type,type);
  return file.text();
}
const coordination=async()=>JSON.parse(await download('Coordination JSON','coordination.json','application/json'));

test('a room selection opens the corresponding space and a saved edit reaches the plan and handoff',async()=>{
  const data=farmStarter(farmHouses[0]);
  const project=await loadHouse(data);
  assert.equal(param('view'),'model');
  assert.equal(q('.wsHint'),null);
  assert.equal(q('.hdTitle h2').textContent,data.name);
  assert.match(q('.hdNumbers').textContent,/3,112 ft²/);
  assert.match(q('.hdFoot').textContent,/No construction release/);
  await click('Project brief');
  assert.ok(modal().textContent.includes('Project'));
  await close();
  const spaces=data.work.model.spaces.filter(s=>s.level==='GROUND');
  const zones=all('.housePlan [data-room]');
  assert.equal(zones.length,spaces.length);
  assert.equal(roomList().value,spaces[0].id);
  const selected=spaces[2];
  await click(zones[2]);
  assert.equal(roomList().value,selected.id);
  const zone=farmCoordination(data.work.model).rooms.find(r=>r.id===selected.id);
  assert.deepEqual(all('.housePlan [data-opening] text').map(t=>t.textContent).sort(),[...zone.doors,...zone.windows].sort());
  assert.equal(q('rect',zones[2]).getAttribute('fill'),'#c6e0ce');
  await change(roomList(),spaces[1].id);
  assert.equal(q('rect',zones[1]).getAttribute('fill'),'#c6e0ce');
  assert.match(q('.hdRoom').textContent,/ft²/);
  await choose('Edit room');
  assert.equal(collection(),'spaces');
  assert.equal(object(),spaces[1].id);
  assert.equal(field('Name',panel()).value,spaces[1].name);
  const name='Quiet study & den';
  await change(field('Name',panel()),name);
  await click('Apply changes',panel());
  await settled();
  await choose('Ground floor');
  assert.ok(q('.housePlan').textContent.includes(name));
  const draft=await coordination();
  assert.equal(draft.revision,'draft');
  assert.equal(draft.rooms.find(s=>s.id===spaces[1].id).name,name);
  await save('Rename the selected room');
  const {data:saved,rev}=await (await fetch('/api/projects?id='+project)).json();
  assert.equal(rev,2);
  assert.equal(saved.work.model.spaces.find(s=>s.id===spaces[1].id).name,name);
  assert.deepEqual(await coordination(),{name:data.name,revision:rev,hash:await basis(saved),...farmCoordination(saved.work.model)});
});

test('floor and sheet navigation preserve dimensions, zoom limits and the selected revision on export',async()=>{
  const data=farmStarter(farmHouses[2]);
  await loadHouse(data,'&view=concept&sheet=A201');
  assert.equal(param('view'),'model');
  assert.equal(aria('Drawing sheet').value,'A201');
  await choose('Ground floor');
  assert.equal(param('sheet'),'A101');
  assert.ok(q('.housePlan [transform*="rotate(90)"]'));
  assert.ok(q('.housePlan').textContent.includes('Porch'));
  assert.ok(btn('Zoom out',desk()).disabled);
  for(let i=0;i<6;i++)await choose('Zoom in');
  assert.equal(viewport().style.width,'400%');
  assert.ok(btn('Zoom in',desk()).disabled);
  await choose('Zoom out');
  assert.equal(viewport().style.width,'350%');
  await choose('Fit drawing');
  assert.equal(viewport().style.width,'100%');
  await choose('Zoom in');
  await choose('Upper floor');
  assert.equal(param('sheet'),'A102');
  assert.equal(viewport().style.width,'100%');
  assert.ok(!q('.housePlan').textContent.includes('Porch'));
  const upper=data.work.model.spaces.find(r=>r.level==='UPPER');
  assert.equal(roomList().value,upper.id);
  await choose('Edit room');
  assert.equal(collection(),'spaces');
  assert.equal(object(),upper.id);
  assert.equal(aria('Model sheet').value,'1');
  assert.ok(q('.meViewport [data-entity="'+upper.id+'"]'));
  await choose(/^Drawings/);
  assert.equal(aria('Drawing sheet').value,'A102');
  await change(aria('Drawing sheet'),'Q001');
  assert.equal(param('sheet'),'Q001');
  assert.match(q('.hdSide h3').textContent,/Floor plates and roofs/);
  const identity={concept:data.concept,name:data.name,revision:1,hash:await basis(data)};
  const sheets=reviewSheets(data.work.model,identity);
  const svg=await download('Sheet SVG','Q001.svg','image/svg+xml');
  assert.equal(svg,sheets.find(s=>s.code==='Q001').svg);
  const html=await download('Printable set','drawing-set.html','text/html');
  const doc=new window.DOMParser().parseFromString(html,'text/html');
  assert.deepEqual(all('article',doc).map(el=>el.getAttribute('aria-label')),sheets.map(s=>s.code));
  assert.equal(all('article svg',doc).length,sheets.length);
  assert.match(q('nav strong',doc).textContent,/No approval/);
  assert.ok(html.includes(svg));
  await choose('South elevation');
  assert.equal(aria('Drawing sheet').value,'A201');
  await choose('Ground floor');
  await choose('View reference elevation study');
  assert.equal(q('img.reference',modal()).getAttribute('src'),farmHouses[2].image);
  assert.ok(modal().textContent.includes(farmHouses[2].assumptions));
  await click('View front elevation');
  assert.equal(modal(),null);
  assert.equal(aria('Drawing sheet').value,'A201');
  assert.equal(btn(/^Drawings/,desk()).getAttribute('aria-pressed'),'true');
});

test('an upstairs bookmark restores its interactive plan and routes schedule edits to the right floor',async()=>{
  const data=farmStarter(farmHouses[0]),m=data.work.model;
  // Saved collection order need not match floor elevation order.
  m.levels.reverse();
  await loadHouse(data,'&view=model&sheet=A102');
  assert.equal(param('sheet'),'A102');
  assert.equal(btn('Upper floor',desk()).getAttribute('aria-pressed'),'true');
  const zones=m.spaces.filter(r=>r.level==='UPPER');
  assert.deepEqual(all('.housePlan [data-room]').map(g=>g.dataset.room),zones.map(r=>r.id));
  const dormers=m.openings.filter(o=>o.type==='Dormer');
  assert.equal(dormers.length,2);
  for(const o of dormers)assert.ok(q('[data-opening="'+o.id+'"] rect[fill="#bce1e4"]'));
  await choose('Edit model');
  assert.equal(aria('Model sheet').value,'1');
  const wall=m.walls.find(w=>w.level==='GROUND');
  const opening=farmCoordination(m).openings.find(o=>o.level==='UPPER');
  for(const [name,row,index] of [['Walls',wall,0],['Openings',opening,1],['Assemblies',m.assemblies[0],1]]){
    await choose('Schedules');
    await choose(name);
    await click(row.id,aria(name+' schedule'));
    assert.equal(object(),row.id);
    assert.equal(aria('Model sheet').value,String(index));
    assert.equal(param('sheet'),'A10'+(index+1));
  }
});

test('every schedule opens the selected object and distinguishes missing from zero footing data',async()=>{
  const data=farmStarter(farmHouses[0]),m=data.work.model;
  m.footings[0].base=0;
  await loadHouse(data);
  await choose('Edit model');
  assert.equal(collection(),'walls');
  for(const [section,kind] of [['Rooms','spaces'],['Walls','walls'],['Openings','openings'],['Footings','footings'],['Assemblies','assemblies']]){
    await choose('Schedules');
    await choose(section);
    const table=aria(section+' schedule'),rows=all('tbody tr',table);
    assert.equal(rows.length,m[kind].length);
    assert.equal(btn(section,desk()).getAttribute('aria-pressed'),'true');
    if(kind==='spaces')assert.match(rows[0].textContent,/Traced/);
    if(kind==='walls')assert.ok(table.textContent.includes(m.openings[0].id+' '));
    if(kind==='openings')assert.ok(table.textContent.includes(m.openings[0].detail));
    if(kind==='footings')assert.deepEqual(all('td',rows[0]).slice(3,6).map(td=>td.textContent),['0″','TBD','TBD']);
    if(kind==='assemblies')assert.ok(rows[0].textContent.includes(m.assemblies[0].spec));
    const row=m[kind][1];
    await click(row.id,table);
    assert.equal(collection(),kind);
    assert.equal(object(),row.id);
  }
});

test('an unavailable sheet and a level with missing plates and room zones stay reviewable',async()=>{
  const data=farmStarter(farmHouses[0]),m=data.work.model;
  m.spaces=m.spaces.filter(s=>s.level==='GROUND');
  m.floors=m.floors.filter(f=>f.level==='GROUND');
  m.openings=m.openings.filter(o=>o.type!=='Door');
  await loadHouse(data,'&view=model&sheet=A999');
  assert.equal(param('sheet'),'A101');
  await choose('Upper floor');
  assert.match(q('.planEmpty').textContent,/No floor plates/);
  assert.match(q('.hdSide').textContent,/No room zones/);
  assert.equal(q('.hdRoom'),null);
  await choose('Schedules');
  assert.match(q('.hdTable tbody').textContent,/Check/);
  for(const [action,tab] of [['Engineering','engineering'],['All findings and evidence','overview'],['Plan room','plans'],['Code review','code']]){
    await choose('Construction review');
    assert.match(q('.hdChecks').textContent,/Footing dimensions missing/);
    assert.match(q('.hdChecks').textContent,/no traced route/);
    assert.ok(q('.hdCheck [data-state=fail]'));
    await click(action,q('.hdReview'));
    assert.equal(param('view'),tab);
    await view('House plans');
    assert.equal(param('view'),'model');
  }
});

test('an older gallery record retains its template and reference image until a model is saved',async()=>{
  const concept=farmHouses[1],data=farmStarter(concept);
  delete data.work;
  const project=await loadHouse(data,'&view=concept');
  assert.equal(param('view'),'concept');
  assert.equal(q('.thumb img').getAttribute('src'),concept.image);
  assert.equal(q('.thumb img').alt,concept.alt);
  assert.ok(q('.sheets .active'));
  await click('View reference elevation study');
  assert.equal(q('img.reference',modal()).getAttribute('src'),concept.image);
  await click('View front elevation');
  assert.equal(param('sheet'),'A201');
  const record=await (await fetch('/api/projects?id='+project)).json();
  assert.deepEqual(record.data,data);
});

test('plates with no labels show the original assumptions and no inferred opening associations',async()=>{
  const concept=farmHouses[1],d=farmStarter(concept);
  d.work.model.spaces=[];
  await loadHouse(d);
  assert.ok(q('.housePlan [data-opening]'));
  assert.equal(q('.housePlan [data-opening] text'),null);
  assert.ok(d.notes.includes(concept.assumptions));
  await choose('Construction review');
  assert.ok(q('.hdReview').textContent.includes(concept.assumptions));
  assert.match(q('.hdReview').textContent,/chimneys are excluded/);
});

test('wall inspection follows openings on both axes and sends the selected opening to its own editor',async()=>{
  const d=farmStarter(farmHouses[1]),coord=farmCoordination(d.work.model);
  await loadHouse(d);
  assert.equal(q('.housePlan [data-chain="depth"]')!==null,true);
  assert.match(q('.housePlan').textContent,/UP/);
  await choose('Upper floor');
  assert.match(q('.housePlan').textContent,/DN/);
  await choose('Ground floor');
  for(const axis of ['Y','X']){
    const o=coord.openings.find(o=>o.level==='GROUND'&&o.axis===axis&&o.rooms.length&&
      (axis==='Y'||coord.openings.some(r=>r.id!==o.id&&r.host===o.host)));
    const room=o.rooms[0];
    await change(roomList(),room);
    await choose('Inspect '+o.id+' on wall');
    const wall=aria('Wall and opening detail');
    assert.ok(wall.textContent.includes(axis==='X'?'east':'south'));
    assert.ok(wall.textContent.includes(o.host));
    const items=coord.openings.filter(r=>r.host===o.host);
    assert.deepEqual(all('[data-aperture]',wall).map(n=>n.dataset.aperture),items.map(r=>r.id));
    const pick=field(/^Opening on/,wall);
    assert.equal(pick.value,o.id);
    if(axis==='Y'){
      await choose('Return to plan');
      assert.equal(roomList().value,room);
    }else{
      const other=items.find(r=>r.id!==o.id);
      await change(pick,other.id);
      assert.equal(q('[data-aperture="'+other.id+'"] rect',wall).getAttribute('fill'),'#addbd2');
      await click(q('[data-aperture="'+o.id+'"]',wall));
      assert.equal(pick.value,o.id);
      await choose('Edit opening');
      assert.equal(collection(),'openings');
      assert.equal(object(),o.id);
    }
  }
});

test('a changed porch surfaces the missing roof and beam review in the plan and the same printable revision',async()=>{
  const d=farmStarter(farmHouses[1]),m=d.work.model;
  m.floors.find(f=>f.id==='PORCH').d+=12;
  await loadHouse(d);
  assert.match(q('.hdFlag').textContent,/13 ft²/);
  await choose('Review findings');
  assert.match(q('.hdChecks').textContent,/BEAM/);
  await choose('Open review register · G002');
  assert.equal(aria('Drawing sheet').value,'G002');
  await choose('Sheet index');
  assert.equal(param('sheet'),'G001');
  const cover=await download('Sheet SVG','G001.svg','image/svg+xml');
  assert.match(cover,/G002/);
  assert.match(cover,/Rev 1/);
  assert.match(cover,/NOT FOR CONSTRUCTION/);
  const html=await download('Printable set','drawing-set.html','text/html');
  const doc=new window.DOMParser().parseFromString(html,'text/html');
  assert.equal(q('article',doc).getAttribute('aria-label'),'G001');
  assert.ok(html.includes(cover));
  assert.match(html,/13 ft²/);
  assert.match(html,/HOOD/);
  assert.match(html,/BEAM/);
  assert.ok(all('article[aria-label^="G"]',doc).length>=3);
});

test('only gallery models receive a design register and printed names remain plain text',()=>{
  const d=farmStarter(farmHouses[0]),m=d.work.model;
  const name='House <script>alert(1)</script> & loft';
  const [generic]=reviewSheets(m,{name});
  assert.equal(generic.code,'A101');
  const sheets=reviewSheets(m,{name,concept:d.concept});
  const markup=sheets.filter(s=>s.code.startsWith('G')).map(s=>s.svg).join('');
  assert.doesNotMatch(markup,/<script>|undefined|NaN/);
  assert.match(markup,/&lt;script&gt;/);
  assert.match(markup,/Unlinked/);
  assert.match(markup,/Draft/);
  for(const {svg} of sheets){
    const doc=new window.DOMParser().parseFromString(svg,'image/svg+xml');
    assert.equal(q('parsererror',doc),null);
  }
});

test('a sized beam has a distinct model run and case span, with section conflicts on screen and on the issue register',async()=>{
  const house=farmStarter(farmHouses[1]);
  const d=applySchedule(house,'beams','',{name:'Test',member:'BEAM',b:'4',h:'12',span:'10'},'S1');
  const m=d.work.model,header=m.members[1];
  Object.assign(header,{count:2,spacing:16});
  const measure=applySchedule(d,'beams','',{name:'Test 2',member:'BEAM',dead:'10'},'S2');
  await loadHouse(measure);
  await choose('Schedules');
  await choose('Framing');
  const table=aria('Framing schedule'),rows=all('tbody tr',table);
  assert.equal(rows.length,m.members.length);
  const beam=all('td',rows[0]).map(c=>c.textContent);
  assert.deepEqual(beam.slice(3,9),['156″','90″','4″ × 12″','1','—','B1 · 10 ft, B2 · TBD']);
  assert.match(rows[1].textContent,/TBD × TBD/);
  assert.match(rows[1].textContent,/16″/);
  await click('BEAM',table);
  assert.equal(collection(),'members');
  assert.equal(object(),'BEAM');
  await choose('Construction review');
  assert.match(q('.hdChecks').textContent,/BEAM run 13 ft/);
  assert.match(q('.hdChecks').textContent,/beam crosses HOOD/);
  await choose('Open review register · G002');
  const html=await download('Printable set','drawing-set.html','text/html');
  assert.match(html,/BEAM run 13 ft/);
  assert.match(html,/beam crosses HOOD/);
});
