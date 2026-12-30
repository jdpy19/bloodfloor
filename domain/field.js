import {blood,vector,outVector} from './blood.js';
// User-entered registers are separate from approval and design geometry.
// Entries are kept in arrival order. A later entry updates a ticket without
// replacing the old evidence. The parent persists snapshots as revisions.
export const fieldKinds = Object.freeze({
  review:'Design review',permit:'Permit record',rfi:'Request for information',
  change:'Change request',issue:'Field discrepancy',punch:'Punch item',
  inspection:'Inspection',asbuilt:'As-built record',occupancy:'Occupancy record',handover:'Handover'
});
export const officeKinds=['review','permit'];
export const documentKinds=Object.freeze(['review','permit','inspection','asbuilt','occupancy','handover']);
export const fieldStates={open:'Open',hold:'Hold',closed:'Closed in log'};
export const fieldDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Indiana/Indianapolis',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function seedField(){return {plans:[],events:[]}}
const requireValue=(v,m)=>{if(!v)throw Error(m)};
const string=(s,max,min=1)=>typeof s==='string'&&s.length<=max&&s.trim().length>=min&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/.test(s);
const stamp=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export const dateOK=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const dayCode=iso=>Number(iso?.replaceAll('-','')??0);
const closureErrors=[
  null,'This sheet was superseded. Link the current sheet before closing.',
  'Choose an indexed page and a log date on or after the set issue date.',
  'Link closure to the reviewed design edition.',
  'Enter the external decision, correction or evidence reference before closing.',
  'Attach the source document or photo with this closure.'
];
function exact(v,keys){
  const a=keys.split(' ');
  requireValue(v&&typeof v==='object'&&!Array.isArray(v)&&a.length===Object.keys(v).length&&a.every(k=>Object.hasOwn(v,k)),'Unexpected or missing plan or field property.');
}
function validSheet(sheet){
  exact(sheet,'page code title');
  requireValue(Number.isInteger(sheet.page)&&blood().within_bounds(sheet.page,1,5000)&&string(sheet.title,100)&&string(sheet.code,32),'Each sheet needs a page from 1 to 5000, code and title.');
}
function validateIndex(pages){
  requireValue(Array.isArray(pages)&&pages.length&&pages.length<=120,'Index between 1 and 120 pages in each set.');
  const seen=new Set();
  for(const sheet of pages){
    validSheet(sheet);
    requireValue(!seen.has(sheet.page),'Each indexed PDF page must be unique.');
    seen.add(sheet.page);
  }
}
export function parseIndex(raw){
  requireValue(typeof raw==='string'&&raw.length<25000,'Use at most 120 sheet entries.');
  const pages=raw.trim()?raw.split(/\r?\n/).filter(t=>t.trim()).map(row=>{
    const separator=row.includes('\t')?'\t':'|';
    const [p,code,...rest]=row.split(separator).map(t=>t.trim());
    requireValue(/^\d+$/.test(p),'Enter the PDF page, sheet code and title on each line.');
    return {page:Number(p),code,title:rest.join(separator).trim()};
  }):[{page:1,code:'P1',title:'First page'}];
  validateIndex(pages);
  return pages.sort((a,b)=>a.page-b.page);
}
// Keep register, milestone and ZIP references on the same file contract.
// File IDs and hashes must survive a JSON round-trip as strings.
export function validateAttachment(f){
  exact(f,'id name type digest size');
  requireValue(typeof f.id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(f.id)&&
    string(f.name,200)&&!/[\\/\n\r]/.test(f.name)&&stamp(f.digest)&&Number.isInteger(f.size)&&f.size>=12&&f.size<=12*1024*1024&&
    ['application/pdf','image/jpeg','image/png','image/webp'].includes(f.type),'Check the uploaded document, type, size and digest.');
}
export function validateField(data){return checkRegister(data,null)}
function checkRegister(data,appended){
  exact(data,'plans events');
  const {plans,events}=data,today=fieldDay();
  requireValue(Array.isArray(plans)&&plans.length<=16&&Array.isArray(events)&&events.length<=500,'Use up to 16 sets and 500 log entries in a project.');
  const files=new Map(),byId=new Map(),superseded=new Set(),latest=new Map();
  function checkFile(f){
    validateAttachment(f);
    const previous=files.get(f.id);
    requireValue(!previous||Object.keys(f).every(k=>previous[k]===f[k]),'Conflicting file references.');
    files.set(f.id,f);
    requireValue(files.size<=16,'This project already has 16 field and plan files. Reuse an existing file.');
  }
  for(const p of plans){
    exact(p,'file title edition date basis pages replaces');
    checkFile(p.file);
    requireValue(p.file.type==='application/pdf'&&!byId.has(p.file.id),'Each set must point to a distinct PDF file.');
    requireValue(string(p.title,100)&&string(p.edition,50)&&dateOK(p.date)&&p.date<=today&&stamp(p.basis),'Check the plan title, edition, design reference and issue date.');
    validateIndex(p.pages);
    if(p.replaces!==null){
      const old=byId.get(p.replaces);
      const status=blood().record_replacement(!!old,superseded.has(p.replaces),dayCode(old?.date),dayCode(p.date),p.file.digest===old?.file.digest);
      requireValue(status===0,[null,'Choose one current set issued on or before this edition.','The replacement is identical to the prior PDF.'][status]);
      superseded.add(p.replaces);
    }
    byId.set(p.file.id,p);
  }
  let seq=0;
  for(const e of events){
    exact(e,'id ticket kind title owner date due status note reference basis file plan page pin');
    const prev=latest.get(e.ticket);
    const code=blood().history_sequence(++seq,Number.isFinite(e.id)?e.id:NaN,Number.isFinite(e.ticket)?e.ticket:NaN,
      !!prev,prev?.kind===e.kind,prev?.title===e.title,prev?.date<=e.date);
    requireValue(code===0,[null,'Check log entry sequence.','Check ticket reference, type and date.'][code]);
    requireValue(typeof e.kind==='string'&&Object.hasOwn(fieldKinds,e.kind)&&typeof e.status==='string'&&Object.hasOwn(fieldStates,e.status),'Choose a valid record type and status.');
    requireValue(string(e.owner,120)&&string(e.title,130)&&string(e.note,2000,3)&&string(e.reference,180,0)&&stamp(e.basis),'Enter a title, responsible person, design reference and details.');
    requireValue(dateOK(e.date)&&e.date<=today&&(e.due===''||dateOK(e.due)),'Choose valid dates. The log date cannot be in the future.');
    if(e.file!==null)checkFile(e.file);
    if(e.plan===null)requireValue(e.page===null&&e.pin===null,'Choose a plan before placing a pin.');
    const plan=byId.get(e.plan);
    const status=blood().record_closure(e.status==='closed',documentKinds.indexOf(e.kind),e.reference.trim().length,!!e.file,
      e.plan!==null,plan?.pages.some(s=>s.page===e.page),plan?.basis===e.basis,dayCode(plan?.date),dayCode(e.date),
      superseded.has(e.plan),e===appended);
    requireValue(status===0,closureErrors[status]);
    if(e.pin!==null)requireValue(Array.isArray(e.pin)&&e.pin.length===2&&[e.pin[0],e.pin[1]].every(n=>Number.isFinite(n)&&blood().within_bounds(n,0,100)),'Use two pin coordinates from 0 to 100 percent.');
    latest.set(e.ticket,e);
  }
  requireValue(new TextEncoder().encode(JSON.stringify(data)).length<=500000,'This register exceeds 500 kB. Reduce the notes or sheet index.');
  return data;
}
export function fieldFiles(data){
  validateField(data);
  return [...new Map([...data.plans,...data.events].filter(r=>r.file).map(r=>[r.file.id,r.file])).values()];
}
export function appendField(data,hash,patch){
  validateField(data);
  const keys='ticket kind title owner date due status note reference file plan page pin'.split(' ');
  requireValue(patch&&typeof patch==='object'&&!Array.isArray(patch)&&Object.keys(patch).every(k=>keys.includes(k)),'Unknown field update.');
  const id=data.events.length+1,ticket=patch.ticket??id;
  const prev=data.events.findLast(e=>e.ticket===ticket);
  requireValue(patch.ticket==null||prev,'Ticket to update does not exist.');
  const plan=Object.hasOwn(patch,'plan')?patch.plan:prev?.plan??null;
  const inherit=blood().history_inherit(plan===prev?.plan,!Object.hasOwn(patch,'page')||patch.page===prev?.page);
  const page=Object.hasOwn(patch,'page')?patch.page:(inherit?prev.page:null);
  const pin=Object.hasOwn(patch,'pin')?patch.pin:(inherit===2?prev.pin:null);
  const event={id,kind:prev?.kind,title:prev?.title,status:'open',date:fieldDay(),due:prev?.due||'',reference:'',file:null,plan,page,pin,...patch,ticket,basis:hash};
  return checkRegister({...data,events:[...data.events,event]},event);
}
export function fieldRows(data,hash){
  const plans=new Map(data.plans.map(p=>[p.file.id,p]));
  const old=new Set(data.plans.map(p=>p.replaces).filter(Boolean));
  const rows=data.events.flatMap(e=>{
    const set=plans.get(e.plan);
    return [e.ticket,e.basis===hash,old.has(e.plan),!!set&&set.basis!==hash,e.status==='closed',dayCode(e.due),e.status==='hold'];
  });
  const table=vector(rows,(p,n)=>outVector(1+2*data.events.length,(o,m)=>
    requireValue(blood().history_rows(p,n,dayCode(fieldDay()),o,m),'Invalid field register.')));
  return Array.from({length:table[0]},(_,i)=>{
    const e=data.events[table[1+i*2]],flags=table[2+i*2],set=plans.get(e.plan);
    const sheet=set?.pages.find(s=>s.page===e.page);
    return {...e,stale:!!(flags&1),active:!!(flags&2),overdue:!!(flags&4),set,sheet};
  });
}
// Only aggregate observations leave the register. A logged decision is a
// reference for verification by its issuer, never a release by this system.
const edition=(plans,p,hash)=>blood().record_plan(true,true,plans.some(s=>s.replaces===p.file.id),p.basis===hash);
const editionLabels=[null,null,'Superseded','Recheck design','Confirm edition with issuer'];
export function fieldReport(data,hash){
  validateField(data);
  const rows=fieldRows(data,hash);
  const flags=rows.flatMap(r=>[r.stale|(r.active<<1)|(r.overdue<<2),r.status==='hold',r.kind==='issue',documentKinds.indexOf(r.kind)]);
  const [sets,plansToCheck,tickets,active,holds,recheck,overdue,discrepancies,...findings]=
    vector(data.plans.map(p=>edition(data.plans,p,hash)),(p,n)=>vector(flags,(r,m)=>
      outVector(12+documentKinds.length,(o,len)=>blood().record_summary(p,n,r,m,o,len))));
  const planState=['unknown','review','fail','pass'];
  const checks=[],add=(id,title,state,detail)=>checks.push({id:'LOG-'+id,title,state,detail,ref:'Private register · User-reported records'});
  add('SETS','Drawing register',planState[findings[0]],!sets?'No current PDF sets indexed.':'Latest sets · '+sets+'. Linked to a different design · '+plansToCheck+'. Verify editions, contents and signatures with their issuers.');
  add('HOLDS','Reported holds',planState[findings[1]],holds+' holds recorded. Unreported work is outside this count.');
  add('CURRENT','Record links',planState[findings[2]],recheck+' tickets refer to an earlier design or superseded PDF.');
  add('OUTSTANDING','Outstanding work',planState[findings[3]],'Outstanding tickets · '+active+' / Unresolved discrepancies · '+discrepancies+' / Overdue · '+overdue+'.');
  for(const [index,k] of documentKinds.entries()){
    const done=findings[4+index];
    add(k.toUpperCase(),fieldKinds[k]+' evidence',planState[blood().record_document(done)],done+' current closures with a source attachment. Confirm scope, authenticity and applicability with the responsible party.');
  }
  return {checks,approval:false,sets,plansToCheck,tickets,active,holds,recheck,overdue,discrepancies};
}
const escape=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
// Use generated paths only. User-provided names are display text.
export function fieldArchivePath(f){
  return 'files/'+f.id+'.'+({'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[f.type];
}
export function fieldHandover(data,hash,withFiles=false){
  const report=fieldReport(data,hash),rows=fieldRows(data,hash);
  const link=(f,title,n)=>withFiles?'<a href="'+fieldArchivePath(f)+(n?'#page='+n:'')+'">'+escape(title)+'</a>':escape(title);
  const file=f=>'<p>Original · '+link(f,f.name)+' · '+f.size+' bytes<br>SHA-256 · <code>'+f.digest+'</code></p>';
  const detail=e=>{
    const plan=data.plans.find(p=>p.file.id===e.plan);
    const s=plan?.pages.find(s=>s.page===e.page);
    return '<section><strong>Entry '+e.id+' · '+e.date+' · '+escape(fieldStates[e.status])+'</strong>'+
      '<p>'+escape(e.owner)+(e.due?' · Due '+e.due:'')+(e.reference?' · '+escape(e.reference):'')+'</p>'+
      '<p>'+escape(e.note)+'</p>'+(plan?'<p>'+escape(plan.title)+' · '+escape(plan.edition)+' · '+link(plan.file,s.code,e.page)+' · PDF page '+e.page+(e.pin?' · Pin '+e.pin[0]+'% across / '+e.pin[1]+'% down':'')+'</p>':'')+
      (e.file?file(e.file):'')+'<small>Linked design · '+e.basis+'</small></section>';
  };
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;;style-src &apos;unsafe-inline&apos;"><title>Private field register</title>'+
    '<style>body{margin:2rem auto;max-width:54rem;padding:0 1rem;font:16px/1.48 system-ui;color:#143730;overflow-wrap:anywhere}h1,h2{font-family:Georgia}h2,h3{break-after:avoid}section{padding:.65rem 0;border-top:1px solid #ccdeda;break-inside:avoid}p{white-space:pre-wrap;margin:.35rem 0}small,code{color:#45615b}b{color:#9b4019}@media print{body{margin:0;padding:0;font-size:10pt}@page{margin:.65in}}</style>'+
    '<body><b>Private snapshot · Verify original documents before use. No permit, signature or release is issued here.</b><h1>Field register</h1><p>'+fieldDay()+' · '+report.active+' outstanding · '+report.holds+' on hold · '+report.recheck+' to recheck</p><small>Design · '+escape(hash)+'</small>'+
    '<p>Sheet references and pins are manually entered. Pins use percentages measured from the top left corner. '+(withFiles?'Keep this index with the files folder. The archive includes superseded editions and is unencrypted.':'Keep original files separately.')+' This snapshot may become outdated.</p><h2>Drawing index</h2>'+
    (data.plans.map(p=>'<section><strong>'+escape(p.title)+' · '+escape(p.edition)+' · '+p.date+'</strong><p><b>'+editionLabels[edition(data.plans,p,hash)]+'</b></p>'+
      file(p.file)+'<small>Design · '+p.basis+'</small>'+p.pages.map(s=>'<p>'+link(p.file,s.code,s.page)+' · '+escape(s.title)+' · p. '+s.page+'</p>').join('')+'</section>').join('')||'<p>No sets indexed.</p>')+
    '<h2>Ticket history</h2>'+(rows.map(row=>'<h3>#'+row.ticket+' · '+fieldKinds[row.kind]+' · '+escape(row.title)+'</h3><b>'+(row.stale?'Recheck · ':'')+(row.overdue?'Overdue · ':'')+fieldStates[row.status]+'</b>'+
      data.events.filter(e=>e.ticket===row.ticket).map(detail).join('')).join('')||'<p>No entries.</p>')+
    '<h2>Manual checks</h2>'+report.checks.map(c=>'<section><strong>'+escape(c.title)+' · '+c.state+'</strong><p>'+escape(c.detail)+'</p></section>').join('')+'</body></html>';
}
