import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {start,q,all,click,change,field,btn,aria,until,file,pdf,modal,close,settled,save,downloads,key,view} from './dom.mjs';
import {projectDay,starter} from '../domain/project.js';
import {developmentProject} from '../domain/developmentProject.js';
import {bakerJamesFarm} from '../domain/bakerJamesFarm.js';
import {farmStarter,farmHouses} from '../domain/farmHouses.js';
import {setUser} from '../tests-runtime.mjs';
import {prepareInput} from '../domain/inputReview.js';
const {readSource}=await import('../app/read-source.jsx');
const textFile=(text,name='table.txt')=>new File([text],name);
const cells='Supply: 240 V\nDesign demand: 4800 VA\nDesign current limit: 25 A';
const packet={format:'bloodfloor-scan/1',name:'Study',digest:'a'.repeat(64),pages:[
  {page:2,method:'ocr',text:cells},{page:5,method:'text',text:'Actual width: 3.5 in\nActual depth: 11.875 in'}]};
const scanned=data=>textFile(JSON.stringify(data),'scan.json');
async function load(d,parent,index=0){
  const project=crypto.randomUUID(),user=crypto.randomUUID();
  setUser(user);
  async function seed(id,data){
    const res=await fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json','X-Fieldwork':'1'},
      body:JSON.stringify({id,base:0,data,reason:'Source fixture'})});
    assert.equal(res.status,201);
  }
  await seed(project,d);
  if(parent){
    parent.development.features[index].project=project;
    await seed(crypto.randomUUID(),parent);
  }
  await start('','',{project,user});
  await settled();
}
async function source(f){
  await file(field(/^Read a document/),f);
  await until(()=>!q('.srcPane [role=status]'));
}
const open=()=>click('Project inputs',document);
async function metadata(manual=false){
  if(manual)await change(field('Document or calculation'),'Manual record');
  await change(field('Sheet or reference'),'S101');
  await change(field('Edition'),'R1');
  await change(field('Checked by'),'Reviewer');
}
async function preview(){
  await click('Review changes');
  await until(()=>q('.srcCompare')||q('.sourceDesk .error'));
  assert.ok(q('.srcCompare'),q('.sourceDesk .error')?.textContent);
  assert.ok(btn('Apply to draft').disabled);
}
async function accept(){
  await click(q('.srcCompare [type=checkbox]'));
  await click('Apply to draft');
  await until(()=>!modal());
  await settled();
}

test('scanner rejects missing, oversize, ambiguous and hidden content before proposing fields',async()=>{
  for(const input of [textFile(''),textFile('a'.repeat(30001)),textFile('a'.repeat(120001)),textFile('a\0b'),textFile('a\u202eb'),
    textFile('x'.repeat(1500001),'large.json'),scanned({...packet,name:'\u202e.pdf'}),scanned({...packet,pages:[...packet.pages,packet.pages[0]]}),
    scanned({...packet,pages:[{page:1,method:'ocr',text:'\u202e1'}]}),scanned({...packet,digest:'bad'}),scanned({...packet,pages:[]})])
    await assert.rejects(readSource(input,null,false));
  await assert.rejects(readSource(scanned(packet),3,false),/absent/);
  await assert.rejects(readSource(pdf(),0,false),/page number/);
  assert.equal((await readSource(textFile(cells,'a.csv'),null,false)).text,cells);
});

// Exercise the local dynamic import contract. QA also runs the actual PDF
// and image decoders with the production content security policy in Chrome.
function mockReader(t){
  const module='data:text/javascript,'+encodeURIComponent(`
    export async function readPage(file,page,force){
      if(file.name==='blank.pdf'&&page===1)throw Error('Blank page');
      return {text:'Actual width: 3.5 in\\nActual depth: 11.875 in',count:3,
        method:force?'ocr':'text',preview:'data:image/jpeg;base64,AA=='};
    }`);
  const hooks=registerHooks({resolve(specifier,ctx,next){
    return specifier==='/scan-browser.js'?{url:module,shortCircuit:true}:next(specifier,ctx);
  }});
  t.after(()=>hooks.deregister());
}
test('page selection clears prior suggestions and only an explicit action stores the source',async t=>{
  mockReader(t);
  const d=farmStarter(farmHouses[0]);
  await load(d);
  await open();
  await change(field(/^Input type/),'members');
  await source(new File([pdf()],'blank.pdf',{type:'application/pdf'}));
  await change(field(/^Try PDF page/),'2');
  await click('Read with OCR');
  await until(()=>q('.srcForm form')&&field('Source page').value==='2');
  await source(pdf());
  assert.ok(q('.srcImage img'));
  await change(field(/^Page of/),2);
  await click('Read page');
  await until(()=>q('.srcForm form')&&field('Source page').value==='2');
  await click('Use OCR');
  await until(()=>q('.srcPane').textContent.includes('Optical'));
  assert.equal(field(/^Actual depth/).value,'11.875');
  await change(field(/^Destination/),d.work.model.members[0].id);
  await metadata();
  await click(q('.srcAttest input'));
  await preview();
  await change(field(/^Actual depth/),'12');
  assert.equal(q('.srcCompare'),null);
  await preview();
  await accept();
  await save('Size the header from S101');
  await open();
  await until(()=>q('.srcLog').textContent.includes('Matches draft'));
  assert.ok(q('.srcLog a').href.includes('/api/files?id='));
  await click('Export private register');
  const saved=JSON.parse(await downloads.get('private-source-register.json').text());
  assert.equal(saved.approval,false);
  const row=saved.inputs[0];
  assert.equal(row.page,2);
  assert.equal(row.values.depth,'12');
  assert.equal(row.file.digest,row.digest);
  await source(pdf());
  assert.ok(q('.srcImage img'));
  assert.equal(q('.srcAttest'),null);
});

test('the register recognizes a PDF already held in the plan room',async t=>{
  mockReader(t);
  await start('&view=plans');
  await click('Add PDF set');
  await file(aria('Choose a PDF'),pdf());
  for(const [label,value] of [['Set title','Plan'],['Revision','A'],['Issue date',projectDay()],[/^Sheet index/,'1 | S101 | Framing']])
    await change(field(label,q('.fwEntry')),value);
  await click('Add set to draft');
  await until(()=>q('.fwView'));
  await open();
  await source(pdf());
  assert.ok(q('.srcImage img'));
  assert.equal(q('.srcAttest'),null);
});

test('scan packet and manual changes update the live worksheet after review and leave source history visible',async()=>{
  await load(starter());
  await open();
  await source(textFile('oops','bad.json'));
  assert.ok(q('.srcPane .error'));
  await source(scanned(packet));
  await change(field(/^Scan page/),5);
  await until(()=>q('.srcPane pre')?.textContent.includes('11.875'));
  await click('Clear source');
  await change(field(/^Input type/),'power');
  await source(scanned(packet));
  assert.equal(field(/^Supply/).value,'240');
  await metadata();
  await click('Review changes');
  assert.match(q('.sourceDesk .error').textContent,/label/);
  await change(field(/^Label/),'Panel');
  await change(field(/^One-way distance/),'100');
  await change(field(/^Resistance/),'0.2');
  await change(field(/^Drop budget/),'3');
  await preview();
  assert.match(q('.srcCompare').textContent,/20 A/);
  await accept();
  await save('Panel basis');
  await open();
  assert.match(q('.srcLog').textContent,/held separately/);
  await change(field(/^Input type/),'power');
  await change(field(/^Destination/),'E1');
  await metadata(true);
  await change(field(/^Label/),'Panel');
  await change(field(/^One-way distance/),'100');
  await change(field(/^Resistance/),'0.2');
  await change(field(/^Drop budget/),'3');
  await change(field(/^Supply/),'240');
  await change(field(/^Design demand/),'7500');
  await change(field(/^Design current limit/),'25');
  await preview();
  assert.match(q('.srcCompare').textContent,/4800 → 7500/);
  await accept();
  await open();
  await until(()=>q('.srcLog').textContent.includes('Replaced'));
  assert.equal(all('.srcLog details').length,2);
  await close();
});

const survey={grid:'Test grid · international ft',datum:'Bench 7',east:'1000',north:'5000',
  points:'1000 5000\n1200 5000\n1200 4800\n1000 4800'};
const parent=()=>developmentProject({name:'New development',features:[
  {kind:'lot',id:'L1',name:'East',points:[[0,0],[250,0],[250,200],[0,200]],notes:'',project:null,padZ:null}]});

test('a parent can review a lot boundary without changing a house or losing the register on plan edits',async()=>{
  await load(parent());
  await open();
  await change(field(/^Destination/),'L1');
  await metadata(true);
  await change(field(/^Projected grid/),survey.grid);
  await change(field(/^Vertical datum/),survey.datum);
  await change(field(/^Origin easting/),survey.east);
  await change(field(/^Origin northing/),survey.north);
  await change(field(/^Easting, northing/),survey.points);
  await preview();
  assert.match(q('.srcCompare').textContent,/40000/);
  await accept();
  await save('Record survey');
  await open();
  assert.match(q('.srcLog').textContent,/S101/);
});

test('linked control requires its own attestation and replaces illustrative terrain with the submitted triangles',async()=>{
  const plan=(await prepareInput(parent(),{kind:'boundary',target:'L1',document:'Survey',sheet:'C1',edition:'B',page:1,
    method:'manual',reviewer:'Reviewer',checked:projectDay(),digest:null,file:null,values:survey})).draft;
  await load(farmStarter(farmHouses[0]),plan);
  await open();
  await click('Use linked lot survey');
  assert.equal(field(/^Projected grid/).value,survey.grid);
  await change(field('Checked by'),'Reader');
  await preview();
  await accept();
  await open();
  await change(field(/^Input type/),'grades');
  await metadata(true);
  await change(field(/^Easting, northing/),'1000 5000 0 1\n1018 5000 0 1\n1000 4988 0 1\n1018 4988 0 -2\n1018 5000 0 1\n1000 4988 0 1');
  await preview();
  await accept();
  await view('Survey & civil');
  assert.ok(q('.observedGrades'));
  assert.equal(q('.terrainStudy'),null);
  await open();
  await change(field(/^Input type/),'grades');
  assert.match(field(/^Destination/).textContent,/Replace group/);
});

test('close and undo do not apply stale values',async()=>{
  await load(farmStarter(farmHouses[2]));
  await open();
  await change(field(/^Input type/),'footings');
  await change(field(/^Input type/),'beams');
  await metadata(true);
  await change(field(/^Label/),'Linked header');
  await change(field(/^Framing ID/),'BEAM');
  await change(field(/^Support span/),'10');
  await preview();
  assert.match(q('.srcCompare').textContent,/Linked framing/);
  await close();
  await open();
  assert.equal(q('.srcLog'),null);
  await key('s',{ctrlKey:true});
  assert.ok(q('.sourceDesk'));
  await change(field(/^Input type/),'beams');
  await metadata(true);
  await change(field(/^Label/),'Partial case');
  await change(field(/^Support span/),'12');
  await change(field(/^Framing ID/),'BEAM');
  await change(field(/^Framing ID/),'');
  await preview();
  await accept();
  await open();
  assert.match(q('.srcLog').textContent,/Unknown/);
});

test('a house survey takes precedence over demonstration quantities on the parent',async()=>{
  const plan=bakerJamesFarm(),index=plan.features.findIndex(f=>f.id==='H1');
  const home=(await prepareInput(farmStarter(farmHouses[0]),{kind:'boundary',target:'',document:'Survey',sheet:'C1',edition:'A',page:1,
    method:'manual',reviewer:'Reviewer',checked:projectDay(),digest:null,file:null,values:survey})).draft;
  await load(home,developmentProject(plan),index);
  await click('Export');
  await click(/^Building sheets and schedules/);
  assert.ok([...downloads.keys()].some(k=>k.endsWith('building.html')));
  await click(plan.name,q('.housePath'));
  await until(()=>q('.devEditor')?.textContent.includes('House survey on file'));
  assert.equal(q('.terrainStudy'),null);
});
test('a development with no lots explains how to create its first survey target',async()=>{
  await load(developmentProject({name:'New development',features:[]}));
  await open();
  assert.match(q('.srcForm').textContent,/Add a target/);
});

test('a template house with a recorded boundary suppresses trial pad estimates',async()=>{
  const plan=bakerJamesFarm();
  const home=(await prepareInput(starter(),{kind:'boundary',target:'',document:'Survey',sheet:'C1',edition:'A',page:1,
    method:'manual',reviewer:'Reviewer',checked:projectDay(),digest:null,file:null,values:survey})).draft;
  await load(home,developmentProject(plan),1);
  await click(plan.name,q('.housePath'));
  await until(()=>q('.devEditor')?.textContent.includes('House survey on file'));
  assert.equal(q('.terrainStudy'),null);
});
