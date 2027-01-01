import test from 'node:test';
import assert from 'node:assert/strict';
import {start,q,all,click,change,field,aria,settled,until,downloads,tap,key} from './dom.mjs';
import {setUser} from '../tests-runtime.mjs';
import {farmStarter,farmHouse} from '../domain/farmHouses.js';
import {bakerJamesFarm} from '../domain/bakerJamesFarm.js';
import {developmentProject} from '../domain/developmentProject.js';

async function load(data){
  const user=crypto.randomUUID(),project=crypto.randomUUID();
  setUser(user);
  const response=await fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json','X-Fieldwork':'1'},
    body:JSON.stringify({id:project,base:0,data,reason:'Check assumptions'})});
  assert.equal(response.status,201);
  await start('','',{project,user});
  await settled();
}
const book=()=>q('.optionBook').textContent;
const title=()=>all('.optionSection h3').map(h=>h.textContent);
async function printStudy(kind){
  await click('Printable study');
  const html=await downloads.get(kind+'-study.html').text();
  assert.match(html,/No construction release/);
  assert.doesNotMatch(html,/<script|undefined|NaN|Infinity/i);
  return html;
}

test('map and schedules use the selected lot, compare civil assumptions, then drill into the original house',async()=>{
  await start('','',{project:''});
  await click(q('.farmChoice'));
  await until(()=>q('.placedHome'));
  const count=async()=> (await (await fetch('/api/projects')).json()).map(r=>[r.project,r.rev]);
  const before=await count();
  await click('Access');
  assert.deepEqual(title(),['Driveways and parking','Entry walks']);
  assert.equal(all('.trialRoutes g').length,21);
  assert.equal(q('[data-feature="lateral-H1"]'),null);
  assert.match(await printStudy('access'),/Entry walks/);
  const box=()=>q('.devDrawing').getAttribute('viewBox');
  const whole=box();
  await tap(q('.placedHome[data-feature="H4"]'));
  assert.equal(aria('Focus on lot').value,'H4');
  assert.notEqual(box(),whole);
  assert.ok(all('.optionBook tr[data-focus=true]').length>=2);
  await click('Fit plan');
  assert.equal(box(),whole);
  await click('Zoom to selection');
  assert.notEqual(box(),whole);
  await click('Plan');
  assert.match(q('.devEditor').textContent,/H4/);
  await click('Access');
  assert.equal(aria('Focus on lot').value,'H4');
  await tap(q('.devDrawing'));
  assert.equal(aria('Focus on lot').value,'');
  await change(aria('Focus on lot'),'H1');
  await click('Drainage');
  assert.equal(aria('Focus on lot').value,'H1');
  assert.match(book(),/remaining/);
  await change(field(/^Effective runoff/),4);
  assert.match(q('.optionSection p[data-attention=true]').textContent,/shortfall/);
  assert.match(await printStudy('drainage'),/Effective runoff 4 in/);
  await click('Sanitary');
  assert.equal(all('.trialRoutes g').length,12);
  assert.match(book(),/20\.57 ft west/);
  await change(field(/^Receiving invert/),785);
  assert.match(book(),/Insufficient fall/);
  assert.match(await printStudy('sewer'),/Receiving invert 785 ft/);
  await click('Drainage');
  assert.match(book(),/shortfall/);
  await click('Open home');
  await until(()=>q('.houseDesk'));
  await settled();
  assert.match(q('.hdTitle').textContent,/Brick Manor/);
  await click('Design options');
  assert.deepEqual(title(),['Porch framing','Upper floor','Opening header']);
  await change(field(/^Variable roof load/),60);
  assert.match(book(),/Over limit.*shear/);
  assert.match(await printStudy('structure'),/Variable roof load 60 psf/);
  await click('Building services');
  assert.deepEqual(title(),['Heating and air','Electrical supply','Water and waste']);
  const initial=book();
  await change(field(/^Outdoor temperature/),-10);
  assert.notEqual(book(),initial);
  assert.match(await printStudy('services'),/Outdoor temperature -10 °F/);
  await click('Structure');
  assert.equal(field(/^Variable roof load/).value,'60');
  const summary=q('.workspaceMenu summary');
  await click(summary);
  await key('Home',{},summary);
  assert.equal(q('.workspaceMenu').open,true);
  await key('Escape',{},summary);
  assert.equal(q('.workspaceMenu').open,false);
  await click(summary);
  await click('House plans',q('.workspaceMenu'));
  assert.equal(q('.workspaceMenu').open,false);
  assert.deepEqual(await count(),before);
});

test('unsupported site geometry never displays reference utility routes',async()=>{
  const plan=bakerJamesFarm();
  plan.features.pop();
  await load(developmentProject(plan));
  await click('Sanitary');
  assert.match(q('.optionEmpty').textContent,/fresh Option 1/);
  assert.equal(q('.trialRoutes'),null);
  await click('Plan');
  assert.ok(q('.devDrawing'));
});

test('unsafe labels are escaped and edited models do not inherit calculations',async()=>{
  const d=farmStarter(farmHouse('H4'));
  d.name='Plan <script>1</script>';
  d.work.model.floors[0].w+=1;
  await load(d);
  await click('Design options');
  assert.match(book(),/unchanged gallery/);
  const html=await printStudy('structure');
  assert.match(html,/&lt;script/);
  await click('Building services');
  assert.ok(q('.optionEmpty'));
  assert.equal(q('.optionBook'),null);
});
