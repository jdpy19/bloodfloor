// BF-ENGINE. The source uses projected easting and northing in international
// feet. The local plan uses east and south. Do not infer a datum, scale,
// rotation or translation from an illustration, address or elevation.
import {blood} from './blood.js';
import {coord,withCoord} from './contract.js';
import {validateDevelopment,developmentLimits} from './development.js';
import {addEngineeringRow,engineeringReport,engineeringSchema} from './engineering.js';
import {modelReport} from './model.js';
import {checkInputs,optional,replaceDimensions} from './project.js';

function requireInput(ok,message){
  if(!ok)throw Error(message);
}

function label(value){
  requireInput(typeof value==='string'&&value.trim()&&value.length<=160&&
    !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(value),
    'Enter the projected grid, vertical datum and benchmark, and a source. Use one line per field, up to 160 characters.');
  return value.trim();
}

// The development exchange grid is 0.001 ft. Reject extra digits rather
// than quietly rounding them. Integer subtraction preserves short distances
// between large grid coordinates. This is not a survey accuracy claim.
function feet(value){
  requireInput(typeof value==='string'&&/^[+-]?(?:\d{1,9}(?:\.\d{1,3})?|\.\d{1,3})$/.test(value.trim()),
    'Use decimal feet with at most three decimal places. Omit thousands separators and unit suffixes.');
  return Number(value);
}
const units=value=>Math.round(value*1000);

function control({grid,datum,east,north}){
  const fields=engineeringSchema.boundary.fields;
  requireInput(fields.east.accepts(east)&&fields.north.accepts(north)&&
    units(east)/1000===east&&units(north)/1000===north,
    'Set a survey origin in feet on the 0.001 ft grid before importing coordinates.');
  // Free text can flag explicit unit conflicts but cannot establish a
  // coordinate system. Ask the reviewer to supply a common unit first.
  grid=label(grid);
  datum=label(datum);
  const unit=/(?:^|[^a-z])(?:(?:[ckm]?m|(?:kilo|centi|milli)?met(?:er|re)s?|metric|yds?|yards?|inches)|(?:u\s*s\s*(?:survey\s*)?|survey\s*|s)(?:ft|foot|feet)|(?:ft|foot|feet)\s*u\s*s)(?![a-z])/i;
  requireInput(!unit.test((grid+' / '+datum).replace(/[._-]/g,' ')),
    'Use international feet for the projected grid and elevations. Reconcile other units with the surveyor.');
  return {grid,datum,east,north};
}

function project(raw,origin,columns,max){
  requireInput(typeof raw==='string'&&raw.trim()&&raw.length<=30000,'Enter a coordinate table up to 30,000 characters.');
  const lines=raw.trim().split(/\r?\n/).filter(line=>line.trim());
  requireInput(lines.length<=max,'Use at most '+max+' vertex rows.');
  return lines.map((line,index)=>{
    const cells=line.includes(',')?line.split(','):line.trim().split(/[ \t]+/);
    requireInput(cells.length===columns,'Expected '+columns+' values on coordinate row '+(index+1)+'.');
    const [east,north,...levels]=cells.map(feet);
    return [(units(east)-units(origin.east))/1000,(units(origin.north)-units(north))/1000,...levels];
  });
}

function boundary(d,target,raw,source){
  const origin=control({...raw,east:feet(raw.east),north:feet(raw.north)});
  const parent=d.kind==='development';
  const points=project(raw.points,origin,2,parent?developmentLimits.points:500);
  if(parent){
    const plan=d.development;
    requireInput(plan.features.some(f=>f.id===target&&f.kind==='lot'),'Choose an existing development lot.');
    const features=plan.features.map(f=>f.id===target?{...f,points}:f);
    return {...d,development:validateDevelopment({...plan,features})};
  }
  // A house project always has its local origin at the northwest corner
  // of its bounding box. Keep the building offsets, checks and other civil
  // features in that frame. Never recenter the building on an imported lot.
  const e=coord(d).engineering;
  for(const [key,value] of Object.entries(origin)){
    const prior=e.boundary[key];
    requireInput(prior===null||prior===''||prior===value,'The survey control differs from the existing worksheet. Reconcile the grid, datum and origin first.');
  }
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  requireInput(Math.min(...xs)===0&&Math.min(...ys)===0,'Use the minimum easting and maximum northing of the house parcel as its origin.');
  // Match studio_parcel. Prior setbacks, uncertainty and drainage readings
  // describe the previous parcel even if its bounding dimensions match.
  const reset=Object.fromEntries(optional.map(key=>[key,null]));
  const next=replaceDimensions(d,{...reset,points,lotW:Math.max(...xs),lotD:Math.max(...ys)});
  checkInputs(next.p);
  const engineering={...e,boundary:{...e.boundary,...origin,source,name:e.boundary.name||'Survey control'}};
  const model=coord(d).model;
  const {site}=engineeringReport(engineering,next.p,model?modelReport(model).footprint:undefined);
  requireInput(site.valid,'Check the survey ring for crossings, repeated corners or zero area.');
  requireInput(site.fits,'The existing house placement does not fit inside this boundary. Review the building offsets first.');
  return withCoord(next,{engineering});
}

// The Blood worksheet checks triangle area, overlap and volumes. A survey
// mesh also needs a single elevation pair at each shared horizontal position.
// Do not interpolate a hanging vertex into a neighboring triangle edge.
function checkSeams(rows){
  const nodes=new Map(),edges=[];
  for(const row of rows){
    const vertices=['A','B','C'].map(key=>{
      const x=row['x'+key],y=row['y'+key],z=row['z'+key],f=row['f'+key];
      requireInput([x,y,z,f].every(Number.isFinite)&&units(x)/1000===x&&units(y)/1000===y,
        'Complete existing grade rows and use horizontal coordinates on the 0.001 ft grid.');
      const id=x+','+y,old=nodes.get(id);
      requireInput(!old||old.z===z&&old.f===f,'Shared vertices must have identical existing and finished elevations.');
      // Products near the worksheet extremes can exceed 2^53.
      const node={x:BigInt(units(x)),y:BigInt(units(y)),z,f};
      nodes.set(id,node);
      return node;
    });
    for(const [i,a] of vertices.entries())edges.push([a,vertices[(i+1)%3]]);
  }
  for(const [a,b] of edges)for(const p of nodes.values()){
    const dx=b.x-a.x,dy=b.y-a.y,u=p.x-a.x,v=p.y-a.y;
    if(u*dy===v*dx&&u*(u-dx)+v*(v-dy)<0n)
      throw Error('Split adjoining triangle edges at each shared vertex.');
  }
}

function grades(d,target,raw,source){
  requireInput(d.kind!=='development','Open an individual house to import grade triangles.');
  const e=coord(d).engineering,origin=control(e.boundary);
  const rows=project(raw.points,origin,4,blood().eng_count_limit(5)*3);
  requireInput(rows.length%3===0,'Enter three E, N, existing Z and finished Z rows per triangle.');
  const ids=target?target.split(','):[];
  requireInput(!target||ids.length===rows.length/3&&new Set(ids).size===ids.length&&
    ids.every(id=>e.grades.some(r=>r.id===id)),'Choose exactly one existing grade ID for each replacement triangle.');
  let engineering=structuredClone(e);
  for(let i=0;i<rows.length;i+=3){
    if(!target)engineering=addEngineeringRow(engineering,'grades');
    const row=target?engineering.grades.find(r=>r.id===ids[i/3]):engineering.grades.at(-1);
    row.name=row.name||'Survey triangle '+row.id;
    row.source=source;
    for(const [j,key] of ['A','B','C'].entries()){
      const [x,y,z,f]=rows[i+j];
      Object.assign(row,{['x'+key]:x,['y'+key]:y,['z'+key]:z,['f'+key]:f});
    }
  }
  const report=engineeringReport(engineering,d.p);
  requireInput(report.summary.earthwork,'Check all grade rows for missing levels, zero area and overlapping triangles.');
  checkSeams(engineering.grades);
  return withCoord(d,{engineering});
}

export function applySurvey(d,kind,target,raw,source){
  requireInput(kind==='boundary'||kind==='grades','Choose boundary or grades.');
  return (kind==='boundary'?boundary:grades)(d,target,raw,label(source));
}

// BF-TRACE. Save only the values that support the reviewed input. Track
// replacements by stable ID. A deleted lot or grade cannot remain current.
export function surveySnapshot(d,kind,target){
  if(d.kind==='development'){
    const lot=d.development.features.find(f=>f.id===target&&f.kind==='lot');
    return lot?{points:lot.points}:null;
  }
  const e=coord(d).engineering;
  const {grid,datum,east,north,source}=e.boundary;
  const control={grid,datum,east,north,source};
  if(kind==='boundary')return {control,points:d.p.points};
  const selected=target?target.split(','):[];
  const grades=target?selected.map(id=>e.grades.find(r=>r.id===id)??null):e.grades;
  return {control,grades};
}
