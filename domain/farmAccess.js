// BF-DEVELOPMENT. Measure a polyline against every axis-aligned ground plate
// in the same local feet. A gap is a horizontal distance to the centerline.
// Touching counts as contact. No allowance for width, cover or vehicle paths.
import {farmDrives,isFarmLot} from './bakerJamesFarm.js';

function segmentGap(a,b,rect){
  const [low,,high]=rect;
  // Clip the segment parameter against both coordinate intervals. Testing
  // endpoints alone misses a route that exits on the other side of a plate.
  let enter=0,leave=1;
  for(const i of [0,1]){
    const delta=b[i]-a[i];
    if(delta===0){
      if(a[i]<low[i]||a[i]>high[i])leave=-1;
      continue;
    }
    const t=(low[i]-a[i])/delta,u=(high[i]-a[i])/delta;
    enter=Math.max(enter,Math.min(t,u));
    leave=Math.min(leave,Math.max(t,u));
  }
  if(enter<=leave)return 0;
  // For disjoint segments the minimum involves an endpoint on at least one
  // side. Check the route ends against the box and each box corner in turn.
  const toBox=([x,y])=>Math.hypot(Math.max(0,low[0]-x,x-high[0]),Math.max(0,low[1]-y,y-high[1]));
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const toRoute=([x,y])=>{
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));
    return Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t);
  };
  return Math.min(toBox(a),toBox(b),...rect.map(toRoute));
}

// Validated development routes have distinct successive vertices.
export function routeGap(points,plates){
  let gap=Infinity;
  for(let i=1;i<points.length;i++){
    for(const plate of plates)gap=Math.min(gap,segmentGap(points[i-1],points[i],plate));
  }
  return gap<1e-8?0:gap;
}

export function corridorReview(plan,buildings){
  const sewers=plan.features.filter(f=>f.kind==='sewer');
  const roads=plan.features.filter(f=>f.kind==='road');
  const basins=plan.features.filter(f=>f.kind==='retention');
  const rows=plan.features.filter(isFarmLot).map(lot=>{
    const home=buildings.get(lot.project);
    // Never substitute a sketch envelope, missing model or surveyed house
    // into the demonstration coordinate frame.
    if(!home?.outlines||home.observed)return {id:lot.id};
    const gap=f=>routeGap(f.points,home.outlines);
    const lateral=sewers.find(f=>f.id==='lateral-'+lot.id);
    const drive=routeGap(farmDrives[lot.id],home.outlines);
    const contacts=sewers.filter(f=>gap(f)===0).map(f=>f.name);
    // Compare only the entered width, perpendicular to the road centerline.
    // A circular end allowance gives a conservative check near a bend.
    for(const road of roads)if(gap(road)<=(road.width??0)/2)contacts.push(road.name);
    return {id:lot.id,revision:home.rev,drive,lateral:lateral?gap(lateral):null,contacts};
  });
  const measured=rows.filter(r=>r.contacts);
  const intersections=measured.filter(r=>!r.drive||r.contacts.length);
  return {rows,count:measured.length,conflicts:intersections.length,
    sewers:sewers.length,missingInverts:sewers.filter(s=>s.startZ===null||s.endZ===null).length,
    roads:roads.length,missingWidths:roads.filter(r=>r.width===null).length,
    basins:basins.length,missingStorage:basins.filter(b=>b.storage===null||b.required===null).length,
    deficits:basins.filter(b=>b.storage!==null&&b.required!==null&&b.storage<b.required).length};
}

// Preserve the difference between contact, a small positive gap and no data.
export const gapLabel=n=>n==null?'—':n===0?'Contact':n<.1?'<0.1':n.toFixed(1);
