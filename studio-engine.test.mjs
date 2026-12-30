// BF-UI and BF-MODEL. Exercise the same Wasm commands as the browser through
// the standalone kit so headless clients can reproduce a studio decision.
import test from 'node:test';
import assert from 'node:assert/strict';
import {blood,describe,frame,render,vector} from './domain/blood.js';
import {modelTypes} from './domain/model.js';
import {currentModel} from './domain/contract.js';
import {starter} from './domain/project.js';

test('Drafts honor the model catalog and reserve IDs across all components',()=>{
  const m=currentModel(starter());
  const draft=k=>JSON.parse(describe('studio_draft',[m,k]));
  const ids=Object.keys(modelTypes).flatMap(k=>m[k].map(r=>r.id));
  for(const [k,fields] of Object.entries(modelTypes)){
    const row=draft(k);
    assert.deepEqual(Object.keys(row),['id',...Object.keys(fields)]);
    assert(!ids.includes(row.id));
    for(const [f,field] of Object.entries(fields)){
      if(field.type==='enum')assert.equal(row[f],field.items[0]);
      if(field.optional)assert.equal(row[f],null);
    }
  }
  const next=draft('walls').id;
  m.openings.push({id:next});
  assert.notEqual(draft('walls').id,next);
  m.walls=[];m.levels.length=1;
  assert.equal(draft('stairs').to,'');
  assert.equal(draft('openings').host,'');
  assert.throws(()=>draft('unknown'),/Invalid Blood/);
});

test('Viewer geometry maintains scale through zoom, pan and pinch',()=>{
  const view=(mode,...args)=>frame('studio_view',[mode,-20,10,600,400,2,0,0,...args],10);
  assert.deepEqual(view(0).slice(3,8),[130,110,300,200,3]);
  assert.deepEqual(view(1,0).slice(0,3),[1,0,0]);
  assert.equal(view(1,14)[0],12);
  assert.deepEqual(view(2,4,180,280).slice(0,3),[4,-50,35]);
  assert.equal(view(3,4,0,1,0)[8],0);
  assert.deepEqual(view(3,3,4,2,0).slice(0,3),[2,-1.5,-2]);
  assert.equal(view(4,30,40,10)[0],10);
  assert.throws(()=>view(4,3,4,0),/Invalid studio/);
  assert.throws(()=>view(1,NaN),/Invalid studio/);
  const distance=site=>render((p,n)=>blood().studio_distance(0,0,5,12,site,p,n));
  assert.equal(distance(true),'13 ft');
  assert.equal(distance(false),'1′ 1″');
});

test('Trace and pins preserve reference units, unknowns, clipping and nearest inch rounding',()=>{
  const trace=(x,y,ref,unit)=>frame('studio_trace',[100,100,0,0,0,4,1,1,x,y,ref,unit,8,100,90],19);
  assert.deepEqual(trace(1,4,10,1).slice(0,7),[-1,4,3,7.5,8,1,6]);
  assert.equal(trace(1,4,10,12)[6],5);
  assert.equal(trace(1,4,1,1)[6],4);
  assert.equal(trace(1,4,0,1)[6],2);
  assert.equal(trace(1,1,1,1)[6],1);
  for(const x of [NaN,-1,Infinity,101]){
    const out=trace(x,4,10,1);
    assert.equal(out[0],3);
    assert.equal(out[5],0);
    assert.equal(out[6],3);
  }
  const pixel=blood().studio_pixel;
  assert.equal(pixel(1,3,0),33.3);
  assert.equal(pixel(5,10,51),26);
  assert.equal(pixel(11,10,50),50);
  assert.equal(pixel(-1,10,0),0);
});

test('Civil diagrams fit corridor radii and exclude incomplete measurements',()=>{
  const sketch=(name,values)=>vector(values,(a,b)=>render((p,n)=>blood()[name](a,b,p,n)));
  const site=sketch('studio_site',[1,3,1,2,0,0,1,0,0,1,
    0,0,2,0,2,2,0,2, 0,1,2,3,4,5,1, 99,0,NaN,7,2,1,0,
    1,2,5,8,3,0,1, 0,9,NaN,1,0,1,0]);
  assert.equal(site.match(/<polygon /g).length,3);
  assert.equal(site.match(/<line /g).length,2);
  assert.match(site,/stroke-width="6"/);
  assert.doesNotMatch(site,/NaN|Infinity/);
  const beam=sketch('studio_beam',[12,1024.5,3,12]);
  assert.match(beam,/1,024.5 lb\/ft/);
  assert.match(beam,/3 lb</);
  assert.match(sketch('studio_beam',[NaN,NaN,NaN,NaN]),/Reaction B/);
});

test('An offline source query keeps the same records, linked IDs and open counts as review',async()=>{
  const {selectSources}=await import('./domain/standards.js');
  const source={id:'IRC',title:'Example',authority:'Agency',edition:'2020',reference:'C',stages:['Project brief']};
  const findings=[{id:'IN-16',state:'pass',sources:['IRC']},{id:'IN-17',state:'unknown',sources:['IRC']}];
  const catalog={sources:[source],findings};
  assert.deepEqual(selectSources(catalog,' in-17 ','Project brief',true),[{source,pending:1,findings}]);
  assert.deepEqual(selectSources(catalog,'','Closed',false),[]);
  assert.deepEqual(selectSources(catalog,'not a check','',false),[]);
  assert.deepEqual(selectSources({...catalog,findings:findings.slice(0,1)},'irc','',true),[]);
});

test('Review inputs reject non-finite measurements, unknown IDs, missing sources and invalid dates',async()=>{
  const {coord,validateCoord}=await import('./domain/contract.js');
  const work=coord(starter());
  const reading={basis:'a'.repeat(64),reference:'📐',value:null,exception:true};
  work.code.readings.hall=reading;
  for(const day of ['0000-02-29','2000-02-29','2024-12-31']){
    work.code.asOf=day;
    assert.doesNotThrow(()=>validateCoord(work));
  }
  work.code.asOf='2100-02-29';
  assert.throws(()=>validateCoord(work),/Invalid scope/);
  work.code.asOf='';
  for(const value of [undefined,NaN,Infinity,-Infinity,-1,10001,'34',true]){
    reading.value=value;
    assert.throws(()=>validateCoord(work),/measurement/);
  }
  reading.value=10000;
  reading.reference='x'.repeat(178)+'📐';
  validateCoord(work);
  for(const text of [' t ','　','x'.repeat(179)+'📐']){
    reading.reference=text;
    assert.throws(()=>validateCoord(work),/measurement/);
  }
  reading.reference='Source';
  work.code.documents={construction:{set:'missing',page:3}};
  assert.throws(()=>validateCoord(work),/indexed plan/);
  work.code.documents={};
  work.code.rooms={A:{type:'bedroom',basis:reading.basis,reference:'AB',window:[null,.01,0]}};
  validateCoord(work);
  work.code.rooms.A.window[2]=NaN;
  assert.throws(()=>validateCoord(work),/inches/);
});

test('Plan navigation respects unindexed pages, retired editions and links across sets',()=>{
  const sets=[{file:{id:'b'},replaces:'a',title:'new',edition:'2',date:'2026-01-02',pages:[{code:'a-101',title:'upper',page:5}]},
    {file:{id:'a'},title:'issue',edition:'1',pages:[{code:'a.101',title:'floor',page:9},{code:'b',title:'site',page:3}]}];
  const page=(choice,q)=>JSON.parse(describe('studio_pages',[sets,choice,q,[['a',6],['a',9],['b',6]]]));
  const off=page({id:'a',page:6},'A'.toLowerCase()+' 101');
  assert.deepEqual(off,{activeIndex:1,page:6,old:true,index:-1,prev:3,next:9,term:true,tickets:[0],groups:[[0,[0]],[1,[0]]],total:2});
  assert.equal(page(null,'').page,5);
  assert.equal(page({id:'gone'},'no match').total,0);
});

test('Ticket search filters the latest rows without hiding hold counts',()=>{
  const rows=[{kind:'issue',ticket:2,title:'door',active:true,status:'hold',stale:true},
    {kind:'issue',ticket:1,title:'wall',active:false,status:'closed',sheet:{code:'a-101'}},
    {kind:'permit',ticket:3,title:'filing',active:true,status:'open'}];
  const show=(scope,query='',kind='all')=>JSON.parse(describe('studio_tickets',['field',scope,kind,query,{issue:'issue'},rows]));
  assert.deepEqual(show('all','a.101'),{indices:[1],local:2,openCount:1,hold:1});
  for(const s of ['hold','open','recheck'])assert.deepEqual(show(s).indices,[0]);
  assert.deepEqual(show('closed').indices,[1]);
  assert.deepEqual(show('all','','permit').indices,[]);
});

test('Native calibration controls keep untrusted labels as text and apply only a changed dimension',()=>{
  const renderView=patch=>JSON.parse(describe('calibration_view',{w:500,h:500,known:'2',target:'width',unit:1,
    points:[[0,0],[5,0],[2,3],[2,8]],current:240,file:true,labels:{width:'<img src=x>'},
    values:[-1,5,5,241,241,1,6,1,1,1,1,0,0,1,0,1,1,1,1],...patch}));
  const tree=renderView({});
  assert(tree.flat(Infinity).includes('<img src=x>'));
  assert.equal(tree.at(-1)[2][1].disabled,false);
  assert.equal(renderView({values:[-1,5,5,240,240,1,5,...Array(12).fill(0)]}).at(-1)[2][1].disabled,true);
  assert.throws(()=>renderView({target:'scope'}),/Invalid Blood/);
});

import {verifier} from './domain/verify.js';
import {progress,stages} from './domain/stages.js';
import {fields,observations,tasks} from './domain/project.js';

function leaves(view,data){
  return JSON.parse(describe(view,data)).flat(Infinity);
}
const dialog=(dialog,data={})=>leaves('studio_dialog',{dialog,...data});
const actions=view=>view.filter(n=>n.click).map(n=>n.click);

test('Inspector and schedule retain rounded dimensions, floor identity and parcel uncertainty',()=>{
  const d=starter(),report=verifier()(d,'');
  const show=(sheet,part='',r=report)=>leaves('panel_inspector',{p:d.p,report:r,sheet,part});
  assert(show(1).includes('—'));
  assert(show(1,'',{lot:{valid:false},checks:[]}).includes('Invalid'));
  assert(show(0,'porch').includes('24′ × 6′ 0″'));
  assert(show(0).includes(report.footprint.toLocaleString('en-US')+' ft²'));
  assert(show(5,report.upper[0].id).some(n=>typeof n==='string'&&n.includes('Nominal area')));
  assert(show(3,'stair').includes('Riser height'));
  assert(show(2).includes('Ridge above floor'));
  assert.equal(actions(dialog('schedule',report)).filter(v=>v==='upper').length,report.upper.length);
  assert(dialog('ranges',{fields}).includes('648–864 in'));
  assert(actions(show(0,'',{...report,checks:[{state:'pass'}]})).includes('panel'));
});

test('Native priorities preserve source indices and disclose historical evidence',()=>{
  const checks=['pass','review','unknown','fail','unimplemented','fail'].map((state,i)=>({id:'c'+i,title:'<i>',state,evidenceDesign:'earlier'}));
  const list=filter=>leaves('panel_findings',{filter,checks,hash:'current'});
  const indices=filter=>list(filter).filter(n=>n.click==='check').map(n=>n.arg);
  assert.deepEqual(indices('all'),[3,5,2,1,4,0]);
  assert.deepEqual(indices('manual'),[2,1,4]);
  assert(list('manual').includes('Recheck · Missing input · c2'));
  assert.throws(()=>leaves('panel_findings',{checks:[{state:'unrecognized'}]}));
  const finding={...checks[3],patch:{risers:16}};
  assert(dialog('check',{finding,risers:15,rise:126,tread:10,run:140}).includes('7.875″'));
  assert(!actions(dialog('check',{finding,custom:true})).includes('apply'));
});

test('Stage navigation prioritizes blocked work, shows the correct sheet and isolates edited geometry',()=>{
  const d=starter(),hash='current';
  d.records={brief:{basis:hash,blocked:true}};
  const log=progress(d,hash,verifier()(starter(),hash));
  const destinations={concept:'Concept',model:'Building',field:'Field log'};
  const move=(event,value,state={})=>JSON.parse(describe('studio_route',{state,event,value,destinations}));
  for(const [stage,{summary}] of stages.entries()){
    const view=leaves('panel_stages',{states:log.states,stage,summary});
    assert(view.includes(summary));
    assert.equal(move('stage',stage).sheet,[0,1,0,1,0,0,3,0][stage]);
  }
  assert.throws(()=>move('stage',-1));
  const form=move('open','task',move('sheet',5,move('reset',true)));
  assert.equal(form.caption,'Document evidence');
  assert.equal(move('close',null,form).sheet,5);
  assert.equal(move('go','invalid',form).tab,'model');
  assert.equal(move('go','field',form).tab,'field');
  assert.throws(()=>move('open','unexpected'));
  const link=(project,view,sheet)=>JSON.parse(describe('studio_link',{projects:['first','second'],project,view,sheet,destinations,
    sheets:['A101','C101','A201','A301','A901','A102']}));
  assert.deepEqual(link('unlisted','__proto__','C101'),{id:'first',view:'',sheet:1});
  assert.deepEqual(link('second','field','???'),{id:'second',view:'field',sheet:-1});
  const layout=(sheet,custom)=>leaves('studio_layout',{log,tab:'concept',panel:'model',stage:2,sidebar:true,sheet,custom});
  assert(layout(0,true).includes('Edited building'));
  assert(!layout(1,true).includes('Edited building'));
  assert(layout(0,false).some(n=>n.name==='issue'));
  assert(dialog('overview',{log}).includes('Resolve first'));
  for(const name of ['sheet','drawings','cad','bim','handover']){
    assert(actions(dialog('export',{issued:1})).includes(name));
    assert(!actions(dialog('export',{custom:true})).includes(name));
  }
  assert.throws(()=>dialog('unexpected'));
});

test('Native revision review distinguishes absent records, preserves notices and rejects invalid file IDs',()=>{
  const old=starter(),draft=starter();
  draft.records={brief:{basis:'next'}};
  const view=dialog('compare',{old,draft,tasks,diffs:[],before:4,after:2});
  assert(view.includes('4 → 2'));
  assert(view.includes('1'));
  assert(dialog('projects',{rows:[{title:'<svg>',rev:4}]}).includes('<svg>'));
  assert(dialog('history',{rows:[{rev:2,reason:'x'}]}).includes('Rev. 2 · x'));
  assert(dialog('save',{summary:{pass:2,fail:3},total:9}).some(n=>n.click==='apply'&&n.disabled));
  for(const id of ['boundary','civil','access','final']){
    const task={id},form={by:'owner',basis:'older',note:'review'};
    const data={task,form,hash:'new',observations:observations[id],risers:16};
    assert(dialog('task',data).some(n=>typeof n==='string'&&n.includes('design changed')));
    assert.throws(()=>dialog('task',{...data,form:{...form,file:{id:'../other'}}}));
  }
  for(const mode of ['brief','new','discard','help','inspiration','agent','intake','parcel'])assert(dialog(mode,{form:{}}).length);
  const proposal={changes:[{kind:'wall',id:'W',properties:[{key:'w',before:3,after:4}]}],
    checks:[{title:'a',detail:'b',state:'fail'}],effects:[{id:'a',before:'pass',after:'fail'}]};
  assert(dialog('replace',proposal).some(n=>typeof n==='string'&&n.includes('w 3 → 4')));
  assert(dialog('patch',proposal).includes('a · pass → fail'));
});

test('Recording a flight preserves decimal inches and stale basis until confirmation',()=>{
  const today='2026-12-30',basis='a'.repeat(64);
  const fresh=JSON.parse(describe('studio_task',{today}));
  assert.deepEqual(fresh.measures,{risers:'',treads:''});
  const record={by:'Technician',note:'Field measurement',date:today,file:null,basis,readings:{risers:[7,7.125],treads:[10]}};
  const task=JSON.parse(describe('studio_task',{today,record}));
  assert.equal(task.measures.risers,'7, 7.125');
  assert.deepEqual(task.form,record);
  const save=(risers,treads,form=record)=>JSON.parse(describe('studio_record',{task:'final',today,form,measures:{risers,treads}}));
  assert.deepEqual(save('7. ; 7.125','10.').details,record);
  assert.equal(save('','').details.readings,undefined);
  for(const invalid of ['1e1,7','-7,7','7,7,','7,,0','7,,','7;7.8.9','7 7 7'])assert.match(save(invalid,'10').error,/positive riser/);
  assert.match(save('7,7','10',{...record,date:'2026-12-31'}).error,/through today/);
  assert.match(save('7,7','10',{...record,by:' '}).error,/responsible person/);
});

test('Agent input and draft examples enforce the same editable dimensions as the CLI',()=>{
  const d=starter(),identity={project:'sample',base:2,design:'a'.repeat(64),model:d.p};
  const preview=data=>JSON.parse(describe('studio_agent',{...identity,example:true,...data}));
  assert.deepEqual(preview({custom:false}).changes,{risers:16});
  assert.deepEqual(preview({custom:true}).changes,{x:85});
  assert.deepEqual(preview({custom:true,stair:{id:'S1',risers:16}}).objects,[{collection:'stairs',id:'S1',changes:{risers:17}}]);
  assert.throws(()=>preview({design:''}));
  const packet=JSON.parse(describe('studio_agent',{...identity,custom:false,fields,building:currentModel(d),
    jurisdiction:d.jurisdiction,checks:[],standards:{},policy:'test',records:{brief:'private'}}));
  assert.equal(packet.records,undefined);
  assert.deepEqual(Object.keys(packet.fields),['width','depth','split','hall','porch','pitch','rise','risers','tread','x','y']);
  const editable=keys=>wire(JSON.stringify(keys),(p,n)=>blood().studio_editable(p,n,true));
  assert.equal(editable(['x','front']),1);
  assert.equal(editable(['x','width']),0);
});

import {text as wire} from './domain/blood.js';
test('Studio intake limits and parcel changes invalidate stale site readings',()=>{
  for(const [kind,max] of Object.entries({evidence:12582912,project:4500000,building:1500000,parcel:500000})){
    const check=size=>wire(kind,(p,n)=>render((q,m)=>blood().studio_file(p,n,size,q,m)));
    assert.equal(check(max),'');
    assert(check(max+1));
    assert(check(NaN));
  }
  const patch=JSON.parse(describe('studio_parcel',{lot:{lotW:100,lotD:90,points:[],startZ:999},width:720,depth:480}));
  assert.equal(patch.x,20);
  assert.equal(patch.y,25);
  for(const key of ['side','front','rear','accuracy','startZ','endZ','run'])assert.equal(patch[key],null);
  const dimension=(field,current)=>leaves('studio_dimension',{field,current,label:fields[field][0],unit:fields[field][1],value:String(current)});
  assert(dimension('width',720).includes('60′ 0″'));
  const adjustments=dimension('risers',15).filter(n=>n.click==='adjust');
  assert.deepEqual(adjustments.map(n=>n.arg),[14,16]);
  assert.throws(()=>leaves('studio_dimension',{field:'unrecognized',current:0}));
});
