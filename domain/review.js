// Combine independent discipline reports. No status here can authorize work.
import {blood,text,vector,outText,outVector} from './blood.js';
import {verdicts,reserved} from './verify.js';
import {coord,currentModel,bounds,categories,codeVersion} from './contract.js';
import {modelReport} from './model.js';
import {engineeringReport} from './engineering.js';
import {fieldReport} from './field.js';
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
export function officeFor(name,b=blood()){
  const code=text(name,(p,n)=>b.rule_office(p,n),b);
  if(!code)return undefined;
  const list=conditional=>outText(128,(p,n)=>b.rule_packet(code,conditional,p,n),b)[1].split(' ');
  const {link,note}=officeSources[code];
  return {link,types:list(false),conditional:list(true),note};
}
export const authorityTable={
  get 'City of Noblesville'(){return officeFor('City of Noblesville')},
  get 'Hamilton County'(){return officeFor('Hamilton County')}
};
// Shared review and private packet projection. Index references by set
// and PDF page. All evidence selection and deduplication are in Blood.
export function documentReview(d,office,hash,b=blood()){
  const plans=d.work?.field?.plans||[],docs=d.work?.code?.documents||{},ids=plans.map(p=>p.file.id);
  const links=office.types.flatMap(key=>{
    const ref=Object.hasOwn(docs,key)?docs[key]:null;
    return [ref?ids.indexOf(ref.set)+1||-1:0,Number.isInteger(ref?.page)?ref.page:0];
  });
  const sets=plans.flatMap(p=>[+(p.basis===hash),ids.indexOf(p.replaces)+1]);
  const sheets=plans.flatMap((plan,i)=>plan.pages.map(page=>({plan,page,set:i+1})));
  const pages=sheets.flatMap(s=>[s.set,s.page.page]);
  const data=text(d.jurisdiction,(a,n)=>vector(links,(p,j)=>vector(sets,(q,k)=>vector(pages,(r,l)=>
    outVector(7*office.types.length,(o,m)=>{
      if(b.standard_documents(a,n,p,j,q,k,r,l,o,m)<0)throw Error('Invalid permit data.');
    },b),b),b),b),b);
  return office.types.map((key,i)=>{
    const [file,include,index,status,state,conditional,scaled]=data.slice(7*i,7*i+7);
    return {key,category:scaled?'Scaled site plan':categories[key],file,include,sheet:sheets[index-1],
      status,state:verdicts[state],conditional:!!conditional};
  });
}
export function measurements(m,b=blood()){
  const entries=[];
  for(const [key,title,lo,hi,ref,detail] of bounds)text(key,(ptr,n)=>{
    const stairs=b.rule_requirement(ptr,n,NaN)?[null]:m.stairs;
    for(const s of stairs)if(b.rule_requirement(ptr,n,s?.tread))entries.push({
      key:key+(s?'.'+s.id:''),title:title+(s?' · '+s.id:''),lo,hi,ref,detail
    });
  },b);
  return entries;
}
const dateCode=date=>Number(date.replaceAll('-',''));
export function codeChecks(d,m,hash,b){
  const {code:c}=coord(d), office=officeFor(d.jurisdiction,b), checks=[];
  const scope=!!b.rule_scope(m.levels.length,!!office,c.scope==='new',dateCode(c.asOf),dateCode(reviewed),dateCode(projectDay()));
  function add(id,title,state,detail,ref,url,more={}){
    const input=verdicts.indexOf(state);
    const gated=b.rule_comparison(scope,input);
    checks.push({id:'CODE-'+id,title,state:verdicts[b.rule_in_scope(scope,input)],detail:(gated?'Illustrative comparison ('+state+'). ':'')+detail,ref,url,...more});
  }
  add('SCOPE','Authority and date',verdicts[b.rule_review_if_known(scope)],scope?'Applicant-selected jurisdiction and date. Verify the permit-day adoption and local amendments with the authority.':'Select the authority, new detached house profile and governing date. This snapshot covers selected provisions from Dec 26, 2019 through Dec 30, 2026. Other scopes and dates require manual review.','675 IAC 14-4.4',references.register);
  const stories=verdicts[b.rule_stories(m.levels.length)];
  if(stories)add('STORIES','Story count and eligibility',stories,'More than three modeled levels. Determine stories above grade plane with the authority and confirm code applicability.','R101.2',references.amendments);
  for(const r of measurements(m,b)){
    const entry=c.readings[r.key],stale=entry&&entry.basis!==hash;
    const [,pair]=text(r.key,(p,n)=>outText(48,(q,m)=>b.standard_alternative(p,n,q,m),b),b);
    const other=c.readings[pair];
    const alternative=!!other&&other.basis===hash;
    const conflict=b.rule_conflict(!!entry,!!entry?.exception,alternative,!!other?.exception);
    const state=text(r.key.split('.')[0],(ptr,n)=>verdicts[b.rule_reading(ptr,n,
      !!entry,!stale,!!entry?.exception,entry?.value??NaN,alternative,!!other?.exception)],b);
    if(!state)continue;
    const description=(conflict?'Conflicting rail arrangements. Confirm configuration. ':'')+(entry?.exception?'Exception or out of scope. Refer to reviewer. ':entry?entry.value+'″ reported. ':'No measurement. ')+(stale?'Recheck against current model. ':'')+
       (r.hi==null?'Minimum '+r.lo+'″. ':'Range '+r.lo+'–'+r.hi+'″. ')+r.detail;
    add(r.key,r.title,state,description,r.ref,references.model,{input:r.key});
  }
  const spaces=m.spaces,heights=spaces.map(z=>m.levels.find(l=>l.id===z.level).height);
  const rows=spaces.flatMap((z,i)=>{
    const v=c.rooms?.[z.id];
    return [[undefined,'manual','flat','bedroom'].indexOf(v?.type),+(v?.basis===hash),z.w,z.d,heights[i],
      ...[0,1,2].map(j=>v?.window?.[j]??NaN)];
  });
  const profiles=vector(rows,(p,n)=>outVector(2+spaces.length*3,(q,k)=>{
    if(b.standard_rooms(p,n,q,k)<0)throw Error('Invalid room data.');
  },b),b);
  const uses=verdicts[profiles[0]];
  if(uses)add('USES','Room use and ceiling profile',uses,spaces.length?profiles[1]+' zones lack a finished-dimension review. Confirm each room use.':'No room geometry is modeled.','R304–305',references.model);
  for(const [i,z] of spaces.entries()){
    const [room,area,escape]=profiles.slice(2+3*i,5+3*i);
    const state=verdicts[room],windowState=verdicts[escape];
    if(!state)continue;
    const v=c.rooms[z.id],height=heights[i],id='ROOM-'+z.id,title='Room '+z.id,info={zone:z.id};
    if(state==='review'){
      add(id,title,state,v.basis!==hash?'Recheck room use and measurements for this design.':'Review room use, obstructions and ceiling profile manually.','R304–305',references.model,info);continue;
    }
    add(id,title+' · Flat ceiling',state,z.w+' × '+z.d+' inches, '+area.toFixed(2)+' ft², height '+height+' inches. Check modeled clear dimensions against 70 ft², 84 inches each direction and 84 inches clear height.','R304–305',references.model,info);
    if(windowState){
      const [width,h,sill]=v.window;
      add('ESC-'+z.id,title+' · Escape window',windowState,(windowState!=='unknown'?width+' × '+h+' inches clear, sill '+sill+' inches. ':'Missing net measurements. ')+'Minimum 20 × 24 inches and 5.7 ft² clear, sill at most 44 inches. Check actual operation and exterior path.','R310.2.1–2',references.model,info);
    }
  }
  for(const s of m.stairs){
    const rise=b.rule_rise(m.levels.find(l=>l.id===s.level).z,m.levels.find(l=>l.id===s.to).z);
    const verdict=k=>verdicts[b.rule_stair(rise,s.risers,s.tread,s.width,k)];
    add(s.id+'-rise','Riser height · '+s.id,verdict(0),rise+'″ over '+s.risers+' risers. Check the actual finished flight.','R311.7.5.1 as amended',references.amendments);
    add(s.id+'-tread','Tread depth · '+s.id,verdict(1),s.tread+'″ between leading edges. Check nosings and uniformity.','R311.7.5.2 as amended',references.amendments);
    add(s.id+'-total','Flight rise · '+s.id,verdict(2),rise+'″ in one straight flight. Maximum 151″.','R311.7.3',references.model);
    add(s.id+'-width','Model stair width · '+s.id,verdict(3),s.width+'″ modeled above the rail. Verify finished clearances independently.','R311.7.1',references.model);
    add(s.id+'-uniformity','Uniformity · '+s.id,reserved(b,'CODE-UNIFORMITY'),'Check the highest and lowest risers and the deepest and shallowest treads over the full flight. Confirm each spread is at most ⅜ inch and check nosing shape and projection.','R311.7.5.1–3',references.model);
    const rail=verdict(4);
    if(rail)add(s.id+'-rail','Continuous handrail · '+s.id,rail,'Verify a handrail is provided on at least one side. Check actual continuity, terminations, grasp and exception details.','R311.7.8',references.model);
  }
  const vertical=verdicts[b.rule_vertical(m.levels.length,m.stairs.length)];
  if(vertical)add('VERTICAL','Vertical egress',vertical,'Document travel between occupied levels and a compliant route to the exit.','R311.4',references.model);
  const leaf=m.openings.filter(o=>b.rule_exit_candidate(o.type==='Door',m.walls.find(w=>w.id===o.host)?.side==='Interior'));
  add('EXIT','Exterior egress route',verdicts[b.rule_review_if_known(!!leaf.length)],leaf.length+' exterior door candidates. Verify the required door is side-hinged and operable and the exit route is continuous. Nominal dimensions cannot establish clear width.','R311.1–2',references.model);
  if(!office)add('PACKET','Local submittal checklist',reserved(b,'CODE-PACKET'),'Select the reviewing office in the brief. Other jurisdictions require a new checklist.','Review scope',references.register);
  else for(const {key,category,conditional,status,state} of documentReview(d,office,hash,b)){
    const detail=['Index and link this document in the plan room.','Conditional. Confirm applicability and document the determination.',
      'Index link recorded. Have the issuer verify content, signatures and edition.','Linked edition is superseded or for another design.'][status];
    add('DOC-'+key,category,state,
      detail,d.jurisdiction+' · New residential submittal',office.link,{category:key,linked:status===2,conditional});
  }
  return {checks,scope,edition:codeVersion,reviewed,asOf:c.asOf,jurisdiction:d.jurisdiction,office:office?.link};
}
// Area order is the wire contract for review_area.
const areas=[['model','Building model'],['code','Code review'],['engineering','Engineering'],['civil','Survey & civil'],
  ['plans','Plan room'],['reviews','Reviews'],['field','Fieldwork'],['concept','Concept']];
export function counts(list){
  const b=blood();
  return vector(list.map(c=>verdicts.indexOf(c.state)),(ptr,n)=>Object.fromEntries(
    ['pass','fail','unknown','review','unimplemented'].map(s=>[s,b.rule_count(ptr,n,verdicts.indexOf(s))])),b);
}
export function checkProject(d,hash,verify){
  validate(d);
  const w=coord(d),m=currentModel(d),base=verify(d,hash),model=modelReport(m);
  const eng=engineeringReport(w.engineering,d.p,model.footprint,m),field=fieldReport(w.field,hash);
  const b=verify.blood,code=codeChecks(d,m,hash,b),log=progress(d,hash,base),checks=[];
  const edit={id:'CUSTOM',title:'Edited building model',state:reserved(b,'CUSTOM'),detail:'Early template sheets and room checks are reference only. Recheck all openings, assemblies, life safety, stairs, site geometry and structural connections against the edited building.'};
  const overlaps=m.levels.map(level=>{
    const plates=m.floors.filter(f=>f.level===level.id).flatMap(f=>[f.x,f.y,f.w,f.d]);
    return vector(plates,(ptr,n)=>({id:'OVERLAP-'+level.id,title:'Floor overlap · '+level.id,
      state:verdicts[b.rule_overlap(ptr,n,true)],detail:b.rule_overlap(ptr,n,false).toFixed(3)+' ft² summed pairwise plate overlap. Check stacked assemblies separately.'}),b);
  });
  // The ABI carries ASCII IDs, verdicts and flags. Labels and private
  // details stay on the host, reattached by source index after selection.
  const groups=[base.checks,model.checks,code.checks,eng.checks,field.checks,[edit],overlaps];
  const candidates=groups.flat(),ids=candidates.map(c=>c.id).join('');
  const rows=groups.flatMap((group,i)=>group.flatMap(c=>[i,c.id.length,verdicts.indexOf(c.state),+!!c.category,+(c.tab==='civil')]));
  const tasks=log.states.flatMap(s=>s.entries.map(t=>[s.stage,t.state==='recorded',t.id]));
  const offset=6+tasks.length,size=offset+4*candidates.length;
  const result=text(ids,(p,n)=>vector(rows,(q,m)=>vector(tasks.flatMap(([stage,done])=>[stage,+done]),(r,k)=>
    outVector(size,(o,z)=>{
      if(b.standard_assemble(p,n,q,m,r,k,!!w.model,code.scope,o,z)<0)throw Error('Invalid review data.');
    },b),b),b),b);
  const gates=['Design review','Permit documents','Site and framing','Inspections','Handover'].map((name,i)=>({
    name,missing:[],blockers:[],status:result[i+1]?'records present':'needs review'
  }));
  tasks.forEach((t,i)=>gates[result[6+i]]?.missing.push(t[2]));
  for(let i=offset;i<offset+4*result[0];i+=4){
    const c=candidates[result[i]],[area,group]=areas[result[i+1]],state=verdicts[result[i+2]];
    const detail=state===c.state?c.detail:'Illustrative comparison ('+c.state+'). '+c.detail;
    checks.push({...c,state,detail,area,group});
    gates[result[i+3]]?.blockers.push(c.id);
  }
  const release=!!b.rule_release();
  return {checks,summary:counts(checks),approval:release,allowedToBuild:release,policy:codeVersion,design:hash,model,eng,code,field,gates,
    note:'Decision support only. Confirm permit, scope, signed documents, construction releases and occupancy directly with the issuing authority.'};
}
export function publicReview(r){
  const release=!!blood().rule_release();
  return {policy:r.policy,design:r.design,standards:standardsReview(r),checks:r.checks,summary:r.summary,gates:r.gates,approval:release,allowedToBuild:release,note:r.note};
}
