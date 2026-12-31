import {blood,text,vector,outVector,render} from './blood.js';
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
export const dateOK=v=>typeof v==='string'&&!!text(v,blood().coord_day);
const dayCode=iso=>Number(iso.replaceAll('-',''));
// BF-FIELD. Blood keeps the page grammar, bounds, uniqueness and sort
// order identical across imported sheets and the saved register.
const indexErrors=['Use at most 120 sheet entries.','Enter the PDF page, sheet code and title on each line.',
  'Index between 1 and 120 pages in each set.','Each sheet needs a page from 1 to 5000, code and title.',
  'Each indexed PDF page must be unique.'];
const indexStatus=code=>requireValue(code===0,indexErrors[code]??indexErrors[0]);
function validateIndex(pages){
  const length=s=>string(s,Infinity)?s.length:0;
  const rows=pages.flatMap(s=>{
    return [s.page,length(s.code),length(s.title)];
  });
  return vector(rows,(p,n)=>outVector(pages.length,(o,m)=>indexStatus(blood().field_index(p,n,o,m))));
}
export function parseIndex(raw){
  requireValue(typeof raw==='string'&&raw.length<25000,indexErrors[0]);
  const units=Array.from({length:raw.length},(_,i)=>raw.charCodeAt(i));
  const data=vector(units,(p,n)=>outVector(493+n,(o,m)=>indexStatus(blood().field_scan(p,n,o,m))));
  const decode=(a,b)=>String.fromCharCode(...data.slice(a,b));
  const pages=Array.from({length:data[0]},(_,i)=>{
    const [page,a,b,c]=data.slice(1+4*i,5+4*i);
    return {page,code:decode(a,b),title:decode(b,c)};
  });
  return validateIndex(pages).map(i=>pages[i]);
}
// BF-FIELD. Do not let JSON coerce non-finite measurements, array holes,
// missing fields or functions into plausible null links or coordinates.
const packet=value=>JSON.stringify(value,(_,v)=>{
  if(['undefined','function','symbol'].includes(typeof v)||typeof v==='number'&&!Number.isFinite(v))
    throw Error('Unexpected or missing plan or field property.');
  return v;
});
const errors=[null,'Unexpected or missing plan or field property.','Use up to 16 sets and 500 log entries in a project.',
  'Check the uploaded document, type, size and digest.','Conflicting file references.',
  'This project already has 16 field and plan files. Reuse an existing file.','Each set must point to a distinct PDF file.',
  'Check the plan title, edition, design reference and issue date.','Choose one current set issued on or before this edition.',
  'The replacement is identical to the prior PDF.',...indexErrors.slice(2),
  'Check log entry sequence.','Check ticket reference, type and date.','Choose a valid record type and status.',
  'Enter a title, responsible person, design reference and details.','Choose valid dates. The log date cannot be in the future.',
  'Choose a plan before placing a pin.','This sheet was superseded. Link the current sheet before closing.',
  'Choose an indexed page and a log date on or after the set issue date.','Link closure to the reviewed design edition.',
  'Enter the external decision, correction or evidence reference before closing.','Attach the source document or photo with this closure.',
  'Use two pin coordinates from 0 to 100 percent.','This register exceeds 500 kB. Reduce the notes or sheet index.',
  'Invalid archive file list.','Repeated archive file ID.'];
const status=code=>requireValue(code===0,errors[code]);
export function validateAttachment(f,list=false){
  status(text(packet(f),(p,n)=>blood().field_attachments(p,n,list)));
}
function checkRegister(data,appended){
  return text(packet(data),(p,n)=>outVector(17,(o,m)=>
    status(blood().field_register(p,n,dayCode(fieldDay()),appended,o,m))));
}
export function validateField(data){
  checkRegister(data,false);
  return data;
}
export function fieldFiles(data){
  const [count,...positions]=checkRegister(data,false);
  return positions.slice(0,count).map(i=>(i<16?data.plans[i]:data.events[i-16]).file);
}
export function appendField(data,hash,patch){
  validateField(data);
  const {id,ticket,defaults,error}=JSON.parse(text(packet({events:data.events,patch,today:fieldDay()}),(p,n)=>
    render((o,m)=>blood().field_append(p,n,o,m),1024)));
  requireValue(!error,error);
  const event={id,...defaults,...patch,ticket,basis:hash};
  const next={...data,events:[...data.events,event]};
  checkRegister(next,true);
  return next;
}
// The native queue and report share the same local day and validation.
// Browser rows keep object identity for opening a referenced sheet.
function publish(data,hash,mode,context){
  return text(packet({data,hash:hash??'',today:fieldDay(),...context&&{context}}),(p,n)=>render((o,m)=>{
    const result=blood().field_publish(p,n,mode,o,m);
    if(result<0)throw Error(mode===0?'Invalid field register.':errors[-result]);
    return result;
  }));
}
export function fieldRows(data,hash){
  const plans=new Map(data.plans.map(p=>[p.file.id,p]));
  return JSON.parse(publish(data,hash,0)).map(([i,flags])=>{
    const e=data.events[i],set=plans.get(e.plan);
    const sheet=set?.pages.find(s=>s.page===e.page);
    return {...e,stale:!!(flags&1),active:!!(flags&2),overdue:!!(flags&4),set,sheet};
  });
}
export const tradeIndex=(data,hash,context)=>JSON.parse(publish(data,hash,4,context));
export const fieldReport=(data,hash)=>JSON.parse(publish(data,hash,1));
export const fieldHandover=(data,hash,withFiles=false)=>publish(data,hash,withFiles?3:2);
// Use generated paths only. User-provided names are display text.
export function fieldArchivePath(f){
  return text(f.id,(p,n)=>text(f.type,(t,m)=>render((o,z)=>blood().field_path(p,n,t,m,o,z),48)));
}
