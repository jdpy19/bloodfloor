// BF-DEVELOPMENT. Study a proposed envelope or the linked template footprint.
// Coordinates and elevations are feet. Terrain is interpolated from contours,
// not measured pad elevations or a survey of the proposed build.
import terrain from './farmTerrain.json' with {type:'json'};
import {farmEnvelopes,isFarmLot} from './bakerJamesFarm.js';
import {analyzeFeature} from './developmentAnalysis.js';
import {engineeringReport,engineeringSchema,seedEngineering} from './engineering.js';
import {checkInputs} from './project.js';
import {readParcel} from '../drawings/plot.js';

export {terrain};

const mix=(a,b,t)=>a+(b-a)*t;
const snap=n=>Math.round(n*1000)/1000;
const fields=engineeringSchema.grades.fields;

// The source grid is row-major from the northwest. Require all four samples
// of a supported cell. Never extend the edge or replace missing z with zero.
function elevation(grid,x,y){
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

// Template only. The caller excludes custom models. Confirm the original
// parcel in its child frame before applying the farm's terrain coordinates.
export function farmFootprintGrade(lot,p,pad=null,grid=terrain.grid){
  if(!lot||!isFarmLot(lot))return null;
  try{checkInputs(p)}catch{return null}
  const parcel=readParcel(JSON.stringify(lot.points));
  const expected=[parcel.lotW,parcel.lotD,...parcel.points.flat()];
  const actual=[p.lotW,p.lotD,...p.points.flat()];
  // Allow binary64 subtraction noise well below one 0.001 ft editing step.
  if(actual.length!==expected.length||actual.some((v,i)=>Math.abs(v-expected[i])>1e-9))return null;
  const {site}=engineeringReport(seedEngineering(),p);
  if(!site.fits)return null;
  const [ox,oy]=origin(lot);
  const [body,porch]=site.rects.map(rect=>rect.map(([x,y])=>[x+ox,y+oy]));
  const outline=[body[0],body[1],body[2],porch[1],porch[2],porch[3],porch[0],body[3]];
  // Align four of eight columns to the porch. Six rows span the body and
  // the last row spans the porch. Ground either side of the porch supports
  // a straight section across a reentrant corner but contributes no volume.
  const x0=body[0][0],x1=porch[0][0],x2=porch[1][0],x3=body[1][0];
  const xs=[x0,mix(x0,x1,.5),x1,mix(x1,x2,.25),mix(x1,x2,.5),mix(x1,x2,.75),x2,mix(x2,x3,.5),x3];
  const ys=Array.from({length:7},(_,j)=>mix(body[0][1],body[2][1],j/6));
  ys.push(porch[2][1]);
  return study(lot,pad,grid,outline,ys.map(y=>xs.map(x=>[x,y])),
    (i,j)=>j<=6||(i>2&&i<=6),'template and porch');
}

function study(lot,pad,grid,outline,lattice,includesCell,label){
  if(!grid||!Number.isFinite(grid.x)||!Number.isFinite(grid.y)||
    !Number.isInteger(grid.cols)||!Number.isInteger(grid.rows)||
    grid.cols<2||grid.rows<2||!Number.isFinite(grid.step)||grid.step<=0||grid.z?.length!==grid.cols*grid.rows)return null;
  const cols=lattice[0].length;
  const samples=[],surface=[],faces=[];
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
      }
    }
  }
  const nodes=[...new Set(faces.flat())];
  const center=samples[Math.floor((lattice.length-1)/2)*cols+(cols-1)/2][2];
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
  const site={...readParcel(JSON.stringify(lot.points)),x:0,y:0,width:0,depth:0,porch:0};
  const {summary}=engineeringReport({...seedEngineering(),grades:triangles},site,[]);
  // Blood splits each triangle where the pad crosses ground and integrates
  // positive and negative depths separately. In-place yd³ over horizontal ft².
  const {cut,fill,area}=summary.earthwork;
  return {outline,low,high,relief:high-low,slope,run,pad,cut,fill,area,profile,section,center,triangles,approval:false};
}
