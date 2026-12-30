import labels from './engineering.json' with {type:'json'};
import {blood,vector,outVector} from './blood.js';
// Owner-supplied, US customary engineering worksheets. No default design values.
// Numerical comparisons are local to one scenario and never release a project.
const version='fieldwork-engineering/1';
const {refs,comparisons,reviews}=labels;
export const engineeringSchema=structuredClone(labels.schema);
const entries=Object.entries(engineeringSchema);
// The order and subset of numeric cells are part of the eng_batch ABI.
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
const groups=Object.keys(layouts);
const names=[...groups,'boundary'];
for(const [kind,key] of names.entries()){
  const layout=(layouts[key]??'east north limit margin').split(' ');
  for(const [column,name] of layout.entries()){
    const field=engineeringSchema[key].fields[name];
    if(!field.text)Object.defineProperties(field,{
      accepts:{value:v=>blood().eng_accept(kind,column,v)},
      lo:{enumerable:true,get:()=>blood().eng_limit(kind,column,false)},
      hi:{enumerable:true,get:()=>blood().eng_limit(kind,column,true)}
    });
  }
}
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
    assert(Array.isArray(rows)&&rows.length<=blood().eng_count_limit(names.indexOf(k)),'Too many rows or invalid collection for '+schema.name);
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
        }else assert(value===null||typeof value==='number'&&f.accepts(value),f.label+' must be '+f.lo+' to '+f.hi+' '+f.unit+'.');
      }
    }
  }
  const indices=new Map(e.beams.map((b,i)=>[b.id,i]));
  return e.beams.map(b=>b.from?indices.get(b.from)??-2:-1);
}
function assertOrder(code,e){
  if(code>0)throw Error('Unknown upstream beam for '+e.beams[code-1].id);
  assert(code!==-1,'A beam cannot transfer load to itself, including through another member.');
  if(code<0)throw Error('Only two end reactions exist for '+e.beams[-code-2].id);
}
export function validateEngineering(e){
  vector(validateRows(e),(p,n)=>outVector(n,(q,m)=>assertOrder(blood().eng_order(p,n,q,m),e)));
  return e;
}
export function addEngineeringRow(e,k){
  validateEngineering(e);
  assert(groups.includes(k),'Invalid calculation type');
  const id=engineeringSchema[k].prefix+(1+Math.max(0,...e[k].map(r=>Number(r.id.slice(1)))));
  return validateEngineering({...e,[k]:[...e[k],blank(engineeringSchema[k],id)]});
}

// BF-ENGINE. The v1 interchange retains readable property names. The FFI
// transports raw binary64 cells and ASCII check IDs. Blood returns all
// calculations, states, comparison quantities and summary eligibility.
const states=['pass','review','unknown','fail','review'];
const number=v=>typeof v==='number'?v:NaN;
const optional=v=>Number.isFinite(v)?v:null;
const fmt=v=>Number(v.toFixed(5)).toLocaleString('en-US',{maximumFractionDigits:5});
export {fmt as formatEngineeringValue};
const display=v=>Number.isFinite(v)?fmt(v)+' in':'unknown';
const pairs=a=>Array.from({length:a.length/2},(_,i)=>[a[i*2],a[i*2+1]]);
const presence=r=>[+!!r.name.trim(),+!!r.source.trim()];

function batch(e,p,footprint,model){
  const links=validateRows(e);
  const members=e.beams.map(r=>model?.members.find(m=>m.id===r.member));
  const cells=groups.map(k=>e[k].length);
  for(const key of groups){
    const columns=layouts[key].split(' ');
    for(const [i,row] of e[key].entries()){
      cells.push(...presence(row),...columns.map(k=>k==='kind'&&row.kind?+(row.kind===engineeringSchema.disturbance.fields.kind.options[0]):number(row[k])));
      if(key==='beams'){
        const member=members[i];
        cells.push(+!!row.member,+!!model,+!!member,number(member?.width),number(member?.depth),number(member?.length),
          ['','Truss','Rafter'].indexOf(member?.type),number(member?.count));
      }
    }
  }
  const r=e.boundary;
  assert(p&&(!p.points||Array.isArray(p.points)&&p.points.length<=500&&p.points.every(pt=>Array.isArray(pt)&&pt.length===2)),'Invalid site projection');
  const parts=footprint??[];
  assert(Array.isArray(parts)&&parts.length<=500,'Invalid ground rectangle list');
  const input=[p.x,p.y,p.width,p.depth,p.porch,p.lotW,p.lotD].map(number);
  input.push(+(footprint==null),number(r.east),number(r.north),+!!r.grid.trim(),+!!r.datum.trim(),number(r.limit),number(r.margin));
  input.push(...presence(r));
  const points=(p.points||[]).flatMap(pt=>[number(pt[0]),number(pt[1])]);
  const rects=parts.flatMap(({x,y,w,d})=>[x,y,w,d].map(number));
  const solver=blood();
  const rows=vector(cells,(a,b)=>vector(links,(c,d)=>vector(input,(f,g)=>vector(points,(h,i)=>vector(rects,(j,k)=>{
    const size=solver.eng_capacity(a,b,f,g,h,i,j,k);
    assert(size>0,'Invalid site projection');
    return outVector(size,(out,n)=>{
      const code=solver.eng_batch(a,b,c,d,f,g,h,i,j,k,out,n);
      assert(code!==-100,'Invalid site projection');
      assert(code!==-101,'Invalid ground rectangle');
      assert(code!==-102,'Invalid worksheet value');
      assertOrder(code,e);
    });
  })))));
  return {rows,members};
}

function decodeSite(data){
  const flat=data.slice(data[27],data[28]);
  return {poly:pairs(data.slice(256,data[27])),rects:Array.from({length:flat.length/8},(_,i)=>pairs(flat.slice(i*8,i*8+8))),
    valid:!!data[25],area:optional(data[4]),distance:optional(data[6]),edge:optional(data[7]),fits:!!data[26],
    coordinates:data[29]?pairs(data.slice(data[28])):null};
}

// Display strings only. The engine issues the finding and its state.
function explain(suffix,state,demand,limit,key,r,a,site,member,triangles){
  if(comparisons[suffix]){
    const [label,unit,min]=comparisons[suffix];
    return [label,state==='unknown'?'Complete all inputs and the comparison criterion.':
      fmt(demand)+' '+unit+' vs '+(min?'minimum ':'maximum ')+fmt(limit)+' '+unit+'.'];
  }
  const schema=engineeringSchema[key];
  switch(suffix){
    case 'INPUT':return [schema.name,'Enter '+layouts[key].split(' ').slice(0,a[30]).filter((_,i)=>a[37]&(1<<i)).map(k=>schema.fields[k].label.toLowerCase()).join(', ')+'.'];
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
    case 'MESH':return ['Earthwork coverage',state==='fail'?'Interior overlaps '+triangles[a[32]].id+'. Remove duplicate coverage.':'Verify supplied surface triangles, survey datum, shared vertices and coverage independently.'];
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
    if(a[31]){metric('Run',a[4],'ft');metric('Fall',a[5],'ft');metric('Grade',slope,'%');metric('Least cover',a[7],'ft')}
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
  const {rows,members}=batch(e,p,footprint,model);
  const checks=[],results={},summary={};
  let site;
  for(let pos=0;pos<rows.length;){
    const key=names[rows[pos+34]],idx=rows[pos+35],calc=rows[pos+36];
    const end=pos+rows[pos+38];
    assert(Number.isInteger(end)&&end>=pos+256&&end<=rows.length,'Invalid worksheet result');
    const a=rows.slice(pos,end);
    pos=end;
    if(calc===13)site=decodeSite(a);
    if(calc===9&&a[3])summary.earthwork={cut:a[4],fill:a[5],area:a[6]};
    if(calc===10&&a[3])summary.disturbance={acres:a[4],complete:!!a[5],threshold:['reached','below-entered','incomplete'][a[6]]};
    const r=idx<0?null:calc===13?e.boundary:e[key][idx],member=members[idx];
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
      const [label,message]=explain(suffix,state,demand,limit,key,r,a,site,member,e.grades);
      const alignment=key==='beams'&&['MEMBER','LENGTH','SECTION','GROUP','TYPE'].includes(suffix);
      const [ref,url]=alignment?['Building model · framing schedule in inches',null]:refs[key]||['Geometry and supplied criteria',null];
      const detail=message+(code===4?' Identify the case and document its source.':'');
      checks.push({id:'ENG-'+id+'-'+suffix,key,tab,row:r?.id??null,title:(r?id+' · ':'')+label,state,detail,ref,url});
    }
  }

  return {version,approval:false,checks,results,summary,site};
}
