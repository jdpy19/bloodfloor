// Combine independent discipline reports. No status here can authorize work.
import {blood,text,vector,outText} from './blood.js';
import {verdicts,reserved} from './verify.js';
import {coord,currentModel,bounds,categories,codeVersion} from './contract.js';
import {modelReport} from './model.js';
import {engineeringReport} from './engineering.js';
import {fieldReport} from './field.js';
import {progress} from './stages.js';
import {projectDay,validate} from './project.js';
import {standardsReview,residentialSource,reviewedOn,citySource,countySource} from './standards.js';
export const references={
  register:'https://www.in.gov/dhs/boards-and-commissions/fpbsc-rules/',
  model:residentialSource,
  amendments:'https://clarkcounty.in.gov/images/2026/Planning/2020-Indiana-Residential-Code-Final-Rule.pdf#page=9',
  city:citySource,
  inspections:'https://www.noblesville.in.gov/DocumentCenter/View/346/One-and-Two-Family-Residential-New-Construction-PDF',
  county:countySource
};
export const reviewed=reviewedOn;
// Resolve only on access. The browser installs the Blood module after imports.
const officeSources=[null,
  {link:references.city,note:'Confirm engineering requirements with the city and submit through its permit portal.'},
  {link:references.county,note:'Confirm the current packet. Include paper and PDF sets, a scaled paper site plan up to 11 × 17 inches and county drainage sign-off. For manufactured trusses, verify the Indiana architect’s or engineer’s signature and seal on each drawing and calculation page. Submit change addenda for review before work.'}
];
function officeFor(name,b=blood()){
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
  const {code:c,field}=coord(d), office=officeFor(d.jurisdiction,b), checks=[];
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
    const other=r.key.startsWith('railOne.')?c.readings[r.key.replace('railOne.','railTwo.')]:r.key.startsWith('railTwo.')?c.readings[r.key.replace('railTwo.','railOne.')]:null;
    const alternative=!!other&&other.basis===hash;
    const conflict=b.rule_conflict(!!entry,!!entry?.exception,alternative,!!other?.exception);
    const state=text(r.key.split('.')[0],(ptr,n)=>verdicts[b.rule_reading(ptr,n,
      !!entry,!stale,!!entry?.exception,entry?.value??NaN,alternative,!!other?.exception)],b);
    if(!state)continue;
    const description=(conflict?'Conflicting rail arrangements. Confirm configuration. ':'')+(entry?.exception?'Exception or out of scope. Refer to reviewer. ':entry?entry.value+'″ reported. ':'No measurement. ')+(stale?'Recheck against current model. ':'')+
       (r.hi==null?'Minimum '+r.lo+'″. ':'Range '+r.lo+'–'+r.hi+'″. ')+r.detail;
    add(r.key,r.title,state,description,r.ref,references.model,{input:r.key});
  }
  const spaces=m.spaces;
  const unclassified=spaces.filter(z=>!c.rooms?.[z.id]);
  const uses=verdicts[b.rule_unclassified(spaces.length,unclassified.length)];
  if(uses)add('USES','Room use and ceiling profile',uses,spaces.length?unclassified.length+' zones lack a finished-dimension review. Confirm each room use.':'No room geometry is modeled.','R304–305',references.model);
  for(const z of spaces){
    const v=c.rooms?.[z.id];if(!v)continue;
    const id='ROOM-'+z.id,title='Room '+z.id,info={zone:z.id};
    const height=m.levels.find(l=>l.id===z.level).height;
    const state=verdicts[b.rule_profile(z.w,z.d,height,v.basis===hash,v.type==='manual')];
    if(state==='review'){
      add(id,title,state,v.basis!==hash?'Recheck room use and measurements for this design.':'Review room use, obstructions and ceiling profile manually.','R304–305',references.model,info);continue;
    }
    add(id,title+' · Flat ceiling',state,z.w+' × '+z.d+' inches, '+b.room(z.w,z.d,height,0).toFixed(2)+' ft², height '+height+' inches. Check modeled clear dimensions against 70 ft², 84 inches each direction and 84 inches clear height.','R304–305',references.model,info);
    if(v.type==='bedroom'){
      const [width,h,sill]=v.window,windowState=verdicts[b.rule_window(width??NaN,h??NaN,sill??NaN)];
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
  else for(const key of office.types){
    const pick=c.documents[key],plan=field.plans.find(p=>p.file.id===pick?.set);
    const conditional=office.conditional.includes(key);
    const status=b.rule_plan(!!plan,plan?.basis===hash,field.plans.some(q=>q.replaces===plan?.file.id),conditional);
    const detail=['Index and link this document in the plan room.','Conditional. Confirm applicability and document the determination.',
      'Index link recorded. Have the issuer verify content, signatures and edition.','Linked edition is superseded or for another design.'][status];
    add('DOC-'+key,key==='site'&&d.jurisdiction==='Hamilton County'?'Scaled site plan':categories[key],verdicts[b.rule_plan_review(status)],
      detail,d.jurisdiction+' · New residential submittal',office.link,{category:key,linked:status===2,conditional});
  }
  return {checks,scope,edition:codeVersion,reviewed,asOf:c.asOf,jurisdiction:d.jurisdiction,office:office?.link};
}
const areas={model:'Building model',code:'Code review',engineering:'Engineering',civil:'Survey & civil',plans:'Plan room',reviews:'Reviews',field:'Fieldwork',concept:'Concept',records:'Milestones'};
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
  const collect=(area,c)=>checks.push({...c,area,group:areas[area]});
  const append=(area,c)=>text(c.id,(ptr,n)=>{
    const state=verdicts[b.rule_report(ptr,n,verdicts.indexOf(c.state),area==='concept',!!w.model,code.scope)];
    if(state)collect(area,state===c.state?c:{...c,state,detail:'Illustrative comparison ('+c.state+'). '+c.detail});
  },b);
  for(const c of model.checks)collect('model',c);
  for(const c of code.checks)append(c.category?'plans':'code',c);
  for(const c of eng.checks)collect(c.tab,c);
  for(const c of field.checks)collect(c.id==='LOG-SETS'?'plans':/REVIEW|PERMIT/.test(c.id)?'reviews':'field',c);
  for(const c of base.checks)append('concept',c);
  if(w.model)collect('model',{id:'CUSTOM',title:'Edited building model',state:reserved(b,'CUSTOM'),detail:'Early template sheets and room checks are reference only. Recheck all openings, assemblies, life safety, stairs, site geometry and structural connections against the edited building.'});
  for(const level of m.levels){
    const plates=m.floors.filter(f=>f.level===level.id).flatMap(f=>[f.x,f.y,f.w,f.d]);
    vector(plates,(ptr,n)=>collect('model',{id:'OVERLAP-'+level.id,title:'Floor overlap · '+level.id,
      state:verdicts[b.rule_overlap(ptr,n,true)],detail:b.rule_overlap(ptr,n,false).toFixed(3)+' ft² summed pairwise plate overlap. Check stacked assemblies separately.'}),b);
  }
  const gates=['Design review','Permit documents','Site and framing','Inspections','Handover'].map(name=>({name,missing:[],blockers:[]}));
  for(const {stage,entries} of log.states)for(const t of entries){
    gates[b.rule_missing(stage,t.state==='recorded')]?.missing.push(t.id);
  }
  for(const c of checks)text(c.id,(ptr,n)=>{
    const group=b.rule_blocker(ptr,n,verdicts.indexOf(c.state),!!c.category);
    gates[group]?.blockers.push(c.id);
  },b);
  for(const g of gates)g.status=b.rule_ready(g.missing.length,g.blockers.length)?'records present':'needs review';
  const release=!!b.rule_release();
  return {checks,summary:counts(checks),approval:release,allowedToBuild:release,policy:codeVersion,design:hash,model,eng,code,field,gates,
    note:'Decision support only. Confirm permit, scope, signed documents, construction releases and occupancy directly with the issuing authority.'};
}
export function publicReview(r){
  const release=!!blood().rule_release();
  return {policy:r.policy,design:r.design,standards:standardsReview(r),checks:r.checks,summary:r.summary,gates:r.gates,approval:release,allowedToBuild:release,note:r.note};
}
