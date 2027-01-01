'use client';
import {memo,useId,useMemo,useState} from 'react';
import {farmBoundary,farmDrives,farmEnvelopes} from '../domain/bakerJamesFarm.js';
import {gapLabel} from '../domain/farmAccess.js';
import {analyzeFeature} from '../domain/developmentAnalysis.js';
import {terrain,padComparison,farmGrade,farmFootprintGrade,farmModelGrade} from '../domain/farmGrade.js';
import './terrain.css';

// BF-DEVELOPMENT. Only tint supported grid nodes. The labeled contours
// and modeled downhill arrows keep the original source coordinates.
const colors=['#92c5cc','#a4d2ca','#b8dccc','#c6dec1','#cee0b2','#dbe3ac','#e8e0a5','#efd89c','#ecc68e','#dfac7b'];
function bands({cols,rows,x,y,z,step}){
  const paths=colors.map(()=>'');
  const band=v=>v===null?-1:Math.floor((v-789)/2);
  for(let j=0;j<rows;j++){
    let i=0;
    while(i<cols){
      const start=i,b=band(z[j*cols+i++]);
      while(i<cols&&band(z[j*cols+i])===b)i++;
      const width=step*(i-start);
      if(b>=0)paths[b]+='M'+(x+start*step-step/2)+' '+(y+j*step-step/2)+'h'+width+'v'+step+'h-'+width+'Z';
    }
  }
  return paths;
}
const tint=bands(terrain.grid);
const contourPaths=terrain.contours.map(({points,z})=>({d:'M'+points.join('L'),z}));
const labels=[[-483,-167,790],[-469,-943,795],[548,-122,795],[409,-835,800],[-124,-793,800],[118,-634,805]];
export const TerrainLayer=memo(function TerrainLayer(){
  const id=useId();
  return <g className="terrainLayer" pointerEvents="none" clipPath={'url(#'+id+')'}>
    <defs>
      <clipPath id={id}><polygon points={farmBoundary.join(' ')}/></clipPath>
      <marker id={id+'flow'} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
        <path d="M0 0L6 3L0 6L1 3Z" fill="#146688"/>
      </marker>
    </defs>
    {tint.map((d,i)=><path key={i} d={d} fill={colors[i]}/>)}
    <g fill="none" stroke="#675d39">
      {contourPaths.map(({d,z},i)=><path key={i} d={d} vectorEffect="non-scaling-stroke"
        strokeWidth={z%5 ? .75 : 1.25} opacity={z%5 ? .35 : .7}/>)}
    </g>
    {terrain.flow.map(({points},i)=><polyline key={i} points={points.join(' ')} markerEnd={'url(#'+id+'flow)'}
      stroke="#146688" strokeWidth="4" fill="none"/>)}
    {labels.map(([x,y,z])=><text key={x} x={x} y={y} textAnchor="middle" fontSize="29" fontWeight="650"
      stroke="#faf5e4" strokeWidth="7" paintOrder="stroke" fill="#554729">{z}</text>)}
  </g>;
});

export function MapMode({topo,setTopo}){
  return <div className="mapMode">
    <div role="group" aria-label="Map style">
      <button aria-pressed={!topo} onClick={()=>setTopo(false)}>Site plan</button>
      <button aria-pressed={topo} onClick={()=>setTopo(true)}>Topography</button>
    </div>
    {topo&&<div className="topoKey"><span>789 ft <i/> 808 ft</span>1 ft contours <b>↘ Modeled flow</b><span className="terrainGap">No data</span></div>}
    <span>HamCoTopo 2024 · Datum unverified</span>
  </div>;
}

const decimal=value=>value.toFixed(1);
function Profile({study}){
  const {low,high,run,pad,profile}=study,id=useId();
  const levels=profile.map(pt=>pt[1]);
  const bottom=Math.min(pad,...levels)-.3,top=Math.max(pad,...levels)+.3;
  const y=z=>12+80*(top-z)/(top-bottom);
  const line=profile.map(([s,z])=>[12+s/run*236,y(z)]).join(' '),level=y(pad);
  return <svg className="gradeProfile" viewBox="0 0 260 120" role="img"
    aria-label={'Ground from A at '+decimal(low)+' ft to B at '+decimal(high)+' ft. Trial pad at '+pad+' ft.'}>
    <defs>
      <mask id={id+'pad'} maskUnits="userSpaceOnUse" x="0" y="0" width="260" height="120">
        <rect width="260" height="120" fill="white"/>
        {study.gaps?.map(([a,b])=><rect key={a} x={12+236*a/run} y="0" width={236*(b-a)/run} height="120" fill="black"/>)}
      </mask>
      <linearGradient id={id} x1="0" x2="0" y1="0" y2="104" gradientUnits="userSpaceOnUse">
        <stop offset={level/104} stopColor="#d89964"/><stop offset={level/104} stopColor="#7ebbcf"/>
      </linearGradient>
    </defs>
    <polygon mask={'url(#'+id+'pad)'} points={'12,'+level+' '+line+' 248,'+level} fill={'url(#'+id+')'}/>
    <polyline points={line} fill="none" stroke="#244d39" strokeWidth="2.5"/>
    <path mask={'url(#'+id+'pad)'} d={'M6 '+level+'H254'} stroke="#1d3948" strokeWidth="1.7" strokeDasharray="5 3"/>
    <g fill="#25483e" fontSize="12" fontWeight="600">
      <text x="9" y="112">A · {decimal(low)} ft</text>
      <text x="251" y="112" textAnchor="end">B · {decimal(high)} ft</text>
    </g>
  </svg>;
}

// Clip each face at zero depth for display. Blood calculates the two
// volumes independently. A face can contain both cut and fill.
function GradeMesh({study,lot}){
  const offset=lot.points.reduce(([a,b],[x,y])=>[Math.min(a,x),Math.min(b,y)]);
  return <g transform={'translate('+offset.join(' ')+')'} className="gradeMesh">
    {study.triangles.map(row=>{
      const vertices=['A','B','C'].map(k=>[row['x'+k],row['y'+k],row['z'+k]-row['f'+k]]);
      const cut=[],fill=[];
      for(const [i,[x,y,d]] of vertices.entries()){
        const [u,v,h]=vertices[(i+1)%3];
        if(d>=0)cut.push([x,y]);
        if(d<=0)fill.push([x,y]);
        if(d*h<0){
          const t=d/(d-h),crossing=[x+t*(u-x),y+t*(v-y)];
          cut.push(crossing);
          fill.push(crossing);
        }
      }
      return <g key={row.id}>
        {vertices.some(p=>p[2]>0)&&<polygon points={cut.join(' ')} fill="#d58c52"/>}
        {vertices.some(p=>p[2]<0)&&<polygon points={fill.join(' ')} fill="#72b7ce"/>}
      </g>;
    })}
  </g>;
}

function SectionMap({study,lot}){
  const [mesh,show]=useState(true);
  const {outline,section}=study;
  const windowPoints=[...outline,...farmDrives[lot.id],...farmEnvelopes[lot.id]];
  const xs=windowPoints.map(p=>p[0]),ys=windowPoints.map(p=>p[1]);
  const x=(Math.max(...xs)+Math.min(...xs))/2,y=(Math.max(...ys)+Math.min(...ys))/2;
  const size=Math.max(Math.max(...xs)-Math.min(...xs),1.5*(Math.max(...ys)-Math.min(...ys)))*1.18;
  return <>
    <svg viewBox={[x-size/2,y-size/3,size,size*2/3].join(' ')} className="sectionMap" role="img" aria-label="Topographic detail with section A to B, north up">
      <TerrainLayer/>
      {mesh&&<GradeMesh study={study} lot={lot}/>}
      {(study.outlines??[outline]).map((points,i)=><polygon key={i} points={points.join(' ')} fill="none" stroke="#214836" strokeWidth={size/150}/>)}
      <g className="driveStudy" fill="none" stroke="#773c67" strokeWidth={size/105}>
        <polygon points={farmEnvelopes[lot.id].join(' ')} strokeDasharray={size/45}/>
        <polyline points={farmDrives[lot.id].join(' ')}/>
        <circle cx={farmDrives[lot.id][1][0]} cy={farmDrives[lot.id][1][1]} r={size/43} fill="white"/>
      </g>
      <polyline points={section.join(' ')} fill="none" stroke="#203e3b" strokeWidth={size/100} strokeDasharray={size/40}/>
      {section.map(([a,b],i)=><g key={i} transform={'translate('+a+' '+b+')'}>
        <circle r={size*.048} fill="#163d32"/>
        <text fontSize={size*.055} fontWeight="700" textAnchor="middle" y={size*.02} fill="white">{'AB'[i]}</text>
      </g>)}
    </svg>
    <div className="meshKey">
      <button aria-pressed={mesh} onClick={()=>show(!mesh)}>Cut and fill map</button>
      {mesh&&<><span>Cut</span><span>Fill</span></>}
    </div>
  </>;
}

function Sensitivity({lot,study}){
  const rows=useMemo(()=>padComparison(lot,study),[lot,study]);
  return <table className="gradeTrials">
    <caption>Pad sensitivity · 0.5 ft steps</caption>
    <thead><tr><th>Pad (ft)</th><th>Cut (yd³)</th><th>Fill (yd³)</th></tr></thead>
    <tbody>{rows.map(r=><tr key={r.pad} aria-current={r.pad===study.pad}>
      <th>{Number(r.pad.toFixed(3))}</th><td>{Math.round(r.cut)}</td><td>{Math.round(r.fill)}</td>
    </tr>)}</tbody>
  </table>;
}

function AccessReview({lot,study}){
  const reference=analyzeFeature({kind:'lot',points:farmEnvelopes[lot.id]});
  const {driveGap,approach,pad}=study;
  return <div className="driveReview">
    <strong>{study.driveConflict?'Drive ends inside footprint':driveGap===0?'Drive touches or crosses footprint':'Verify drive connection'}</strong>
    {driveGap>0&&<p>Closest drive centerline · {gapLabel(driveGap)} ft from the footprint. The approach stops short.</p>}
    {approach.slope===null?<p>Ground profile unavailable along the drive.</p>:<>
      <p>Existing ground · {decimal(approach.from)} to {decimal(approach.to)} ft over {decimal(approach.run)} ft · {decimal(approach.slope)}% average from the road.</p>
      <p>Trial pad minus drive end · {decimal(pad-approach.to)} ft. Verify the transition and intercept runoff before it reaches the entry.</p>
    </>}
    <p>Purple marks the source drive and its original {Math.round(reference.area).toLocaleString('en-US')} ft² envelope. The house follows the north–south grid without rotating to face the drive. Check the entry location, approach grade and service routes.</p>
  </div>;
}

export function TerrainStudy({lot,apply,house,model}){
  const [trial,setTrial]=useState(null);
  const study=useMemo(()=>model?farmModelGrade(lot,house,model,trial):
    house?farmFootprintGrade(lot,house,trial):farmGrade(lot,trial),[lot,house,model,trial]);
  if(!study)return <p className="gradeMissing">Terrain estimate unavailable. Check the parcel, footprint, terrain coverage and pad level.</p>;
  const {low,high,pad,relief,slope,run,area,cut,fill}=study;
  const start=lot.padZ??Math.round(study.center*10)/10;
  // Preserve an entered level between standard tenth-foot graduations.
  // Range steps start at min, so place it a whole number of feet below start.
  const min=start-Math.max(0,Math.ceil(start-low)+1);
  const max=start+Math.max(0,Math.ceil(high-start)+1);
  return <section className="terrainStudy" aria-label="Terrain study">
    <div>
      <h4>{house?'House footprint':'Proposed envelope'} · {Math.round(area).toLocaleString('en-US')} ft²</h4>
      <p>A–B · <strong>{decimal(relief)} ft rise</strong> over {decimal(run)} ft · {decimal(slope)}% average</p>
      <SectionMap study={study} lot={lot}/>
      {house&&<AccessReview lot={lot} study={study}/>}
      <Profile study={study}/>
      <small>Green ground · Dashed pad · Vertical scale exaggerated</small>
      <small>A–B joins the lowest and highest footprint samples. It does not represent the lot or driveway slope.</small>
    </div>
    <div>
      <label>Trial pad elevation <strong>{pad} ft</strong>
        <input aria-label="Trial pad elevation (ft)" type="range" min={min} max={max} step="0.1"
          value={pad} onChange={e=>setTrial(e.target.valueAsNumber)}/>
      </label>
      <div className="gradeVolumes" role="status">
        <span>Cut <strong>{Math.round(cut)} yd³</strong>Max {decimal(Math.max(0,high-pad))} ft</span>
        <span>Fill <strong>{Math.round(fill)} yd³</strong>Max {decimal(Math.max(0,pad-low))} ft</span>
      </div>
      <div className="gradeActions">
        <button className="textlink" disabled={trial===null} onClick={()=>setTrial(null)}>Reset</button>
        {apply&&<button className="outline" disabled={lot.padZ===pad} onClick={()=>{apply(pad);setTrial(null)}}>Set lot pad</button>}
      </div>
      <Sensitivity lot={lot} study={study}/>
      <small>Approximate in-place volumes for one level surface within the {house?'footprint, including the porch':'source envelope'}. Excludes stripping, foundations, side slopes and soil volume changes.</small>
      <details className="gradeBasis">
        <summary>Surface source and assumptions</summary>
        <p><a href={terrain.sourceUrl} target="_blank" rel="noreferrer">{terrain.source}</a> · 1 ft contours · {terrain.horizontalDisplaySimplificationFt} ft line simplification · {terrain.grid.step} ft grid.</p>
        <p>Blood splits {study.triangles.length} triangles at the pad elevation and integrates cut and fill separately. The controls test alternatives. They do not establish survey precision.</p>
        <p>{lot.padZ===null?'Initial reference uses interpolated ground near the center of the study.':'Initial reference uses the lot pad elevation.'} Verify vertical control, ground elevations, drainage and finished floor levels before design or pricing.</p>
        <p>{house?'The trial leaves the civil worksheet unchanged.':'Choose Open home → Terrain for the placed house and porch.'}</p>
      </details>
      <small>Planning estimate · Vertical datum unverified</small>
    </div>
  </section>;
}
