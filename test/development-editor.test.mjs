import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {q,btn,click,field,change,aria,all,turn} from './dom.mjs';
import {developmentLimits} from '../domain/development.js';

const {createRoot}=await import('react-dom/client');
const {default:Editor}=await import('../app/development-editor.jsx');
const owner=crypto.randomUUID(),first=crypto.randomUUID(),second=crypto.randomUUID();
const projects=[owner,first,second].map((project,i)=>({project,title:['Plan','Orchard','Meadow'][i],rev:3}));
const line={id:'road',kind:'road',name:'Grove Lane',width:null,points:[[0,1],[10,1]],notes:''};
const lot={id:'l1',kind:'lot',name:'Lot one',project:null,padZ:null,points:[[0,0],[10,0],[0,10]],notes:''};
const panel=()=>q('.devEditor');
const text=()=>panel().textContent;

// Run in the same DOM and Wasm environment as the workspace. Keep an
// independent feature selection to exercise unavailable private links too.
async function mount(t,feature,others=[],options={}){
  const root=createRoot(q('#root'));
  t.after(()=>turn(()=>root.unmount()));
  const log={editing:[],previews:[]};
  const actions={
    onEditing:value=>log.editing.push(value),onPreview:points=>log.previews.push(points),
    onCancel:()=>{log.cancelled=true},onDelete:id=>{log.deleted=id},
    onSave:value=>{log.saved=value},onOpen:id=>{log.opened=id},
    onCreate:row=>{log.created=row},...options
  };
  const plan={name:'Oak Park',features:feature.id?[feature,...others]:others};
  await turn(()=>root.render(createElement(Editor,{feature,plan,projects,project:owner,...actions})));
  return log;
}

test('new centerline previews complete coordinates, validates all inputs and stages one feature',async t=>{
  const log=await mount(t,{...line,id:''});
  assert.deepEqual(log.editing,[true]);
  assert.equal(btn('Remove point 1').disabled,true);
  await click('Add point');
  assert.equal(aria('East 3 (ft)').value,'');
  await change(aria('East 3 (ft)'),20.25);
  assert.deepEqual(log.previews,[null,null]);
  await change(aria('South 3 (ft)'),5);
  assert.deepEqual(log.previews.at(-1),[[0,1],[10,1],[20.25,5]]);
  await click('Remove point 2');
  await change(field('Road width (ft)'),0);
  await change(field('Feature name'),'  Spruce  ');
  await change(field('Notes'),'  See C2\nLine 2  ');
  await click('Add to plan');
  assert.match(q('[role="alert"]').textContent,/width/);
  assert.equal(log.saved,undefined);
  assert.equal(field(/^Notes/).maxLength,developmentLimits.notes);
  await change(field('Road width (ft)'),18.5);
  await click('Add to plan');
  assert.match(log.saved.id,/^[a-f0-9-]{36}$/);
  assert.deepEqual(log.saved,{...line,id:log.saved.id,width:18.5,name:'Spruce',notes:'See C2\nLine 2',points:[[0,1],[20.25,5]]});
  assert.equal(log.previews.at(-1),null);
  assert.deepEqual(log.editing,[true,false]);
});

test('cancelling a new electric run discards the preview and clears selection',async t=>{
  const points=Array.from({length:developmentLimits.points},(_,i)=>[i,0]);
  const log=await mount(t,{id:'',kind:'electric',name:'Feed',points,notes:''});
  assert.equal(btn('Add point').disabled,true);
  await change(aria('East 1 (ft)'),-1);
  await click('Cancel');
  assert.equal(log.cancelled,true);
  assert.equal(log.saved,undefined);
  assert.equal(log.previews.at(-1),null);
});

test('cancel preserves the selected road, deletion requires explicit confirmation',async t=>{
  const log=await mount(t,{...line,notes:'Utility crossing pending'});
  assert.match(text(),/Length10 ftRoad widthUnknown/);
  assert.match(text(),/Utility crossing pending/);
  await click('Edit feature');
  await change(field('Feature name'),'New name');
  await click('Cancel');
  assert.match(text(),/Grove Lane/);
  assert.equal(log.cancelled,undefined);
  await click('Clear selection');
  assert.equal(log.cancelled,true);
  await click('Delete feature');
  await click('Keep feature');
  assert.equal(log.deleted,undefined);
  await click('Delete feature');
  await click('Remove from plan');
  assert.equal(log.deleted,line.id);
});

test('lot links exclude the current plan and other linked homes, and keep zero elevations',async t=>{
  const other={...lot,id:'l2',project:second,points:[[10,0],[20,0],[20,10]]};
  const log=await mount(t,lot,[other]);
  assert.match(text(),/Area50 ft²/);
  await click('Create home');
  assert.equal(log.created,lot);
  await click('Edit feature');
  assert.equal(btn('Remove point 3').disabled,true);
  const select=field(/^Home project/);
  assert.deepEqual(all('option',select).map(row=>row.value),['',first]);
  await change(select,first);
  await change(field('Pad elevation (ft)'),0);
  await click('Apply changes');
  assert.deepEqual(log.saved,{...lot,project:first,padZ:0});
});

test('an existing home can be opened and unlinked without modifying its data',async t=>{
  const log=await mount(t,{...lot,project:first,padZ:10});
  assert.match(text(),/OrchardLast seen · Revision 3/);
  assert.match(text(),/latest saved home in a new tab/);
  await click('Open home');
  assert.equal(log.opened,first);
  await click('Edit feature');
  await change(field(/^Home project/),'');
  await change(field('Pad elevation (ft)'),'');
  await click('Apply changes');
  assert.deepEqual(log.saved,lot);
});

test('unavailable links cannot be opened and may be replaced',async t=>{
  const log=await mount(t,{...lot,project:crypto.randomUUID()});
  assert.match(text(),/Home unavailable/);
  assert.doesNotMatch(text(),/Open home/);
  await click('Edit feature');
  const select=field(/^Home project/);
  assert.equal(select.selectedOptions[0].disabled,true);
  await change(select,second);
  await click('Apply changes');
  assert.equal(log.saved.project,second);
});

test('new home creation is optional',async t=>{
  await mount(t,lot,[],{onCreate:undefined});
  assert.doesNotMatch(text(),/Create home/);
  assert.match(text(),/No linked home/);
});

test('example preview keeps lot measurements visible without editing or creating a home',async t=>{
  const log=await mount(t,lot,[],{readOnly:true});
  assert.match(text(),/Area50 ft²/);
  assert.deepEqual(all('button',panel()),[btn('Clear selection')]);
  await click('Clear selection');
  assert.equal(log.cancelled,true);
});

test('sewer slopes stay unknown without endpoint data',async t=>{
  await mount(t,{kind:'sewer',id:'s',name:'Gravity main',points:line.points,startZ:null,endZ:0,notes:''});
  assert.match(text(),/Start invertUnknownEnd invert0 ftAverage slopeUnknown/);
});

test('average slope follows grade direction',async t=>{
  const grade={kind:'grade',id:'g',name:'Transect',points:line.points,startZ:12,endZ:11,notes:''};
  await mount(t,grade);
  assert.match(text(),/Average slope-10 %/);
});

test('small slopes keep their direction',async t=>{
  const grade={kind:'grade',id:'g',name:'Transect',points:line.points,startZ:0.00001,endZ:0,notes:''};
  await mount(t,grade);
  assert.match(text(),/Average slope-0\.0001 %/);
});

test('retention volumes remain unknown where there is no drainage study',async t=>{
  const basin={kind:'retention',id:'r',name:'Basin',points:lot.points,storage:null,required:null,notes:''};
  await mount(t,basin);
  assert.match(text(),/Area50 ft²Planned storageUnknownRequired storageUnknown/);
});
