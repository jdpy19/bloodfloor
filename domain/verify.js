// BF-ENGINE. Marshal validated records into the Blood ABI and format its verdicts.
import {blood,install,text,vector} from './blood.js';
import {validate,policy} from './project.js';
import {rooms,upperRooms} from '../drawings/sheets.js';
import {residentialSource,citySource,countySource} from './standards.js';
export const sources={
  IN:'https://www.in.gov/dhs/boards-and-commissions/fpbsc-rules/',
  stairs:'https://clarkcounty.in.gov/images/2026/Planning/2020-Indiana-Residential-Code-Final-Rule.pdf#page=9',
  survey:'https://www.law.cornell.edu/regulations/indiana/865-IAC-1-12-7',
  drainage:'https://clarkcounty.in.gov/images/2026/Planning/2020-Indiana-Residential-Code-Final-Rule.pdf#page=42',
  escape:residentialSource,
  city:citySource,
  county:countySource
};
export const fmt=n=>Number(n.toFixed(4)).toString();
const tags=['left','right','rear','front'];
// Order matches the rule ABI in engine/verification.blood.
export const verdicts=Object.freeze(['fail','pass','review','unknown','unimplemented']);
export const reserved=(e,id)=>text(id,(ptr,n)=>verdicts[e.rule_reserved(ptr,n)],e);
const evidence=[null,'final','access','boundary','civil'];
function measureLot(e,p) {
  const poly=p.points.length?p.points:[[0,0],[p.lotW,0],[p.lotW,p.lotD],[0,p.lotD]];
  return vector(poly.flat(),(ptr,n)=>{
    const result=e.rule_lot(ptr,n,p.x,p.y,p.width,p.depth,p.porch);
    const placement=verdicts[result],geometry=verdicts[e.rule_geometry(result)];
    const lot={valid:geometry==='pass',fits:placement==='pass',area:e.parcel_area(ptr,n),perimeter:e.perimeter(ptr,n)};
    return {lot,placement,geometry};
  },e,'polygon');
}
export async function load(bytes) {
  const mod=await WebAssembly.instantiate(bytes);
  const e=(mod.instance??mod).exports;
  e.__wasm_call_ctors?.();
  install(e);
  return verifier();
}
export function verifier(){
  const e=blood();
  return Object.assign((d,currentHash)=>verify(e,d,currentHash),{blood:e});
}
export function verify(e,d,currentHash) {
  validate(d);
  const p=d.p,checks=[],{lot,placement,geometry}=measureLot(e,p);
  const add=(id,title,state,detail,ref,url,part,sheet,patch=null)=>checks.push({id,title,state,detail,ref,url,part,sheet,patch});
  const stair=k=>e.stair(p.rise,p.risers,p.tread,k);
  const site=k=>e.site(p.lotW,p.lotD,p.x,p.y,p.width,p.depth,p.porch,k);
  const riser=stair(0),run=stair(1),min=e.rule_correction(p.rise,p.risers,p.tread);
  const action=min?{risers:min}:null;
  add('IN-16','Stair riser height',verdicts[stair(2)],p.rise+'″ ÷ '+p.risers+' = '+fmt(riser)+'″. Maximum 8¼″ for this new straight stair.'+(action?' Try '+min+' risers. Check headroom and landing impacts.':''),'675 IAC 14-4.4-16 · R311.7.5.1',sources.stairs,'stair',3,action);
  add('IN-17','Tread depth',verdicts[stair(3)],p.tread+'″ between adjacent leading edges. Minimum 9″. Total run '+fmt(run)+'″.','675 IAC 14-4.4-17 · R311.7.5.2',sources.stairs,'stair',3);
  add('IN-311','Vertical rise',verdicts[e.rule_stair(p.rise,p.risers,p.tread,0,2)],p.rise+'″ floor to floor. Maximum 151″ in a single flight.','R311.7.3 · Flight rise',sources.IN,'stair',3);
  add('GEO-01','Stair fit',verdicts[e.rule_kitchen_fit(p.depth,run)],fmt(e.rule_kitchen_gap(p.depth,run))+'″ to the kitchen zone at the top of the stair in plan. This is a layout check only.','Plan geometry',null,'stair',0);
  const sv=d.records.boundary?.values, grading=d.records.civil?.values,windows=d.records.access?.values;
  const precision=verdicts[e.rule_precision(sv?.distance??NaN,sv?.error??NaN)];
  add('SUR-07','Survey point precision',precision,
    precision!=='unknown'?'Reported '+sv.error+' ft at '+sv.distance+' ft. Single-family lot limit '+Number(e.survey_limit(sv.distance).toFixed(8))+' ft (0.13 ft + 100 ppm). Confirm class, test method and remaining point pairs. This differs from setback uncertainty.':'Add the surveyor’s distance and relative positional accuracy for a single-family lot to the boundary record. No inference from sketch coordinates.',
    '865 IAC 1-12-7(d)–(f) · One reported pair',sources.survey,'house',1);
  const drainage=verdicts[e.rule_fall(grading?.wall??NaN,grading?.out??NaN)];
  add('CIV-39','Foundation drainage',drainage,
    drainage==='unknown'?'Add elevations at the foundation and 10 ft out in the grading record. Unobstructed pervious soil only. Review exceptions separately.':fmt(e.fall_inches(grading.wall,grading.out))+'″ fall over 10 ft. The ordinary pervious-soil test needs at least 6″ away from the foundation. Confirm all sides and drainage routes with a civil engineer.',
    'R401.3 · 675 IAC 14-4.4-39',sources.drainage,'house',1);
  for(const i of [2,3]){
    const w=windows?.['w'+i],h=windows?.['h'+i],s=windows?.['s'+i],state=verdicts[e.rule_window(w??NaN,h??NaN,s??NaN)];
    add('R310-B'+i,'Bedroom '+i+' escape window',state,
      (state!=='unknown'?w+'″ × '+h+'″ = '+fmt(e.escape_window(w,h,s,0))+' ft² net, sill '+s+'″. ':'Add net width, height and sill height to the exit route record. ')+
      'New upper-level opening only. At least 20″ wide, 24″ high and 5.7 ft² clear with a sill up to 44″. Verify operation, discharge and product data.',
      'R310.2.1–2 · Net dimensions only',sources.escape,'bed'+i,5);
  }
  const field=d.records.final?.readings,recordState=verdicts[e.rule_review_if_known(!!field)];
  if(field){
    const summarize=(seq,risers)=>vector(seq,(ptr,n)=>({
      lo:e.flight(ptr,n,0),hi:e.flight(ptr,n,1),total:e.flight(ptr,n,2),
      spread:e.rule_spread(ptr,n),state:verdicts[e.rule_finished_flight(ptr,n,risers)]
    }),e,'measurements');
    const r=summarize(field.risers,true),t=summarize(field.treads,false);
    const info=({lo,hi,spread})=>fmt(lo)+'″ to '+fmt(hi)+'″, spread '+fmt(spread)+'″. ';
    const origin='Reported '+d.records.final.date+'. ';
    add('FIELD-R','Measured risers',r.state,origin+info(r)+'Limits 8¼″ high and ⅜″ spread within the flight.','R311.7.5.1 · Recorded values only',sources.stairs,'stair',3);
    add('FIELD-T','Measured treads',t.state,origin+info(t)+'Minimum 9″ depth and maximum ⅜″ spread within the flight.','R311.7.5.2 · Recorded values only',sources.stairs,'stair',3);
    const diff=e.rule_different(field.risers.length,p.risers,r.total,p.rise,t.total,run);
    add('FIELD-D','Field and design comparison',recordState,origin+(diff?'Differences found. ':'Totals agree. ')+field.risers.length+' vs '+p.risers+' risers, '+fmt(r.total)+'″ vs '+p.rise+'″ rise, '+fmt(t.total)+'″ vs '+fmt(run)+'″ run. Confirm the field record matches this revision.','Review with inspector',null,'stair',3);
  }else add('FIELD-D','Field stair measurements',recordState,'Add all measured risers and tread depths for one straight flight to the final inspection record.','Site observations',null,'stair',3);
  const upper=upperRooms(p).map(r=>({...r,area:e.room(r.w,r.h,p.height,0),above5:e.rule_ceiling_area(r.w,r.y,r.h,p.depth,p.pitch,false),above7:e.rule_ceiling_area(r.w,r.y,r.h,p.depth,p.pitch,true)}));
  add('ROOF-Z','Sloped ceilings',reserved(e,'ROOF-Z'),'Inspect each upper room for nominal areas under the roof plane. Confirm actual finished headroom, floor area, dormers, obstructions and egress.','R304–305 · Manual review',sources.IN,'',5);
  const rs=rooms(p).map(r=>({...r,area:e.room(r.w,r.h,p.height,0)}));
  for(const r of rs)text(r.id,(ptr,n)=>{
    const state=ceiling=>verdicts[e.rule_template_room(ptr,n,r.w,r.h,p.height,ceiling)];
    const dimensions=state(false),ceiling=state(true);
    if(dimensions)add('R304-'+r.id,r.name+' dimensions',dimensions,fmt(r.area)+' ft², '+fmt(r.w)+'″ × '+fmt(r.h)+'″ clear. Minimum 70 ft² and 84″ in both directions.','R304.1–2 · Rectangular rooms',sources.IN,r.id,0);
    if(ceiling)add('R305-'+r.id,r.name+' ceiling',ceiling,p.height+'″ flat, unobstructed ceiling assumed. Minimum 84″. Check projections and field conditions.','R305.1 · Habitable space',sources.IN,r.id,0);
  },e);
  add('GEO-02','Parcel geometry',geometry,lot.valid?fmt(e.rule_acres(lot.area))+' ac · '+fmt(lot.perimeter)+' ft perimeter. Simple local polygon.':'Resolve crossing, duplicate or invalid edges.','Geometry only',null,'house',1);
  add('GEO-03','Building on parcel',placement,lot.fits?'Walls and porch are strictly inside the sketch boundary. Roof overhangs, drive and easements are excluded.':'Verify parcel edges and placement. Boundary contact is a conflict.','Geometry only',null,'house',1);
  const irregular=verdicts[e.rule_setback_mode(p.points.length)];
  if(irregular)add('SITE-OFFSET','Irregular setbacks',irregular,'Identify legal frontage and the governing offset method with a surveyor. Rectangular checks are disabled.','Survey review',sources.survey,'house',1);
  else for(let i=0;i<4;i++){
    const k=tags[i], input=i<2?'side':k, dist=site(i);
    const state=verdicts[e.rule_offset(dist,p[input]??NaN,p.accuracy??NaN)];
    add('SITE-'+k,k[0].toUpperCase()+k.slice(1)+' setback',state,fmt(dist)+' ft from '+(i===3?'porch':'wall')+' to assumed lot line. '+(state==='unknown'?'Enter the governing minimum and survey uncertainty.':('Project input '+p[input]+' ft, uncertainty ±'+p.accuracy+' ft. '+(state==='review'?'Threshold overlaps the uncertainty interval.':''))),'Owner-entered constraint · confirm zoning',null,'house',1);
  }
  add('SITE-EVIDENCE','Boundary and zoning',reserved(e,'SITE-EVIDENCE'),'Confirm boundary, easements, datum, measurement convention, zoning, and any controlling PUD with the surveyor and planning office.','865 IAC 1-12 · Survey practice',sources.survey,'house',1);
  add('SCOPE','Permit authority',verdicts[e.rule_review_if_known(d.jurisdiction!=='Unconfirmed')],d.jurisdiction==='Unconfirmed'?'Confirm parcel jurisdiction, effective code date and amendments.':'Confirm '+d.jurisdiction+' applies and review local conditions and proposed use.','Indiana adoption register',sources.IN,'house',1);
  add('R311-REVIEW','Stair details',reserved(e,'R311-REVIEW'),'Check actual nosings, uniformity, guards, handrails, openings, headroom and landings with a qualified designer.','R311.7 · Stairways',sources.IN,'stair',3);
  add('DOCS','Coordinated sheets',reserved(e,'DOCS'),'Confirm scale, dimensions, upper floor, egress, window schedule, sections and discipline drawings. This set contains preliminary views only.','Project coordination',null,'house',0);
  for(const [id,title,detail,sheet] of [['STR','Structural design','Foundations, soil, framing, beams and load paths require design calculations.',3],['CIV','Drainage & utilities','Review grading, stormwater, erosion, septic or sewer and water routes.',1],['MEP','Building systems','HVAC, plumbing, electrical, energy, fire and life-safety reviews are outstanding.',0],['OCC','Permit & occupancy','Record agency permits, site inspections, outstanding corrections and occupancy authorization.',2]]){
    add(id,title,reserved(e,id),detail,'Professional or agency review',null,'house',sheet);
  }
  for(const c of checks)text(c.id,(ptr,n)=>{
    const key=evidence[e.rule_evidence(ptr,n)];
    if(key){
      c.task=key;
      const record=d.records[key];
      if(record){
        c.evidenceDesign=record.basis;
        const current=record.basis===currentHash;
        const linked=verdicts[e.rule_link(verdicts.indexOf(c.state),current,!!record.blocked)];
        if(!current)c.detail+=' Verify the link to this design before relying on this record.';
        else if(linked!==c.state)c.detail+=' Related record has an open issue.';
        c.state=linked;
      }
    }
    const state=verdicts[e.rule_jurisdiction(ptr,n,verdicts.indexOf(c.state),d.jurisdiction==='Other')];
    if(state!==c.state){
      c.detail='Indiana comparison only ('+c.state+'). '+c.detail;
      c.state=state;c.patch=null;
    }
  },e);
  const grade=e.rule_grade(p.startZ??NaN,p.endZ??NaN,p.run??NaN);
  return {policy,scope:'Preliminary Indiana new residence · limited checks only',approval:!!e.rule_release(),lot,upper,rooms:rs,riser,run,footprint:site(4),ridge:e.roof(p.depth,p.rise,p.pitch),slope:Number.isFinite(grade)?grade:null,checks};
}
