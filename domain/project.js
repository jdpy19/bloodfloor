import {blood,text,vector,vectors,revisionDiff} from './blood.js';
import {validateInputs} from './inputLog.js';
import {fieldDay as projectDay} from './field.js';
import {canonical,designExtension,validateCoord,codeVersion} from './contract.js';
import {farmHouses} from './farmConcepts.js';
import {validateDevelopment} from './development.js';
// Public interchange contract. Inputs contain decisions and observations, never verdicts.
export const version='fieldwork/1';
export {projectDay};
export const policy=codeVersion;
const labels={
  width:['Building width','in'],depth:['Building depth','in'],
  split:['West wing','in'],hall:['Hall offset span','in'],
  porch:['Porch depth','in'],pitch:['Roof pitch','/ 12'],
  rise:['Floor to floor','in'],risers:['Risers','count'],tread:['Tread depth','in'],
  lotW:['Lot width','ft'],lotD:['Lot depth','ft'],
  x:['From west','ft'],y:['From north','ft'],
  front:['Front minimum','ft'],rear:['Rear minimum','ft'],side:['Side minimum','ft'],
  accuracy:['Uncertainty ±','ft'],startZ:['Start elevation','ft'],endZ:['End elevation','ft'],run:['Horizontal run','ft']
};
// The MCP schema and the editor read the same limits used for validation.
// Resolve lazily because the browser installs Wasm after ES module loading.
export const fields=Object.fromEntries(Object.entries(labels).map(([key,[label,unit]])=>{
  const limit=i=>text(key,(p,n)=>blood().measure_field(p,n,i));
  return [key,Object.defineProperties([label,unit,null,null,null],{
    2:{get:()=>limit(0)},3:{get:()=>limit(1)},4:{get:()=>limit(2)}
  })];
}));
export const optional=['front','rear','side','accuracy','startZ','endZ','run'];
export const defaults={width:720,depth:480,split:240,hall:96,rise:126,risers:15,tread:10,porch:72,wall:6,pitch:9,height:108,lotW:240,lotD:360,x:84,y:90,front:null,rear:null,side:null,accuracy:null,startZ:null,endZ:null,run:null,points:[]};
export const designFields=Object.fromEntries(Object.entries(fields).filter(([k])=>!['lotW','lotD','accuracy','front','rear','side','startZ','endZ','run'].includes(k)));
const observedField=(kind,i,label)=>Object.defineProperties([label,null,null],{
  1:{get:()=>blood().project_observation(kind,i,false)},2:{get:()=>blood().project_observation(kind,i,true)}
});
export const observations={
  boundary:{label:'Survey precision',help:'Use a surveyor’s reported relative positional accuracy for one pair of points on a single-family residential lot. Leave blank for a parent tract, another use or unknown survey class. Never infer this from the parcel sketch.',values:{distance:observedField(0,0,'Point distance (ft)'),error:observedField(0,1,'Relative positional accuracy (ft)')}},
  civil:{label:'Foundation drainage',help:'Use one unobstructed 10 ft transect across pervious soil. Record elevations on one datum, starting at the foundation and moving directly away. Leave blank for paving, barriers, swales or alternative designs.',values:{wall:observedField(1,0,'At wall (ft)'),out:observedField(1,1,'10 ft away (ft)')}},
  access:{label:'Upper bedroom escape windows',help:'Use the rectangular net clear opening in normal operation for one new above-grade-floor escape window per room. Measure sill height from the finished floor. Leave other cases blank. All values are in inches.',values:Object.fromEntries([2,3].flatMap(i=>[['w'+i,observedField(2,0,'Bedroom '+i+' · Clear width')],['h'+i,observedField(2,1,'Clear height')],['s'+i,observedField(2,2,'Sill height')]]))}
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
const characters=(v,min=0)=>typeof v==='string'&&v.trim().length>=min?v.length:-1;
const numeric=n=>Number.isFinite(n)?n:Infinity;
const string=v=>typeof v==='string'?v:'';
export function checkInputs(p){
  exact(p,Object.keys(defaults));
  const keys=Object.keys(fields),points=p.points;
  assert(Array.isArray(points)&&points.length<=500,'Use a simple polygon with 3–500 vertices');
  const scalars=[...keys,'wall','height'].map(k=>p[k]===null?NaN:numeric(p[k]));
  const vertices=points.flatMap(pt=>Array.isArray(pt)&&pt.length===2?[numeric(pt[0]),numeric(pt[1])]:[NaN,NaN]);
  const status=vectors([scalars,vertices],blood().project_inputs);
  if(status<0)throw Error(['','This template uses 6-inch exterior walls and a 108-inch clear ceiling',
    'Use a simple polygon with 3–500 vertices','Invalid lot vertex','Parcel extents do not match'][-status]);
  if(status){
    const key=keys[(status-1)%20],[label,,min,max]=fields[key];
    if(status<=20)throw Error(label+' must be between '+min+' and '+max);
    throw Error(key==='tread'?'Use quarter inches for tread depth':key==='risers'?'Use whole risers':'Use whole inches or whole pitch values for '+label);
  }
  return p;
}
export function validate(d) {
  const has=Object.hasOwn(d??{},'work');
  const located=Object.hasOwn(d??{},'site');
  const planned=Object.hasOwn(d??{},'development');
  // BF-DEVELOPMENT. Only a catalog ID can select a reference image.
  const inspired=Object.hasOwn(d??{},'concept');
  validateInputs(d);
  exact(d,[...Object.keys(starter()),...(d.inputs?['inputs']:[]),...(has?['work']:[]),...(located?['site']:[]),...(planned?['development']:[]),...(inspired?['concept']:[])]);
  if(inspired)assert(d.sample===true&&farmHouses.some(c=>c.id===d.concept),'Unknown sample concept.');
  if(planned)validateDevelopment(d.development);
  if(located){
    exact(d.site,['latitude','longitude']);
    assert(blood().site_valid(numeric(d.site.latitude),numeric(d.site.longitude)),'Invalid house coordinates');
  }
  if(has)validateCoord(d.work);
  const lengths=[characters(d.name,1),characters(d.location),characters(d.notes)];
  const error=text(string(d.jurisdiction),(a,n)=>vector(lengths,(p,m)=>
    !located&&blood().rule_office(a,n)===3?2:blood().project_header(a,n,p,m,d.version===version&&typeof d.sample==='boolean')));
  assert(!error,['','Check project format, name and notes','Invalid jurisdiction'][error]);
  checkInputs(d.p);
  assert(obj(d.records),'Missing record collection');
  // Preserve unknowns. JSON must not convert an invalid measurement or
  // missing property into a valid null reading, date or attachment.
  const files=has?[...d.work.field.plans,...d.work.field.events].map(r=>r.file).filter(Boolean):[];
  const packet=JSON.stringify([d.records,files,tasks],function(k,v){
    // Flight arrays accept only finite values. Let Blood diagnose a
    // missing or malformed tread rather than discarding the whole record.
    if(Array.isArray(this)&&typeof v==='number'&&!Number.isFinite(v))return null;
    assert(this[k]===v&&(v===null||typeof v==='boolean'||typeof v==='string'||Number.isFinite(v)||
      Array.isArray(v)||obj(v)),'Unexpected or missing field');
    return v;
  });
  const today=Number(projectDay().replaceAll('-',''));
  const issue=text(packet,(p,n)=>blood().project_evidence(p,n,today));
  if(issue>=16){
    const [label,min,max]=Object.values(observations).flatMap(o=>Object.values(o.values))[issue-16];
    throw Error(label+' must be between '+min+' and '+max);
  }
  assert(!issue,['','Unrecognized evidence milestone','Unexpected or missing field','Invalid record status',
    'Provide a reference, responsible person and valid date','Invalid evidence revision',
    'Use 2–30 positive riser heights and one fewer tread depths, all in inches.',
    'Unexpected or missing plan or field property.','Check the uploaded document, type, size and digest.',
    'Conflicting file references.'][issue]);
  return d;
}
// BF-LOCATION. A local offset cannot establish a new geographic position.
export function replaceDimensions(d,patch){
  const p={...d.p,...patch};
  if(Object.hasOwn(patch,'points')||(d.site&&(p.x!==d.p.x||p.y!==d.p.y))){
    const {site,...rest}=d;
    return {...rest,p,jurisdiction:'Unconfirmed'};
  }
  return {...d,p};
}
export function propose(d,patch){
  validate(d);
  assert(obj(patch)&&Object.keys(patch).length>0,'Supply at least one parameter');
  const changes=Object.keys(patch).map(k=>[k,+(patch[k]!==d.p[k])]);
  const status=text(JSON.stringify(changes),(p,n)=>blood().project_patch(p,n,!!d.work?.model));
  if(status>0)throw Error('Cannot change '+changes[status-1][0]+' in an agent proposal');
  assert(status===0,'This project uses an edited building. Propose object changes in the building model.');
  return validate(structuredClone(replaceDimensions(d,patch)));
}
const dimensions=d=>Object.fromEntries(Object.keys(fields).map(k=>[k,d.p[k]]));
export const delta=(a,b)=>revisionDiff(0,dimensions(a),dimensions(b));
export function designKey(d){
  // Exact canonical design data, retained in history. Compare its digest to each record.
  // BF-DEVELOPMENT. Omit absent plans to preserve earlier design references.
  // Changing a lot link changes this plan, not the separate home's records.
  return JSON.stringify([policy,d.name,d.location,d.jurisdiction,d.notes,Object.keys(defaults).map(k=>d.p[k]),
    designExtension(d),...(d.site?[d.site.latitude,d.site.longitude]:[]),...(d.development?[canonical(d.development)]:[]),...(d.concept?[{concept:d.concept}]:[])]);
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
