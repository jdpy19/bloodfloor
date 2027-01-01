// Combine independent discipline reports. No status here can authorize work.
import {blood,text,vector,render,outText,outVector,describe} from './blood.js';
import {verdicts,reserved} from './verify.js';
import {coord,currentModel,bounds,categories,codeVersion} from './contract.js';
import {modelReport} from './model.js';
import {hasSurvey} from './inputLog.js';
import {engineeringReport} from './engineering.js';
import {fieldReport} from './field.js';
import {resolveSite,reviewOffice,permitProfile,permitRevision} from './site.js';
import {progress} from './stages.js';
import {projectDay,validate} from './project.js';
import {standardsReview,sourceURL,residentialSource,reviewedOn,citySource,countySource} from './standards.js';
export const references={
  register:sourceURL('IN-IRC'),
  model:residentialSource,
  amendments:sourceURL('IN-STAIRS'),
  city:citySource,
  inspections:sourceURL('NOB-INSPECT'),
  county:countySource
};
export const reviewed=reviewedOn;
// Resolve only on access. The browser installs the Blood module after imports.
const officeSources=[null,
  {link:references.city,note:'Confirm engineering requirements with the city and submit through its permit portal.'},
  {link:references.county,note:'Confirm the current packet. Include paper and PDF sets, a scaled paper site plan up to 11 × 17 inches and county drainage sign-off. For manufactured trusses, verify the Indiana architect’s or engineer’s signature and seal on each drawing and calculation page. Submit change addenda for review before work.'}
];
export function officeFor(name,b=blood(),profile){
  const code=text(name,(p,n)=>b.rule_office(p,n),b);
  if(!code)return undefined;
  if(code===3)return profile?.link&&profile.types.length?profile:undefined;
  const list=conditional=>outText(128,(p,n)=>b.rule_packet(code,conditional,p,n),b)[1].split(' ');
  const {link,note}=officeSources[code];
  return {link,types:list(false),conditional:list(true),note};
}
export const authorityTable={
  get 'City of Noblesville'(){return officeFor('City of Noblesville')},
  get 'Hamilton County'(){return officeFor('Hamilton County')}
};
// BF-TRACE. Only local object identities are reattached here. Blood
// resolves the plan edition, page, status and every discipline decision.
function projectReview(b,fn,packet,message){
  return text(JSON.stringify(packet),(p,n)=>JSON.parse(render((o,k)=>{
    const size=fn(p,n,o,k);
    if(size<1)throw Error(message);
    return size;
  },16384,b)),b);
}
export function documentReview(d,office,hash,b=blood()){
  const plans=d.work?.field?.plans||[];
  const rows=projectReview(b,b.standard_documents,{jurisdiction:reviewOffice(d),hash,types:office.types,conditional:office.conditional,categories,
    documents:d.work?.code?.documents||{},plans:plans.map(p=>({id:p.file.id,basis:p.basis,replaces:p.replaces,pages:p.pages.map(row=>row.page)}))
  },'Invalid permit data.');
  return rows.map(({sheet,...row})=>{
    const plan=sheet&&plans[sheet.set-1];
    return {...row,sheet:sheet&&{plan,page:plan.pages[sheet.page],set:sheet.set}};
  });
}
export function measurements(m,b=blood()){
  return projectReview(b,b.standard_entries,{bounds,stairs:m.stairs},'Invalid measurement data.');
}
// BF-PERMIT. The project supplies inputs only. The map and published
// sources determine what the checklist and transmittal may include.
export function permitReview(d,hash,b=blood()){
  const location=d.site?resolveSite(d):undefined;
  const jurisdiction=location?.office??d.jurisdiction;
  const c=d.work?.code,profile=permitProfile(location,c?.permit?.facts);
  const office=officeFor(jurisdiction,b,profile);
  const rows=office?documentReview(d,office,hash,b):[];
  const permits=profile&&JSON.parse(describe('permit_progress',{
    steps:profile.steps,rules:permitRevision,confirmed:!!office,gap:location.missingLocalCode,hash,catalog:location.catalog,
    evidence:c?.permit?.evidence||{},links:c?.documents||{},documents:Object.fromEntries(rows.map(r=>[r.key,r.file]))
  }));
  return {location,jurisdiction,office,rows,permits};
}
export function codeChecks(d,m,hash,b){
  const {location,jurisdiction,office,rows,permits}=permitReview(d,hash,b);
  const {code:c}=coord(d);
  const {levels,spaces,stairs,openings,walls}=m;
  const result=projectReview(b,b.standard_rooms,{references,jurisdiction,location,levels,spaces,stairs,openings,walls,
    hash,rooms:c.rooms??{},scope:c.scope,asOf:c.asOf,reviewed,today:projectDay(),
    entries:measurements(m,b).map(({key,title,ref,detail})=>[key,title,ref,detail]),
    readings:Object.fromEntries(Object.entries(c.readings).map(([k,r])=>[k,[r.basis===hash,!!r.exception,r.value]])),
    permits,issuer:office?.link,docs:rows.map(r=>[r.key,r.category,r.status,r.conditional])
  },'Invalid room data.');
  return {...result,edition:codeVersion,reviewed,asOf:c.asOf,jurisdiction,office:office?.link,...(location?{location,permits,officeNote:office?.note}:{})};
}
export function counts(list){
  const b=blood();
  return vector(list.map(c=>verdicts.indexOf(c.state)),(ptr,n)=>Object.fromEntries(
    ['pass','fail','unknown','review','unimplemented'].map(s=>[s,b.rule_count(ptr,n,verdicts.indexOf(s))])),b);
}
export function checkProject(d,hash,verify){
  validate(d);
  const w=coord(d),m=currentModel(d),base=verify(d,hash),model=modelReport(m);
  const eng=engineeringReport(w.engineering,d.p,model.footprint,m,hasSurvey(d)),field=fieldReport(w.field,hash);
  const b=verify.blood,code=codeChecks(d,m,hash,b),log=progress(d,hash,base);
  const edit={id:'CUSTOM',title:'Edited building model',state:reserved(b,'CUSTOM'),detail:'Early template sheets and room checks are reference only. Recheck all openings, assemblies, life safety, stairs, site geometry and structural connections against the edited building.'};
  const geometry=[m.levels.map(l=>l.id),m.floors.map(f=>[f.level,f.x,f.y,f.w,f.d])];
  const overlaps=text(JSON.stringify(geometry),(p,n)=>JSON.parse(render((o,k)=>b.review_overlap(p,n,o,k),1024,b)),b);
  // The ABI carries ASCII IDs, verdicts and flags. Labels and private
  // details stay on the host, reattached by source index after selection.
  const groups=[base.checks,model.checks,code.checks,eng.checks,field.checks,[edit],overlaps];
  const candidates=groups.flat(),ids=candidates.map(c=>c.id).join('');
  const rows=groups.flatMap((group,i)=>group.flatMap(c=>[i,c.id.length,verdicts.indexOf(c.state),+!!c.category,+(c.tab==='civil')]));
  const tasks=log.states.flatMap(s=>s.entries.map(t=>[s.stage,t.state==='recorded',t.id]));
  const size=6+tasks.length+4*candidates.length;
  const result=text(ids,(p,n)=>vector(rows,(q,m)=>vector(tasks.flatMap(([stage,done])=>[stage,+done]),(r,k)=>
    outVector(size,(o,z)=>{
      if(b.standard_assemble(p,n,q,m,r,k,!!w.model,code.scope,o,z)<0)throw Error('Invalid review data.');
    },b),b),b),b);
  const labels=JSON.stringify([tasks.map(t=>t[2]),candidates.map(c=>[c.id,c.state])]);
  const {rows:selected,gates,note}=vector(result,(p,n)=>text(labels,(q,m)=>
    JSON.parse(render((o,k)=>b.review_projection(p,n,q,m,o,k),16384,b)),b),b);
  const checks=selected.map(([i,area,group,state,prefix])=>({
    ...candidates[i],state,detail:prefix+candidates[i].detail,area,group
  }));
  const release=!!b.rule_release();
  return {checks,summary:counts(checks),approval:release,allowedToBuild:release,policy:codeVersion,design:hash,model,eng,code,field,gates,note};
}
export function publicReview(r){
  const release=!!blood().rule_release();
  return {policy:r.policy,design:r.design,standards:standardsReview(r),checks:r.checks,summary:r.summary,gates:r.gates,approval:release,allowedToBuild:release,note:r.note};
}
