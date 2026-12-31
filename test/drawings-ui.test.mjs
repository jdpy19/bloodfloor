// Drive the studio through the same buttons, forms and storage routes as users.
// Geometry stubs supply sizes and media queries that jsdom cannot lay out.
import test from 'node:test';
import assert from 'node:assert/strict';
import {start, q, all, click, change, field, btn, aria, view, until, turn, file,
  pdf, png, stage, downloads, fireEvent, modal, settled, objects, window} from './dom.mjs';

window.matchMedia = () => ({matches:true});
const choose = (name,value) => change(field(name,q('.fwEntry')),value);
const issueDay='2025-01-04';
const inputFile = () => q('dialog input[type=file]');
const addSet = async (replacement=false) => {
  await click('Add PDF set');
  const blob=replacement?new File(['%PDF-1.7\nRevised\n%%EOF\n'],'revised.pdf'):pdf();
  await file(aria('Choose a PDF'),blob);
  await choose('Set title','Farm design');
  await choose('Revision',replacement?'Rev B':'Rev A');
  await choose('Issue date',issueDay);
  await choose(/^Sheet index/,'1 | A101 | Ground floor\n3 | A201 | Kitchen');
  if(replacement){
    const sel=field(/^Supersedes/);
    await change(sel,sel.options[1].value);
    assert.match(q('.fwEntry').textContent,/recheck/);
  }
  await click('Add set to draft');
  await until(()=>q('.fwView')||q('.fwEntry .error[role=alert]'));
  assert.equal(q('.fwEntry .error[role=alert]'),null,q('.fwEntry .error[role=alert]')?.textContent);
  return aria('Drawing set and revision').value;
};

test('Plan room navigates the sample, searches and checks file content before adding a set',async()=>{
  await start('&view=plans');
  assert.match(q('.fwView iframe').src,/modern-farmhouse.pdf#page=1/);
  assert.ok(btn('Previous indexed sheet').disabled);
  await click('Next indexed sheet');
  assert.match(q('.fwView h3').textContent,/Upper floor/);
  await click('Previous indexed sheet');
  await change(field('Page'),27);
  await click('Go');
  assert.equal(q('.fwView h3').textContent,'PDF page 27');
  const search=aria('Find a set, sheet or page');
  await change(search,'Site PLAN');
  assert.equal(all('.fwList button').length,1);
  await click(q('.fwList button'));
  assert.match(q('.fwView iframe').src,/#page=3$/);
  await change(search,'garage');
  await click('Clear search');
  assert.equal(all('.fwList button').length,6);
  await click('Add PDF set');
  await choose('Set title','Concept');
  await choose('Revision','Rev A');
  await click('Add set to draft');
  assert.match(q('.fwEntry .error[role=alert]').textContent,/Choose one PDF/);
  await file(aria('Choose a PDF'));
  await file(aria('Choose a PDF'),png());
  await click('Add set to draft');
  assert.match(q('.fwEntry .error[role=alert]').textContent,/PDF header/);
  await file(aria('Choose a PDF'),pdf());
  await choose(/^Sheet index/,'1|A1|One\n1|A2|Duplicate');
  await click('Add set to draft');
  assert.match(q('.fwEntry .error[role=alert]').textContent,/unique/);
  await click('Cancel');
  assert.match(q('.fwView iframe').src,/modern-farmhouse/);
});

test('Private set supports evidence, normalized pins, supersession and verified archives',async()=>{
  await start('&view=plans');
  const original=await addSet();
  assert.ok(q('.fwView iframe').src.includes(original+'&inline=1#page=1'));
  await click('Log a sheet issue');
  await choose('Subject','Kitchen outlet');
  await choose('Responsible person or office','Reviewer');
  await choose('Record date',issueDay);
  await choose('Due date','2025-01-10');
  await choose(/^Status/,'hold');
  await choose('Details','Check the offset against the first revision');
  await choose(/^Sheet/,'3');
  await click('Add location pin');
  await click('Remove pin');
  await click('Add location pin');
  const local=aria('Use image of the whole sheet');
  await file(local);
  await file(local,pdf());
  assert.match(q('.fwPins [role=alert]').textContent,/valid WebP/);
  await file(local,png());
  assert.ok(q('.fwPins img').src.startsWith('blob:'));
  await click('Remove');
  await file(local,png());
  await turn(()=>fireEvent.error(q('.fwPins img')));
  assert.ok(!q('.fwPins img'));
  const map=q('.fwPinMap');
  for(const [width,height] of [[0,100],[100,0]]){
    map.getBoundingClientRect=()=>({left:0,top:0,width,height});
    await turn(()=>fireEvent.click(map,{clientX:110,clientY:90}));
  }
  map.getBoundingClientRect=()=>({left:10,top:20,width:400,height:200});
  await turn(()=>fireEvent.click(map,{clientX:110,clientY:90}));
  assert.equal(field(/^Across/).value,'25');
  assert.equal(field(/^Down from/).value,'35');
  await choose(/^Across/,'');
  await choose(/^Across/,24.5);
  await choose(/^Source file/,'upload');
  await click('Add entry to draft');
  assert.match(q('.fwEntry .error[role=alert]').textContent,/Choose a file/);
  await file(aria('Attach evidence'),new File(['short'],'small.png'));
  await click('Add entry to draft');
  assert.match(q('.fwEntry .error[role=alert]').textContent,/12 MB/);
  await file(aria('Attach evidence'),png());
  await click('Add entry to draft');
  await until(()=>q('.fwView')||q('.fwEntry .error[role=alert]'));
  assert.equal(q('.fwEntry .error[role=alert]'),null,q('.fwEntry .error[role=alert]')?.textContent);
  await click('Next indexed sheet');
  assert.equal(q('.fwMark').style.left,'24.5%');
  await click(q('.fwMark'));
  assert.match(q('.fwHistory').textContent,/24.5% across · 35% down/);
  assert.ok(q('.fwHistory a[download]'));
  await click('Back');
  await click(q('.fwTicketLink'));
  await click('Cancel');
  const current=await addSet(true);
  assert.notEqual(current,original);
  await change(aria('Drawing set and revision'),original);
  assert.match(q('.fwHold').textContent,/Superseded/);
  await change(aria('Find a set, sheet or page'),'Kitchen');
  assert.equal(all('.fwList button').length,2);
  assert.match(q('.fwList').textContent,/Superseded/);
  await click(all('.fwList button')[1]);
  await click(q('.fwTicketLink'));
  assert.match(q('.fwHistory').textContent,/Check this entry/);
  await choose(/^Status/,'closed');
  await choose(/^External reference/,'Memo 2');
  await choose('Details','Reviewed after field coordination');
  await click('Add update to draft');
  assert.match(q('.fwEntry .error[role=alert]').textContent,/superseded/);
  await choose(/^Drawing set/,'');
  assert.equal(q('.fwPinMap'),null);
  await choose(/^Drawing set/,current);
  await choose(/^Source file/,original);
  await click('Add update to draft');
  await until(()=>q('.fwView'));
  await click('Trade sheets ZIP');
  await until(()=>downloads.has('trade-sheets.zip')||q('.fwExports [role=alert]'));
  const trade=await downloads.get('trade-sheets.zip').text();
  assert.match(trade,/Rev B/);
  assert.match(trade,/PDF page 3/);
  assert.match(trade,/Project milestones · [0-9]+ blocked/);
  assert.match(trade,/Permit checklist unavailable/);
  assert.doesNotMatch(trade,/Rev A|records.json|Reviewed after field coordination/);
  await click('Report only');
  const report=await downloads.get('field-register.html').text();
  assert.match(report,/Reviewed after field coordination/);
  await click('ZIP with files');
  await until(()=>downloads.has('field-archive.zip')||q('.fwExports [role=alert]'));
  assert.ok(downloads.has('field-archive.zip'),q('.fwExports [role=alert]')?.textContent);
  assert.equal((await downloads.get('field-archive.zip').slice(0,2).text()),'PK');
  await view('Field log');
  assert.match(q('.fwRecord').textContent,/Closed in log/);
  await click(q('.fwRecord'));
  assert.equal(all('.fwHistory .fwEvent').length,2);
  assert.match(field(/^Status/).textContent,/Reopen/);
});

test('Reviews require decision evidence and distinguish holds and stale records',async()=>{
  await start('&view=reviews');
  assert.match(q('.fwEmpty').textContent,/No reviews/);
  await click('Add review or permit');
  await choose(/^Record type/,'permit');
  await choose('Subject','Driveway review');
  await choose('Responsible person or office','County office');
  await choose(/^Status/,'closed');
  await choose('Details','Decision pending external verification');
  await choose(/^External reference/,'Office 17');
  await click('Add entry to draft');
  assert.ok(q('.fwEntry .error[role=alert]'));
  await choose(/^Status/,'hold');
  await click('Add entry to draft');
  assert.match(q('.fwRecord').textContent,/Driveway review/);
  await change(aria('Search tickets or people'),'County');
  await change(aria('Filter by type'),'review');
  assert.match(q('.fwEmpty').textContent,/No matching/);
  await change(aria('Filter by type'),'permit');
  for(const scope of ['open','hold','closed','recheck','all']){
    await change(aria('Filter by status'),scope);
    assert.equal(all('.fwRecord').length,['open','hold','all'].includes(scope)?1:0);
  }
  await click(q('.fwRecord'));
  assert.equal(field(/^Status/).value,'hold');
  await click('Back');
  await view('Field log');
  assert.match(q('.fwEmpty').textContent,/No field entries/);
  await click('New field ticket');
  await choose(/^Record type/,'change');
  assert.match(field('Details').placeholder,/cost impacts/);
  await click('Cancel');
});

test('As-built comparisons distinguish unset, within tolerance and discrepancy with an open review',async()=>{
  await start('&view=field');
  const panel=q('.fwAsBuilt');
  const fill=(name,value)=>change(field(name,panel),value);
  await click(q('summary',panel));
  await fill(/^Component/,'B1');
  await fill(/^Dimension/,'width');
  assert.match(q('.abRow').textContent,/has no value/);
  assert.ok(btn('Open as-built review').disabled);
  await fill(/^Component/,'F1');
  await fill(/^Dimension/,'w');
  await fill(/^Observed/,720.25);
  await fill(/^Tolerance/,0.25);
  assert.equal(q('.abRow .within').textContent,'Within entered tolerance');
  await fill('Measured by','Builder');
  await fill('Measured on',issueDay);
  await fill('External reference','  ');
  await click('Open as-built review');
  assert.match(q('.fwAsBuilt [role=alert]').textContent,/external reference/);
  await fill('External reference','Field report 2');
  await click('Open as-built review');
  assert.match(panel.textContent,/Added open entry #1/);
  await fill(/^Dimension/,'w');
  await fill(/^Observed/,719.749999);
  await fill(/^Tolerance/,0.25);
  await fill('External reference','Field report 3');
  assert.match(q('.abRow').textContent,/Outside entered tolerance/);
  await click('Open discrepancy');
  assert.equal(all('.fwRecord').length,2);
  await click(btn(/discrepancy.*Builder/));
  assert.match(q('.fwHistory').textContent,/Difference -0.250001 in/);
  assert.match(q('.fwHistory').textContent,/No acceptance recorded/);
});

test('Permit ZIP includes a current linked PDF and refuses unavailable or stale originals',async()=>{
  await start('&view=code');
  assert.ok(btn('Download permit ZIP').disabled);
  await change(field(/^Permitting office/),'Hamilton County');
  await settled();
  assert.match(document.body.textContent,/Link a sheet from a current PDF/);
  await click('Open plan room');
  const id=await addSet();
  await view('Code review');
  const select=all('select').find(s=>s.options[0].textContent==='No linked sheet');
  await change(select,id+'#3');
  assert.ok(!btn('Download permit ZIP').disabled);
  assert.match(document.body.textContent,/Whole PDFs are included/);
  const handle=globalThis.fetch;
  try{
    globalThis.fetch=(url,...args)=>String(url).includes(id)?Promise.resolve(new Response('',{status:503})):handle(url,...args);
    await click('Download permit ZIP');
    await until(()=>q('section.wsBox .error'));
    assert.ok(!downloads.has('preliminary-permit.zip'));
    await view('Plan room');
    await click('ZIP with files');
    await until(()=>q('.fwExports [role=alert]'));
    assert.ok(!downloads.has('field-archive.zip'));
  }finally{globalThis.fetch=handle}
  await view('Code review');
  await click('Download permit ZIP');
  await until(()=>downloads.has('preliminary-permit.zip'));
  const zip=downloads.get('preliminary-permit.zip');
  assert.equal(await zip.slice(0,2).text(),'PK');
  assert.match(await zip.text(),/A201/);
  await change(field(/^Project scope/),'new');
  await settled();
  assert.ok(btn('Download permit ZIP').disabled);
  assert.match(document.body.textContent,/Stale design/);
  await view('Plan room');
  assert.match(q('.fwHold').textContent,/design changed/);
  await click('Log a sheet issue');
  assert.match(field(/^Drawing set/).textContent,/Recheck/);
});

async function openTrace(){
  await start();
  await stage(0);
  await click('Measure a plan image');
}
test('Reference image import recognizes supported raster formats and releases local previews',async()=>{
  await openTrace();
  await click('Choose image');
  await file(inputFile());
  await file(inputFile(),pdf());
  await until(()=>q('dialog [role=alert]'));
  assert.match(modal().textContent,/Select a PNG/);
  const normalImage=globalThis.Image;
  try{
    globalThis.Image=class extends normalImage {async decode(){throw Error('Unreadable')}};
    await file(inputFile(),png());
    await until(()=>q('dialog [role=alert]'));
    assert.match(modal().textContent,/could not be decoded/);
  }finally{globalThis.Image=normalImage}
  const jpg=new File([Uint8Array.of(255,216,255,224)],'local.jpg');
  const webp=new File(['RIFF....WEBP'],'local.webp');
  for(const [blob,type] of [[jpg,'image/jpeg'],[webp,'image/webp'],[png(),'image/png']]){
    await file(inputFile(),blob);
    await until(()=>q('dialog img'));
    const url=q('dialog img').src;
    assert.equal(objects.get(url).type,type);
    await click('Remove');
    assert.ok(!objects.has(url));
    assert.equal(q('dialog img'),null);
  }
});

test('Plan tracing rejects impossible scale, honors feet and only commits the selected dimension',async()=>{
  await openTrace();
  await file(inputFile(),png());
  await until(()=>q('dialog img'));
  const image=q('dialog img').parentElement;
  const url=q('dialog img').src;
  for(const [width,height] of [[0,100],[100,0]]){
    image.getBoundingClientRect=()=>({left:0,top:0,width,height});
    await turn(()=>fireEvent.click(image,{clientX:10,clientY:15}));
  }
  image.getBoundingClientRect=()=>({width:800,height:600,left:0,top:0});
  const point=(x,y)=>turn(()=>fireEvent.click(image,{clientX:x,clientY:y}));
  await click('2×');
  assert.equal(image.style.width,'200%');
  await click('1×');
  await change(field(/^Measure C/),'porch');
  await point(0,0);
  await point(0,0);
  assert.match(modal().textContent,/distinct points for A and B/);
  await click('Reset');
  await point(10,10);
  await point(110,10);
  await change(field(/^Measure C/),'width');
  await point(10,200);
  await point(10,200);
  assert.match(modal().textContent,/distinct points for C and D/);
  await click('Place point D');
  await point(730,200);
  assert.match(modal().textContent,/positive reference/);
  await change(field(/^Reference unit/),12);
  await change(field(/^Known A/),1);
  assert.match(modal().textContent,/Template range/);
  await change(aria('D X pixels'),950);
  assert.match(modal().textContent,/inside the image/);
  await change(aria('D X pixels'),730);
  await change(field(/^Known A/),100/12);
  assert.match(modal().textContent,/matches the current plan/);
  assert.ok(btn('Apply measurement').disabled);
  await point(100,200);
  assert.equal(aria('D X pixels').value,'730');
  await change(aria('D X pixels'),742);
  assert.match(modal().textContent,/Rounded to the nearest inch/);
  await click('Apply 732″');
  await settled();
  assert.equal(modal(),null);
  assert.ok(!objects.has(url));
  assert.match(document.body.textContent,/Assumed dimension applied/);
});

// Exercise host interactions not reproducible in the always-writable local demo.
async function mounted(t,module,props){
  const {createElement}=await import('react');
  const {createRoot}=await import('react-dom/client');
  const component=(await import('../app/'+module+'.jsx')).default;
  const host=document.createElement('div');
  document.body.appendChild(host);
  const root=createRoot(host);
  t.after(async()=>{await turn(()=>root.unmount());host.remove()});
  const render=next=>turn(()=>root.render(createElement(component,{...props,...next})));
  await render();
  return render;
}

test('Field entry guards duplicate submissions and retains rejected work for retry',async t=>{
  let attempts=0;
  await mounted(t,'field',{
    data:{plans:[],events:[]},hash:'a'.repeat(64),tab:'field',locked:false,lock:()=>{},
    onChange:()=>{if(++attempts===1)return false;throw Error()}
  });
  await click('New field ticket');
  await choose('Subject','Porch pier');
  await choose('Responsible person or office','Field lead');
  await choose('Details','Verify offset at grid intersection');
  const form=q('.fwEntry form');
  await turn(()=>{fireEvent.submit(form);fireEvent.submit(form)});
  assert.equal(attempts,1);
  assert.match(q('.fwEntry .error').textContent,/could not accept/);
  assert.equal(field('Subject').value,'Porch pier');
  await click('Add entry to draft');
  assert.match(q('.fwEntry .error').textContent,/Check your inputs/);
  assert.equal(attempts,2);
});

test('As-built form blocks saves during a lock and keeps rejected measurements editable',async t=>{
  const {defaults}=await import('../domain/project.js');
  const {seedModel}=await import('../domain/model.js');
  let submitted=0;
  const render=await mounted(t,'asbuilt',{
    field:{plans:[],events:[]},hash:'a'.repeat(64),model:seedModel(defaults),locked:true,
    onChange:()=>{submitted++;return false}
  });
  await turn(()=>fireEvent.submit(q('.fwAsBuilt form')));
  assert.equal(submitted,0);
  assert.equal(q('.fwAsBuilt .error'),null);
  await render({locked:false});
  for(const [name,value] of [[/^Component/,'F1'],[/^Dimension/,'w'],[/^Observed/,720],[/^Tolerance/,0],
    ['Measured by','Inspector'],['Measured on',issueDay],['External reference','Notes 17']]){
    await change(field(name),value);
  }
  await click('Open as-built review');
  assert.equal(submitted,1);
  assert.match(q('.fwAsBuilt .error').textContent,/could not store/);
  assert.equal(field(/^Observed/).value,'720');
});

test('Full plan register disables uploads. Repeated or interrupted ZIP requests do not produce partial downloads',async t=>{
  const {starter,basis}=await import('../domain/project.js');
  const {coord}=await import('../domain/contract.js');
  const d=starter();
  d.jurisdiction='Hamilton County';
  d.work=coord(d);
  const hash=await basis(d);
  const plans=Array.from({length:16},(_,i)=>({
    file:{id:crypto.randomUUID(),name:'plan.pdf',type:'application/pdf',size:15,digest:'f'.repeat(64)},
    title:'Plan '+i,edition:'A',date:issueDay,basis:hash,pages:[{page:1,code:'A101',title:'Floor'}],replaces:null
  }));
  d.work.field.plans=plans;
  d.work.code.documents.site={set:plans[0].file.id,page:1};
  const locks=[];
  const props={hash,locked:false,lock:value=>locks.push(value),download:()=>assert.fail('incomplete download')};
  await mounted(t,'field',{...props,tab:'plans',data:d.work.field});
  assert.ok(btn('File limit reached').disabled);
  await mounted(t,'permit',{...props,d});
  const transport=globalThis.fetch;
  let requests=0;
  try{
    globalThis.fetch=async()=>{requests++;throw Error()};
    for(const name of ['Download permit ZIP','ZIP with files']){
      const button=btn(name);
      await turn(()=>{fireEvent.click(button);fireEvent.click(button)});
      await until(()=>locks.at(-1)===false);
      assert.match(button.closest(name==='ZIP with files'?'.fwExports':'section').textContent,/Check your connection/);
    }
    assert.equal(requests,2);
    assert.deepEqual(locks,[true,false,true,false]);
  }finally{globalThis.fetch=transport}
});

test('Removing a reference while reading its header cancels the pending preview',async()=>{
  await openTrace();
  const header=Promise.withResolvers();
  const source=png();
  const bytes=await source.slice(0,12).arrayBuffer();
  const original=source.slice.bind(source);
  source.slice=(from,to,type)=>to===12?{arrayBuffer:()=>header.promise}:original(from,to,type);
  await file(inputFile(),source);
  assert.match(modal().textContent,/Opening image/);
  await click('Remove');
  await turn(()=>header.resolve(bytes));
  assert.equal(objects.size,0);
  assert.equal(q('dialog img'),null);
});

test('Image calibration rechecks the live target at apply time',async t=>{
  const {defaults}=await import('../domain/project.js');
  const d={p:{...defaults}},applied=[];
  await mounted(t,'trace',{d,apply:patch=>applied.push(patch)});
  await file(q('input[type=file][hidden]'),png());
  await until(()=>q('img[alt="Local plan for reference measurements"]'));
  for(const [i,value] of [10,10,110,10,10,200,742,200].entries()){
    await change(aria('ABCD'[i>>1]+' '+'XY'[i%2]+' pixels'),value);
  }
  await change(field(/^Known A/),100);
  const button=btn('Apply 732″');
  assert(!button.disabled);
  d.p.width=732;
  await click(button);
  assert.deepEqual(applied,[]);
});
