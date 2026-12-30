import {blood,text,vector} from './blood.js';
import {validateAttachment} from './field.js';
import {designExtension,validateCoord,buildingKeys,codeVersion} from './contract.js';
// Public interchange contract. Inputs contain decisions and observations, never verdicts.
export const version='fieldwork/1';
export const projectDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Indiana/Indianapolis',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const policy=codeVersion;
export const fields={
  width:['Building width','in',648,864,12],depth:['Building depth','in',456,600,12],
  split:['West wing','in',216,264,6],hall:['Hall offset span','in',84,108,6],
  porch:['Porch depth','in',60,108,6],pitch:['Roof pitch','/ 12',6,12,1],
  rise:['Floor to floor','in',116,136,1],risers:['Risers','count',13,18,1],tread:['Tread depth','in',9,11,.25],
  lotW:['Lot width','ft',20,20000,1],lotD:['Lot depth','ft',20,20000,1],
  x:['From west','ft',0,20000,1],y:['From north','ft',0,20000,1],
  front:['Front minimum','ft',0,5000,1],rear:['Rear minimum','ft',0,5000,1],side:['Side minimum','ft',0,5000,1],
  accuracy:['Uncertainty ±','ft',0,5000,.1],startZ:['Start elevation','ft',-1000,20000,1],endZ:['End elevation','ft',-1000,20000,1],run:['Horizontal run','ft',.01,30000,1]
};
export const optional=['front','rear','side','accuracy','startZ','endZ','run'];
export const defaults={width:720,depth:480,split:240,hall:96,rise:126,risers:15,tread:10,porch:72,wall:6,pitch:9,height:108,lotW:240,lotD:360,x:84,y:90,front:null,rear:null,side:null,accuracy:null,startZ:null,endZ:null,run:null,points:[]};
export const designFields=Object.fromEntries(Object.entries(fields).filter(([k])=>!['lotW','lotD','accuracy','front','rear','side','startZ','endZ','run'].includes(k)));
export const observations={
  boundary:{label:'Survey precision',help:'Use a surveyor’s reported relative positional accuracy for one pair of points on a single-family residential lot. Leave blank for a parent tract, another use or unknown survey class. Never infer this from the parcel sketch.',values:{distance:['Point distance (ft)',0.001,100000],error:['Relative positional accuracy (ft)',0,1000]}},
  civil:{label:'Foundation drainage',help:'Use one unobstructed 10 ft transect across pervious soil. Record elevations on one datum, starting at the foundation and moving directly away. Leave blank for paving, barriers, swales or alternative designs.',values:{wall:['At wall (ft)',-1000,20000],out:['10 ft away (ft)',-1000,20000]}},
  access:{label:'Upper bedroom escape windows',help:'Use the rectangular net clear opening in normal operation for one new above-grade-floor escape window per room. Measure sill height from the finished floor. Leave other cases blank. All values are in inches.',values:Object.fromEntries([2,3].flatMap(i=>[['w'+i,['Bedroom '+i+' · Clear width',0.01,200]],['h'+i,['Clear height',0.01,200]],['s'+i,['Sill height',0,200]]]))}
};
export const tasks='brief reference scope boundary zoning utilities siteplan layout drawings access structure civil mep energy application release permit sitework foundation framing changes rough final corrections asbuilt occupancy turnover'.split(' ');
export function starter(name='Modern Farmhouse',sample=true){
  return {version, name, location:sample?'Bloodfloor Studio · Hamilton County, IN':'', jurisdiction:'Unconfirmed', notes:sample?'A two-level farmhouse with a timber porch, white board-and-batten siding and a metal roof. Study the ground floor before selecting a lot. Dimensions and parcel are illustrative.':'',sample,p:{...defaults,points:[]},records:{}};
}
const assert=(v,msg)=>{if(!v)throw new Error(msg)};
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)&&[null,Object.prototype].includes(Object.getPrototypeOf(v));
function exact(v,keys) {
  assert(obj(v)&&Object.keys(v).every(k=>keys.includes(k))&&keys.every(k=>Object.hasOwn(v,k)),'Unexpected or missing field');
}
const str=(v,max,min=0)=>typeof v==='string'&&v.length<=max&&v.trim().length>=min;
export function checkInputs(p){
  exact(p,Object.keys(defaults));
  for(const [key,[label,,lo,hi]] of Object.entries(fields)){
    const n=p[key]; if(n===null&&optional.includes(key))continue;
    const status=text(key,(ptr,len)=>blood().measure_step(ptr,len,Number.isFinite(n)?n:NaN,lo,hi));
    assert(status,label+' must be between '+lo+' and '+hi);
    if(status===2)throw Error(key==='tread'?'Use quarter inches for tread depth':key==='risers'?'Use whole risers':'Use whole inches or whole pitch values for '+label);
  }
  assert(Number.isFinite(p.wall)&&Number.isFinite(p.height)&&blood().measure_template(p.wall,p.height),'This template uses 6-inch exterior walls and a 108-inch clear ceiling');
  const a=p.points;
  assert(Array.isArray(a)&&(!a.length||a.length>=3)&&a.length<=500,'Use a simple polygon with 3–500 vertices');
  if(a.length){
    assert(a.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(n=>Number.isFinite(n)&&blood().within_bounds(n,0,20000))),'Invalid lot vertex');
    assert(vector(a.flat(),(ptr,len)=>blood().measure_extents(ptr,len,p.lotW,p.lotD)),'Parcel extents do not match');
  }
  return p;
}
export function validate(d) {
  const has=Object.hasOwn(d??{},'work');
  exact(d,[...Object.keys(starter()),...(has?['work']:[])]);
  if(has)validateCoord(d.work);
  assert(d.version===version&&str(d.name,90,1)&&str(d.location,180)&&str(d.notes,5000)&&typeof d.sample==='boolean','Check project format, name and notes');
  assert(['Unconfirmed','City of Noblesville','Hamilton County','Other'].includes(d.jurisdiction),'Invalid jurisdiction');
  checkInputs(d.p);
  assert(obj(d.records),'Missing record collection');
  // Reject a backup that assigns conflicting names, sizes or hashes to a
  // stored file before any attempt to fetch the linked evidence.
  const attachments=new Map();
  if(has)for(const row of [...d.work.field.plans,...d.work.field.events]){
    if(row.file)attachments.set(row.file.id,row.file);
  }
  for(const [key,r] of Object.entries(d.records)){
    assert(tasks.includes(key),'Unrecognized evidence milestone');
    const observed=key==='final'&&Object.hasOwn(r??{},'readings');
    const hasValues=Object.hasOwn(observations,key)&&Object.hasOwn(r??{},'values');
    if(hasValues){
      const config=observations[key].values;
      exact(r.values,Object.keys(config));
      for(const [k,[label,min,max]] of Object.entries(config)){
        const n=r.values[k];
        assert(n===null||(Number.isFinite(n)&&blood().within_bounds(n,min,max)),label+' must be between '+min+' and '+max);
      }
    }
    exact(r,['note','by','date','file','basis',...(observed?['readings']:[]),...(hasValues?['values']:[]),...(Object.hasOwn(r??{},'blocked')?['blocked']:[])]);
    assert(!Object.hasOwn(r,'blocked')||typeof r.blocked==='boolean','Invalid record status');
    if(observed){
      exact(r.readings,['risers','treads']);
      const {risers,treads}=r.readings;
      assert([risers,treads].every(a=>Array.isArray(a)&&a.length<=30&&a.every(Number.isFinite))&&
        vector(risers,(a,n)=>vector(treads,(b,m)=>blood().measure_flight(a,n,b,m))),'Use 2–30 positive riser heights and one fewer tread depths, all in inches.');
    }
    assert(str(r.note,2400,3)&&str(r.by,120,1)&&str(r.date,10,10)&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isFinite(Date.parse(r.date))&&new Date(r.date).toISOString().slice(0,10)===r.date&&r.date<=projectDay(),'Provide a reference, responsible person and valid date');
    assert(typeof r.basis==='string'&&/^[a-f0-9]{64}$/.test(r.basis),'Invalid evidence revision');
    if(r.file!==null){
      validateAttachment(r.file);
      const old=attachments.get(r.file.id);
      assert(!old||Object.keys(r.file).every(k=>old[k]===r.file[k]),'Conflicting file references.');
      attachments.set(r.file.id,r.file);
    }
  }
  return d;
}
export function propose(d,patch){
  validate(d);
  assert(obj(patch)&&Object.keys(patch).length>0,'Supply at least one parameter');
  for(const k of Object.keys(patch))assert(Object.hasOwn(designFields,k),'Cannot change '+k+' in an agent proposal');
  if(d.work?.model&&buildingKeys.some(k=>Object.hasOwn(patch,k)&&patch[k]!==d.p[k]))throw Error('This project uses an edited building. Propose object changes in the building model.');
  return validate(structuredClone({...d,p:{...d.p,...patch}}));
}
export const delta=(a,b)=>Object.keys(fields).filter(k=>a.p[k]!==b.p[k]).map(k=>({key:k,before:a.p[k],after:b.p[k]}));
export function designKey(d){
  // Exact canonical design data, retained in history. Compare its digest to each record.
  return JSON.stringify([policy,d.name,d.location,d.jurisdiction,d.notes,Object.keys(defaults).map(k=>d.p[k]),designExtension(d)]);
}
export async function digest(bytes){
  const value=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(value),n=>n.toString(16).padStart(2,'0')).join('');
}
export const basis=d=>digest(new TextEncoder().encode(designKey(d)));
export const recordStates=['open','blocked','outdated','recorded'];
export function recordState(d,id,hash){
  const r=d.records[id];
  return recordStates[blood().record_milestone(!!r,!!r?.blocked,r?.basis===hash)];
}
