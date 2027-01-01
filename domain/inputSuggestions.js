// BF-INPUT. Read one page in the selected discipline. Match whole labels,
// never infer units or join adjacent fragments, and keep source strings for
// comparison. These suggestions cannot select a project or apply changes.
import {disciplines,inputFields} from './inputLog.js';

const aliases={
  boundary:{grid:['Projected grid'],datum:['Vertical datum / benchmark'],
    east:['Origin E','Grid origin easting'],north:['Origin N','Grid origin northing']},
  members:{width:['Member width'],depth:['Member depth']},
  footings:{width:['Footing width'],depth:['Footing depth'],base:['Base above floor']},
  beams:{member:['Framing ID','Member ID'],from:['Upstream beam ID'],dead:['Dead load'],variable:['Live load'],
    span:['Beam span'],b:['Section width'],h:['Section depth'],E:['Modulus of elasticity']},
  thermal:{inside:['Indoor design temperature'],outside:['Outdoor design temperature'],capacity:['Delivered heating capacity']},
  power:{va:['Demand'],volts:['Supply voltage','Voltage'],amps:['Current limit'],distance:['One way distance']},
  water:{inlet:['Flowing inlet pressure'],rise:['Elevation rise'],diameter:['Clear ID']},
  utilities:{start:['Start invert'],end:['End invert'],diameter:['Pipe ID']}
};
const units={
  in:['in.','inch','inches','"','″','”'],ft:['ft.','foot','feet',"'","′"],'ft²':['ft2','sq ft','sq. ft.'],
  V:['volt','volts'],A:['amp','amps','amperes'],'Ω':['ohm','ohms'],'°F':['deg f','degrees f'],
  'Btu/h':['btu/hr'],'lb/ft':['plf'],'ft/s':['ft/sec'],'US gpm':['gpm (us)']
};
const normalize=s=>s.trim().toLowerCase().replace(/\s+/g,' ');
const matches=(expected,unit)=>normalize(expected)===unit||units[expected]?.includes(unit);

function candidate(key,expected,heading,value){
  if(!value||value.length>160)return;
  if(!expected){
    if(heading||/[\t|=]/.test(value))return;
    if(key==='member'&&!/^[A-Z][A-Z0-9_-]{0,15}$/.test(value))return;
    if(key==='from'&&!/^B[1-9]\d{0,5}$/.test(value))return;
    return value;
  }
  const m=/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(.*)$/.exec(value);
  if(!m)return;
  const suffix=normalize(m[2]);
  if(!heading&&!suffix)return;
  if(heading&&!matches(expected,heading)||suffix&&!matches(expected,suffix))return;
  return m[1];
}

// Coordinates are the only positional fields. Accept a whole numeric page
// or a complete table below one explicit heading in feet. If any row is
// broken, never present a truncated ring or a shifted set of triangles.
const tables={
  boundary:['easting northing','e n','easting (ft) northing'],
  grades:['easting northing existing z finished z','easting northing existing elevation finished elevation',
    'easting northing eg fg','e n existing z finished z','e n eg fg',
    'easting (ft) northing (ft) existing z (ft) finished z']
};
const coordinate=/^[+-]?(?:\d{1,9}(?:\.\d{1,3})?|\.\d{1,3})$/;
function table(kind,lines){
  const boundary=kind==='boundary',width=boundary?2:4;
  let first=0;
  for(const [i,line] of lines.entries()){
    const heading=normalize(line).replace(/[|,\s]+/g,' ');
    if(!tables[kind].some(label=>heading===label+' (ft)'||heading===label+' [ft]'||heading===label+' (feet)'))continue;
    if(first||lines.slice(0,i).some(s=>/^[+\-.\d]/.test(s)))return;
    first=i+1;
  }
  const data=lines.slice(first);
  if(data.length<3||data.length>500||!boundary&&data.length%3)return;
  const csv=data[0].includes(','),nodes=new Map(),triangles=new Set(),vertices=[];
  for(const line of data){
    const cells=csv?line.split(',').map(s=>s.trim()):line.split(/[ \t]+/);
    if(cells.length!==width||!cells.every(v=>coordinate.test(v)))return;
    const [x,y,z,f]=cells.map(Number),point=x+','+y,levels=z+','+f;
    // Adjacent grade triangles can share a node only at the same levels.
    if(nodes.has(point)&&(boundary||nodes.get(point)!==levels))return;
    nodes.set(point,levels);
    if(!boundary){
      vertices.push(point);
      if(vertices.length===3){
        const key=vertices.sort().join(';');
        if(new Set(vertices).size<3||triangles.has(key))return;
        triangles.add(key);
        vertices.length=0;
      }
    }
  }
  return data.join('\n');
}

export function suggestValues(kind,text){
  if(typeof kind!=='string'||!Object.hasOwn(disciplines,kind)||typeof text!=='string'||text.length>30000||
     /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(text))return {};
  const lines=text.split(/\r\n?|\n/).map(line=>line.trim()).filter(Boolean);
  const values={},seen=new Set(),fields=inputFields(kind),labels=new Map();
  for(const [key,[label]] of Object.entries(fields)){
    for(const name of [key,label,...(aliases[kind]?.[key]??[])])labels.set(normalize(name),key);
  }
  for(const line of lines){
    const split=line.search(/[:=\t|]/);
    if(split<1||split>120)continue;
    const label=normalize(line.slice(0,split));
    const unit=/\(([^()]+)\)$|\[([^\[\]]+)\]$/.exec(label);
    const key=labels.get(unit?label.slice(0,unit.index).trim():label);
    if(!key||key==='points')continue;
    if(seen.has(key)){
      delete values[key];
      continue;
    }
    seen.add(key);
    const heading=unit?(unit[1]||unit[2]).trim():'';
    const value=candidate(key,fields[key][1],heading,line.slice(split+1).trim());
    if(value!==undefined)values[key]=value;
  }
  // A survey-foot or metric declaration contradicts this form's unit
  // system. A reviewer must first resolve it with the document issuer.
  if(kind==='boundary'&&seen.has('grid')&&(!values.grid||!/\b(?:ft|foot|feet)\b/i.test(values.grid)||
    /\b(?:m|metres?|meters?|mm|cm|usft|ftus|survey|us[ ._-]+(?:ft|foot|feet)|ft[ ._-]+us)\b/i.test(values.grid)))return {};
  if(fields.points){
    const points=table(kind,lines);
    if(points)values.points=points;
  }
  return values;
}
