// BF-DEVELOPMENT. Read one validated building/1 snapshot. All linear values
// are local inches. Match the Blood model's geometry epsilon for comparisons,
// then drop arithmetic noise only on derived values in the exchange.
import {indexModel,lineBox,modelReport,roofHeight,stairBox} from './model.js';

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

// BF-DEVELOPMENT. Clip the framing footprint to each roof. As in
// ge_roof_cut, a flat or gable profile reaches its minimum at an end
// of the clipped range. Zero width checks only the axis of an unsized
// section. No roof thickness, bearing or fabrication allowance is implied.
function overhead(member,roof,width){
  const box=lineBox(member,width);
  const x=Math.max(box.x,roof.x),y=Math.max(box.y,roof.y);
  const X=Math.min(box.x+box.w,roof.x+roof.w),Y=Math.min(box.y+box.d,roof.y+roof.d);
  if(x>X||y>Y||(width>0&&(x===X||y===Y)))return null;
  return Math.min(roofHeight(roof,x,y),roofHeight(roof,X,Y));
}

function headerFit(header,opening,index,flag){
  const {id,level,width,depth,z}=header;
  const thickness=index.thickness(index.byId[opening.host]);
  if(width!==null&&width>thickness+eps)
    flag('header-width',level,id,'Section width '+width+' in exceeds the '+thickness+' in wall zone on '+opening.host+'. Verify the offset and wall detail.');
  if(depth===null)return;
  const height=index.byId[level].height;
  if(z+depth>height+eps)
    flag('header-height',level,id,'Header top at '+clean(z+depth)+' in exceeds the '+height+' in clear height. Review the floor or ceiling section.');
  // A dormer has no modeled roof cut. Do not substitute the main roof.
  if(opening.type==='Dormer')return;
  for(const roof of index.on('roofs',level)){
    const low=overhead(header,roof,width??0);
    if(low!==null&&z+depth>low+eps)
      flag('header-roof',level,id,'Header top at '+clean(z+depth)+' in crosses '+roof.id+' at '+clean(low)+' in. Resolve the section over '+opening.id+'.');
  }
}

// BF-DEVELOPMENT. The sample has one named header span per exterior
// opening, one footing axis per ground exterior wall and one porch beam.
// These are drafting relationships, not design rules. An engineered change
// to a span, end bearing, offset or support system needs explicit review.
// Keep the original IDs so a displaced object cannot match a nearby one.
const near=(a,b)=>Math.abs(a-b)<=eps;
const sameRun=(a,b)=>a.level===b.level&&a.axis===b.axis&&near(a.x,b.x)&&near(a.y,b.y)&&near(a.length,b.length);
function reviewLinks(model,index,openings,flag){
  const headers=new Set(),supports=new Set();
  for(const o of openings){
    if(o.side==='Interior')continue;
    const id='H'+o.id,header=model.members.find(m=>m.id===id);
    headers.add(id);
    const axis=lineBox(index.byId[o.host],0,o.offset,o.w);
    const line={level:o.level,axis:o.axis,x:axis.x,y:axis.y,length:o.w};
    if(!header){
      flag('header-missing',o.level,o.id,'Exterior opening on '+o.host+' has no matching header '+id+'.');
    }else if(header.type!=='Header'||header.count!==1||!sameRun(header,line)||!near(header.z,o.head)){
      flag('header-alignment',o.level,id,'Reconcile the header axis, span and elevation with '+o.id+
        ' on '+o.host+' ('+o.w+' in opening, head at '+o.head+' in above floor). Verify end bearings separately.');
    }else headerFit(header,o,index,flag);
  }
  for(const h of model.members){
    if(/^HOP[0-9]+$/.test(h.id)&&!headers.has(h.id)){
      flag('header-orphan',h.level,h.id,'The original exterior opening '+h.id.slice(1)+' is absent or is now interior.');
    }
  }
  for(const wall of index.on('walls',index.levels[0].id)){
    if(wall.side==='Interior')continue;
    const id='FT'+wall.id,footing=model.footings.find(f=>f.id===id);
    supports.add(id);
    if(!footing){
      flag('footing-missing',wall.level,wall.id,'No matching perimeter support '+id+' for this exterior wall.');
    }else if(!sameRun(footing,wall)){
      flag('footing-alignment',wall.level,id,'The footing run differs from the centerline of '+wall.id+'. Review its position and extent.');
    }
  }
  for(const f of model.footings){
    if(/^FTW[0-9]+$/.test(f.id)&&!supports.has(f.id)){
      flag('footing-orphan',f.level,f.id,'The original ground exterior wall '+f.id.slice(2)+' is absent or has changed use.');
    }
  }
  const porch=model.floors.find(f=>f.id==='PORCH'&&f.use==='Porch');
  const beam=model.members.find(m=>m.id==='BEAM');
  const hood=model.roofs.find(r=>r.id==='HOOD');
  if(!porch){
    if(beam||hood)flag('porch-missing',null,'PORCH','Reconcile the remaining porch framing or canopy with the missing entry plate.');
    return null;
  }
  const line={level:porch.level,axis:'X',x:porch.x,y:porch.y+porch.d-6,length:porch.w};
  const aligned=beam&&beam.type==='Beam'&&beam.count===1&&sameRun(beam,line);
  if(!aligned){
    flag('porch-beam',porch.level,porch.id,'Review BEAM against the porch width and assumed 6 in inset from its south edge.');
  }
  if(!hood||hood.level!==porch.level||!['x','y','w','d'].every(k=>near(porch[k],hood[k]))){
    flag('porch-canopy',porch.level,porch.id,'HOOD and the entry plate have different extents. Confirm the canopy footprint and overhang.');
    return null;
  }
  if(!aligned)return null;
  const axis=overhead(beam,hood,0);
  if(axis===null){
    flag('porch-axis',beam.level,beam.id,'The beam axis lies outside the canopy. Verify the beam inset.');
    return null;
  }
  const axisClearIn=clean(axis-beam.z);
  const low=overhead(beam,hood,beam.width??0);
  if(beam.z+(beam.depth??0)>low+eps){
    flag('porch-beam-height',beam.level,beam.id,'The beam crosses HOOD. The low roof profile over the beam is '+clean(low)+' in above floor. Review the section and bearing elevations.');
  }
  return {runIn:beam.length,axisClearIn,
    message:'BEAM run '+clean(beam.length/12)+' ft. Clear spans and supports are unverified. Minimum canopy clearance above the beam base along its axis is '+axisClearIn+' in. Locate posts, connections and footings.'};
}

// Area(A ∪ B) − area(B) locates missing coverage even when an equal
// area projects beyond the plate. All arguments are on one plan level.
// Union before subtraction keeps overlapping edits from hiding a gap.
function uncovered(plates,cover){
  return Math.max(0,clean(area([...plates,...cover])-area(cover)));
}
function labelArea(v){
  return (v<.01?'less than 0.01':Number(v.toFixed(2)))+' ft²';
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

  const framing={count:model.members.length,incomplete:model.members.filter(m=>m.width===null||m.depth===null).length};
  // The legacy concept has manual zones and an open porch. Do not impose
  // gallery-specific drawing relationships on its partial representation.
  // Use the catalog shell and deck IDs. A porch name alone is insufficient,
  // and removing the whole porch must leave the wall references in scope.
  const galleryLinks=['SKIN','DECK'].every(id=>model.assemblies.some(a=>a.id===id));

  // A graph edge is only a plan adjacency, never evidence of clear width,
  // headroom or egress. Windows and raised openings do not create routes.
  const neighbors=new Map(model.spaces.map(r=>[r.id,new Set()]));
  const reached=new Set();
  function join(a,b){
    neighbors.get(a.id).add(b.id);
    neighbors.get(b.id).add(a.id);
  }
  const levels=index.levels.map((level,iLevel)=>{
    const {id}=level;
    const plates=index.on('floors',id),runs=index.on('walls',id);
    const zones=index.on('spaces',id).map(r=>({...r,areaSqFt:clean(r.w*r.d/144),doors:[],windows:[]}));
    rooms.push(...zones);
    if(!zones.length)flag('zones',id,null,'No room zones modeled on '+id+'.');
    const partitions=runs.map(index.wallDepth);
    const flights=model.stairs.filter(s=>s.level===id||s.to===id).map(stairBox);
    const inside=index.outline(id);
    const unassignedSqFt=uncovered(inside,[...partitions,...zones,...flights]);
    const above=index.levels[iLevel+1],roofs=index.on('roofs',id);
    const top=above?[...roofs,...index.outline(above.id)]:roofs;
    const uncoveredSqFt=uncovered(galleryLinks?plates:inside,top);
    if(galleryLinks){
      if(unassignedSqFt>eps)flag('zone-gap',id,id,labelArea(unassignedSqFt)+' of interior plate has no room, wall or stair allocation.');
      if(uncoveredSqFt>eps)flag('roof-gap',id,id,labelArea(uncoveredSqFt)+' of plate lies outside the roofs and floor above.');
      // An overlapping run can double a takeoff even with zero missing area.
      // Flag the first conflict for each object to keep edited sets readable.
      for(const [j,wall] of partitions.entries()){
        const other=partitions.findIndex((rect,k)=>k>j&&intersects(wall,rect));
        if(other!==-1)flag('wall-overlap',id,runs[j].id,'Wall material overlaps '+runs[other].id+'. Check the junction before using lengths.');
      }
      for(const [j,roof] of roofs.entries()){
        const other=top.find((rect,k)=>k>j&&intersects(roof,rect));
        if(other)flag('roof-overlap',id,roof.id,'Roof projection overlaps '+other.id+'. Verify the section and connection.');
      }
      const outside=uncovered(roofs,plates);
      if(outside>eps)flag('roof-projection',id,id,'Roofs project '+labelArea(outside)+' beyond the plates. Confirm overhang and roof alignment.');
    }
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
    return {...level,unassignedSqFt,uncoveredSqFt,enclosedSqFt:floorArea('Enclosed'),garageSqFt:floorArea('Garage'),porchSqFt:floorArea('Porch'),
      roomSqFt:area(zones),wallIn:sum(runs,'length'),rooms:zones.length,walls:runs.length,openings:count};
  });
  const porchSupport=galleryLinks?reviewLinks(model,index,openings,flag):null;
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
    if(/\b(?:bedroom|nursery)\b/i.test(room.name)&&!room.windows.some(id=>exterior.has(id))){
      flag('bedroom-window',room.level,room.id,room.name+' has no associated exterior window or dormer.');
    }
    room.access=reached.has(room.id);
    if(!room.access)flag('room-access',room.level,room.id,room.name+' has no traced route to a lowest-level exterior opening.');
  }
  const keys=['unassignedSqFt','uncoveredSqFt','enclosedSqFt','garageSqFt','porchSqFt','roomSqFt','wallIn','rooms','walls','openings'];
  const totals=Object.fromEntries(keys.map(k=>[k,sum(levels,k)]));
  return {levels,totals,rooms,walls,openings,foundation,framing,porchSupport,galleryLinks,issues,approval:false,
    limits:(galleryLinks?'Checks compare the original gallery support references and plate coverage in plan. ':
      'Gallery support references and exact partitions are unavailable. Coverage excludes the open porch. ')+
      'Modeled inches and square feet. Plate uses and room zones are separate. Routes follow touching zones, floor-level openings and stair connections. Stair ends may stop up to 2 in from a labeled zone. Verify clearances, assemblies and support separately.'};
}
