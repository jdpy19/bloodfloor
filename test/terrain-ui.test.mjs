import test from 'node:test';
import assert from 'node:assert/strict';
import {start,q,all,click,settled,until,change,aria,save,view,field,turn} from './dom.mjs';
import {setUser} from '../tests-runtime.mjs';
import {bakerJamesFarm,farmPlacement} from '../domain/bakerJamesFarm.js';
import {farmStarter,farmHouse} from '../domain/farmHouses.js';
import {developmentProject} from '../domain/developmentProject.js';
import {starter,projectDay} from '../domain/project.js';
import {prepareInput} from '../domain/inputReview.js';
import {readParcel} from '../drawings/plot.js';

const id=()=>new URL(location.href).searchParams.get('project');
const read=async key=>(await fetch('/api/projects?id='+key)).json();
const slider=()=>aria('Trial pad elevation (ft)');
const volumes=()=>all('.gradeVolumes strong').map(el=>parseInt(el.textContent));
const plates=()=>all('.devDrawing .placedHome[data-feature="H1"]');
const points=polygon=>polygon.getAttribute('points').split(' ').map(pair=>pair.split(',').map(Number));
function area(polygons){
  return polygons.reduce((total,polygon)=>{
    const ring=points(polygon);
    return total+Math.abs(ring.reduce((sum,[x,y],i)=>{
      const [u,v]=ring[(i+1)%ring.length];
      return sum+x*v-y*u;
    },0))/2;
  },0);
}

test('the parent and linked house share actual plate geometry, trial pads and saved plate revisions',async()=>{
  await start('','',{project:''});
  await click(q('.farmChoice'));
  await until(()=>plates().length===6);
  const parent=id();
  assert.equal(all('.devDrawing .terrainLayer polyline').length,15);
  assert.equal(all('.devDrawing .terrainLayer path[vector-effect]').length,173);
  assert.equal(new Set(all('.lotPhoto').map(img=>img.src)).size,7);
  assert.equal(new Set(all('.placedHome').map(el=>el.dataset.feature)).size,7);
  assert.match(q('.corridorReview').textContent,/7 of 7 footprints checked · 0 with route contact/);
  assert.match(q('.corridorReview').textContent,/12 of 12 routes lack/);
  assert.match(q('.corridorReview').textContent,/28.2.*26.6/);
  const initialPlates=plates().map(points);
  assert.ok(Math.abs(area(plates())-2941)<1e-6);
  await click('Site plan');
  assert.equal(q('.devDrawing .terrainLayer'),null);
  assert.deepEqual(plates().map(points),initialPlates);
  await click('Topography');
  await change(aria('Find a lot or utility'),'Brick Manor');
  assert.equal(all('.devIndex button').length,1);
  await click(q('.corridorReview summary'));
  await click(aria('Inspect H1 siting'));
  assert.equal(q('.corridorReview').open,false);
  assert.equal(q('.homeStudy').getAttribute('src'),'/brick-manor.webp');
  assert.match(q('.terrainStudy').textContent,/4\.8 ft rise/);
  assert.match(q('.terrainStudy h4').textContent,/2,941 ft²/);
  assert.deepEqual(volumes(),[57,38]);
  assert.match(q('.driveReview').textContent,/28\.2 ft.*1\.7% average.*-1\.5 ft/);
  assert.deepEqual(all('.sectionMap > polygon').map(points),initialPlates);
  await change(slider(),slider().max);
  assert.equal(volumes()[0],0);
  assert.ok(volumes()[1]>50);
  await click('Reset',q('.terrainStudy'));
  assert.deepEqual(volumes(),[57,38]);
  await change(slider(),slider().min);
  assert.equal(volumes()[1],0);
  assert.ok(volumes()[0]>89);
  await change(slider(),'800.9');
  assert.match(q('.planStatus').textContent,/Revision 1/);
  await click('Set lot pad');
  assert.match(q('.planStatus').textContent,/Unsaved/);
  const initial=await read(parent);
  assert.equal(initial.data.development.features[1].padZ,null);
  await save('Trial pad on H1 only');
  const revised=await read(parent);
  assert.equal(revised.data.development.features[1].padZ,800.9);
  assert.equal(revised.data.development.features[2].padZ,null);
  await click('Clear selection');
  await change(aria('Find a lot or utility'),'');
  await click(/^Lot 3/,q('.devIndex'));
  assert.equal(slider().value,'801.3');
  assert.match(q('.terrainStudy').textContent,/0\.7 ft rise/);
  assert.deepEqual(volumes(),[7,7]);
  await click('Clear selection');
  await click(/^Lot 2/,q('.devIndex'));
  assert.deepEqual(volumes(),[30,76]);
  await click('Open home');
  await until(()=>q('.housePath'));
  await settled();
  const home=id(),before=await read(home);
  await click('Terrain');
  assert.equal(slider().value,'800.9');
  assert.deepEqual(volumes(),[30,76]);
  assert.deepEqual(all('.sectionMap > polygon').map(points),initialPlates);
  assert.ok(q('.sectionMap .terrainLayer'));
  const regions=color=>all('.gradeMesh polygon[fill="'+color+'"]').length;
  const cut='#d58c52',fill='#72b7ce';
  assert.ok(regions(cut)+regions(fill)>102);
  assert.equal(all('.gradeMesh g').length,102);
  assert.ok(Math.abs(area(all('.gradeMesh polygon'))-2941)<1e-6);
  await click('Cut and fill map');
  assert.equal(q('.gradeMesh'),null);
  await click('Cut and fill map');
  await change(slider(),slider().max);
  assert.deepEqual([regions(cut),regions(fill)],[0,102]);
  await change(slider(),slider().min);
  assert.deepEqual([regions(cut),regions(fill)],[102,0]);
  await change(slider(),'800.3');
  assert.deepEqual(volumes(),[57,38]);
  assert.deepEqual(await read(home),before);
  await view('House plans');
  await click('Edit model',q('.houseDesk'));
  const panel=()=>q('form.mePanel');
  await change(field(/^Collection/,panel()),'floors');
  await change(field(/^Object/,panel()),'PORCH');
  await change(field('Depth',panel()),84);
  await click('Apply changes',panel());
  await settled();
  await click('Terrain');
  assert.equal(slider().value,'800.9');
  assert.match(q('.terrainStudy h4').textContent,/2,954 ft²/);
  assert.deepEqual(volumes(),[30,76]);
  const resized=all('.sectionMap > polygon').map(points);
  assert.deepEqual(await read(home),before);
  await save('Extend Brick Manor porch by one foot');
  const edited=await read(home);
  assert.equal(edited.rev,2);
  assert.equal(edited.data.work.model.floors.find(r=>r.id==='PORCH').d,84);
  assert.deepEqual(edited.data.work.engineering,before.data.work.engineering);
  await click(bakerJamesFarm().name,q('.housePath'));
  await until(()=>plates().length===6&&q('.terrainStudy'));
  assert.equal(id(),parent);
  assert.match(q('.devHome').textContent,/Revision 2/);
  assert.deepEqual(volumes(),[30,76]);
  assert.deepEqual(plates().map(points),resized);
  assert.deepEqual(all('.sectionMap > polygon').map(points),resized);
  assert.ok(Math.abs(area(plates())-2954)<1e-6);
  assert.deepEqual(resized.slice(0,-1),initialPlates.slice(0,-1));
  assert.equal(resized.at(-1)[2][1]-initialPlates.at(-1)[2][1],1);
  assert.deepEqual(await read(parent),revised);
});

async function seed(data){
  const key=crypto.randomUUID();
  const response=await fetch('/api/projects',{method:'POST',
    headers:{'Content-Type':'application/json','X-Fieldwork':'1'},
    body:JSON.stringify({id:key,base:0,data,reason:'Grade study'})});
  assert.equal(response.status,201);
  return key;
}

test('a legacy linked template has the original parent envelope and a separate house and porch study',async()=>{
  const user=crypto.randomUUID();
  setUser(user);
  const plan=bakerJamesFarm(),lot=plan.features[1],house=starter('Legacy house',false);
  Object.assign(house.p,readParcel(JSON.stringify(lot.points)),farmPlacement(lot,house.p));
  lot.project=await seed(house);
  const parent=await seed(developmentProject(plan));
  await start('','',{user,project:parent});
  await click(/^Lot 2/,q('.devIndex'));
  assert.match(q('.terrainStudy h4').textContent,/Proposed envelope/);
  assert.deepEqual(volumes(),[37,21]);
  assert.equal(plates().length,0);
  await click('Open home');
  await until(()=>q('.housePath'));
  await settled();
  await click('Terrain');
  assert.match(q('.terrainStudy h4').textContent,/House footprint · 2,544 ft²/);
  assert.equal(all('.sectionMap > polygon').length,1);
  assert.equal(all('.gradeMesh g').length,104);
  assert.ok(Math.abs(area(all('.gradeMesh polygon'))-2544)<1e-6);
});

test('deferred, unavailable and mismatched models never show a substitute footprint or estimate',async t=>{
  const user=crypto.randomUUID();
  setUser(user);
  const plan=bakerJamesFarm(),lot=plan.features[1];
  // This standalone model has the right concept but no matching farm parcel.
  lot.project=await seed(farmStarter(farmHouse(lot.id)));
  const parent=await seed(developmentProject(plan));
  const fetchHome=globalThis.fetch,deferred=Promise.withResolvers();
  let requests=0;
  t.mock.method(globalThis,'fetch',async(url,...args)=>{
    if(url==='/api/projects?id='+lot.project){
      requests++;
      if(requests===1)await deferred.promise;
      else if(requests===2)return new Response('',{status:503});
    }
    return fetchHome(url,...args);
  });
  await start('','',{user,project:parent});
  await click(/^Lot 2/,q('.devIndex'));
  assert.match(q('.devEditor').textContent,/Loading house footprint/);
  assert.equal(q('.terrainStudy'),null);
  await click('All projects');
  await settled();
  await until(()=>q('.projectList'));
  await click(q('.farmChoice'));
  await until(()=>q('.devIndex'));
  await click(/^Lot 2/,q('.devIndex'));
  await until(()=>q('.devEditor').textContent.includes('House model unavailable'));
  await turn(()=>deferred.resolve());
  assert.match(q('.devEditor').textContent,/House model unavailable/);
  assert.equal(plates().length,0);
  assert.equal(q('.terrainStudy'),null);
  await click('All projects');
  await settled();
  await until(()=>q('.projectList'));
  await click(q('.farmChoice'));
  await until(()=>q('.devIndex'));
  await click(/^Lot 2/,q('.devIndex'));
  await until(()=>q('.gradeMissing'));
  assert.equal(requests,3);
  assert.equal(plates().length,0);
  assert.equal(q('.terrainStudy'),null);
});

test('allocation, source lot polygons and the draft stay separate as a plan changes',async()=>{
  const user=crypto.randomUUID();
  setUser(user);
  const plan=bakerJamesFarm();
  plan.features=plan.features.filter(f=>f.id!=='H4');
  const parent=await seed(developmentProject(plan));
  await start('','',{user,project:parent});
  assert.match(q('.farmAreas summary').textContent,/34\.45 ac in current lots · 31 ac originally allocated/);
  assert.match(q('.farmAreas p').textContent,/45\.24 ac.*7\.21 ac/);
  assert.deepEqual(all('.farmAreas tfoot td').map(e=>e.textContent),['31','38.21','34.45']);
  assert.deepEqual(all('td',all('.farmAreas tbody tr')[4]).map(e=>e.textContent),['2','3.76','—']);
  await click(/^SR 19 entrance/,q('.devIndex'));
  assert.match(q('.devEditor').textContent,/Length1,103 ft/);
  await click('Clear selection');
  await click(/^Lot 2/,q('.devIndex'));
  assert.match(q('.devEditor').textContent,/Gross mapped area5\.10 ac/);
  assert.equal(q('.driveReview'),null);
});

test('the selected house exposes drive conflicts, trial sensitivity and hand-entered elevations',async()=>{
  const user=crypto.randomUUID();
  setUser(user);
  const plan=bakerJamesFarm(),lot=plan.features[1],home=farmStarter(farmHouse(lot.id));
  Object.assign(home.p,readParcel(JSON.stringify(lot.points)),farmPlacement(lot,home.p));
  lot.project=await seed(home);
  const parent=await seed(developmentProject(plan));
  await start('','',{user,project:parent});
  await until(()=>plates().length===6);
  await click(/^Lot 2/,q('.devIndex'));
  // The section crosses eight feet of yard. Keep continuous ground, but
  // end the pad and its cut/fill shading at the footprint boundary.
  const gap=q('.gradeProfile mask rect[fill="black"]');
  assert.ok(Math.abs(Number(gap.getAttribute('width'))-236*8/70)<1e-6);
  assert.equal(q('.gradeProfile polygon').getAttribute('mask'),q('.gradeProfile path').getAttribute('mask'));
  assert.equal(q('.gradeProfile polyline').hasAttribute('mask'),false);
  assert.match(q('.corridorReview').textContent,/1 of 7 footprints checked · 1 with route contact/);
  assert.match(q('.corridorReview').textContent,/Drive, H1 lateral/);
  assert.match(q('.driveReview').textContent,/Drive ends inside footprint.*1,608 ft².*without rotating to face the drive/);
  assert.match(q('.gradeVolumes').textContent,/Max 3\.1 ft.*Max 2\.1 ft/);
  assert.deepEqual(all('.gradeTrials tbody tr').map(row=>all('td',row).map(e=>e.textContent)),
    [['121','27'],['89','50'],['63','78']]);
  assert.equal(q('.gradeTrials tr[aria-current=true] th').textContent,'801.9');
  assert.match(q('.gradeBasis').textContent,/HamCoTopo 2024.*10 ft grid/);
  await click('Edit feature');
  await change(field('Pad elevation (ft)'),801.25);
  await click('Apply changes');
  assert.equal(slider().value,'801.25');
  assert.equal(slider().validity.stepMismatch,false);
  assert.equal(q('.gradeTrials tr[aria-current=true] th').textContent,'801.25');
});

test('an offset house without an endpoint conflict retains the drive review',async()=>{
  const user=crypto.randomUUID();
  setUser(user);
  const plan=bakerJamesFarm(),lot=plan.features[1],home=farmStarter(farmHouse(lot.id));
  Object.assign(home.p,readParcel(JSON.stringify(lot.points)),farmPlacement(lot,home.p));
  home.p.x+=20;
  lot.project=await seed(home);
  const parent=await seed(developmentProject(plan));
  await start('','',{user,project:parent});
  await until(()=>plates().length===6);
  await click(/^Lot 2/,q('.devIndex'));
  assert.match(q('.driveReview').textContent,/Verify drive connection/);
});

test('the terrain detail identifies a crossing route and withholds a grade when the road sample is absent',async t=>{
  const {terrain}=await import('../domain/farmGrade.js');
  const {farmDrives}=await import('../domain/bakerJamesFarm.js');
  const plan=bakerJamesFarm(),lot=plan.features[1],home=farmStarter(farmHouse(lot.id));
  const [x,y]=farmDrives.H1[0],g=terrain.grid;
  const i=Math.floor((y-g.y)/g.step)*g.cols+Math.floor((x-g.x)/g.step);
  const z=g.z[i];
  const user=crypto.randomUUID();
  setUser(user);
  Object.assign(home.p,readParcel(JSON.stringify(lot.points)),farmPlacement(lot,home.p));
  home.p.y-=45;
  lot.project=await seed(home);
  const parent=await seed(developmentProject(plan));
  await start('','',{user,project:parent});
  await until(()=>plates().length===6);
  await click(/^Lot 2/,q('.devIndex'));
  assert.match(q('.driveReview').textContent,/Drive touches or crosses/);
  await click('Clear selection');
  t.after(()=>{g.z[i]=z});
  g.z[i]=null;
  await click(/^Lot 2/,q('.devIndex'));
  assert.match(q('.driveReview').textContent,/profile unavailable/);
});

test('even a matching survey shape does not place a surveyed house on the demonstration surface',async()=>{
  const user=crypto.randomUUID();
  setUser(user);
  const plan=bakerJamesFarm(),lot=plan.features[1],home=farmStarter(farmHouse(lot.id));
  const parcel=readParcel(JSON.stringify(lot.points));
  Object.assign(home.p,parcel,farmPlacement(lot,home.p));
  const points=parcel.points.map(([x,y])=>(1000+x).toFixed(3)+' '+(5000-y).toFixed(3)).join('\n');
  const {draft}=await prepareInput(home,{kind:'boundary',target:'',document:'Survey',sheet:'S0',edition:'A',page:1,
    method:'manual',reviewer:'Test',checked:projectDay(),digest:null,file:null,
    values:{grid:'Test grid ft',datum:'Test benchmark',east:'1000',north:'5000',points}});
  lot.project=await seed(draft);
  const parent=await seed(developmentProject(plan));
  await start('','',{user,project:parent});
  await click(/^Lot 2/,q('.devIndex'));
  await until(()=>q('.devEditor')?.textContent.includes('House survey on file'));
  assert.equal(plates().length,0);
  assert.match(q('.corridorReview').textContent,/0 of 7 footprints checked/);
});

test('the H4 source tie is east of the shared lot line and within the H5 gross boundary',()=>{
  const f=bakerJamesFarm().features;
  const [x,y]=f.find(r=>r.id==='lateral-H4').points.at(-1);
  const west=Math.max(...f.find(r=>r.id==='H4').points.map(p=>p[0]));
  const h5=f.find(r=>r.id==='H5').points;
  assert.equal(west,Math.min(...h5.map(p=>p[0])));
  assert.equal((x-west).toFixed(2),'3.22');
  assert.ok(x<Math.max(...h5.map(p=>p[0]))&&y>-200.403&&y<168.903);
});
