// BF-DEVELOPMENT. Read one validated building/1 snapshot. All linear values
// are local inches. Match the Blood model's geometry epsilon for comparisons,
// then drop arithmetic noise only on derived values in the exchange.
import {indexModel,lineBox,modelReport,stairBox} from './model.js';

const eps=1e-7;
const clean=n=>Number(n.toFixed(9))+0; // Normalize negative zero in derived values.
const sum=(items,field)=>clean(items.reduce((n,row)=>n+row[field],0));
const span=(r,x)=>x?[r.x,r.x+r.w]:[r.y,r.y+r.d];
const overlap=([a,b],[c,d])=>Math.min(b,d)-Math.max(a,c)>eps;
const intersects=(a,b)=>overlap(span(a,true),span(b,true))&&overlap(span(a,false),span(b,false));

// Sweep each class independently. A bad plate edit should still be reported
// by Blood, but must not silently count the same area twice in that class.
function area(rectangles){
  const breaks=[...new Set(rectangles.flatMap(r=>span(r,true)))].sort((a,b)=>a-b);
  let total=0;
  for(let i=1;i<breaks.length;i++){
    const x=breaks[i-1];
    const cuts=rectangles.filter(r=>r.x<=x&&x<r.x+r.w).sort((a,b)=>a.y-b.y);
    let end=-Infinity;
    for(const {y,d} of cuts){
      total+=(breaks[i]-x)*Math.max(0,y+d-Math.max(end,y));
      end=Math.max(end,y+d);
    }
  }
  return clean(total/144);
}

// Identify the labeled zone across one face of an opening or stair end.
// Opening width must fit the zone face. Stair ends may adjoin only part
// of a landing, with a 2-inch gap for the omitted partition half-depth.
// This drawing convention cannot establish clear width or a field tolerance.
function atFace(box,x,sign,rooms,stair){
  const edge=sign>0?1:0;
  const face=span(box,!x)[edge],extent=span(box,x);
  return rooms.filter(room=>{
    const gap=sign*(span(room,!x)[1-edge]-face);
    const run=span(room,x);
    if(stair)return gap>=-eps&&gap<=2+eps&&overlap(run,extent);
    return Math.abs(gap)<=eps&&run[0]<=extent[0]+eps&&run[1]>=extent[1]-eps;
  });
}

function touches(a,b){
  return [true,false].some(x=>{
    const [a0,a1]=span(a,x),[b0,b1]=span(b,x);
    return Math.min(Math.abs(a1-b0),Math.abs(b1-a0))<eps&&overlap(span(a,!x),span(b,!x));
  });
}

function foundationSchedule(model){
  const footings=model.footings.map(f=>({...f,missing:['base','width','depth'].filter(k=>f[k]===null)}));
  const incomplete=footings.filter(f=>f.missing.length).length;
  const status=!footings.length?'No footings modeled':incomplete?'Footing dimensions missing':'Footing dimensions entered';
  return {count:footings.length,lengthIn:sum(footings,'length'),incomplete,status,footings};
}

export function farmCoordination(model){
  const report=modelReport(model);
  const index=indexModel(model);
  const walls=[],openings=[],rooms=[],issues=[];
  const flag=(code,level,id,message)=>issues.push({code,level,id,message});
  for(const check of report.checks){
    if(check.state==='fail')flag(check.id,null,null,check.detail);
  }
  const foundation=foundationSchedule(model);
  if(!foundation.count||foundation.incomplete)flag('footings',null,null,foundation.status+'.');

  // A graph edge is only a plan adjacency, never evidence of clear width,
  // headroom or egress. Windows and raised openings do not create routes.
  const neighbors=new Map(model.spaces.map(r=>[r.id,new Set()]));
  const reached=new Set();
  function join(a,b){
    neighbors.get(a.id).add(b.id);
    neighbors.get(b.id).add(a.id);
  }
  const levels=index.levels.map(level=>{
    const {id}=level;
    const plates=index.on('floors',id),runs=index.on('walls',id);
    const zones=index.on('spaces',id).map(r=>({...r,areaSqFt:clean(r.w*r.d/144),doors:[],windows:[]}));
    rooms.push(...zones);
    if(!zones.length)flag('zones',id,null,'No room zones modeled on '+id+'.');
    const partitions=runs.map(index.wallDepth);
    for(const [i,zone] of zones.entries()){
      if(partitions.some(p=>intersects(zone,p)))flag('room-wall',id,zone.id,zone.name+' overlaps a wall.');
      for(const other of zones.slice(i+1))if(touches(zone,other))join(zone,other);
    }
    let count=0;
    for(const wall of runs){
      const {side,axis,x,y,length}=wall;
      const alongX=axis==='X',thickness=index.thickness(wall);
      const hosted=index.hosted(wall.id),chain=[];
      let cursor=0;
      for(const o of hosted){
        // Offsets and end stations are from the host start. Retain signed
        // gaps for overlapping plan projections, including transoms.
        chain.push({id:null,length:clean(o.offset-cursor)},{id:o.id,length:o.w});
        cursor=o.offset+o.w;
        const hole=lineBox(wall,thickness,o.offset,o.w);
        const signs=side==='Interior'?[-1,1]:[['North','West'].includes(side)?1:-1];
        const matches=signs.map(sign=>atFace(hole,alongX,sign,zones,false));
        const adjacent=matches.flat();
        const door=['Door','Slider','Passage'].includes(o.type);
        for(const room of adjacent)room[door?'doors':'windows'].push(o.id);
        openings.push({...o,level:id,side,axis,end:clean(cursor),head:clean(o.sill+o.h),rooms:adjacent.map(r=>r.id)});
        if(matches.some(face=>face.length!==1)){
          flag('opening-room',id,o.id,o.id+' on '+wall.id+' needs one room zone across the full width of each interior face.');
        }else if(door&&o.sill<=eps&&cursor<=length+eps&&o.h<=level.height+eps){
          if(side==='Interior')join(...adjacent);
          else if(level===index.levels[0])reached.add(adjacent[0].id);
        }
      }
      chain.push({id:null,length:clean(length-cursor)});
      count+=hosted.length;
      walls.push({...wall,thickness,endX:clean(x+(alongX?length:0)),endY:clean(y+(alongX?0:length)),
        chain,openings:hosted.length});
    }
    const floorArea=use=>area(plates.filter(f=>f.use===use));
    return {...level,enclosedSqFt:floorArea('Enclosed'),garageSqFt:floorArea('Garage'),porchSqFt:floorArea('Porch'),
      roomSqFt:area(zones),wallIn:sum(runs,'length'),rooms:zones.length,walls:runs.length,openings:count};
  });
  for(const stair of model.stairs){
    const box=stairBox(stair),x=['North','South'].includes(stair.dir);
    const up=['North','West'].includes(stair.dir)?-1:1;
    const ends=[stair.level,stair.to].map((level,i)=>atFace(box,x,i?up:-up,rooms.filter(r=>r.level===level),true));
    if(ends.some(end=>end.length!==1))flag('stair-room',stair.level,stair.id,stair.id+' needs one room zone at each stair end.');
    else join(ends[0][0],ends[1][0]);
  }
  // Set iteration visits newly added IDs once, including paths through cycles.
  for(const id of reached)for(const neighbor of neighbors.get(id))reached.add(neighbor);
  const exterior=new Set(openings.filter(o=>o.side!=='Interior').map(o=>o.id));
  for(const room of rooms){
    if(/\bbedroom\b/i.test(room.name)&&!room.windows.some(id=>exterior.has(id))){
      flag('bedroom-window',room.level,room.id,room.name+' has no associated exterior window or dormer.');
    }
    room.access=reached.has(room.id);
    if(!room.access)flag('room-access',room.level,room.id,room.name+' has no traced route to a lowest-level exterior opening.');
  }
  const keys=['enclosedSqFt','garageSqFt','porchSqFt','roomSqFt','wallIn','rooms','walls','openings'];
  const totals=Object.fromEntries(keys.map(k=>[k,sum(levels,k)]));
  return {levels,totals,rooms,walls,openings,foundation,issues,approval:false,
    limits:'Modeled inches and square feet. Plate uses and room zones are separate. Routes follow touching zones, floor-level openings and stair connections. Stair ends may stop up to 2 in from a labeled zone. Verify clearances, assemblies and support separately.'};
}
