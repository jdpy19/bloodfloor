import {validate,policy} from './project.js';
import {rooms,upperRooms} from '../drawings/sheets.js';
export const sources={
  IN:'https://www.in.gov/dhs/boards-and-commissions/fpbsc-rules/',
  stairs:'https://clarkcounty.in.gov/images/2026/Planning/2020-Indiana-Residential-Code-Final-Rule.pdf#page=9',
  survey:'https://www.law.cornell.edu/regulations/indiana/865-IAC-1-12-7',
  drainage:'https://clarkcounty.in.gov/images/2026/Planning/2020-Indiana-Residential-Code-Final-Rule.pdf#page=42',
  escape:'https://www.lumpkincounty.gov/DocumentCenter/View/3170/-2018-International-Residential-Code-IRC#search=R310.2.1',
  city:'https://www.noblesville.in.gov/DocumentCenter/View/376/Building-Permit-Submittal-Requirements-PDF',
  county:'https://www.hamiltoncounty.in.gov/DocumentCenter/View/17693/Building-Permit-PDF'
};
export const fmt=n=>Number(n.toFixed(4)).toString();
const tags=['left','right','rear','front'];
function measureLot(e,p) {
  const poly=p.points.length?p.points:[[0,0],[p.lotW,0],[p.lotW,p.lotD],[0,p.lotD]];
  const n=poly.length, flat=poly.flat(), bytes=flat.length*8;
  const ptr=e.blood_alloc(bytes,16);
  if(!ptr)throw Error('Insufficient memory for polygon');
  try{
    new Float64Array(e.memory.buffer,ptr,flat.length).set(flat);
    const seg=i=>[...poly[i],...poly[(i+1)%n]];
    const area=e.parcel_area(ptr,flat.length), perimeter=e.perimeter(ptr,flat.length);
    let valid=area>0;
    const cuts=(s,t)=>e.intersects(...s,...t)===1;
    for(let i=0;i<n&&valid;i++){
      const s=seg(i);
      if(Math.hypot(s[2]-s[0],s[3]-s[1])<.00001)valid=false;
      const [xx,yy]=poly[(i+n-1)%n];
      if(cuts(s,[xx,yy,xx,yy])||cuts(seg((i+n-1)%n),[s[2],s[3],s[2],s[3]]))valid=false;
      for(let j=i+2;j<n&&valid;j++){
        if((i===0&&j===n-1))continue;
        if(cuts(s,seg(j)))valid=false;
      }
    }
    const {x,y}=p,w=p.width/12,b=y+p.depth/12, l=x+w/2-12, r=l+24,s=b+p.porch/12;
    const wall=[[x,y],[x+w,y],[x+w,b],[r,b],[r,s],[l,s],[l,b],[x,b]];
    let fits=valid&&wall.every(t=>e.inside(ptr,flat.length,...t)===1);
    for(let i=0;i<n&&fits;i++)for(let j=0;j<wall.length;j++)if(cuts(seg(i),[...wall[j],...wall[(j+1)%wall.length]]))fits=false;
    return {valid,fits,area,perimeter};
  }finally{e.blood_free(ptr,bytes)}
}
export async function load(bytes) {
  const mod=await WebAssembly.instantiate(bytes);
  const e=(mod.instance??mod).exports;
  e.__wasm_call_ctors?.();
  if(typeof e.within_bounds!=='function')throw Error('Please refresh the checking engine.');
  return Object.assign((d,currentHash)=>verify(e,d,currentHash),{blood:e});
}
export function verify(e,d,currentHash) {
  validate(d);
  const p=d.p,checks=[],lot=measureLot(e,p);
  const add=(id,title,state,detail,ref,url,part,sheet,patch=null)=>checks.push({id,title,state,detail,ref,url,part,sheet,patch});
  const result=v=>v?'pass':'fail';
  const stair=k=>e.stair(p.rise,p.risers,p.tread,k);
  const site=k=>e.site(p.lotW,p.lotD,p.x,p.y,p.width,p.depth,p.porch,k);
  const riser=stair(0),run=stair(1),min=stair(4);
  const action=min>=13&&min<=18&&min>p.risers?{risers:min}:null;
  add('IN-16','Stair riser height',result(stair(2)),p.rise+'″ ÷ '+p.risers+' = '+fmt(riser)+'″. Maximum 8¼″ for this new straight stair.'+(action?' Try '+min+' risers. Check headroom and landing impacts.':''),'675 IAC 14-4.4-16 · R311.7.5.1',sources.stairs,'stair',3,action);
  add('IN-17','Tread depth',result(stair(3)),p.tread+'″ between adjacent leading edges. Minimum 9″. Total run '+fmt(run)+'″.','675 IAC 14-4.4-17 · R311.7.5.2',sources.stairs,'stair',3);
  add('IN-311','Vertical rise',result(p.rise<=151),p.rise+'″ floor to floor. Maximum 151″ in a single flight.','R311.7.3 · Flight rise',sources.IN,'stair',3);
  add('GEO-01','Stair fit',result(p.depth-60-run>=Math.round(p.depth*.42)),fmt(p.depth-60-run-Math.round(p.depth*.42))+'″ to the kitchen zone at the top of the stair in plan. This is a layout check only.','Plan geometry',null,'stair',0);
  const sv=d.records.boundary?.values, grading=d.records.civil?.values,windows=d.records.access?.values;
  const measured=sv?.distance!=null&&sv.error!=null;
  const limit=measured?e.survey_limit(sv.distance):null;
  add('SUR-07','Survey point precision',measured?result(sv.error<=limit+1e-10):'unknown',
    measured?'Reported '+sv.error+' ft at '+sv.distance+' ft. Single-family lot limit '+Number(limit.toFixed(8))+' ft (0.13 ft + 100 ppm). Confirm class, test method and remaining point pairs. This differs from setback uncertainty.':'Add the surveyor’s distance and relative positional accuracy for a single-family lot to the boundary record. No inference from sketch coordinates.',
    '865 IAC 1-12-7(d)–(f) · One reported pair',sources.survey,'house',1);
  const fall=grading?.wall!=null&&grading.out!=null?e.fall_inches(grading.wall,grading.out):null;
  add('CIV-39','Foundation drainage',fall==null?'unknown':result(fall>=6-1e-9),
    fall==null?'Add elevations at the foundation and 10 ft out in the grading record. Unobstructed pervious soil only. Review exceptions separately.':fmt(fall)+'″ fall over 10 ft. The ordinary pervious-soil test needs at least 6″ away from the foundation. Confirm all sides and drainage routes with a civil engineer.',
    'R401.3 · 675 IAC 14-4.4-39',sources.drainage,'house',1);
  for(const i of [2,3]){
    const w=windows?.['w'+i],h=windows?.['h'+i],s=windows?.['s'+i],known=w!=null&&h!=null&&s!=null;
    add('R310-B'+i,'Bedroom '+i+' escape window',known?result(e.escape_window(w,h,s,1)):'unknown',
      (known?w+'″ × '+h+'″ = '+fmt(e.escape_window(w,h,s,0))+' ft² net, sill '+s+'″. ':'Add net width, height and sill height to the exit route record. ')+
      'New upper-level opening only. At least 20″ wide, 24″ high and 5.7 ft² clear with a sill up to 44″. Verify operation, discharge and product data.',
      'R310.2.1–2 · Net dimensions only',sources.escape,'bed'+i,5);
  }
  const field=d.records.final?.readings;
  if(field){
    function summarize(seq){
      const bytes=seq.length*8,ptr=e.blood_alloc(bytes,16);
      if(!ptr)throw Error('Insufficient memory for measurements');
      try{
        new Float64Array(e.memory.buffer,ptr,seq.length).set(seq);
        return [0,1,2,3].map(k=>e.flight(ptr,seq.length,k));
      }finally{e.blood_free(ptr,bytes)}
    }
    const [rlo,rhi,total,ru]=summarize(field.risers),[tlo,thi,length,tu]=summarize(field.treads);
    const info=(lo,hi)=>fmt(lo)+'″ to '+fmt(hi)+'″, spread '+fmt(hi-lo)+'″. ';
    const origin='Reported '+d.records.final.date+'. ';
    add('FIELD-R','Measured risers',result(ru&&rhi<=8.25),origin+info(rlo,rhi)+'Limits 8¼″ high and ⅜″ spread within the flight.','R311.7.5.1 · Recorded values only',sources.stairs,'stair',3);
    add('FIELD-T','Measured treads',result(tu&&tlo>=9),origin+info(tlo,thi)+'Minimum 9″ depth and maximum ⅜″ spread within the flight.','R311.7.5.2 · Recorded values only',sources.stairs,'stair',3);
    const diff=field.risers.length!==p.risers||Math.abs(total-p.rise)>1e-7||Math.abs(length-run)>1e-7;
    add('FIELD-D','Field and design comparison','review',origin+(diff?'Differences found. ':'Totals agree. ')+field.risers.length+' vs '+p.risers+' risers, '+fmt(total)+'″ vs '+p.rise+'″ rise, '+fmt(length)+'″ vs '+fmt(run)+'″ run. Confirm the field record matches this revision.','Review with inspector',null,'stair',3);
  }else add('FIELD-D','Field stair measurements','unknown','Add all measured risers and tread depths for one straight flight to the final inspection record.','Site observations',null,'stair',3);
  const upper=upperRooms(p).map(r=>({...r,area:e.room(r.w,r.h,p.height,0),above5:e.head_area(r.w,r.y,r.h,p.depth,p.pitch,60),above7:e.head_area(r.w,r.y,r.h,p.depth,p.pitch,84)}));
  add('ROOF-Z','Sloped ceilings','review','Inspect each upper room for nominal areas under the roof plane. Confirm actual finished headroom, floor area, dormers, obstructions and egress.','R304–305 · Manual review',sources.IN,'',5);
  const rs=rooms(p).map(r=>({...r,area:e.room(r.w,r.h,p.height,0)}));
  for(const r of rs.filter(r=>['primary','study','kitchen','great','dining'].includes(r.id))){
    const h=k=>e.room(r.w,r.h,p.height,k);
    if(['primary','study'].includes(r.id))add('R304-'+r.id,r.name+' dimensions',result(h(1)&&h(2)),fmt(r.area)+' ft², '+fmt(r.w)+'″ × '+fmt(r.h)+'″ clear. Minimum 70 ft² and 84″ in both directions.','R304.1–2 · Rectangular rooms',sources.IN,r.id,0);
    add('R305-'+r.id,r.name+' ceiling',result(h(3)),p.height+'″ flat, unobstructed ceiling assumed. Minimum 84″. Check projections and field conditions.','R305.1 · Habitable space',sources.IN,r.id,0);
  }
  add('GEO-02','Parcel geometry',result(lot.valid),lot.valid?fmt(lot.area/43560)+' ac · '+fmt(lot.perimeter)+' ft perimeter. Simple local polygon.':'Resolve crossing, duplicate or invalid edges.','Geometry only',null,'house',1);
  add('GEO-03','Building on parcel',lot.valid?result(lot.fits):'unknown',lot.fits?'Walls and porch are strictly inside the sketch boundary. Roof overhangs, drive and easements are excluded.':'Verify parcel edges and placement. Boundary contact is a conflict.','Geometry only',null,'house',1);
  if(p.points.length) add('SITE-OFFSET','Irregular setbacks','unimplemented','Identify legal frontage and the governing offset method with a surveyor. Rectangular checks are disabled.','Survey review',sources.survey,'house',1);
  else for(let i=0;i<4;i++){
    const k=tags[i], input=i<2?'side':k, dist=site(i);
    const code=p[input]==null||p.accuracy==null?-1:e.clearance(dist,p[input],p.accuracy);
    add('SITE-'+k,k[0].toUpperCase()+k.slice(1)+' setback',code===-1?'unknown':code===0?'fail':code===1?'pass':'review',fmt(dist)+' ft from '+(i===3?'porch':'wall')+' to assumed lot line. '+(code===-1?'Enter the governing minimum and survey uncertainty.':('Project input '+p[input]+' ft, uncertainty ±'+p.accuracy+' ft. '+(code===2?'Threshold overlaps the uncertainty interval.':''))),'Owner-entered constraint · confirm zoning',null,'house',1);
  }
  add('SITE-EVIDENCE','Boundary and zoning','review','Confirm boundary, easements, datum, measurement convention, zoning, and any controlling PUD with the surveyor and planning office.','865 IAC 1-12 · Survey practice',sources.survey,'house',1);
  add('SCOPE','Permit authority',d.jurisdiction==='Unconfirmed'?'unknown':'review',d.jurisdiction==='Unconfirmed'?'Confirm parcel jurisdiction, effective code date and amendments.':'Confirm '+d.jurisdiction+' applies and review local conditions and proposed use.','Indiana adoption register',sources.IN,'house',1);
  add('R311-REVIEW','Stair details','review','Check actual nosings, uniformity, guards, handrails, openings, headroom and landings with a qualified designer.','R311.7 · Stairways',sources.IN,'stair',3);
  add('DOCS','Coordinated sheets','review','Confirm scale, dimensions, upper floor, egress, window schedule, sections and discipline drawings. This set contains preliminary views only.','Project coordination',null,'house',0);
  for(const [id,title,detail,sheet] of [['STR','Structural design','Foundations, soil, framing, beams and load paths require design calculations.',3],['CIV','Drainage & utilities','Review grading, stormwater, erosion, septic or sewer and water routes.',1],['MEP','Building systems','HVAC, plumbing, electrical, energy, fire and life-safety reviews are outstanding.',0],['OCC','Permit & occupancy','Record agency permits, site inspections, outstanding corrections and occupancy authorization.',2]]){
    add(id,title,'unimplemented',detail,'Professional or agency review',null,'house',sheet);
  }
  for(const c of checks){
    const key=c.id.startsWith('FIELD-')?'final':c.id.startsWith('R310-B')?'access':c.id==='SUR-07'?'boundary':c.id==='CIV-39'?'civil':null;
    if(key){
      c.task=key;
      if(d.records[key]){
        c.evidenceDesign=d.records[key].basis;
        if(c.evidenceDesign!==currentHash){
          if(c.state==='pass')c.state='review';
          c.detail+=' Verify the link to this design before relying on this record.';
        }
        if(d.records[key].blocked&&c.state==='pass'){c.state='review';c.detail+=' Related record has an open issue.'}
      }
    }
    if(d.jurisdiction==='Other'&&/^(IN-|R30|R31|SUR-|CIV-|FIELD-)/.test(c.id)&&['pass','fail'].includes(c.state)){
      c.detail='Indiana comparison only ('+c.state+'). '+c.detail;
      c.state='review';c.patch=null;
    }
  }
  return {policy,scope:'Preliminary Indiana new residence · limited checks only',approval:false,lot,upper,rooms:rs,riser,run,footprint:site(4),ridge:e.roof(p.depth,p.rise,p.pitch),slope:p.startZ!=null&&p.endZ!=null&&p.run!=null?e.slope(p.startZ,p.endZ,p.run):null,checks};
}
