// BF-FIELD, BF-MODEL and BF-UI. Exercise the offline controls with the
// same simulated readings and marker locations as the browser exercises.
import test from 'node:test';
import assert from 'node:assert/strict';
import {blood,bytes,describe,frame,text,vector,render} from './domain/blood.js';
const read=(name,data)=>JSON.parse(describe(name,data));
const enabled=(busy,locked,hash)=>text(hash,(p,n)=>blood().measurement_enabled(busy,locked,p,n));
const edit=(current,key,value)=>read('measurement_edit',{current,key,value});
const change=(key,input)=>JSON.parse(text(key,(p,n)=>vector(input,(v,l)=>
  render((o,m)=>blood().trace_change(p,n,v,l,o,m),128))));
const labels=tree=>typeof tree==='string'?tree:tree.slice(2).map(labels).join('');
const hash='a'.repeat(64);

test('As-built controls clear stale dimensions and permit only a new open review',()=>{
  assert.equal(enabled(false,false,hash),1);
  assert.equal(enabled(true,false,hash),0);
  assert.equal(enabled(false,true,hash),0);
  assert.equal(enabled(false,false,'unverified'),0);
  let input=edit({},'reset');
  input=edit(input,'id','F1');
  input=edit(input,'key','width');
  input=edit(input,'observed','711.875');
  input=edit(input,'tolerance','.125');
  input=edit(input,'date','2025-01-01');
  input=edit(input,'by','Reviewer');
  const update=edit(input,'key','depth');
  assert.deepEqual([update.observed,update.tolerance],['','']);
  assert.equal(edit(input,'id','F2').key,'');
  const saved=edit(input,'saved');
  assert.equal(saved.id,'F1');
  assert.equal(saved.by,'Reviewer');
  assert.equal(saved.observed,'');
  const choices=[{id:'F1',label:'Floor',name:'Site',dimensions:[{key:'width',label:'Width',value:712}]}];
  const view=read('measurement_view',{choices,input,today:'2025-01-02',enabled:true,
    comparison:{state:'within',difference:'-0.125'}});
  assert.match(labels(view),/Model 712 in · Difference -0.125 in/);
  assert.match(labels(view),/Open as-built review/);
  assert.throws(()=>edit(input,'approval','true'));
});

test('Calibration preserves A–B across target changes and limits overlays to usable points',()=>{
  const edit=data=>read('trace_edit',data);
  const blank=edit({mode:'reset'});
  const click=edit({mode:'place',points:blank.points,index:0,width:400,height:300,w:800,h:600,x:5,y:5});
  assert.deepEqual(click.points[0],[10,10]);
  const points=[[10,10],[110,10],[10,200],[742,200]];
  const retarget=edit({mode:'target',points,target:'depth',reference:100});
  assert.deepEqual(retarget.points,[[10,10],[110,10],['',''],['','']]);
  assert.equal(retarget.active,2);
  const entry=edit({mode:'point',points,index:3,value:'15'});
  assert.deepEqual(entry.points[1],[110,'15']);
  const input=[800,600,...points.flat(),100,1,360,900,720];
  const values=frame('studio_trace',input,19);
  const overlay=read('trace_overlay',{values,zoom:2,active:-1});
  assert.equal(overlay.width,'200%');
  assert.equal(overlay.markers.length,4);
  assert.equal(overlay.markers[3].letter,'D');
  assert.equal(overlay.markers[3].left,-27);
  assert.equal(overlay.lines.length,4);
  assert.deepEqual(change('width',input),{width:732});
  assert.equal(change('approval',input),null);
  assert.equal(change('width',[...input.slice(0,-1),732]),null);
  const preview=read('calibration_view',{known:'100',target:'width',unit:1,labels:{width:'Width'},lo:360,hi:900,
    current:720,points,active:-1,values,zoom:2,file:true,w:800,h:600});
  assert.match(labels(preview),/Apply 732/);
});

test('Local raster detection uses the image prefix irrespective of the extension',()=>{
  for(const [input,kind] of [[Buffer.from([255,216,255]),3],[Buffer.from([137,80,78,71,13,10,26,10]),2],
    [Buffer.from('RIFF....WEBP'),4],[Buffer.from('%PDF-'),0],[Buffer.from('RIFF....'),0]]){
    assert.equal(bytes(input,blood().trace_raster),kind);
  }
});
