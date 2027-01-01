import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement,StrictMode} from 'react';
import {q,all,click,change,field,turn,until} from './dom.mjs';
import {projectDay,starter} from '../domain/project.js';
import {prepareInput} from '../domain/inputReview.js';

const {createRoot}=await import('react-dom/client');
const {default:ObservedGrades}=await import('../app/observed-grades.jsx');
const panel=()=>q('.observedGrades');
const map=()=>q('.ogPlan');
const select=()=>field(/^Inspect grade triangle/,panel());
const note=()=>q('[role="status"]',panel())?.textContent;
const check=()=>until(()=>note()&&!note().includes('Comparing'));
function mount(t){
  const root=createRoot(q('#root'));
  t.after(()=>turn(()=>root.unmount()));
  return d=>turn(()=>root.render(createElement(StrictMode,null,createElement(ObservedGrades,{d}))));
}
const add=async(d,kind,values,target='')=>(await prepareInput(d,{kind,target,values,
  document:'Survey source',sheet:'C101',page:1,edition:'B',checked:projectDay(),
  reviewer:'Test reader',file:null,digest:null,method:'manual'})).draft;
const boundary=()=>add(starter(),'boundary',{grid:'Test grid · ft',datum:'BM7 · local datum',east:'1000',north:'5000',
  points:'1000 5000\n1200 5000\n1200 4800\n1000 4800'});
const fill='1000 5000 800 801\n1018 5000 800 801\n1000 4988 800 801';
const mixed='1018 4988 800 799\n1018 5000 800 801\n1000 4988 800 801';

test('only a recorded grade source opens the study, with actual plan geometry, datum and worksheet volumes',async t=>{
  const render=mount(t);
  await render(starter());
  assert.equal(panel(),null);
  const base=await boundary();
  await render(base);
  assert.equal(panel(),null);
  const d=await add(base,'grades',{points:fill});
  await render(d);
  await check();
  assert.match(note(),/match the recorded inputs/);
  assert.match(panel().textContent,/BM7 · local datum/);
  assert.match(panel().textContent,/Origin E 1,000 ft · N 5,000 ft/);
  assert.match(panel().textContent,/C101 · B · p. 1/);
  assert.deepEqual(all('.ogTotals b').map(el=>el.textContent),['108 ft²','0 yd³','4 yd³']);
  assert.equal(q('polygon title',map()).textContent,'G1 · Fill');
  const pts=q('polygon',map()).getAttribute('points').split(' ').map(p=>p.split(',').map(Number));
  assert.equal(pts[0][1],pts[1][1]);
  assert.ok(pts[1][0]>pts[0][0]&&pts[2][1]>pts[0][1]);
  assert.equal((pts[1][0]-pts[0][0])/(pts[2][1]-pts[0][1]),1.5);
  assert.equal(all('text',map()).length,3);
  assert.deepEqual(all('tbody tr:last-child td',panel()).map(el=>el.textContent),['0','12','800','801']);
  const two=await add(d,'grades',{points:mixed});
  await render(two);
  await check();
  assert.deepEqual(all('polygon title',map()).map(el=>el.textContent),['G1 · Fill','G2 · Mixed']);
  await change(select(),'G2');
  assert.match(map().getAttribute('aria-label'),/G2 selected/);
  assert.deepEqual(all('tbody tr:first-child td',panel()).map(el=>el.textContent),['18','12','800','799']);
  await click(q('[data-grade="G1"]',map()));
  assert.equal(select().value,'G1');
});

test('changed control, changed cells, deleted triangles and manual rows remain distinct from matched grades',async t=>{
  const render=mount(t);
  const d=await add(await boundary(),'grades',{points:fill+'\n'+mixed});
  const changed=structuredClone(d);
  changed.work.engineering.grades[0].fA=800.25;
  await render(changed);
  await check();
  assert.match(note(),/Recheck/);
  const more=await add(d,'grades',{points:'1030 5000 810 810\n1040 5000 810 810\n1030 4990 810 810'});
  more.inputs.pop();
  await render(more);
  await check();
  assert.match(note(),/Recheck/);
  const removed=structuredClone(d);
  removed.work.engineering.grades.pop();
  await render(removed);
  await check();
  assert.match(note(),/Recheck/);
  const control=structuredClone(d);
  Object.assign(control.work.engineering.boundary,{east:null,grid:'',datum:''});
  control.work.engineering.grades[0].source='';
  await render(control);
  await check();
  assert.match(note(),/Recheck/);
  for(const text of ['Grid missing','Datum missing','Grid origin missing','No worksheet reference'])
    assert.ok(panel().textContent.includes(text));
  const incomplete=structuredClone(d);
  incomplete.work.engineering.grades[0].zA=null;
  await render(incomplete);
  assert.equal(map(),null);
  assert.match(panel().textContent,/Quantities unavailable/);
  const empty=structuredClone(d);
  empty.work.engineering.grades=[];
  await render(empty);
  assert.equal(map(),null);
  assert.match(panel().textContent,/Quantities unavailable/);
});

test('dense meshes keep each triangle selectable without colliding labels',async t=>{
  const render=mount(t);
  const points=Array.from({length:120},(_,i)=>{
    const x=1000+i,y=5000,levels=i?'801 800':'801 801';
    return [x+' '+y+' '+levels,(x+.5)+' '+y+' '+levels,x+' '+(y-.5)+' '+levels].join('\n');
  }).join('\n');
  await render(await add(await boundary(),'grades',{points}));
  await check();
  assert.equal(select().options.length,120);
  assert.equal(all('text',map()).length,0);
  assert.equal(q('polygon title',map()).textContent,'G1 · Unchanged');
  await change(select(),'G120');
  assert.match(select().selectedOptions[0].textContent,/G120 · Cut/);
  assert.match(q('caption',panel()).textContent,/G120/);
});
