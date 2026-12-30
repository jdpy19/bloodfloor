import {blood,vector,outVector} from './blood.js';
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
function validateRows(e){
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
        }else assert(value===null||typeof value==='number'&&blood().eng_number(value,f.lo,f.hi,key==='count'),f.label+' must be '+f.lo+' to '+f.hi+' '+f.unit+'.');
      }
    }
  }
  const indices=new Map(e.beams.map((b,i)=>[b.id,i]));
  const links=e.beams.map(b=>b.from?indices.get(b.from)??-2:-1);
  return vector(links,(p,n)=>outVector(n,(q,m)=>{
    const code=blood().eng_order(p,n,q,m);
    if(code>0)throw Error('Unknown upstream beam for '+e.beams[code-1].id);
    assert(code!==-1,'A beam cannot transfer load to itself, including through another member.');
    if(code<0)throw Error('Only two end reactions exist for '+e.beams[-code-2].id);
  })).map(i=>e.beams[i]);
}
export function validateEngineering(e){
  validateRows(e);
  return e;
}
export function addEngineeringRow(e,k){
  validateEngineering(e);
  assert(Object.hasOwn(maxRows,k),'Invalid calculation type');
  const id=engineeringSchema[k].prefix+(1+Math.max(0,...e[k].map(r=>Number(r.id.slice(1)))));
  return validateEngineering({...e,[k]:[...e[k],blank(engineeringSchema[k],id)]});
}

// BF-ENGINE. The v1 interchange retains readable property names. The FFI
// transports raw binary64 cells and ASCII check IDs. Blood returns all
// calculations, states, comparison quantities and summary eligibility.
const layouts={
  beams:'span trib b h dead variable line point livePoint E Fb Fv Fc seat totalRatio variableRatio post extra baseArea soil',
  thermal:'wall uw glass ug roof ur inside outside other capacity',
  power:'va volts distance resistance amps drop',
  water:'inlet rise loss flow diameter required velocity',
  easements:'ax ay bx by radius margin',
  grades:'xA yA zA fA xB yB zB fB xC yC zC fC',
  utilities:'ax ay bx by start end groundStart groundEnd diameter wall slope cover',
  drainage:'acres intensity duration tc before after capacity',
  disturbance:'kind count area'
};
const states=['pass','review','unknown','fail','review'];
const number=v=>typeof v==='number'?v:NaN;
const optional=v=>Number.isFinite(v)?v:null;
const fmt=v=>Number(v.toFixed(5)).toLocaleString('en-US',{maximumFractionDigits:5});
export {fmt as formatEngineeringValue};
const display=v=>Number.isFinite(v)?fmt(v)+' in':'unknown';
const pairs=a=>Array.from({length:a.length/2},(_,i)=>[a[i*2],a[i*2+1]]);
const documented=r=>!!(r.name.trim()&&r.source.trim());

function solve(kind,input=[],context=[],source=true,parts=null){
  const e=blood();
  const n=parts?256+2*(context.length||8)+(input[7]?16:parts.length*2):256;
  return vector(input,(p,a)=>vector(context,(q,b)=>outVector(n,(out,c)=>{
    const code=parts?vector(parts,(t,k)=>e.eng_survey(p,a,q,b,t,k,source,out,c)):e.eng_worksheet(kind,p,a,q,b,source,out,c);
    assert(code===0,code===-1?'Invalid site projection':'Invalid ground rectangle');
  })));
}

function project(p,footprint,r){
  assert(p&&(!p.points||Array.isArray(p.points)&&p.points.length<=500&&p.points.every(pt=>Array.isArray(pt)&&pt.length===2)),'Invalid site projection');
  const parts=footprint??[];
  assert(Array.isArray(parts)&&parts.length<=500,'Invalid ground rectangle list');
  const input=[p.x,p.y,p.width,p.depth,p.porch,p.lotW,p.lotD].map(number);
  input.push(+(footprint==null),number(r.east),number(r.north),+!!r.grid.trim(),+!!r.datum.trim(),number(r.limit),number(r.margin));
  const data=solve(null,input,(p.points||[]).flatMap(pt=>[number(pt[0]),number(pt[1])]),documented(r),parts.flatMap(({x,y,w,d})=>[x,y,w,d].map(number)));
  const flat=data.slice(data[27],data[28]);
  const site={poly:pairs(data.slice(256,data[27])),rects:Array.from({length:flat.length/8},(_,i)=>pairs(flat.slice(i*8,i*8+8))),
    valid:!!data[25],area:optional(data[4]),distance:optional(data[6]),edge:optional(data[7]),fits:!!data[26],
    coordinates:data[29]?pairs(data.slice(data[28])):null};
  return {site,data,flat};
}

const comparisons={
  BEND:['Bending stress','psi'],SHEAR:['Shear stress','psi'],BEARING:['Bearing at both ends','psi'],
  TOTAL:['Total deflection','in'],VARIABLE:['Variable deflection','in'],POST:['Vertical support reaction','lb'],
  SOIL:['Individual concentric footing','psf'],HEAT:['Zone heating load','Btu/h'],CURRENT:['Circuit demand','A'],
  DROP:['Resistive drop','%'],HEAD:['Flowing fixture pressure','psi',true],SPEED:['Water speed','ft/s'],
  SLOPE:['Downstream grade','%',true],COVER:['Crown cover','ft',true],PEAK:['Unrouted peak','ft³/s']
};
const reviews={
  beams:['Structural review','Confirm load cases, wind, snow, lateral resistance, uplift, bracing, connections, eccentricity, soil, settlement, footing design and transfer geometry. Service comparisons omit creep, shear deformation and combinations not supplied.'],
  thermal:['Systems coordination','Coordinate complete heating and cooling calculations, equipment, ducts, electrical service, protection, distribution and drainage with the responsible trades.'],
  boundary:['Civil and survey review','Obtain signed survey and civil plans. Verify legal control, easements, grade, runoff routing, infrastructure capacities and stormwater approvals.']
};

// Display strings only. The engine issues the finding and its state.
function explain(suffix,state,demand,limit,key,r,a,site,member,triangles){
  if(comparisons[suffix]){
    const [label,unit,min]=comparisons[suffix];
    return [label,state==='unknown'?'Complete all inputs and the comparison criterion.':
      fmt(demand)+' '+unit+' vs '+(min?'minimum ':'maximum ')+fmt(limit)+' '+unit+'.'];
  }
  const schema=engineeringSchema[key];
  switch(suffix){
    case 'INPUT':return [schema.name,'Enter '+layouts[key].split(' ').slice(0,a[30]).filter(k=>r[k]==null||r[k]==='').map(k=>schema.fields[k].label.toLowerCase()).join(', ')+'.'];
    case 'PENDING':return [schema.name,'No records. Establish scope and inputs or document why this study is inapplicable.'];
    case 'REVIEW':return reviews[key];
    case 'MEMBER':return ['Framing link',{
      review:'Standalone case. Link an ID from Building → Framing to compare dimensions against the current model.',
      unknown:'No building supplied to compare '+r.member+'.',
      fail:r.member+' is missing from the current framing schedule. Relink or clear this case.'
    }[state]];
    case 'SECTION':return ['Section vs '+r.member,
      'Worksheet vs model · width '+display(r.b)+' vs '+display(member.width)+', depth '+display(r.h)+' vs '+display(member.depth)+'. '+
      (a[26]?'Confirm a solid rectangular section.':'Enter both sizes in the worksheet and framing schedule.')];
    case 'LENGTH':return ['Span vs '+r.member,'Support span '+display(a[25])+' vs modeled length '+display(member.length)+'. Verify actual bearing locations and clearances independently.'];
    case 'TYPE':return ['Member basis',r.member+' is a '+member.type.toLowerCase()+'. The worksheet assumes a horizontal solid rectangle. Refer inclined or built-up framing to the designer.'];
    case 'GROUP':return ['Repeated members',r.member+' represents '+member.count+' members. One load case does not verify the entire group.'];
    case 'TRANSFER':return ['Transferred reaction','Finish the upstream case '+r.from+'.'];
    case 'LOAD':return ['No imposed load','The applied load is zero. Confirm dead load, self-weight and service case.'];
    case 'GEOMETRY':return ['Bearing geometry','The bearing length must be shorter than the support span for this model.'];
    case 'BASIS':return ['Heating basis','Use a positive temperature difference, nonzero heat loss and positive U values for exposed assemblies.'];
    case 'LOT':return ['Boundary topology','Use one simple survey ring. Check repeated points, overlapping or intersecting segments and area.'];
    case 'FOOTPRINT':return state==='unknown'?['Footprint','Enter at least one valid ground rectangle.']:['Parcel intrusion','Footprint reaches or crosses the lot boundary or lies outside it.'];
    case 'OFFSET':return ['Uniform setback study',state==='unknown'?'Enter a uniform buffer and survey uncertainty.':
      'Edge '+site.edge+' · nominal '+fmt(site.distance)+' ft ± '+fmt(r.margin)+' ft vs '+fmt(r.limit)+' ft. All edges use this project criterion.'];
    case 'GRID':return ['Survey reference',state==='review'?'Confirm that the aligned local frame, scale, source coordinates and benchmark match the controlling survey.':
      'Enter the local grid, vertical reference, easting and northing from the survey. The drawing origin is the northwest bounding corner.'];
    case 'SHAPE':return ['Missing footprint','Supply the building footprint.'];
    case 'EXCLUSION':return ['Corridor buffer',fmt(a[4])+' ft to the nearest modeled wall or porch vs '+fmt(r.radius)+' ft radius, uncertainty ±'+fmt(r.margin)+' ft. Boundary contact with the centerline is a conflict.'];
    case 'SIZE':return ['Degenerate triangle','Survey points must enclose a finite area.'];
    case 'MESH':return ['Earthwork coverage',state==='fail'?'Interior overlaps '+triangles[a[32]]+'. Remove duplicate coverage.':'Verify supplied surface triangles, survey datum, shared vertices and coverage independently.'];
    case 'RUN':return ['Run length','Endpoints coincide.'];
    case 'FALL':return ['No gravity fall','This run is flat or slopes upstream.'];
    case 'STORM':return ['Storm duration','The selected storm is shorter than the concentration time. Revisit storm definition.'];
    case 'AREA':return ['CSGP contribution',fmt(a[4])+' ac from '+r.count+(a[33]?' single-family lots.':' separate areas.')+' Confirm the common plan and avoid duplicate coverage.'];
    case 'CSGP':return ['Common plan · Indiana',(a[5]?'Entered total ':'Known subtotal ')+fmt(a[4])+' ac. '+(a[6]===0?'One-acre trigger reached. Verify required coverage with IDEM and the local authority before disturbance.':'Check the full common plan and local rules. A subtotal below one acre does not establish an exemption.')];
  }
}

function loadBlock(a,i){
  const [line,point,reaction,moment,deflection]=a.slice(i,i+5);
  return {line,point,reaction,moment,deflection:optional(deflection)};
}
const decoders={
  beams:(a,metric,r)=>{
    const total=loadBlock(a,6),variable=loadBlock(a,11);
    metric('From '+r.from,a[28],'lb');
    metric('Uniform',total.line,'lb/ft');metric('Midspan',total.point,'lb');
    metric('Each end',total.reaction,'lb');metric('Max moment',a[29],'lb·ft');
    metric('Section modulus',a[5],'in³');metric('Inertia',a[4],'in⁴');
    metric('Total deflection',total.deflection,'in');metric('Variable deflection',variable.deflection,'in');
    metric('Gross soil stress',a[19],'psf');
    return {I:a[4],S:a[5],total,variable,stress:a[16],shear:a[17],bearing:optional(a[18]),pressure:optional(a[19]),span:a[20]};
  },
  thermal:(a,metric)=>{
    metric('Envelope UA',a[4],'Btu/h·°F');metric('Heat loss',a[5],'Btu/h');
    return {UA:a[4],btu:a[5]};
  },
  power:(a,metric)=>{
    metric('Design current',a[4],'A');metric('Drop',a[5],'V');metric('Load voltage',a[7],'V');
    return {amps:a[4],drop:a[5],percent:a[6],loadVolts:a[7]};
  },
  water:(a,metric)=>{
    metric('Residual',a[4],'psi');metric('Water speed',a[5],'ft/s');
    return {residual:a[4],velocity:a[5]};
  },
  easements:(a,metric)=>{
    metric('Centerline distance',a[4],'ft');metric('Net clearance',a[5],'ft');
    return {distance:a[4],clearance:a[5]};
  },
  grades:(a,metric)=>{
    if(a[31]){metric('Area',a[13],'ft²');metric('Cut',a[14],'yd³');metric('Fill',a[15],'yd³')}
    return {vertices:[a.slice(4,7),a.slice(7,10),a.slice(10,13)],area:a[13],cut:a[14],fill:a[15]};
  },
  utilities:(a,metric)=>{
    const slope=optional(a[6]);
    if(slope!=null){metric('Run',a[4],'ft');metric('Fall',a[5],'ft');metric('Grade',slope,'%');metric('Least cover',a[7],'ft')}
    return {run:a[4],fall:a[5],slope,cover:a[7]};
  },
  drainage:(a,metric)=>{
    metric('Existing peak',a[4],'ft³/s');metric('New peak',a[5],'ft³/s');metric('Change',a[6],'ft³/s');
    return {existing:a[4],proposed:a[5],change:a[6]};
  },
  disturbance:(a,metric)=>{
    metric('Disturbance',a[4],'ac');
    return {acres:a[4]};
  }
};

export function engineeringReport(e,p,footprint,model){
  const beams=validateRows(e);
  const {site,data,flat}=project(p,footprint,e.boundary);
  const checks=[],results={},summary={},triangles=[],vertices=[],volumes=[],contributions=[];

  function record(key,r,a,member){
    const {prefix,tab}=engineeringSchema[key];
    const id=r?.id??prefix;
    if(r){
      const output={id,key,state:states[a[1]],metrics:[]};
      results[id]=output;
      const metric=(label,value,unit)=>{if(Number.isFinite(value))output.metrics.push({label,value,unit})};
      if(key==='boundary'){
        metric('Parcel',a[5],'ac');
        metric('Closest edge '+(site.edge||''),site.distance,'ft');
      }else{
        if(a[27]){
          const {id,length,width,depth,type,level,count}=member;
          output.member={id,length,width,depth,type,level,count};
        }
        if(a[3])output.calculation=decoders[key](a,metric,r);
      }
    }
    for(let i=40;i<a[0];){
      const length=a[i++];
      const suffix=String.fromCharCode(...a.slice(i,i+length));i+=length;
      const code=a[i++],state=states[code],demand=a[i++],limit=a[i++];
      const [label,message]=explain(suffix,state,demand,limit,key,r,a,site,member,triangles);
      const alignment=key==='beams'&&['MEMBER','LENGTH','SECTION','GROUP','TYPE'].includes(suffix);
      const [ref,url]=alignment?['Building model · framing schedule in inches',null]:refs[key]||['Geometry and supplied criteria',null];
      const detail=message+(code===4?' Identify the case and document its source.':'');
      checks.push({id:'ENG-'+id+'-'+suffix,key,tab,row:r?.id??null,title:(r?id+' · ':'')+label,state,detail,ref,url});
    }
  }

  for(const [key] of entries)if(key!=='boundary')record(key,null,solve(11,[e[key].length]));
  for(const [key] of entries){
    if(key==='boundary'){record(key,e.boundary,data);continue}
    for(const r of key==='beams'?beams:e[key]){
      const cells=layouts[key].split(' ').map(k=>k==='kind'&&r.kind?+(r.kind===engineeringSchema.disturbance.fields.kind.options[0]):number(r[k]));
      let member;
      if(key==='beams'){
        const upstream=results[r.from]?.calculation;
        member=model?.members.find(m=>m.id===r.member);
        cells.push(+!!r.from,r.from?number(upstream?.total.reaction):0,r.from?number(upstream?.variable.reaction):0,
          !r.member?0:!model?1:!member?2:3,number(member?.width),number(member?.depth),number(member?.length),
          ['','Truss','Rafter'].indexOf(member?.type),number(member?.count));
      }
      const context=key==='grades'?vertices:key==='easements'?flat:[];
      const a=solve(Object.keys(layouts).indexOf(key),cells,context,documented(r));
      record(key,r,a,member);
      if(key==='grades'){
        volumes.push(a[1],a[14],a[15],a[13]);
        if(a[31]){triangles.push(r.id);vertices.push(a[4],a[5],a[7],a[8],a[10],a[11])}
      }
      if(key==='disturbance')contributions.push(a[4]);
    }
  }
  const earth=solve(9,volumes),plan=solve(10,contributions);
  if(earth[3])summary.earthwork={cut:earth[4],fill:earth[5],area:earth[6]};
  if(plan[3])summary.disturbance={acres:plan[4],complete:!!plan[5],threshold:['reached','below-entered','incomplete'][plan[6]]};
  record('disturbance',null,plan);
  for(const key in reviews)record(key,null,solve(12));
  return {version,approval:false,checks,results,summary,site};
}
