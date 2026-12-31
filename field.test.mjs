// Offline, dependency-free checks. Only synthetic evidence is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendField,documentKinds,fieldDay,fieldFiles,fieldHandover,fieldKinds,fieldReport,fieldRows,
  parseIndex,seedField,tradeIndex,validateField
} from './domain/field.js';

const HASH='a'.repeat(64),NEXT='b'.repeat(64);
const file=n=>({id:'f7d765e4-d455-4019-a623-'+String(n).padStart(12,'0'),type:'application/pdf',
  size:4096,digest:n.toString(16).padStart(64,'0'),name:'private-file-'+n+'.pdf'});
const plan=(n=1,replaces=null)=>({title:'Private design',edition:'Issue '+n,date:'2025-02-28',basis:HASH,
  pages:parseIndex(' 3 | A103 | Basement\n2\tA102\tFraming\n\n8|S081|Bracing'),file:file(n),replaces});
const start=()=>({plans:[plan()],events:[]});
const item={kind:'issue',title:'Private adjustment',note:'On-site only',owner:'Private person',date:'2025-03-12',
  due:'2025-03-14',plan:file(1).id,page:3,pin:[0,100]};
const action={ticket:1,note:'Original decision checked',owner:'Inspector',reference:'Private decision',status:'closed',date:'2025-03-14'};
const check=(data,id,hash=HASH)=>fieldReport(data,hash).checks.find(c=>c.id==='LOG-'+id).state;
const invalid=(data,pattern)=>assert.throws(()=>validateField(data),pattern);
test('An empty register is independent, unknown and has no release authority',()=>{
  const a=seedField(),b=seedField();
  assert.ok(fieldReport(a,HASH).checks.every(c=>c.state==='unknown'));
  assert.equal(fieldReport(a,HASH).approval,false);
  a.plans.push(plan());assert.deepEqual(b,seedField());
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(fieldDay()));
  invalid({...b,approved:true});
  invalid({events:[],plans:null});
});
test('Sheet indexes accept spreadsheets and reject duplicate or out-of-bounds pages',()=>{
  assert.deepEqual(plan().pages.map(p=>[p.page,p.code]),[[2,'A102'],[3,'A103'],[8,'S081']]);
  assert.deepEqual(parseIndex('  '),[{page:1,code:'P1',title:'First page'}]);
  for(const raw of ['-1 | S | Plan','1.3|A|Name','1e2|S|Name','2 | S\n','0|A|Name','5001|S|Name','1||x','1 | A | x\n1 | B | y','1|A|'+('a'.repeat(101)),Array.from({length:121},(_,i)=>(i+1)+'|A|Demo').join('\n')])
    assert.throws(()=>parseIndex(raw));
});
test('Edition supersession is a chain, not an overwrite',()=>{
  const a=start(),b=appendField(a,HASH,item);
  const closed=appendField(b,HASH,action),old=JSON.stringify(closed);
  const revised={...closed,plans:[...a.plans,plan(2,file(1).id)]};
  assert.equal(check(closed,'CURRENT'),'pass');
  assert.equal(check(revised,'CURRENT'),'fail');
  assert.equal(fieldReport(revised,HASH).sets,1);
  assert.equal(fieldRows(revised,HASH)[0].active,true);
  assert.throws(()=>appendField(revised,HASH,action),/superseded/);
  const relink=appendField(revised,HASH,{...action,plan:file(2).id,page:8});
  assert.equal(relink.events[2].pin,null);assert.equal(check(relink,'CURRENT'),'pass');
  assert.equal(old,JSON.stringify(closed));
  invalid({...revised,plans:[...revised.plans,plan(3,file(1).id)]});
  invalid({...revised,plans:[plan(1,file(2).id),plan(2)]});
  invalid({...revised,plans:[plan(),{...plan(2,file(1).id),date:'2025-02-27'}]});
  invalid({...revised,plans:[plan(),{...plan(2,file(1).id),file:{...file(2),digest:file(1).digest}}]});
});
test('Ticket decisions preserve prior events and a new fingerprint triggers recheck',()=>{
  const d=appendField(start(),HASH,{...item,status:'hold'});
  assert.equal(check(d,'HOLDS'),'fail');assert.equal(fieldReport(d,HASH).overdue,1);
  const closed=appendField(d,HASH,action);
  assert.equal(check(closed,'HOLDS'),'pass');assert.equal(fieldReport(closed,HASH).active,0);
  assert.deepEqual(closed.events[1].pin,[0,100]);
  assert.deepEqual(closed.events[0],d.events[0]);assert.equal(d.events.length,1);
  assert.equal(fieldReport(closed,NEXT).plansToCheck,1);assert.equal(fieldReport(closed,NEXT).recheck,1);
  assert.throws(()=>appendField(closed,NEXT,action),/reviewed design/);
  const reopened=appendField(closed,HASH,{ticket:1,note:'Recheck dimensions',owner:'Crew'});
  assert.equal(fieldReport(reopened,HASH).tickets,1);assert.equal(fieldReport(reopened,HASH).active,1);
  assert.equal(fieldRows(reopened,HASH)[0].status,'open');
  assert.equal(fieldRows(reopened,HASH)[0].reference,'');
});
test('Every review and construction category is supported without authorizing work',()=>{
  let d=start();
  for(const kind of Object.keys(fieldKinds)){
    const next={...item,kind};
    d=appendField(d,HASH,next);
    const close={...action,ticket:d.events.length};
    assert.throws(()=>appendField(d,HASH,{...close,reference:''}));
    if(documentKinds.includes(kind))assert.throws(()=>appendField(d,HASH,close),/source document/);
    d=appendField(d,HASH,{...close,file:file(2)});
    if(documentKinds.includes(kind))assert.equal(check(d,kind.toUpperCase()),'review');
  }
  assert.equal(fieldFiles(d).length,2);assert.equal(fieldReport(d,HASH).active,0);
  assert.equal(fieldReport(d,HASH).approval,false);
});
test('Sheet links, page pins and event chronology are checked',()=>{
  const created=appendField(start(),HASH,item);
  for(const bad of [{page:6},{plan:null},{pin:[null,100]},{pin:[Infinity,0]},{pin:[101,0]},{pin:[0,-1]},{pin:['2',3]},{pin:[3]},{date:'2024-01-01'},{date:'2025-02-29'},{date:'2999-01-01'},{due:'2025-02-29'},{owner:' '},{status:'approved'},{kind:'constructor'},{kind:'__proto__'},{signed:true},{basis:NEXT},{id:4}]){
    assert.throws(()=>appendField(start(),HASH,{...item,...bad}));
  }
  for(const bad of [{ticket:5},{date:'2025-03-11'},{title:'replaced topic'},{kind:'rfi'},{note:' '}]){
    assert.throws(()=>appendField(created,HASH,{...action,...bad}));
  }
  const tampered=structuredClone(created);tampered.events[0].id=8;invalid(tampered);
  const injected=structuredClone(created);injected.events[0].authorized=true;invalid(injected);
  const many=Array.from({length:270},(_,i)=>({...created.events[0],id:i+1,ticket:i+1,note:'x'.repeat(1950)}));
  invalid({...created,events:many},/500 kB/);
});
test('Files are deduplicated by stable ID with identical metadata and bounded sizes',()=>{
  for(const attrs of [{type:'image/png'},{size:0},{size:12582913},{digest:'a'},{id:'fileid'},{name:'../outside.pdf'},{name:'x\nfoo.pdf'},{size:null}]){
    invalid({plans:[{...plan(),file:{...file(1),...attrs}}],events:[]});
  }
  const d={plans:Array.from({length:16},(_,i)=>plan(i+1)),events:[]};
  assert.equal(fieldFiles(d).length,16);
  assert.throws(()=>appendField(d,HASH,{...item,file:file(17)}),/16 field/);
  assert.throws(()=>appendField(d,HASH,{...item,file:{...file(1),name:'replacement.pdf'}}),/Conflicting/);
  assert.equal(fieldFiles(appendField(d,HASH,{...item,file:file(1)})).length,16);
});
test('Aggregate output excludes private data and printable register encodes untrusted text',()=>{
  const d=appendField(start(),HASH,{...item,note:'On-site only · </p><script>alert(1)</script>'});
  const done=appendField(d,HASH,{...action,file:file(2)});
  const publicResult=JSON.stringify(fieldReport(done,HASH));
  assert.doesNotMatch(publicResult,/private-file|Private (person|decision|adjustment|design)|On-site|f7d765e4|Basement|A103|Inspector|2025-03-14/i);
  const html=fieldHandover(done,HASH);
  assert.match(html,/private-file-2.pdf/);assert.match(html,/A103/);assert.match(html,/0% across/);
  assert.match(html,/Private decision/);assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/<script|<iframe|src=|href=/i);
});

import {fieldArchive,tradeArchive} from './domain/fieldArchive.js';
import {createHash} from 'node:crypto';
import {crc32} from 'node:zlib';
const sha=data=>createHash('sha256').update(data).digest('hex');
const originals=[Buffer.from('%PDF-1.7\n\u0000sample\n%%EOF'),Buffer.concat([Buffer.from('PNG\n'),Buffer.from(Array.from({length:256},(_,i)=>i))])];
function archiveInputs(){
  const data=start();
  data.plans[0].file={...file(1),size:originals[0].length,digest:sha(originals[0]),name:'<img src=x>été & ?+.pdf'};
  const image={...file(2),type:'image/png',name:'Été.png',size:originals[1].length,digest:sha(originals[1])};
  return appendField(appendField(data,HASH,{...item,file:image}),HASH,{...action,file:image});
}
// Read the central directory independently and check every local header and CRC.
async function unpack(blob){
  assert.equal(blob.type,'application/zip');
  const buf=Buffer.from(await blob.arrayBuffer()),end=buf.length-22;
  const u16=i=>buf.readUInt16LE(i),u32=i=>buf.readUInt32LE(i);
  assert.equal(u32(end),0x06054b50);
  const count=u16(end+10),start=u32(end+16),results=new Map();
  assert.equal(count,u16(end+8));
  assert.equal(start+u32(end+12),end);
  let dir=start,local=0;
  for(let i=0;i<count;i++){
    assert.equal(u32(dir),0x02014b50);
    assert.equal(u32(dir+42),local);
    assert.equal(u32(local),0x04034b50);
    assert.equal(u16(local+8),0);assert.equal(u16(dir+10),0);
    const n=u16(dir+28),path=buf.toString('utf8',dir+46,dir+46+n);
    assert.equal(u16(local+26),n);
    assert.equal(buf.toString('utf8',local+30,local+30+n),path);
    const size=u32(dir+24),offset=local+30+n,bytes=buf.subarray(offset,offset+size);
    assert.equal(u32(dir+20),size);assert.equal(u32(local+18),size);assert.equal(u32(local+22),size);
    assert.equal(u32(dir+16),crc32(bytes));assert.equal(u32(local+14),crc32(bytes));
    assert.ok(!results.has(path));
    results.set(path,bytes);
    local=offset+size;dir+=46+n;
  }
  assert.equal(dir,end);assert.equal(local,start);
  return results;
}
const response=(bytes,type='application/pdf')=>new Response(bytes,{headers:{'Content-Type':type}});
test('ZIP verifies and deduplicates files, preserves bytes, uses local links and a manifest',async()=>{
  const data=archiveInputs(),progress=[],urls=[];
  const zipped=await fieldArchive(data,HASH,{
    request:async(url,options)=>{
      assert.deepEqual(options,{cache:'no-store',mode:'same-origin',redirect:'error'});
      urls.push(url);
      return urls.length===1?response(originals[0]):response(originals[1],'image/png');
    },
    onProgress:(...v)=>progress.push(v)
  });
  assert.deepEqual(progress,[[1,2],[2,2]]);
  assert.deepEqual(urls,[1,2].map(i=>'/api/files?id='+file(i).id));
  const entries=await unpack(zipped),pdf='files/'+file(1).id+'.pdf',png='files/'+file(2).id+'.png';
  assert.deepEqual([...entries.keys()],['index.html','records.json',pdf,png,'manifest.json']);
  assert.deepEqual(entries.get(pdf),originals[0]);assert.deepEqual(entries.get(png),originals[1]);
  const manifest=JSON.parse(entries.get('manifest.json'));
  assert.equal(manifest.design,HASH);
  assert.deepEqual(manifest.files.map(f=>f.path),[pdf,png]);
  for(const [path,bytes] of entries)if(path!=='manifest.json')assert.equal(manifest.sha256[path],sha(bytes));
  assert.deepEqual(JSON.parse(entries.get('records.json')),data);
  const page=entries.get('index.html').toString();
  for(const path of [pdf,png,pdf+'#page=3'])assert.ok(page.includes('href="'+path+'"'));
  assert.doesNotMatch(page,/<img|\/api\/files|https?:/);
  assert.match(page,/&lt;img src=x&gt;été &amp;/);
});
test('ZIP export is all-or-nothing on network, size, type or digest errors',async()=>{
  const data=archiveInputs();
  await assert.rejects(()=>fieldArchive(data,'oops'),/design reference/);
  for(const bad of [()=>new Response(null,{status:403}),()=>response(originals[0].slice(1)),
    ()=>response(originals[0],'image/png'),()=>response(Buffer.alloc(originals[0].length))]){
    await assert.rejects(()=>fieldArchive(data,HASH,{request:bad}),/file 1|File 1/);
  }
  let n=0;
  await assert.rejects(()=>fieldArchive(data,HASH,{request:()=>n++?new Response(null,{status:404}):response(originals[0])}),/file 2/);
  await assert.rejects(()=>fieldArchive(data,HASH,{request:async()=>{throw Error('Network unavailable')}}),/Network unavailable/);
  const empty=await unpack(await fieldArchive(seedField(),HASH,{request:()=>assert.fail('No network expected')}));
  assert.equal(empty.size,3);
});

import {basis,starter} from './domain/project.js';
import {coord} from './domain/contract.js';
import {permitArchive,permitPreview} from './domain/permit.js';
async function permitFixture(jurisdiction='City of Noblesville'){
  const d={...starter(),jurisdiction,notes:'PRIVATE DRAFT NOTES',location:'PRIVATE ADDRESS'};
  d.work=coord(d);d.work.code.scope='new';
  const hash=await basis(d);
  const uploaded=archiveInputs();
  const p={...uploaded.plans[0],basis:hash,title:'PRIVATE BOARD TITLE',edition:'PRIVATE EDITION'};
  p.pages[0].code='<script>alert(1)</script>';
  p.pages[0].title='PRIVATE SHEET TITLE';
  d.work.field={plans:[p,{...plan(2),basis:hash},{...plan(3,file(2).id),basis:hash},{...plan(4),basis:NEXT},{...plan(5),basis:hash}],events:[]};
  d.work.field=appendField(d.work.field,hash,{...item,file:file(6),owner:'PRIVATE OWNER',note:'PRIVATE TICKET'});
  const ref=(n,page=2)=>({set:file(n).id,page});
  d.work.code.documents={site:ref(1),construction:ref(1,3),floors:ref(2),wall:ref(4),deed:ref(5)};
  return {d,hash};
}
test('Permit archive contains only linked current PDFs for the office and a private printable transmittal',async()=>{
  const {d,hash}=await permitFixture();
  const preview=permitPreview(d,hash);
  assert.deepEqual(preview.files.map(f=>f.name),[d.work.field.plans[0].file.name]);
  assert.equal(preview.rows.filter(r=>r.status==='Included').length,2);
  assert.equal(preview.rows.filter(r=>r.status==='Superseded').length,1);
  assert.equal(preview.rows.filter(r=>r.status==='Stale design').length,1);
  assert.ok(preview.rows.some(r=>r.status==='Missing link'&&r.conditional));
  const calls=[];
  const archive=await permitArchive(d,hash,{request:async url=>{calls.push(url);return response(originals[0])}});
  assert.deepEqual(calls,['/api/files?id='+file(1).id]);
  const files=await unpack(archive),path='files/'+file(1).id+'.pdf';
  assert.deepEqual([...files.keys()],['index.html',path,'manifest.json']);
  assert.deepEqual(files.get(path),originals[0]);
  const page=files.get('index.html').toString(),manifest=JSON.parse(files.get('manifest.json'));
  assert.ok(page.includes(preview.link)&&page.includes(hash)&&page.includes(sha(originals[0])));
  for(const word of ['Preliminary','No submission or approval','Superseded','Stale design','Missing link','If applicable','&lt;script&gt;',path+'#page=2',path+'#page=3'])assert.ok(page.includes(word),word);
  assert.doesNotMatch(page+JSON.stringify(manifest),/private[- ](?:draft|board|address|owner|ticket|sheet|edition|file)|<script|<img|\/api\/|été|records\.json/i);
  assert.equal(manifest.sha256[path],sha(originals[0]));
  assert.equal(manifest.sha256['index.html'],sha(files.get('index.html')));
});
test('Permit exclusion covers unknown offices, broken page links, stale design and bad file integrity',async()=>{
  const {d,hash}=await permitFixture('Hamilton County');
  assert.deepEqual(permitPreview(d,hash).files.map(f=>f.id),[file(5).id,file(1).id]);
  const none={request:()=>assert.fail('Must validate before network')};
  for(const jurisdiction of ['Other','Unconfirmed','constructor','__proto__']){
    await assert.rejects(()=>permitArchive({...d,jurisdiction},hash,none),/Link at least/);
  }
  d.notes='Changed';
  await assert.rejects(()=>permitArchive(d,hash,none),/design changed/);
  d.notes='PRIVATE DRAFT NOTES';
  d.work.code.documents={site:{set:file(1).id,page:55}};
  assert.ok(permitPreview(d,hash).rows.some(r=>r.status==='Missing sheet'));
  await assert.rejects(()=>permitArchive(d,hash,none),/Link at least/);
  d.work.code.documents.site.page=2;
  await assert.rejects(()=>permitArchive(d,hash,{request:async()=>response(Buffer.alloc(originals[0].length))}),/failed verification/);
});
test('The Blood sheet index preserves Unicode labels and the selected title separator',()=>{
  const raw='\ufeff005000\tA🛠\t East | Hall \t Level 2\r\n \n1|B| West | Room ';
  assert.deepEqual(parseIndex(raw),[{page:1,code:'B',title:'West|Room'},{page:5000,code:'A🛠',title:'East | Hall\tLevel 2'}]);
  assert.equal(parseIndex(Array.from({length:120},(_,i)=>(120-i)+'|A|Sheet').join('\n'))[119].page,120);
  for(const raw of [null,'x'.repeat(25000),'1|X|bad\x00title','9|A|One\n009|B|Two','1|'+('X'.repeat(33))+'|sheet']){
    assert.throws(()=>parseIndex(raw));
  }
  const data=start();data.plans[0].pages[0].page='2';
  assert.throws(()=>validateField(data),/Each sheet/);
});
test('An engine rejection cannot produce an empty or default sheet index',async()=>{
  const {blood,install}=await import('./domain/blood.js');
  const engine=blood();
  try{
    install({...engine,field_scan:()=>-1});
    assert.throws(()=>parseIndex('1|A|Sheet'),/120 sheet entries/);
  }finally{install(engine)}
});

test('Native publication rejects malformed records and reuses metadata independent of property order',()=>{
  const data=start();
  const original=data.plans[0].file;
  const reordered=Object.fromEntries(Object.entries(original).reverse());
  const log=appendField(data,HASH,{...item,file:reordered});
  assert.equal(fieldFiles(log)[0],reordered);
  assert.throws(()=>fieldReport({...log,approved:true},HASH),/Unexpected/);
  const invalid=structuredClone(log);
  invalid.events[0].page=1.5;
  assert.throws(()=>fieldHandover(invalid,HASH,true),/indexed page/);
  assert.throws(()=>fieldHandover({...log,events:[undefined]},HASH),/Unexpected/);
  assert.throws(()=>validateField({...log,events:[{...log.events[0],pin:[Infinity,0]}]}),/Unexpected/);
  assert.throws(()=>appendField(data,HASH,{...item,note:'Invalid\u202e'}));
});

test('All 500 tickets retain their own event history through the HTML retry buffer',()=>{
  const first=appendField(seedField(),HASH,{kind:'rfi',title:'Issue #1',owner:'Reviewer',note:'Construction detail'}).events[0];
  const events=Array.from({length:500},(_,i)=>({...first,id:i+1,ticket:i+1,title:'Issue #'+(i+1)}));
  const data={plans:[],events};
  assert.equal(fieldReport(data,HASH).active,500);
  const markup=fieldHandover(data,HASH,false);
  assert.equal(markup.match(/<h3>#/g).length,500);
  assert.equal(markup.match(/<strong>Entry /g).length,500);
  assert(markup.indexOf('<h3>#500 ')<markup.indexOf('<h3>#1 '));
  assert.throws(()=>appendField(data,HASH,{kind:'rfi',title:'Next',owner:'Reviewer',note:'More details'}),/500 log/);
});

test('A full 12 MiB original survives ZIP32 streaming and independent CRC verification',async()=>{
  const source=Buffer.alloc(12*1024*1024);
  for(let i=0;i<source.length;i+=4096)source.writeUInt32LE(i,i);
  const data=start(),attachment=data.plans[0].file;
  attachment.size=source.length;
  attachment.digest=sha(source);
  const archive=await fieldArchive(data,HASH,{request:async()=>response(source)});
  const files=await unpack(archive);
  assert.deepEqual(files.get('files/'+attachment.id+'.pdf'),source);
});

test('Historical ABI retains direct issue, sequence and closure checks',async()=>{
  const {blood}=await import('./domain/blood.js');
  const engine=blood();
  assert.equal(engine.history_sequence(2,2,1,true,true,true,false),2);
  assert.equal(engine.history_sequence(2,2,1,true,true,true,true),0);
  assert.equal(engine.record_replacement(true,false,20250301,20250302,true),2);
  assert.equal(engine.record_replacement(true,false,20250301,20250302,false),0);
  assert.equal(engine.record_closure(true,0,2,true,true,true,true,20250301,20250302,true,true),1);
  assert.equal(engine.record_closure(true,0,2,true,true,true,true,20250301,20250302,true,false),0);
});

test('trade ZIP includes only current whole PDFs, live flags and indexed links, excluding the private register',async()=>{
  const original=archiveInputs(),requests=[];
  const prior={...plan(3),edition:'Earlier copy'};
  const stale={...plan(4),basis:NEXT,edition:'Stale copy'};
  original.plans=[prior,stale,{...original.plans[0],replaces:prior.file.id,edition:'Rev 2 <script>',
    pages:parseIndex('3|A102|New floor\n5|e-101|Light <img>\n8|M1.0|Ductwork\n12|P1|First page')}];
  const reopened=appendField(original,HASH,{...item,ticket:1,date:'2025-03-18',status:'hold',page:5});
  const withOpen=appendField(reopened,HASH,{...item,status:'open',page:5});
  const data=appendField(withOpen,HASH,{kind:'change',status:'hold',title:'Private hold',note:'Do not export this',owner:'Private reviewer'});
  const packet=await unpack(await tradeArchive(data,HASH,{request:url=>{
    requests.push(url);
    return response(originals[0]);
  }}));
  const pdf='files/'+file(1).id+'.pdf';
  assert.deepEqual(requests,['/api/files?id='+file(1).id]);
  assert.deepEqual([...packet.keys()],['index.html',pdf,'manifest.json']);
  assert.deepEqual(packet.get(pdf),originals[0]);
  const html=packet.get('index.html').toString(),manifest=packet.get('manifest.json').toString();
  assert.equal(JSON.parse(manifest).sha256['index.html'],sha(packet.get('index.html')));
  for(const word of ['Electrical','Mechanical','Architecture','Other sheets','Rev 2 &lt;script&gt;','Light &lt;img&gt;','2 on hold','Hold #1','Open #4','Overdue','No authorization to build','@media print'])
    assert.ok(html.includes(word),word);
  for(const n of [3,5,8,12])assert.ok(html.includes('href="'+pdf+'#page='+n+'"'));
  assert.doesNotMatch(html,/Plumbing/);
  const light=html.match(/<article>[^]*?<\/article>/g).find(row=>row.includes('e-101'));
  assert.match(light,/Hold #1/);
  assert.match(light,/Open #4/);
  assert.doesNotMatch(html.replace(light,''),/Hold #1/);
  for(const [,id] of html.matchAll(/href="#([^"]+)"/g))assert.ok(html.includes('id="'+id+'"'));
  for(const value of [file(2).id,file(3).id,file(4).id])assert.ok(!(html+manifest).includes(value));
  assert.doesNotMatch(html+manifest,/Earlier copy|Stale copy|<script|<img|https?:|\/api\/|private (?:reviewer|hold|design|person|adjustment|decision)|Do not export|On-site|\.png|records\.json/i);
  const full=fieldHandover(data,HASH,true);
  assert.match(full,/href="#ticket-1"/);
  assert.match(full,/id="ticket-1"/);
  assert.match(full,/Earlier copy/);
  assert.match(full,/Superseded/);
  assert.match(full,/Stale copy/);
  assert.doesNotMatch(full.split('id="all-sets"')[0],/Earlier copy|Stale copy/);
});

test('ambiguous sheet codes stay together for resolution and a missing current edition refuses export',async()=>{
  const data={plans:[plan(),plan(2)],events:[]};
  data.plans[1].pages=parseIndex('1|a103|Another floor\n2|FP101|Sprinklers\n3|Z99|Owner index');
  const html=fieldHandover(data,HASH,true);
  assert.match(html,/Fire protection/);
  assert.match(html,/Resolve duplicate codes · 2/);
  assert.equal(html.match(/Duplicate code · Confirm edition/g).length,2);
  assert.match(html,/Other sheets · 1/);
  const never={request:()=>assert.fail('no current PDF should be requested')};
  await assert.rejects(()=>tradeArchive(data,NEXT,never),/current PDF/);
  await assert.rejects(()=>tradeArchive(data,'bad basis',never));
  await assert.rejects(()=>tradeArchive(seedField(),HASH,never),/current PDF/);
  await assert.rejects(()=>tradeArchive(archiveInputs(),HASH,{request:()=>response(new Uint8Array(originals[0].length))}),/failed verification/);
  const closed=await unpack(await tradeArchive(archiveInputs(),HASH,{request:()=>response(originals[0])}));
  assert.doesNotMatch(closed.get('index.html').toString(),/Hold #|Open #|ticket-1|Private decision/);
});

test('all 1,920 indexed pages fit a trade handoff with exact edition and page flags',()=>{
  const prefixes=['G','C','L','A','S','M','P','E','FA','T','I','X'];
  const plans=Array.from({length:16},(_,set)=>({...plan(set+1),
    pages:Array.from({length:120},(_,i)=>({page:i+1,code:prefixes[i%12]+(100+set*120+i),title:'Detail'}))
  }));
  const data=appendField({plans,events:[]},HASH,{...item,status:'hold',plan:file(16).id,page:120});
  const {sets,html}=tradeIndex(data,HASH);
  assert.deepEqual(sets,plans.map((_,i)=>i));
  assert.equal(html.match(/<article>/g).length,1920);
  assert.equal(html.match(/href="#group-/g).length,prefixes.length);
  assert.equal(html.match(/Hold #1/g).length,1);
  assert.ok(html.includes('files/'+file(16).id+'.pdf#page=120">X2019'));
  assert.match(html,/Set 16 · Issue 16 · 2025-02-28 · PDF page 120<\/small> <b>Hold #1/);
});

test('crew index distinguishes blocked milestones, unassigned holds and holds on superseded sheets',()=>{
  const held=appendField(start(),HASH,{...item,status:'hold'});
  const data=appendField(held,HASH,{kind:'change',status:'hold',title:'Private request',note:'Private change',owner:'Private reviewer'});
  data.plans.push(plan(2,file(1).id));
  const milestones=Array(27).fill('recorded');
  milestones[16]='blocked';
  milestones[17]='open';
  milestones[18]='outdated';
  const context={milestones,open:8,gap:true,scope:false};
  const {html,sets}=tradeIndex(data,HASH,context);
  assert.deepEqual(sets,[1]);
  assert.match(html,/Field tickets · 2 on hold/);
  assert.match(html,/Active field holds<\/b> #(?:1 #2|2 #1)<\/p>/);
  assert.match(html,/Project milestones · 1 blocked · 1 open · 1 to recheck/);
  assert.match(html,/Stop affected work/);
  assert.match(html,/Permit checklist · 8 actions need evidence/);
  assert.match(html,/Town code missing/);
  assert.match(html,/outside verified scope/);
  assert.doesNotMatch(html,/Private|Issue 1|Project log/);
  const clear=tradeIndex(start(),HASH,{...context,gap:false,scope:true}).html;
  assert.match(clear,/Field tickets · 0 on hold/);
  assert.match(clear,/Project milestones · 1 blocked/);
  assert.doesNotMatch(clear,/Town code missing|outside verified scope|Active field holds/);
  const absent=tradeIndex(start(),HASH).html;
  assert.match(absent,/milestone status unavailable/);
  assert.match(absent,/Permit checklist unavailable/);
});
