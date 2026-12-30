// BF-UI and BF-FIELD. Inspect the same typed views consumed by React in
// the offline kit. No file contents, network transport or browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {blood,describe} from './domain/blood.js';
const view=(name,data)=>JSON.parse(describe(name,data));
const hash='a'.repeat(64),id='00000000-0000-4000-8000-000000000001';
const caption='</button><script>unsafe()</script>';
const file={id,name:caption,digest:'f'.repeat(64)};
const sheet={page:3,code:'A101',title:'floor plan'};
const plan={file,pages:[sheet],title:caption,date:'2025-01-01',basis:hash,edition:'One'};
const event={id:1,ticket:1,title:caption,owner:'Reviewer',date:'2025-01-02',due:'2025-01-03',status:'hold',
  plan:id,page:3,pin:[10,40],reference:'External',kind:'issue',file,basis:hash,note:caption,sheet,active:true};
const rows=[event],plans=[plan],data={plans,events:rows};
const nodes=tree=>typeof tree==='string'?[]:[tree,...tree.slice(2).flatMap(nodes)];
const labels=tree=>typeof tree==='string'?tree:tree.slice(2).map(labels).join('');
const clicked=(tree,action)=>nodes(tree).find(([,props])=>props.click===action)?.[1];

test('Review and field queues separate records and preserve labels as text nodes',()=>{
  const show=tab=>{
    return view('field_queue_view',{tab,rows,query:'',type:'all',scope:'all',
      result:view('studio_tickets',[tab,'all','all','',{},rows])});
  };
  const field=show('field'),office=show('reviews');
  assert(labels(field).includes(caption));
  assert.equal(clicked(field,'open').arg,1);
  assert(!nodes(field).some(([tag])=>tag==='script'));
  assert(!labels(office).includes(caption));
  assert(labels(office).includes('No reviews or permits recorded'));
  assert(labels(office).includes('Permit record'));
  assert(!labels(office).includes('Field discrepancy'));
});

test('Edition, search and preview use indexed sheets and generated event arguments',()=>{
  const input={plans,hash,query:'floor',today:'2025-01-03',fileCount:16,
    result:view('studio_pages',[plans,{id,page:3},'floor',[[id,3]]])};
  const list=view('field_index_view',input);
  assert.equal(clicked(list,'add').disabled,true);
  assert.equal(clicked(list,'show').arg,'0/3');
  assert.equal(clicked(list,'show')['aria-current'],'page');
  const preview=view('field_preview_view',{...input,plan,linked:rows,pins:true});
  assert.equal(clicked(preview,'open').arg,1);
  assert(clicked(preview,'issue'));
  const edition=view('field_edition_view',{...input,replaces:id,locked:true});
  assert.match(labels(edition),/Prior sheets stay accessible/);
  assert.equal(clicked(edition,'cancel').disabled,true);
  assert.equal(blood().studio_pixel(25,100,0),25);
  assert.equal(blood().field_upload(12,true,false),2);
  assert.equal(blood().field_upload(12582912,true,true),0);
});

test('Field updates retain history but require fresh evidence on review closure',()=>{
  const previous={...event,status:'closed',kind:'permit'};
  const form=view('field_form_seed',{previous,initial:{},today:'2025-01-03',tab:'reviews'});
  assert.equal(form.status,'open');
  assert.equal(form.reference,'');
  assert.deepEqual(form.pin,[10,40]);
  const draw=record=>view('field_event_view',{form:{...form,status:'closed'},data:record,
    tab:'reviews',previous,files:[file],chosen:'upload',hash,error:'Retry'});
  const tree=draw(data);
  assert.match(labels(tree),/Source file · Required/);
  assert.match(labels(tree),/never authorizes work/);
  assert.match(labels(tree),/10% across · 40% down/);
  assert(labels(tree).includes(caption));
  const links=nodes(tree).filter(([tag])=>tag==='a');
  assert.equal(links.length,3);
  assert(links.every(([,props])=>props.href.startsWith('/api/files?id='+id)));
  const unsafe=draw({...data,events:[{...event,file:{id:'javascript:unsafe()'}}]});
  assert(!JSON.stringify(unsafe).includes('javascript:'));
  assert(!nodes(tree).some(([,props])=>Object.hasOwn(props,'dangerouslySetInnerHTML')));
});

test('Private export controls depend on a design reference and preserve archive progress',()=>{
  const room=view('field_room_view',{mode:'read',tab:'plans',notice:true,files:1,entries:1});
  assert.equal(clicked(room,'report').disabled,true);
  assert(labels(room).includes('unencrypted ZIP'));
  const progress=view('field_archive_view',{hash,current:1,total:2,locked:true});
  assert(labels(progress).includes('Verifying 1 of 2'));
  assert.equal(clicked(progress,'save').disabled,true);
  assert.throws(()=>view('field_room_view',{mode:'approve'}));
});

test('Draft transitions preserve only evidence linked to an unchanged sheet',()=>{
  const append=patch=>view('field_append',{events:rows,patch,today:'2025-01-03'});
  const {defaults}=append({ticket:1});
  assert.equal(defaults.plan,id);
  assert.deepEqual(defaults.pin,[10,40]);
  assert.equal(defaults.file,null);
  assert.equal(defaults.reference,'');
  assert.equal(append({ticket:1,page:2}).defaults.pin,null);
  assert.equal(append({ticket:1,plan:null}).defaults.page,null);
  assert.match(append({basis:hash}).error,/Unknown/);
  assert.match(append({ticket:2}).error,/does not exist/);
  const change=(action,value,axis,pin=event.pin)=>view('field_location',{action,value,axis,pin,plans});
  assert.deepEqual(change('plan',id),{plan:id,page:3,pin:null});
  assert.deepEqual(change('plan',''),{plan:null,page:null,pin:null});
  assert.deepEqual(change('page','4'),{page:4,pin:null});
  assert.deepEqual(change('toggle'),{pin:null});
  assert.deepEqual(change('toggle',null,null,null),{pin:[50,50]});
  assert.deepEqual(change('pin','',0),{pin:['',40]});
  assert.deepEqual(change('pin',81.5,1),{pin:[10,81.5]});
});

test('The upload preflight distinguishes plan headers, new files, reuse and no attachment',()=>{
  const fileRecord={...file,name:'ok.pdf',type:'application/pdf',size:12};
  const stage=data=>view('field_stage',{files:[fileRecord],...data});
  assert.deepEqual(stage({chosen:''}),{upload:false,file:null});
  assert.match(stage({chosen:'upload'}).error,/Choose a file/);
  assert.match(stage({chosen:'missing'}).error,/Choose an existing file/);
  assert.deepEqual(stage({chosen:id}),{upload:false,file:fileRecord});
  assert.match(stage({pdf:true,size:12,header:'%BAD-'}).error,/header/);
  assert.equal(stage({pdf:true,size:12,header:'%PDF-'}).normalize,true);
  assert.equal(stage({pdf:true,size:12,header:'%PDF-',type:'application/pdf'}).normalize,false);
  assert.equal(stage({size:12582912}).upload,true);
  assert.match(stage({size:12582913}).error,/up to 12 MB/);
  assert.match(labels(view('field_picker',{name:'1.pdf',size:1048576})),/1.00 MB · Replace file/);
  assert.match(labels(view('field_picker',{pdf:true})),/Choose a PDF/);
});
