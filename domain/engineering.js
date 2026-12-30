// Owner-supplied, US customary engineering worksheets. No default design values.
// Numerical comparisons are local to one scenario and never release a project.
const version='fieldwork-engineering/1';
const refs={
  beams:['AWC DA6 · simple beam, uniform and center loads','https://awc.org/wp-content/uploads/2021/12/AWC-DA6-BeamFormulas-0710.pdf'],
  thermal:['DOE · HVAC sizing','https://bsesc.energy.gov/energy-basics/hvac-proper-sizing-hvac-systems'],
  power:['Michigan State University · voltage drop','https://www.maec.msu.edu/application/files/1017/1923/9646/Tech_Note_227_Voltage_Drop.pdf'],
  water:['Virginia DCR · water pressure and head','https://www.dcr.virginia.gov/soil-and-water/document/des-design-w-pressure-syst-wksht.pdf'],
  boundary:['Indiana survey practice · professional review','https://www.law.cornell.edu/regulations/indiana/865-IAC-1-12-7'],
  disturbance:['IDEM · CSGP applicability and lot assumptions','https://www.in.gov/idem/stormwater/construction-land-disturbance-permitting/applicability-of-the-csgp/'],
  drainage:['FHWA HDS-2 §6.2 · Rational Method','https://www.fhwa.dot.gov/engineering/hydraulics/pubs/hif24007.pdf#page=181']
};
const field=(label,unit,lo=0,hi=1000000)=>({label,unit,lo,hi});
const word=(label,options)=>({label,unit:'',text:true,...options?{options}:{}});
const ft=label=>field(label,'ft',-50000,50000);
const positive=(label,unit,hi)=>field(label,unit,.00001,hi);
const inch=label=>positive(label,'in',500);
const pct=label=>field(label,'%',0,100);
const source=word('Source, edition or calculation ID');
const section=(prefix,tab,name,explain,fields)=>({prefix,tab,name,explain,fields:{name:word('Label'),source,...fields}});
const structural=(prefix,name,explain,f)=>section(prefix,'engineering',name,explain,f);
const civil=(prefix,name,explain,f)=>section(prefix,'civil',name,explain,f);
const triangle={};
for(const letter of 'ABC'){
  for(const [axis,label] of [['x','east'],['y','south'],['z','existing elevation'],['f','finished elevation']])triangle[axis+letter]=ft(letter+' · '+label);
}
export const engineeringSchema={
  beams:structural('B','Load paths','One simply supported solid rectangle per service case. Use actual section dimensions, downward loads, adjusted allowable stresses and effective stiffness on a consistent basis. Include self-weight in permanent line load. The optional upstream end reaction lands at midspan. Enter zero only for confirmed absent loads. Each end assumes the same centered support and footing. For transfers, treat the upstream footing comparison as a separate direct-support scenario. Review all actual bearing connections.',{
    member:word('Framing ID · optional'),span:positive('Support span','ft',200),trib:positive('Tributary width','ft',200),
    b:inch('Actual width'),h:inch('Actual depth'),dead:field('Permanent area load','psf'),variable:field('Variable area load','psf'),
    line:field('Other permanent line load','lb/ft'),point:field('Permanent center load','lb'),livePoint:field('Variable center load','lb'),
    from:word('Upstream beam ID · optional'),E:positive('Effective elasticity','psi',1e8),Fb:positive('Bending limit','psi'),
    Fv:positive('Shear limit','psi'),Fc:positive('End bearing limit','psi'),seat:inch('Bearing length'),
    totalRatio:positive('Total deflection divisor','L/n',10000),variableRatio:positive('Variable deflection divisor','L/n',10000),
    post:positive('Support capacity','lb',1e8),extra:field('Other force at footing','lb',0,1e8),
    baseArea:positive('Each footing area','ft²',10000),soil:positive('Gross soil limit','psf')
  }),
  thermal:structural('H','Heat loss','One winter zone. Use non-overlapping areas and effective U values in Btu/h·ft²·°F. Supply the losses from ventilation, floors and other paths separately. Compare to delivered heat at design conditions. Cooling, moisture, ducts and equipment selection need independent analysis.',{
    wall:field('Opaque exterior walls','ft²'),uw:field('Wall U','U',0,10),glass:field('Windows and doors','ft²'),ug:field('Opening U','U',0,10),
    roof:field('Upper enclosure','ft²'),ur:field('Roof U','U',0,10),inside:field('Indoor design','°F',0,150),outside:field('Outdoor design','°F',-150,150),
    other:field('Other heating losses','Btu/h',0,1e8),capacity:positive('Delivered heating','Btu/h',1e8)
  }),
  power:structural('E','Electrical','One two-wire, single-phase resistive circuit. Use the design apparent load, including applicable adjustments, and the permissible design current. Resistance is for one conductor at operating temperature. This screen excludes reactance, motors, feeder diversity, protection and fault current.',{
    va:positive('Design demand','VA',1e7),volts:positive('Supply','V',1000),amps:positive('Design current limit','A',5000),
    distance:positive('One-way distance','ft',30000),resistance:positive('Resistance per 1,000 ft','Ω',500),drop:pct('Drop budget')
  }),
  water:structural('W','Water supply','One supply path at the stated simultaneous flow. Use measured or calculated flowing inlet pressure. Supply total pipe, fitting, equipment and velocity-head losses at that flow. Elevation rise is positive. This does not size distribution, venting or backflow protection.',{
    inlet:positive('Flowing inlet','psi',2000),rise:ft('Rise to fixture'),loss:field('Path losses','psi',0,2000),
    required:positive('Required fixture pressure','psi',2000),flow:positive('Design flow','US gpm',1e5),diameter:inch('Clear inside diameter'),velocity:positive('Velocity limit','ft/s',200)
  }),
  boundary:civil('P','Survey control','One horizontal grid in international feet. X increases east and Y south from the lot bounding corner. Enter its surveyed easting and northing only for aligned axes with verified scale. The uniform offset tests all edges from modeled walls and porch, excluding eaves. Confirm legal frontage, variances and all edge-specific requirements separately.',{
    grid:word('Projected grid and units'),datum:word('Vertical datum and benchmark'),
    east:field('Origin easting','ft',-1e8,1e8),north:field('Origin northing','ft',-1e8,1e8),
    limit:field('Uniform clearance goal','ft',0,5000),margin:field('Distance uncertainty ±','ft',0,1000)
  }),
  easements:civil('X','Easements','Each corridor is a straight centerline segment with a round buffer at both ends. Enter its half-width plus any required offset. Use adjacent segments to approximate a surveyed alignment. This tests the building footprint only. Review curved or nonuniform boundaries separately.',{
    ax:ft('Start east'),ay:ft('Start south'),bx:ft('End east'),by:ft('End south'),
    radius:field('Exclusion radius','ft',0,5000),margin:field('Distance uncertainty ±','ft',0,1000)
  }),
  grades:civil('G','Earthwork','Use non-overlapping survey triangles in local feet, with all elevations on the same datum. Existing and finished planes vary linearly. Cut and fill volumes split at the zero-change line. Volumes are in place and exclude stripping, shrinkage, compaction, rock and unsuitable soil.',triangle),
  utilities:civil('U','Gravity utilities','One straight run with a constant outside diameter and wall thickness. Check downstream fall and cover above the outside crown, assuming linear grades between surveyed endpoints. Review intermediate grade breaks, crossings, rights, capacity and connections separately.',{
    ax:ft('Upstream east'),ay:ft('Upstream south'),bx:ft('Downstream east'),by:ft('Downstream south'),
    start:ft('Upstream invert'),end:ft('Downstream invert'),groundStart:ft('Upstream surface'),groundEnd:ft('Downstream surface'),
    diameter:inch('Inside diameter'),wall:inch('Top wall thickness'),slope:pct('Minimum downward slope'),cover:positive('Minimum crown cover','ft',500)
  }),
  drainage:civil('Q','Stormwater','One small catchment per storm. Enter the adopted storm duration, intensity for the governing concentration time, and composite runoff coefficients. FHWA customary units use the approximate peak Q = C × i × A. This does not route storage or size a pond. Use a different analysis where the method is unsuitable.',{
    acres:positive('Contributing area','ac',200),duration:positive('Storm duration','min',1e5),tc:positive('Concentration time','min',1e5),
    intensity:positive('Rain intensity','in/h',200),before:field('Existing C','0–1',0,1),after:field('Proposed C','0–1',0,1),capacity:positive('Peak flow target','ft³/s',1e6)
  }),
  disturbance:civil('D','Development','Aggregate the full common plan across all phases. Add one row per group of same-sized single-family lots, roads, shared utilities, drainage and other disturbed land. Do not double-count overlapping areas. IDEM assumes the smaller of 0.5 acre or actual lot area per single-family lot in a multi-lot project. Confirm larger common plan coverage even for small lots.',{
    kind:word('Basis',['Single-family lots in development','Other disturbed area']),
    count:field('Count','whole',1,10000),area:positive('Area per item','ac',100000)
  })
};
const entries=Object.entries(engineeringSchema);
const maxRows={beams:30,thermal:40,power:60,water:40,easements:60,grades:120,utilities:60,drainage:30,disturbance:100};
function blank(schema,id){
  return {id,...Object.fromEntries(Object.entries(schema.fields).map(([k,f])=>[k,f.text?'':null]))};
}
export function seedEngineering(){
  return {version,...Object.fromEntries(entries.map(([k,s])=>[k,k==='boundary'?blank(s,'P1'):[]]))};
}
function assert(ok,msg){if(!ok)throw new Error(msg)}
function exact(obj,keys){
  assert(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k)),'Unexpected or missing engineering field');
}
export function validateEngineering(e){
  exact(e,['version',...Object.keys(engineeringSchema)]);
  assert(e.version===version,'Unsupported engineering version');
  for(const [k,schema] of entries){
    const rows=k==='boundary'?[e[k]]:e[k];
    assert(Array.isArray(rows)&&rows.length<=(maxRows[k]??1),'Too many rows or invalid collection for '+schema.name);
    const used=new Set();
    for(const row of rows){
      // Original v1 worksheets can lack a framing link. Keep their stored
      // representation intact so validation never changes a revision digest.
      const legacy=k==='beams'&&!Object.hasOwn(row??{},'member');
      exact(row,['id',...Object.keys(schema.fields).filter(key=>!legacy||key!=='member')]);
      assert(typeof row.id==='string'&&new RegExp('^'+schema.prefix+'[1-9][0-9]{0,5}$').test(row.id)&&!used.has(row.id),'Invalid or repeated ID in '+schema.name);
      used.add(row.id);
      for(const [key,f] of Object.entries(schema.fields)){
        if(legacy&&key==='member')continue;
        const value=row[key];
        if(key==='member')assert(typeof value==='string'&&(value===''||/^[A-Z][A-Z0-9_-]{0,15}$/.test(value)),'Use a model member ID or leave the link empty.');
        if(f.text){
          assert(typeof value==='string'&&value.length<=160&&(!f.options||value===''||f.options.includes(value)),f.label+' must be a supported label up to 160 characters.');
        }else assert(value===null||Number.isFinite(value)&&value>=f.lo&&value<=f.hi&&(key!=='count'||Number.isInteger(value)),f.label+' must be '+f.lo+' to '+f.hi+' '+f.unit+'.');
      }
    }
  }
  const ids=new Set(e.beams.map(b=>b.id));
  for(const b of e.beams){
    assert(!b.from||ids.has(b.from),'Unknown upstream beam for '+b.id);
    const visited=new Set();
    let current=b;
    while(current){
      assert(!visited.has(current.id),'A beam cannot transfer load to itself, including through another member.');
      visited.add(current.id);current=e.beams.find(v=>v.id===current.from);
    }
  }
  for(const b of e.beams)assert(e.beams.filter(v=>v.from===b.id).length<=2,'Only two end reactions exist for '+b.id);
  return e;
}
export function addEngineeringRow(e,k){
  validateEngineering(e);
  assert(Object.hasOwn(maxRows,k),'Invalid calculation type');
  const id=engineeringSchema[k].prefix+(1+Math.max(0,...e[k].map(r=>Number(r.id.slice(1)))));
  return validateEngineering({...e,[k]:[...e[k],blank(engineeringSchema[k],id)]});
}

const eps=1e-8;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const loop=poly=>poly.map((v,i)=>[v,poly[(i+1)%poly.length]]);
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const d2=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function pointDistance(p,a,b){
  const denom=(b[0]-a[0])**2+(b[1]-a[1])**2;
  if(!denom)return d2(p,a);
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/denom));
  return Math.hypot(p[0]-a[0]-(b[0]-a[0])*t,p[1]-a[1]-(b[1]-a[1])*t);
}
function separation([a,b],[c,d]){
  if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return 0;
  return Math.min(pointDistance(a,c,d),pointDistance(b,c,d),pointDistance(c,a,b),pointDistance(d,a,b));
}
function inside(poly,[x,y]){
  let incl=false;
  for(const [[ax,ay],[bx,by]] of loop(poly))if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)incl=!incl;
  return incl;
}
function simple(poly){
  if(poly.length<3||poly.length>500)return false;
  const edges=loop(poly);
  if(Math.abs(edges.reduce((s,[a,b])=>s+cross(poly[0],a,b),0))<eps)return false;
  for(let i=0;i<edges.length;i++){
    const [a,b]=edges[i],c=edges[(i+1)%edges.length][1];
    if(d2(a,b)<eps||pointDistance(c,a,b)<eps||pointDistance(a,b,c)<eps)return false;
    for(let j=i+2;j<edges.length;j++){
      if(i===0&&j===edges.length-1)continue;
      const [u,v]=edges[j];
      if(Math.max(a[0],b[0])+eps<Math.min(u[0],v[0])||Math.min(a[0],b[0])-eps>Math.max(u[0],v[0])||
         Math.max(a[1],b[1])+eps<Math.min(u[1],v[1])||Math.min(a[1],b[1])-eps>Math.max(u[1],v[1]))continue;
      if(separation(edges[i],edges[j])<eps)return false;
    }
  }
  return true;
}
function footprintPolys(p,rects){
  const parts=rects??[{x:0,y:0,w:p.width,d:p.depth},{x:(p.width-288)/2,y:p.depth,w:288,d:p.porch}];
  assert(Array.isArray(parts)&&parts.length<=500,'Invalid ground rectangle list');
  return parts.map(({x,y,w,d})=>{
    assert([x,y,w,d].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e7)&&w>0&&d>0,'Invalid ground rectangle');
    const a=p.x+x/12,b=p.y+y/12;
    return [[a,b],[a+w/12,b],[a+w/12,b+d/12],[a,b+d/12]];
  });
}
function survey(p,rects,ref){
  const poly=p.points?.length?p.points:[[0,0],[p.lotW,0],[p.lotW,p.lotD],[0,p.lotD]];
  const complete=ref.east!==null&&ref.north!==null&&ref.grid.trim()&&ref.datum.trim();
  const valid=simple(poly);
  const segments=loop(poly),walls=rects.flatMap(loop);
  let distance=Infinity,edge=null;
  if(valid)for(const [i,segment] of segments.entries()){
    for(const wall of walls){
      const dist=separation(segment,wall);
      if(dist<distance){distance=dist;edge=i+1}
    }
  }
  const fits=valid&&walls.length>0&&distance>eps&&rects.every(rect=>rect.every(pt=>inside(poly,pt)));
  const area=segments.reduce((s,[a,b])=>s+cross(poly[0],a,b),0)/2;
  return {poly,rects,valid,area:valid?Math.abs(area):null,distance:valid&&walls.length?distance:null,edge,fits,
    coordinates:complete&&valid?poly.map(([x,y])=>[ref.east+x,ref.north-y]):null};
}
function corridor(rects,row){
  const segment=[[row.ax,row.ay],[row.bx,row.by]];
  let dist=Infinity;
  for(const r of rects){
    if(segment.some(pt=>inside(r,pt)))return 0;
    for(const edge of loop(r))dist=Math.min(dist,separation(edge,segment));
  }
  return dist;
}
// Clip a linearly interpolated triangle at zero change to preserve mixed cut/fill.
function clip(poly,fn){
  const out=[];
  for(const [a,b] of loop(poly)){
    const v=fn(a),w=fn(b);
    if(v>=0)out.push(a);
    if((v<0)!==(w<0))out.push(mix(a,b,v/(v-w)));
  }
  return out;
}
function volume(poly){
  let v=0;
  for(let i=1;i<poly.length-1;i++){
    const a=poly[0],b=poly[i],c=poly[i+1];
    v+=Math.abs(cross(a,b,c))*(a[2]+b[2]+c[2])/6;
  }
  return Math.abs(v)/27;
}
function overlap(a,b){
  const dir=Math.sign(cross(...b));
  for(const [u,v] of loop(b))a=clip(a,p=>cross(u,v,p)*dir);
  return a.length>2&&Math.abs(loop(a).reduce((s,[x,y])=>s+cross(a[0],x,y),0))>eps;
}
function geotriangle(r){
  const t=['A','B','C'].map(k=>[r['x'+k],r['y'+k],r['f'+k]-r['z'+k]]);
  return {vertices:t,area:Math.abs(cross(...t))/2,cut:volume(clip(t,p=>-p[2])),fill:volume(clip(t,p=>p[2]))};
}
const fmt=v=>Number(v.toFixed(5)).toLocaleString('en-US',{maximumFractionDigits:5});
const ready=(r,...keys)=>keys.every(k=>Number.isFinite(r[k]));
const quality=(a,b)=>a<=b?'pass':'fail';
const gap=(d,limit,u)=>d<=eps||d+u<limit-eps?'fail':d-u<limit-eps?'review':'pass';
const severity={pass:0,review:1,unknown:2,fail:3};
function beam(r,upstream){
  const L=r.span*12;
  const I=r.b*r.h**3/12,S=r.b*r.h**2/6;
  function evaluate(w,P){
    return {line:w*12,point:P,reaction:(w*L+P)/2,moment:w*L*L/8+P*L/4,
      deflection:r.E==null?null:(5*w*L**4/384+P*L**3/48)/(r.E*I)};
  }
  const total=evaluate(((r.dead+r.variable)*r.trib+r.line)/12,r.point+r.livePoint+(upstream?.total.reaction??0));
  const variable=evaluate(r.variable*r.trib/12,r.livePoint+(upstream?.variable.reaction??0));
  const stress=total.moment/S,shear=1.5*total.reaction/(r.b*r.h);
  const bearing=r.seat==null?null:total.reaction/(r.b*r.seat);
  const pressure=ready(r,'baseArea','extra')?(total.reaction+r.extra)/r.baseArea:null;
  return {I,S,total,variable,stress,shear,bearing,pressure,span:L};
}
function heat(r){
  if(r.inside<=r.outside)return null;
  if((r.wall>0&&r.uw===0)||(r.glass>0&&r.ug===0)||(r.roof>0&&r.ur===0))return null;
  const UA=r.wall*r.uw+r.glass*r.ug+r.roof*r.ur;
  return {UA,btu:UA*(r.inside-r.outside)+r.other};
}
function electricity(r){
  const amps=r.va/r.volts,drop=amps*2*r.distance*r.resistance/1000;
  return {amps,drop,percent:100*drop/r.volts,loadVolts:r.volts-drop};
}
function plumbing(r){
  const area=Math.PI*(r.diameter/24)**2;
  return {residual:r.inlet-r.rise/2.31-r.loss,velocity:r.flow*(231/1728)/(60*area)};
}
function gravity(r){
  const run=Math.hypot(r.bx-r.ax,r.by-r.ay),crown=(r.wall+r.diameter)/12;
  return {run,fall:r.start-r.end,slope:run>eps?(r.start-r.end)*100/run:null,
    cover:Math.min(r.groundStart-r.start,r.groundEnd-r.end)-crown};
}
// Geometry checks are independent of the solution. Even a fully aligned
// section cannot establish support conditions, loads, material or capacity.
function coordinateMember(row,model,output,check){
  const id=row.member;
  if(!id){
    check('MEMBER','Framing link','review','Standalone case. Link an ID from Building → Framing to compare dimensions against the current model.');
    return;
  }
  if(!model){
    check('MEMBER','Framing link','unknown','No building supplied to compare '+id+'.');
    return;
  }
  const member=model.members.find(m=>m.id===id);
  if(!member){
    check('MEMBER','Framing link','fail',id+' is missing from the current framing schedule. Relink or clear this case.');
    return;
  }
  const {length,width,depth,type,level,count}=member;
  output.member={id,length,width,depth,type,level,count};
  const dims=[['width',row.b,width],['depth',row.h,depth]];
  const display=v=>Number.isFinite(v)?fmt(v)+' in':'unknown';
  const mismatch=dims.some(([,entered,modeled])=>Number.isFinite(entered)&&Number.isFinite(modeled)&&Math.abs(entered-modeled)>eps);
  const complete=ready(row,'b','h')&&ready(member,'width','depth');
  const detail=dims.map(([label,entered,modeled])=>label+' '+display(entered)+' vs '+display(modeled)).join(', ');
  check('SECTION','Section vs '+id,mismatch?'fail':complete?'pass':'unknown',
    'Worksheet vs model · '+detail+'. '+(complete?'Confirm a solid rectangular section.':'Enter both sizes in the worksheet and framing schedule.'));
  const known=ready(row,'span')&&ready(member,'length');
  const span=known?row.span*12:null;
  check('LENGTH','Span vs '+id,!known?'unknown':span>length+eps?'fail':'pass',
    'Support span '+display(span)+' vs modeled length '+display(length)+'. Verify actual bearing locations and clearances independently.');
  if(type==='Truss'||type==='Rafter')check('TYPE','Member basis','review',id+' is a '+type.toLowerCase()+'. The worksheet assumes a horizontal solid rectangle. Refer inclined or built-up framing to the designer.');
  if(count>1)check('GROUP','Repeated members','review',id+' represents '+count+' members. One load case does not verify the entire group.');
}
export function engineeringReport(e,p,footprint,model){
  validateEngineering(e);
  assert(p&&[p.x,p.y,p.width,p.depth,p.porch,p.lotW,p.lotD].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e7)&&
    (!p.points||Array.isArray(p.points)&&p.points.length<=500&&p.points.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e7))),'Invalid site projection');
  const checks=[],results={},summary={};
  const site=survey(p,footprintPolys(p,footprint),e.boundary);
  function record(key,row,suffix,title,state,detail){
    const id=row?.id||engineeringSchema[key].prefix;
    const alignment=key==='beams'&&['MEMBER','LENGTH','SECTION','GROUP','TYPE'].includes(suffix);
    const [ref,url]=alignment?['Building model · framing schedule in inches',null]:refs[key]||['Geometry and supplied criteria',null];
    if(state==='pass'&&row&&(!row.source.trim()||!row.name.trim())){
      state='review';detail+=' Identify the case and document its source.';
    }
    const c={id:'ENG-'+id+'-'+suffix,key,tab:engineeringSchema[key].tab,row:row?.id??null,title:(row?id+' · ':'')+title,state,detail,ref,url};
    checks.push(c);
    if(row&&results[row.id]){
      const r=results[row.id];
      if(severity[state]>severity[r.state])r.state=state;
    }
  }
  function init(key,row){
    const output={id:row.id,key,state:'pass',metrics:[]};
    results[row.id]=output;
    const inputs=engineeringSchema[key].fields;
    const metric=(label,value,unit)=>{if(Number.isFinite(value))output.metrics.push({label,value,unit})};
    function check(suffix,title,state,detail){record(key,row,suffix,title,state,detail)}
    function test(suffix,title,demand,limit,unit,min=false){
      const available=Number.isFinite(demand)&&Number.isFinite(limit);
      const state=available?(min?quality(limit,demand):quality(demand,limit)):'unknown';
      const detail=available?fmt(demand)+' '+unit+' vs '+(min?'minimum ':'maximum ')+fmt(limit)+' '+unit+'.':'Complete all inputs and the comparison criterion.';
      check(suffix,title,state,detail);
    }
    function requireFields(...keys){
      const missing=keys.filter(k=>row[k]==null||row[k]==='');
      if(missing.length)check('INPUT',engineeringSchema[key].name,'unknown','Enter '+missing.map(k=>inputs[k].label.toLowerCase()).join(', ')+'.');
      return !missing.length;
    }
    return {output,metric,check,test,requireFields};
  }
  for(const [k,s] of entries){
    if(k!=='boundary'&&!e[k].length)record(k,null,'PENDING',s.name,'unknown','No records. Establish scope and inputs or document why this study is inapplicable.');
  }
  const beamMemo=new Map();
  function evaluateBeam(r){
    if(beamMemo.has(r.id))return beamMemo.get(r.id);
    const upstream=r.from?evaluateBeam(e.beams.find(v=>v.id===r.from)):null;
    const {output,metric,check,test,requireFields}=init('beams',r);
    coordinateMember(r,model,output,check);
    beamMemo.set(r.id,null);
    if(!requireFields('span','trib','b','h','dead','variable','line','point','livePoint'))return null;
    if(r.from&&!upstream){check('TRANSFER','Transferred reaction','unknown','Finish the upstream case '+r.from+'.');return null}
    if(upstream)metric('From '+r.from,upstream.total.reaction,'lb');
    const m=beam(r,upstream);
    if(m.total.reaction<=0){check('LOAD','No imposed load','unknown','The applied load is zero. Confirm dead load, self-weight and service case.');return null}
    output.calculation=m;beamMemo.set(r.id,m);
    metric('Uniform',m.total.line,'lb/ft');metric('Midspan',m.total.point,'lb');
    metric('Each end',m.total.reaction,'lb');metric('Max moment',m.total.moment/12,'lb·ft');
    metric('Section modulus',m.S,'in³');metric('Inertia',m.I,'in⁴');
    metric('Total deflection',m.total.deflection,'in');metric('Variable deflection',m.variable.deflection,'in');
    metric('Gross soil stress',m.pressure,'psf');
    test('BEND','Bending stress',m.stress,r.Fb,'psi');
    test('SHEAR','Shear stress',m.shear,r.Fv,'psi');
    test('BEARING','Bearing at both ends',m.bearing,r.Fc,'psi');
    test('TOTAL','Total deflection',m.total.deflection,r.totalRatio==null?null:m.span/r.totalRatio,'in');
    test('VARIABLE','Variable deflection',m.variable.deflection,r.variableRatio==null?null:m.span/r.variableRatio,'in');
    test('POST','Vertical support reaction',m.total.reaction,r.post,'lb');
    test('SOIL','Individual concentric footing',m.pressure,r.soil,'psf');
    if(r.seat!=null&&r.seat>=m.span)check('GEOMETRY','Bearing geometry','fail','The bearing length must be shorter than the support span for this model.');
    return m;
  }
  for(const r of e.beams)evaluateBeam(r);
  for(const r of e.thermal){
    const {output,metric,check,test,requireFields}=init('thermal',r);
    if(!requireFields('wall','uw','glass','ug','roof','ur','inside','outside','other'))continue;
    const m=heat(r);
    if(!m||m.btu<=0){check('BASIS','Heating basis','unknown','Use a positive temperature difference, nonzero heat loss and positive U values for exposed assemblies.');continue}
    output.calculation=m;
    metric('Envelope UA',m.UA,'Btu/h·°F');metric('Heat loss',m.btu,'Btu/h');
    test('HEAT','Zone heating load',m.btu,r.capacity,'Btu/h');
  }
  for(const r of e.power){
    const {output,metric,test,requireFields}=init('power',r);
    if(!requireFields('va','volts','distance','resistance'))continue;
    const m=electricity(r);output.calculation=m;
    metric('Design current',m.amps,'A');metric('Drop',m.drop,'V');metric('Load voltage',m.loadVolts,'V');
    test('CURRENT','Circuit demand',m.amps,r.amps,'A');test('DROP','Resistive drop',m.percent,r.drop,'%');
  }
  for(const r of e.water){
    const {output,metric,test,requireFields}=init('water',r);
    if(!requireFields('inlet','rise','loss','flow','diameter'))continue;
    const m=plumbing(r);output.calculation=m;
    metric('Residual',m.residual,'psi');metric('Water speed',m.velocity,'ft/s');
    test('HEAD','Flowing fixture pressure',m.residual,r.required,'psi',true);test('SPEED','Water speed',m.velocity,r.velocity,'ft/s');
  }
  {
    const r=e.boundary,{metric,check}=init('boundary',r);
    metric('Parcel',site.area==null?null:site.area/43560,'ac');
    metric('Closest edge '+(site.edge||''),site.distance,'ft');
    if(!site.valid)check('LOT','Boundary topology','fail','Use one simple survey ring. Check repeated points, overlapping or intersecting segments and area.');
    else if(!site.rects.length)check('FOOTPRINT','Footprint','unknown','Enter at least one valid ground rectangle.');
    else if(!site.fits)check('FOOTPRINT','Parcel intrusion','fail','Footprint reaches or crosses the lot boundary or lies outside it.');
    else if(!ready(r,'limit','margin'))check('OFFSET','Uniform setback study','unknown','Enter a uniform buffer and survey uncertainty.');
    else check('OFFSET','Uniform setback study',gap(site.distance,r.limit,r.margin),'Edge '+site.edge+' · nominal '+fmt(site.distance)+' ft ± '+fmt(r.margin)+' ft vs '+fmt(r.limit)+' ft. All edges use this project criterion.');
    check('GRID','Survey reference',site.coordinates?'review':'unknown',site.coordinates?'Confirm that the aligned local frame, scale, source coordinates and benchmark match the controlling survey.':'Enter the local grid, vertical reference, easting and northing from the survey. The drawing origin is the northwest bounding corner.');
  }
  for(const r of e.easements){
    const {output,metric,check,requireFields}=init('easements',r);
    if(!requireFields('ax','ay','bx','by','radius','margin'))continue;
    if(!site.rects.length){check('SHAPE','Missing footprint','unknown','Supply the building footprint.');continue}
    const d=corridor(site.rects,r);output.calculation={distance:d,clearance:d-r.radius};
    metric('Centerline distance',d,'ft');metric('Net clearance',d-r.radius,'ft');
    check('EXCLUSION','Corridor buffer',gap(d,r.radius,r.margin),fmt(d)+' ft to the nearest modeled wall or porch vs '+fmt(r.radius)+' ft radius, uncertainty ±'+fmt(r.margin)+' ft. Boundary contact with the centerline is a conflict.');
  }
  const triangles=[];
  for(const r of e.grades){
    const {output,metric,check,requireFields}=init('grades',r);
    if(!requireFields(...Object.keys(triangle)))continue;
    const m=geotriangle(r);output.calculation=m;
    if(m.area<eps){check('SIZE','Degenerate triangle','fail','Survey points must enclose a finite area.');continue}
    metric('Area',m.area,'ft²');metric('Cut',m.cut,'yd³');metric('Fill',m.fill,'yd³');
    const clash=triangles.find(v=>overlap(v.vertices,m.vertices));
    check('MESH','Earthwork coverage',clash?'fail':'review',clash?'Interior overlaps '+clash.id+'. Remove duplicate coverage.':'Verify supplied surface triangles, survey datum, shared vertices and coverage independently.');
    triangles.push({...m,id:r.id});
  }
  const sum=(a,k)=>a.reduce((v,m)=>v+m[k],0);
  if(triangles.length&&triangles.length===e.grades.length&&triangles.every(t=>results[t.id].state!=='fail')){
    summary.earthwork={cut:sum(triangles,'cut'),fill:sum(triangles,'fill'),area:sum(triangles,'area')};
  }
  for(const r of e.utilities){
    const {output,metric,check,test,requireFields}=init('utilities',r);
    if(!requireFields('ax','ay','bx','by','start','end','groundStart','groundEnd','diameter','wall'))continue;
    const m=gravity(r);output.calculation=m;
    if(m.slope==null){check('RUN','Run length','fail','Endpoints coincide.');continue}
    metric('Run',m.run,'ft');metric('Fall',m.fall,'ft');metric('Grade',m.slope,'%');metric('Least cover',m.cover,'ft');
    test('SLOPE','Downstream grade',m.slope,r.slope,'%',true);test('COVER','Crown cover',m.cover,r.cover,'ft',true);
    if(m.slope<=0)check('FALL','No gravity fall','fail','This run is flat or slopes upstream.');
  }
  for(const r of e.drainage){
    const {output,metric,check,test,requireFields}=init('drainage',r);
    if(!requireFields('acres','intensity','duration','tc','before','after'))continue;
    if(r.duration<r.tc){check('STORM','Storm duration','unknown','The selected storm is shorter than the concentration time. Revisit storm definition.');continue}
    const existing=r.acres*r.intensity*r.before,proposed=r.acres*r.intensity*r.after;
    output.calculation={existing,proposed,change:proposed-existing};
    metric('Existing peak',existing,'ft³/s');metric('New peak',proposed,'ft³/s');metric('Change',proposed-existing,'ft³/s');
    test('PEAK','Unrouted peak',proposed,r.capacity,'ft³/s');
  }
  let total=0,complete=true;
  for(const r of e.disturbance){
    const {output,metric,check,requireFields}=init('disturbance',r);
    if(!requireFields('kind','count','area')){complete=false;continue}
    const residential=r.kind===engineeringSchema.disturbance.fields.kind.options[0];
    const acres=r.count*(residential?Math.min(.5,r.area):r.area);
    total+=acres;output.calculation={acres};
    metric('Disturbance',acres,'ac');
    check('AREA','CSGP contribution','review',fmt(acres)+' ac from '+r.count+(residential?' single-family lots.':' separate areas.')+' Confirm the common plan and avoid duplicate coverage.');
  }
  if(e.disturbance.length){
    const reached=total>=1-eps;
    summary.disturbance={acres:total,complete,threshold:reached?'reached':complete?'below-entered':'incomplete'};
    record('disturbance',null,'CSGP','Common plan · Indiana',reached||complete?'review':'unknown',
      (complete?'Entered total ':'Known subtotal ')+fmt(total)+' ac. '+(reached?'One-acre trigger reached. Verify required coverage with IDEM and the local authority before disturbance.':'Check the full common plan and local rules. A subtotal below one acre does not establish an exemption.'));
  }
  record('beams',null,'REVIEW','Structural review','review','Confirm load cases, wind, snow, lateral resistance, uplift, bracing, connections, eccentricity, soil, settlement, footing design and transfer geometry. Service comparisons omit creep, shear deformation and combinations not supplied.');
  record('thermal',null,'REVIEW','Systems coordination','review','Coordinate complete heating and cooling calculations, equipment, ducts, electrical service, protection, distribution and drainage with the responsible trades.');
  record('boundary',null,'REVIEW','Civil and survey review','review','Obtain signed survey and civil plans. Verify legal control, easements, grade, runoff routing, infrastructure capacities and stormwater approvals.');
  return {version,approval:false,checks,results,summary,site};
}
