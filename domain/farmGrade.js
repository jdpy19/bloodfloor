// BF-DEVELOPMENT. Study the envelope, linked template or model ground plates.
// Coordinates and elevations are feet. Terrain is interpolated from contours,
// not measured pad elevations or a survey of the proposed build.
import terrain from './farmTerrain.json' with {type:'json'};
import {farmDrives,farmEnvelopes,isFarmLot} from './bakerJamesFarm.js';
import {routeGap} from './farmAccess.js';
import {analyzeFeature} from './developmentAnalysis.js';
import {engineeringReport,engineeringSchema,seedEngineering} from './engineering.js';
import {checkInputs} from './project.js';
import {blood,vector} from './blood.js';
import {modelReport} from './model.js';
import {readParcel} from '../drawings/plot.js';

export {terrain};

const mix=(a,b,t)=>a+(b-a)*t;
const snap=n=>Math.round(n*1000)/1000;
const fields=engineeringSchema.grades.fields;

// The source grid is row-major from the northwest. Require all four samples
// of a supported cell. Never extend the edge or replace missing z with zero.
export function elevation(grid,x,y){
  const {cols,rows,z}=grid;
  const u=(x-grid.x)/grid.step,v=(y-grid.y)/grid.step;
  if(!(u>=0&&u<=cols-1&&v>=0&&v<=rows-1))return null;
  const col=Math.min(cols-2,Math.floor(u)),row=Math.min(rows-2,Math.floor(v));
  const i=row*cols+col;
  const corners=[z[i],z[i+1],z[i+cols],z[i+cols+1]];
  if(!corners.every(a=>Number.isFinite(a)&&fields.zA.accepts(a)))return null;
  const [a,b,c,d]=corners;
  return mix(mix(a,b,u-col),mix(c,d,u-col),v-row);
}

// Intersect the section with each triangle edge so the profile follows the
// very same piecewise planar surface used for the volumes. Fold shared edges
// and repeated vertex hits into one station, retaining both exact endpoints.
function trace(faces,[x,y,low],[endX,endY,high],run){
  const dx=endX-x,dy=endY-y;
  const stations=new Map([[0,low],[1,high]]);
  for(const face of faces){
    for(let i=0;i<3;i++){
      const [ax,ay,az]=face[i],[bx,by,bz]=face[(i+1)%3];
      const ex=bx-ax,ey=by-ay,det=dx*ey-dy*ex;
      if(Math.abs(det)<1e-8)continue;
      const t=((ax-x)*ey-(ay-y)*ex)/det;
      const u=((ax-x)*dy-(ay-y)*dx)/det;
      if(t>1e-9&&t<1-1e-9&&u>=-1e-9&&u<=1+1e-9){
        stations.set(Math.round(t*1e9)/1e9,mix(az,bz,Math.max(0,Math.min(1,u))));
      }
    }
  }
  return [...stations].sort(([a],[b])=>a-b).map(([t,z])=>[t*run,z]);
}

const origin=lot=>[0,1].map(k=>Math.min(...lot.points.map(p=>p[k])));

export function farmGrade(lot,pad=null,grid=terrain.grid){
  if(!lot||!isFarmLot(lot))return null;
  const outline=structuredClone(farmEnvelopes[lot.id]);
  const [a,b,c,d]=outline;
  // Six by four cells aligned with the rotated envelope. Subdivision is a
  // modeling choice and adds no resolution to the 10 ft terrain grid.
  const lattice=Array.from({length:5},(_,j)=>Array.from({length:7},(_,i)=>
    a.map((v,k)=>mix(mix(v,b[k],i/6),mix(d[k],c[k],i/6),j/4))));
  return study(lot,pad,grid,outline,lattice,()=>true,'proposed envelope');
}

// Confirm the original parcel in its child frame before projecting any
// rectangles into the farm's terrain coordinates. Omit parts for templates.
function placed(lot,p,parts){
  if(!lot||!isFarmLot(lot))return null;
  try{checkInputs(p)}catch{return null}
  const parcel=readParcel(JSON.stringify(lot.points));
  const expected=[parcel.lotW,parcel.lotD,...parcel.points.flat()];
  const actual=[p.lotW,p.lotD,...p.points.flat()];
  // Allow binary64 subtraction noise well below one 0.001 ft editing step.
  if(actual.length!==expected.length||actual.some((v,i)=>Math.abs(v-expected[i])>1e-9))return null;
  const {site}=engineeringReport(seedEngineering(),p,parts);
  if(!site.fits)return null;
  const [ox,oy]=origin(lot);
  return site.rects.map(rect=>rect.map(([x,y])=>[x+ox,y+oy]));
}

export function farmFootprintGrade(lot,p,pad=null,grid=terrain.grid){
  const rectangles=placed(lot,p);
  if(!rectangles)return null;
  const [body,porch]=rectangles;
  const outline=[body[0],body[1],body[2],porch[1],porch[2],porch[3],porch[0],body[3]];
  // Align four of eight columns to the porch. Six rows span the body and
  // the last row spans the porch. Ground either side of the porch supports
  // a straight section across a reentrant corner but contributes no volume.
  const x0=body[0][0],x1=porch[0][0],x2=porch[1][0],x3=body[1][0];
  const xs=[x0,mix(x0,x1,.5),x1,mix(x1,x2,.25),mix(x1,x2,.5),mix(x1,x2,.75),x2,mix(x2,x3,.5),x3];
  const ys=Array.from({length:7},(_,j)=>mix(body[0][1],body[2][1],j/6));
  ys.push(porch[2][1]);
  return study(lot,pad,grid,outline,ys.map(y=>xs.map(x=>[x,y])),
    (i,j)=>j<=6||(i>2&&i<=6),'template and porch',undefined,rectangles);
}

// The same validated lowest-level plates used by the custom civil worksheet,
// including porches and garages. Reject an ambiguous ground level or even a
// partial overlap. The parent map can use the outlines without doing grading.
export function farmModelOutlines(lot,p,model){
  let parts;
  try{parts=modelReport(model).footprint}catch{return null}
  const base=Math.min(...model.levels.map(l=>l.z));
  if(model.levels.filter(l=>l.z===base).length!==1)return null;
  const plates=parts.flatMap(({x,y,w,d})=>[x,y,w,d]);
  if(vector(plates,(ptr,n)=>blood().rule_overlap(ptr,n,true))!==1)return null;
  return placed(lot,p,parts);
}

// All rectangle boundaries divide the surface, including lines crossing
// other plates. This makes adjacent plate edges share exactly the same z.
// Collapse binary64 differences from independent inch-to-foot conversions.
function stations(outlines,axis){
  const edges=outlines.flatMap(r=>[r[0][axis],r[2][axis]]).sort((a,b)=>a-b);
  const values=[edges[0]];
  for(const b of edges){
    const a=values.at(-1);
    if(b-a<1e-9)continue;
    if(b-a<.001-1e-9)return null; // distinct edges finer than the plan editing grid
    // Aim for 10 ft spacing. Round half-counts down so a 15 ft span
    // uses one cell and a 25 ft span uses two within the worksheet limit.
    const n=Math.max(1,Math.ceil((b-a-1e-9)/10-.5));
    for(let i=1;i<=n;i++)values.push(mix(a,b,i/n));
  }
  return values;
}

function covered(outlines,x,y){
  return outlines.some(([a,,b])=>a[0]<=x+1e-9&&a[1]<=y+1e-9&&b[0]>=x-1e-9&&b[1]>=y-1e-9);
}

// The section crosses ground continuously, including open courts and gaps.
// Intersections with every plate edge are already stations on the trace.
function sectionGaps(outlines,profile,run,a,b){
  const gaps=[];
  for(let i=1;i<profile.length;i++){
    const from=profile[i-1][0],to=profile[i][0],t=(from+to)/(2*run);
    if(covered(outlines,mix(a[0],b[0],t),mix(a[1],b[1],t)))continue;
    if(gaps.at(-1)?.[1]===from)gaps.at(-1)[1]=to;
    else gaps.push([from,to]);
  }
  return gaps;
}

export function farmModelGrade(lot,p,model,pad=null,grid=terrain.grid){
  const outlines=farmModelOutlines(lot,p,model);
  if(!outlines)return null;
  const xs=stations(outlines,0),ys=stations(outlines,1);
  if(!xs||!ys)return null;
  const x=xs[0],y=ys[0],east=xs.at(-1),south=ys.at(-1);
  const outline=[[x,y],[east,y],[east,south],[x,south]];
  const lattice=ys.map(y=>xs.map(x=>[x,y]));
  // Cell midpoints select whole cells because every plate edge is a station.
  const inside=(i,j)=>covered(outlines,mix(xs[i-1],xs[i],.5),mix(ys[j-1],ys[j],.5));
  return study(lot,pad,grid,outline,lattice,inside,'model ground plates',outlines);
}

// The section can cross a gap between plates. Require mapped terrain
// throughout the study rectangle, including between mesh stations.
function modelCenter(grid,[[x,y],,[east,south]]){
  const right=Math.ceil((east-grid.x)/grid.step),bottom=Math.ceil((south-grid.y)/grid.step);
  for(let j=Math.floor((y-grid.y)/grid.step);j<=bottom;j++){
    for(let i=Math.floor((x-grid.x)/grid.step);i<=right;i++){
      const z=grid.z[j*grid.cols+i];
      if(!Number.isFinite(z)||!fields.zA.accepts(z))return null;
    }
  }
  return elevation(grid,mix(x,east,.5),mix(y,south,.5));
}

// The published drive terminates at the original rotated concept block.
// Check its endpoint against actual unrotated plates, including the porch.
// This does not establish access, a turning path or the slope of a driveway.
function conflicts(lot,parts){
  const [x,y]=farmDrives[lot.id][1];
  return parts.some(([a,,b])=>x>a[0]&&x<b[0]&&y>a[1]&&y<b[1]);
}

// Use the same horizontal mesh and existing elevations in all three trials.
// Reintegrate each crossing in Blood. A net difference alone cannot provide
// the separate volumes. The half-foot step tests sensitivity, not accuracy.
function earthwork(lot,grades){
  const site={...readParcel(JSON.stringify(lot.points)),x:0,y:0,width:0,depth:0,porch:0};
  return engineeringReport({...seedEngineering(),grades},site,[]).summary.earthwork;
}

export function padComparison(lot,study){
  const {pad,triangles,cut,fill}=study;
  const half=terrain.contourIntervalFt/2;
  const trial=z=>{
    if(!fields.fA.accepts(z))return null;
    const grades=triangles.map(row=>({...row,fA:z,fB:z,fC:z}));
    return {pad:z,...earthwork(lot,grades)};
  };
  return [trial(pad-half),{pad,cut,fill,area:study.area},trial(pad+half)].filter(Boolean);
}

function study(lot,pad,grid,outline,lattice,includesCell,label,outlines,parts=outlines){
  if(!grid||!Number.isFinite(grid.x)||!Number.isFinite(grid.y)||
    !Number.isInteger(grid.cols)||!Number.isInteger(grid.rows)||
    grid.cols<2||grid.rows<2||!Number.isFinite(grid.step)||grid.step<=0||grid.z?.length!==grid.cols*grid.rows)return null;
  const cols=lattice[0].length;
  const samples=[],surface=[],faces=[];
  const limit=blood().eng_count_limit(5); // Civil worksheet grade rows.
  for(const [j,row] of lattice.entries()){
    for(const [i,[x,y]] of row.entries()){
      const z=elevation(grid,x,y);
      if(z===null)return null;
      const n=samples.length;
      samples.push([x,y,z]);
      if(i&&j){
        const a=samples[n-cols-1],b=samples[n-cols],c=samples[n],d=samples[n-1];
        const pair=[[a,b,c],[a,c,d]];
        surface.push(...pair);
        if(includesCell(i,j))faces.push(...pair);
        if(faces.length>limit)return null;
      }
    }
  }
  const nodes=[...new Set(faces.flat())];
  const center=outlines?modelCenter(grid,outline):
    samples[Math.floor((lattice.length-1)/2)*cols+(cols-1)/2][2];
  if(center===null)return null;
  pad=pad??lot.padZ??Math.round(center*10)/10;
  if(!Number.isFinite(pad)||!fields.fA.accepts(pad))return null;
  // First low to last high also gives a distinct diagonal for flat terrain.
  const start=nodes.reduce((a,b)=>a[2]<=b[2]?a:b);
  const end=nodes.reduce((a,b)=>a[2]>b[2]?a:b);
  // Only the plan feature uses the 0.001 ft editing grid. Preserve the
  // envelope edges exactly during subdivision and volume integration.
  const low=start[2],high=end[2],section=[start,end].map(pt=>pt.slice(0,2).map(snap));
  const {length:run,slope}=analyzeFeature({kind:'grade',points:section,startZ:low,endZ:high});
  const profile=trace(surface,start,end,run);

  // Child parcel origin is its northwest bounding corner. Use a separate
  // worksheet so the trial pad cannot change the child's saved evidence.
  const [ox,oy]=origin(lot);
  const triangles=faces.map((face,i)=>{
    const row={id:'G'+(i+1),name:lot.id+' '+label+' '+(i+1),
      source:label+' · 2024 HamCoTopo contour interpolation · conceptual pad · datum unverified'};
    face.forEach(([x,y,z],k)=>{
      const key='ABC'[k];
      row['x'+key]=x-ox;
      row['y'+key]=y-oy;
      row['z'+key]=z;
      row['f'+key]=pad;
    });
    return row;
  });
  // Blood splits each triangle where the pad crosses ground and integrates
  // positive and negative depths separately. In-place yd³ over horizontal ft².
  const {cut,fill,area}=earthwork(lot,triangles);
  const result={outline,low,high,relief:high-low,slope,run,pad,cut,fill,area,profile,section,center,triangles,approval:false};
  if(parts){
    result.gaps=sectionGaps(parts,profile,run,start,end);
    result.driveConflict=conflicts(lot,parts);
    const drive=farmDrives[lot.id];
    result.driveGap=routeGap(drive,parts);
    const [from,to]=drive.map(([x,y])=>elevation(grid,x,y));
    // Ground along the original line is separate from a proposed driveway.
    const approach=analyzeFeature({kind:'grade',points:drive,startZ:from,endZ:to});
    result.approach={from,to,run:approach.length,slope:approach.slope};
  }
  if(outlines)result.outlines=outlines;
  return result;
}
