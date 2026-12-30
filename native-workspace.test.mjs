import test from 'node:test';
import assert from 'node:assert/strict';
import {describe} from './domain/blood.js';

// Inspect the same declarative view trees consumed by React. A text leaf
// is never a control and data cannot register a handler or inject markup.
function view(name,packet){
  const nodes=[];
  function visit(node){
    if(typeof node==='string')return node;
    const [tag,props,...children]=node;
    assert.ok(!Object.hasOwn(props,'dangerouslySetInnerHTML'));
    const item={tag,...props};
    nodes.push(item);
    item.text=children.map(visit).join('');
    return item.text;
  }
  const text=visit(JSON.parse(describe(name,packet)));
  return {nodes,text,one:action=>nodes.find(n=>[n.click,n.change].includes(action))};
}

const destinations={concept:'Concept',overview:'Overview',model:'Building',code:'Code review',plans:'Plan room',reviews:'Reviews',field:'Field log',engineering:'Engineering',civil:'Civil'};
const city='City of Noblesville';
const link='https://studio.example';
const id='f4bdaeb7-ce71-43a0-a214-bdd99029718f';
const checks=[
  {id:'PASS',state:'pass',area:'model',title:'Wall',detail:'Valid',url:link},
  {id:'LOST',state:'unknown',area:'plans',title:'Missing sheet',detail:'TBD',category:'site',conditional:true},
  {id:'STAIR',state:'fail',area:'code',title:'Riser',ref:'R311',detail:'Adjust clearances',input:'railOne.ST1'},
  {id:'HOLD',state:'review',area:'code',title:'Follow up',url:'javascript:alert(1)',ref:'Check'},
  {id:'LIMIT',state:'unimplemented',area:'model',title:'Load paths'},
  {id:'OTHER',state:'pending',area:'plans',title:'Draft'}
];
test('BF-TRACE overview preserves severity order, scope counts and applicable destinations',()=>{
  const gate={name:'Permit',blockers:['LOST','STAIR','HOLD'],missing:['application']};
  const read=more=>view('worksheet_view',{checks,gates:[gate],destinations,labels:{application:'Application'},...more});
  const all=read({});
  const codes=tree=>tree.nodes.filter(n=>n.className==='wsItem').map(n=>checks.find(c=>n.text.includes(c.id)).id);
  assert.deepEqual(codes(all),['OTHER','STAIR','LOST','HOLD','LIMIT','PASS']);
  assert.ok(all.nodes.some(n=>n.arg==='code'&&n.text==='Document links'));
  assert.deepEqual(all.nodes.filter(n=>n.href).map(n=>n.href),[link]);
  const partial=read({gate:0,area:'code',q:'  r311  '});
  assert.deepEqual(codes(partial),['STAIR']);
  assert.equal(partial.one('record').arg,'application');
  assert.match(partial.text,/Manual review · 1/);
  assert.deepEqual(codes(read({gate:0,filter:'unknown'})),['LOST']);
  assert.match(read({q:'unmatched'}).text,/No matching findings/);
  assert.throws(()=>read({gate:1}));
});

test('BF-UI workspace selects panels and preserves the no-release warning',()=>{
  for(const [tab,panels] of Object.entries({overview:['overview'],code:['code'],model:['model'],civil:['engineering'],
    field:['asbuilt','field'],reviews:['exchange','field'],plans:['field']})){
    const state=view('workspace_view',{destinations,tab,rev:8,prefix:'abcd',locked:true,custom:true});
    assert.match(state.text,/No construction releaseRev. 8/);
    assert.ok(state.nodes.some(n=>n['aria-current']==='page'&&n.disabled&&n.arg===tab));
    for(const name of panels)assert.ok(state.nodes.some(n=>n.tag==='slot'&&n.name===name));
    if(tab==='model')assert.ok(state.one('reset'));
  }
  assert.match(view('workspace_view',{destinations,tab:'model',dirty:true}).text,/Unsaved changes.*Linked to the concept/);
  assert.throws(()=>view('workspace_view',{tab:'bad'}));
});

test('BF-TRACE dimensions use the selected rail arrangement and mark retired or stale sheets',()=>{
  const row={jurisdiction:city,references:{model:link,amendments:link,inspections:link},office:{link,note:'Verify'},
    checks,selected:'railOne.ST1',entries:[{key:'railOne.ST1',title:'Handrail',ref:'R311'}],
    documents:{site:{set:id,page:3}},plans:[
      {id,title:'Main',edition:'A',current:true,pages:[{page:3,code:'C3'}]},
      {id:'new',title:'Replacement',edition:'B',replaces:id,current:true,pages:[{page:7,code:'C7'}]},
      {id:'old',title:'Stale',edition:'X',current:false,pages:[{page:9,code:'C9'}]}
    ]};
  const result=view('code_view',row);
  assert.match(result.text,/Inspection guide/);
  assert.equal(result.one('document').value,id+'#3');
  assert.match(result.text,/C3 · p. 3 \(recheck\)/);
  assert.match(result.text,/C9 · p. 9 \(recheck\)/);
  assert.doesNotMatch(result.text,/C7 · p. 7 \(recheck\)/);
  const other=view('code_view',{...row,office:null,selected:'railTwo.ST1'});
  assert.match(other.text,/alternate handrail/);
  assert.match(other.text,/Select a supported permitting office/);
  const reading=view('reading_view',{reference:'A1',previous:true,except:true,value:0,design:true});
  assert.equal(reading.one('measure').required,false);
  assert.equal(reading.one('measure').value,'0');
  assert.ok(reading.one('remove'));
});

test('BF-MODEL zone views keep unknown sill readings blank and scope findings by room',()=>{
  const title='<img src=x>';
  const result=view('zone_view',{zones:[{id:'A',level:'L1',name:title,w:90.125,d:120}],selected:'A',
    checks:[{zone:'A',state:'fail',ref:'R310',detail:'Window'}, {zone:'B',state:'pass',detail:'Other'}]});
  assert.ok(result.text.includes(title));
  assert.ok(!result.nodes.some(n=>n.tag==='img'));
  assert.match(result.text,/FAIL · R310/);
  assert.doesNotMatch(result.text,/Other/);
  const fields=view('zone_entry',{readings:[20,30,null],type:'bedroom',reference:'A1',previous:true});
  assert.deepEqual(fields.nodes.filter(n=>n.change==='measure').map(n=>n.value),['20','30','']);
  assert.equal(fields.nodes.find(n=>n.type==='submit').disabled,false);
  assert.throws(()=>view('zone_entry',{readings:[],type:'bedroom'}));
});

test('BF-FIELD previews suppress file links during work and disclose omitted documents',()=>{
  const section={files:[{id,name:'Site.pdf',size:1048576,digest:'0123456789abcd'}],
    rows:[{category:'Site',path:'files/current.pdf'},{category:'Section',status:'Missing link',conditional:true}],design:true};
  const packet=view('packet_view',section);
  assert.equal(packet.nodes.find(n=>n.href).href,'/api/files?id='+id+'&inline=1');
  assert.match(packet.text,/1.00 MB · 0123456789/);
  assert.match(packet.text,/Section \(if applicable\) — Missing link/);
  const busy=view('packet_view',{...section,status:'Verifying',error:'Offline'});
  assert.ok(busy.one('save').disabled&&!busy.nodes.some(n=>n.href));
  assert.equal(busy.nodes.find(n=>n.role==='alert').text,'Offline');
  assert.ok(view('packet_view',{files:[],rows:[]}).one('save').disabled);
  assert.ok(view('exchange_view',{dirty:true,saved:true,design:true}).one('request').disabled);
  const exchange=view('exchange_view',{saved:true,design:true,reply:{title:'A101',note:'Check opening',author:'Owner'}});
  assert.equal(exchange.one('commit').disabled,false);
  assert.equal(exchange.one('read').accept,'.json');
});
