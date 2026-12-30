// Combine independent discipline reports. No status here can authorize work.
import {coord,currentModel,bounds,categories,codeVersion} from './contract.js';
import {modelReport} from './model.js';
import {engineeringReport} from './engineering.js';
import {fieldReport} from './field.js';
import {progress} from './stages.js';
import {projectDay,validate} from './project.js';
export const references={
  register:'https://www.in.gov/dhs/boards-and-commissions/fpbsc-rules/',
  model:'https://lumpkincounty.gov/DocumentCenter/View/3170/-2018-International-Residential-Code-IRC#page=96',
  amendments:'https://clarkcounty.in.gov/images/2026/Planning/2020-Indiana-Residential-Code-Final-Rule.pdf#page=9',
  city:'https://www.noblesville.in.gov/DocumentCenter/View/376/Building-Permit-Submittal-Requirements-PDF',
  inspections:'https://www.noblesville.in.gov/DocumentCenter/View/346/One-and-Two-Family-Residential-New-Construction-PDF',
  county:'https://www.hamiltoncounty.in.gov/DocumentCenter/View/17693/Building-Permit-PDF'
};
export const reviewed='2026-12-30';
export const authorityTable={
  'City of Noblesville':{link:references.city,types:['site','construction','foundation','mep','wall','floors','landscape','engineered'],conditional:['engineered'],note:'Confirm engineering requirements with the city and submit through its permit portal.'},
  'Hamilton County':{link:references.county,types:['application','parcel','deed','site','construction','foundation','floors','wall','elevations','drainage','truss'],conditional:['truss'],note:'Confirm the current packet. Include paper and PDF sets, a scaled paper site plan up to 11 × 17 inches and county drainage sign-off. For manufactured trusses, verify the Indiana architect’s or engineer’s signature and seal on each drawing and calculation page. Submit change addenda for review before work.'}
};
export function measurements(m){
  const entries=[];
  for(const [key,title,lo,hi,ref,detail] of bounds){
    const stairs=['exitWidth','exitHeight','hall'].includes(key)?[null]:m.stairs;
    for(const s of stairs)if(key!=='nosing'||s.tread<11)entries.push({key:key+(s?'.'+s.id:''),title:title+(s?' · '+s.id:''),lo,hi,ref,detail});
  }
  return entries;
}
export function codeChecks(d,m,hash,b){
  const {code:c,field}=coord(d), office=authorityTable[d.jurisdiction], checks=[];
  const scope=m.levels.length<=3&&!!office&&c.scope==='new'&&c.asOf>='2019-12-26'&&c.asOf<=reviewed&&c.asOf<=projectDay();
  function add(id,title,state,detail,ref,url,more={}){
    const gated=!scope&&['pass','fail'].includes(state);
    checks.push({id:'CODE-'+id,title,state:gated&&state==='pass'?'review':state,detail:(gated?'Illustrative comparison ('+state+'). ':'')+detail,ref,url,...more});
  }
  add('SCOPE','Authority and date',scope?'review':'unknown',scope?'Applicant-selected jurisdiction and date. Verify the permit-day adoption and local amendments with the authority.':'Select the authority, new detached house profile and governing date. This snapshot covers selected provisions from Dec 26, 2019 through Dec 30, 2026. Other scopes and dates require manual review.','675 IAC 14-4.4',references.register);
  if(m.levels.length>3)add('STORIES','Story count and eligibility','review','More than three modeled levels. Determine stories above grade plane with the authority and confirm code applicability.','R101.2',references.amendments);
  for(const r of measurements(m)){
    const entry=c.readings[r.key],stale=entry&&entry.basis!==hash;
    const other=r.key.startsWith('railOne.')?c.readings[r.key.replace('railOne.','railTwo.')]:r.key.startsWith('railTwo.')?c.readings[r.key.replace('railTwo.','railOne.')]:null;
    const alternate=!!other&&other.basis===hash&&!other.exception;
    if(alternate&&!entry)continue;
    // Contradictory rail arrangements cannot clear a failing measurement.
    const conflict=alternate&&entry&&!entry.exception;
    let state='unknown';
    if(entry){
      if(stale||entry.exception)state='review';
      else if(b.within_bounds(entry.value,r.lo,r.hi??10000)!==1)state='fail';
      else state=conflict?'review':'pass';
    }
    const description=(conflict?'Conflicting rail arrangements. Confirm configuration. ':'')+(entry?.exception?'Exception or out of scope. Refer to reviewer. ':entry?entry.value+'″ reported. ':'No measurement. ')+(stale?'Recheck against current model. ':'')+
       (r.hi==null?'Minimum '+r.lo+'″. ':'Range '+r.lo+'–'+r.hi+'″. ')+r.detail;
    add(r.key,r.title,state,description,r.ref,references.model,{input:r.key});
  }
  const spaces=m.spaces;
  const unclassified=spaces.filter(z=>!c.rooms?.[z.id]);
  if(unclassified.length||!spaces.length)add('USES','Room use and ceiling profile','unknown',spaces.length?unclassified.length+' zones lack a finished-dimension review. Confirm each room use.':'No room geometry is modeled.','R304–305',references.model);
  for(const z of spaces){
    const v=c.rooms?.[z.id];if(!v)continue;
    const id='ROOM-'+z.id,title='Room '+z.id,info={zone:z.id};
    if(v.basis!==hash||v.type==='manual'){
      add(id,title,'review',v.basis!==hash?'Recheck room use and measurements for this design.':'Review room use, obstructions and ceiling profile manually.','R304–305',references.model,info);continue;
    }
    const height=m.levels.find(l=>l.id===z.level).height;
    const dimensions=[1,2,3].every(k=>b.room(z.w,z.d,height,k)===1);
    add(id,title+' · Flat ceiling',dimensions?'pass':'fail',z.w+' × '+z.d+' inches, '+b.room(z.w,z.d,height,0).toFixed(2)+' ft², height '+height+' inches. Check modeled clear dimensions against 70 ft², 84 inches each direction and 84 inches clear height.','R304–305',references.model,info);
    if(v.type==='bedroom'){
      const [width,h,sill]=v.window,known=v.window.every(Number.isFinite);
      add('ESC-'+z.id,title+' · Escape window',!known?'unknown':b.escape_window(width,h,sill,1)===1?'pass':'fail',(known?width+' × '+h+' inches clear, sill '+sill+' inches. ':'Missing net measurements. ')+'Minimum 20 × 24 inches and 5.7 ft² clear, sill at most 44 inches. Check actual operation and exterior path.','R310.2.1–2',references.model,info);
    }
  }
  for(const s of m.stairs){
    const rise=m.levels.find(l=>l.id===s.to).z-m.levels.find(l=>l.id===s.level).z;
    const verdict=v=>v?'pass':'fail';
    add(s.id+'-rise','Riser height · '+s.id,verdict(b.stair(rise,s.risers,s.tread,2)===1),rise+'″ over '+s.risers+' risers. Check the actual finished flight.','R311.7.5.1 as amended',references.amendments);
    add(s.id+'-tread','Tread depth · '+s.id,verdict(b.stair(rise,s.risers,s.tread,3)===1),s.tread+'″ between leading edges. Check nosings and uniformity.','R311.7.5.2 as amended',references.amendments);
    add(s.id+'-total','Flight rise · '+s.id,verdict(rise>0&&rise<=151),rise+'″ in one straight flight. Maximum 151″.','R311.7.3',references.model);
    add(s.id+'-width','Model stair width · '+s.id,verdict(s.width>=36),s.width+'″ modeled above the rail. Verify finished clearances independently.','R311.7.1',references.model);
    add(s.id+'-uniformity','Uniformity · '+s.id,'review','Check the highest and lowest risers and the deepest and shallowest treads over the full flight. Confirm each spread is at most ⅜ inch and check nosing shape and projection.','R311.7.5.1–3',references.model);
    if(s.risers>=4)add(s.id+'-rail','Continuous handrail · '+s.id,'review','Verify a handrail is provided on at least one side. Check actual continuity, terminations, grasp and exception details.','R311.7.8',references.model);
  }
  if(!m.stairs.length&&m.levels.length>1)add('VERTICAL','Vertical egress','unknown','Document travel between occupied levels and a compliant route to the exit.','R311.4',references.model);
  const leaf=m.openings.filter(o=>o.type==='Door'&&m.walls.find(w=>w.id===o.host)?.side!=='Interior');
  add('EXIT','Exterior egress route',leaf.length?'review':'unknown',leaf.length+' exterior door candidates. Verify the required door is side-hinged and operable and the exit route is continuous. Nominal dimensions cannot establish clear width.','R311.1–2',references.model);
  if(!office)add('PACKET','Local submittal checklist','unknown','Select the reviewing office in the brief. Other jurisdictions require a new checklist.','Review scope',references.register);
  else for(const key of office.types){
    const pick=c.documents[key],plan=field.plans.find(p=>p.file.id===pick?.set),obsolete=!!plan&&(plan.basis!==hash||field.plans.some(q=>q.replaces===plan.file.id));
    const conditional=office.conditional.includes(key);
    add('DOC-'+key,key==='site'&&d.jurisdiction==='Hamilton County'?'Scaled site plan':categories[key],obsolete?'review':plan?'review':conditional?'review':'unknown',obsolete?'Linked edition is superseded or for another design.':plan?'Index link recorded. Have the issuer verify content, signatures and edition.':conditional?'Conditional. Confirm applicability and document the determination.':'Index and link this document in the plan room.',d.jurisdiction+' · New residential submittal',office.link,{category:key,linked:!!plan&&!obsolete,conditional});
  }
  return {checks,scope,edition:codeVersion,reviewed};
}
const areas={model:'Building model',code:'Code review',engineering:'Engineering',civil:'Survey & civil',plans:'Plan room',reviews:'Reviews',field:'Fieldwork',concept:'Concept',records:'Milestones'};
export const counts=list=>Object.fromEntries(['pass','fail','unknown','review','unimplemented'].map(s=>[s,list.filter(c=>c.state===s).length]));
export function checkProject(d,hash,verify){
  validate(d);
  const w=coord(d),m=currentModel(d),base=verify(d,hash),model=modelReport(m);
  const eng=engineeringReport(w.engineering,d.p,model.footprint,m),field=fieldReport(w.field,hash);
  const code=codeChecks(d,m,hash,verify.blood),log=progress(d,hash,base),checks=[];
  const collect=(area,c)=>checks.push({...c,area,group:areas[area]});
  for(const c of model.checks)collect('model',c);
  for(const c of code.checks){
    if(!w.model&&!code.scope&&['CODE-ST1-rise','CODE-ST1-tread','CODE-ST1-total'].includes(c.id))continue;
    collect(c.category?'plans':'code',c);
  }
  for(const c of eng.checks)collect(c.tab,c);
  for(const c of field.checks)collect(c.id==='LOG-SETS'?'plans':/REVIEW|PERMIT/.test(c.id)?'reviews':'field',c);
  for(const c of base.checks){
    // The linked template and ST1 represent exactly the same stair.
    if(!w.model&&code.scope&&['IN-16','IN-17','IN-311'].includes(c.id))continue;
    if(w.model&&!/^(SUR-|SITE-EVIDENCE|CIV-|SCOPE|STR|CIV$|MEP|OCC|GEO-02)/.test(c.id))continue;
    if(!code.scope&&c.state==='pass'&&/^(IN-|R30|R31|CIV-39|FIELD-)/.test(c.id))collect('concept',{...c,state:'review',detail:'Illustrative comparison (pass). '+c.detail});
    else collect('concept',c);
  }
  if(w.model)collect('model',{id:'CUSTOM',title:'Edited building model',state:'review',detail:'Early template sheets and room checks are reference only. Recheck all openings, assemblies, life safety, stairs, site geometry and structural connections against the edited building.'});
  for(const level of m.levels){
    const group=m.floors.filter(f=>f.level===level.id);let area=0;
    for(let i=0;i<group.length;i++)for(const t of group.slice(i+1)){
      const a=group[i];
      area+=verify.blood.rect_overlap(a.x,a.y,a.w,a.d,t.x,t.y,t.w,t.d);
    }
    collect('model',{id:'OVERLAP-'+level.id,title:'Floor overlap · '+level.id,state:area>0?'fail':group.length?'pass':'unknown',detail:(area/144).toFixed(3)+' ft² summed pairwise plate overlap. Check stacked assemblies separately.'});
  }
  // Stages are separate. Final inspections can never block an initial plan submission.
  const records=log.states.flatMap(s=>s.entries.map(t=>({...t,stage:s.stage})));
  const gates=[['Design review',0,3],['Permit documents',4,4],['Site and framing',5,5],['Inspections',6,6],['Handover',7,7]].map(([name,lo,hi],i)=>{
    const missing=records.filter(t=>t.stage>=lo&&t.stage<=hi&&t.state!=='recorded').map(t=>t.id);
    const blockers=checks.filter(c=>{
      if(c.state==='pass')return false;
      if(c.id==='OCC')return i===4;
      if(c.id.startsWith('FIELD-'))return i===3;
      if(c.id==='CODE-PACKET'||c.id==='DOCS')return i===1;
      if(c.id.startsWith('LOG-')){
        if(/OCCUPANCY|ASBUILT|HANDOVER/.test(c.id))return i===4;
        if(/INSPECTION/.test(c.id))return i===3;
        if(/HOLDS|OUTSTANDING|CURRENT/.test(c.id))return i===2;
        return i===1;
      }
      return i===(c.category?1:0);
    }).map(c=>c.id);
    return {name,missing,blockers,status:missing.length||blockers.length?'needs review':'records present'};
  });
  return {checks,summary:counts(checks),approval:false,allowedToBuild:false,policy:codeVersion,design:hash,model,eng,code,field,gates,
    note:'Decision support only. Confirm permit, scope, signed documents, construction releases and occupancy directly with the issuing authority.'};
}
export function publicReview(r){
  return {policy:r.policy,design:r.design,checks:r.checks,summary:r.summary,gates:r.gates,approval:false,allowedToBuild:false,note:r.note};
}
