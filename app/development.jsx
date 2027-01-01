'use client';
import {useState,useMemo,useEffect,useRef,useId} from 'react';
import {Search,SquarePen,Plus,Minus,Scan,Undo2,Check,House,Unlink,ChevronRight,Eye,EyeOff,Focus} from 'lucide-react';
import {sampleDevelopment,emptyDevelopment,developmentLimits,validateDevelopment} from '../domain/development.js';
import {analyzeFeature,summarizeDevelopment} from '../domain/developmentAnalysis.js';
import DevelopmentEditor from './development-editor.jsx';
import {bakerJamesFarm,farmTargets,farmBoundary,farmDrives,farmEnvelopes,isFarmLot} from '../domain/bakerJamesFarm.js';
import {farmHouses} from '../domain/farmConcepts.js';
import {corridorReview,gapLabel} from '../domain/farmAccess.js';
import {farmModelOutlines} from '../domain/farmGrade.js';
import {MapMode,TerrainLayer,TerrainStudy} from './terrain.jsx';
import {CivilOptions} from './design-options.jsx';
import './development.css';

const layers={
  lot:{label:'Lots',color:'#447965',fields:{padZ:null,project:null}},
  road:{label:'Roads',color:'#636b6a',fields:{width:null}},
  sewer:{label:'Sewer',color:'#843a70',fields:{startZ:null,endZ:null}},
  electric:{label:'Electric',color:'#a85a05',fields:{}},
  grade:{label:'Grade',color:'#85633b',fields:{startZ:null,endZ:null}},
  retention:{label:'Retention',color:'#146f8c',fields:{storage:null,required:null}}
};
const polygon=k=>k==='lot'||k==='retention';
const kinds=Object.keys(layers);
const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:1,maximumSignificantDigits:3,roundingPriority:'morePrecision'});
const blank=[[0,0],[1000,700]];
function extent(points){
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const left=Math.min(...xs),top=Math.min(...ys),right=Math.max(...xs),bottom=Math.max(...ys);
  return {x:(left+right)/2,y:(top+bottom)/2,width:right-left,height:bottom-top};
}
function frame(points,padding,ratio=1.45){
  const {x,y,width,height}=extent(points);
  const size=Math.max(width,height*ratio,1)*padding;
  return {x,y,size};
}
const acres=sqft=>(sqft/43560).toFixed(2);
const whole=new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
const measure=(value,farm)=>(farm?whole:number).format(value);

// BF-DEVELOPMENT. Keep the published lot areas and allocation targets
// fixed even after a user edits, adds or removes lots in the current draft.
function FarmAreas({plan}){
  const reference=useMemo(()=>{
    const lots=bakerJamesFarm().features.filter(isFarmLot);
    const boundary=analyzeFeature({kind:'lot',points:farmBoundary}).area;
    const rows=lots.map(l=>({id:l.id,area:analyzeFeature(l).area,target:farmTargets[l.id]}));
    return {rows,boundary,total:rows.reduce((n,l)=>n+l.area,0),target:rows.reduce((n,l)=>n+l.target,0)};
  },[]);
  const {rows,boundary,total,target}=reference;
  const current=plan.features.filter(f=>f.kind==='lot');
  const mapped=new Map(current.map(l=>[l.id,analyzeFeature(l).area]));
  const sum=[...mapped.values()].reduce((a,b)=>a+b,0);
  return <details className="farmAreas">
    <summary>Area reconciliation · {acres(sum)} ac in current lots · {target} ac originally allocated</summary>
    <div>
      <table>
        <caption>Lot areas in acres</caption>
        <thead><tr><th>Lot</th><th>Target</th><th>Source</th><th>Current</th></tr></thead>
        <tbody>{rows.map(({id,target,area})=><tr key={id}>
          <th>{id}</th><td>{target}</td><td>{acres(area)}</td><td>{mapped.has(id)?acres(mapped.get(id)):'—'}</td>
        </tr>)}</tbody>
        <tfoot><tr><th>All lots</th><td>{target}</td><td>{acres(total)}</td><td>{acres(sum)}</td></tr></tfoot>
      </table>
      <div>
        <p>The <a href="https://bakerjamesfarm.com/maps/sewer-plan.kml" target="_blank" rel="noreferrer">source drawing</a> outlines {acres(boundary)} ac. Its seven gross lots exceed the allocation by {acres(total-target*43560)} ac. Reconcile the boundary and lot areas with deeds and a survey before estimating yield.</p>
        <p>Current totals include added and hidden lots. Road and utility corridors can cross lots. No right-of-way or easement deductions have been made. These figures do not establish saleable acreage.</p>
      </div>
    </div>
  </details>;
}

// BF-DEVELOPMENT. Reconcile the complete draft even when a layer is hidden.
// Unreadable and surveyed houses do not count as checked reference geometry.
function CorridorReview({plan,buildings,locked,inspect}){
  const report=useMemo(()=>corridorReview(plan,buildings),[plan,buildings]);
  const {rows,count,conflicts,missingInverts,sewers,basins,missingStorage,deficits,roads,missingWidths}=report;
  const panel=useRef(null);
  return <details ref={panel} className="farmAreas corridorReview">
    <summary>Site coordination · {count} of {rows.length} footprints checked · {conflicts} with route contact</summary>
    <div>
      <table>
        <caption>Minimum horizontal gaps in feet</caption>
        <thead><tr><th>Lot</th><th>Rev</th><th>Drive</th><th>Lateral</th><th>Contacts</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.id}>
          <th><button className="textlink" disabled={locked} aria-label={'Inspect '+r.id+' siting'}
            onClick={()=>{panel.current.open=false;inspect(r.id)}}>{r.id}</button></th>
          {r.contacts?<><td>{r.revision}</td><td>{gapLabel(r.drive)}</td><td>{gapLabel(r.lateral)}</td>
            <td>{[...(r.drive===0?['Drive']:[]),...r.contacts].join(', ')||'None'}</td></>:
            <td colSpan={4}>Check house separately</td>}
        </tr>)}</tbody>
      </table>
      <div>
        <h3>Open civil work</h3>
        <p><b>Sanitary</b> · {missingInverts} of {sewers} routes lack one or both invert levels. Confirm flow direction, cover, tie-in and capacity.</p>
        <p><b>Drainage</b> · Basins {basins} · Missing volume data {missingStorage} · Below target {deficits}. Verify storage, outlet and overflow path.</p>
        <p><b>Access</b> · {missingWidths} of {roads} roads lack widths. Resolve approach grades, turning space, entry walks and easements.</p>
        <p><b>Original alignment</b> · The H4 lateral joins the collector 3.22 ft inside H5. Check easement rights and the shared boundary.</p>
        <small>Includes hidden routes. Gaps run from the source drive and named sewer lateral centerlines to the nearest ground plate. A dash means the lateral is missing. Contacts include all sewers and the modeled road width. A gap leaves the connection unresolved. Surveyed or unmatched houses require separate review.</small>
      </div>
    </div>
  </details>;
}

function Layers({plan,farm,hidden,toggle,locked,missing}){
  const totals=useMemo(()=>summarizeDevelopment(plan),[plan]);
  const grade=plan.features.filter(f=>f.kind==='grade').length;
  const counts={lot:totals.lots+' · '+(totals.linked-missing.size)+' linked',grade:grade+' runs',retention:measure(totals.retention,farm)+' ft²'};
  return <div className="devLayers" role="group" aria-label="Map layers">
    {kinds.filter(k=>!farm||plan.features.some(f=>f.kind===k)).map(kind=>{
      const {color,label}=layers[kind],off=hidden.includes(kind);
      return <button key={kind} disabled={locked} aria-pressed={!off}
        onClick={()=>toggle(kind)} title={(off?'Show ':'Hide ')+label+' · '+(counts[kind]??measure(totals[kind],farm)+' ft')}>
        <span><i style={{background:color}}/>{label}{off?<EyeOff/>:<Eye/>}</span>
        <strong>{counts[kind]??measure(totals[kind],farm)+' ft'}</strong>
      </button>;
    })}
  </div>;
}

// These label anchors leave the loop and the house envelopes clear.
const farmLabels={F:[130,-913],H1:[-66,-300],H2:[255,-300],H3:[356,94],H4:[-438,-42],H5:[-5,-105],H6:[515,-465]};

// The sketch is in a single local plane. Only display transforms and labels
// are computed here. Blood measures the original unrounded coordinates.
function Shape({feature,active,unit,unavailable,farm,topo,proposal}){
  const clip=useId();
  const {points,kind,name,project,padZ,width}=feature;
  const {color}=layers[kind];
  const {x,y,width:w,height:h}=extent(points);
  const reference=farm&&isFarmLot(feature);
  const [labelX,labelY]=reference?farmLabels[feature.id]:[x,y];
  const font=unit*16;
  const ink=active?'#083e34':color;
  const size=reference?Math.min(unit*29,w/4):Math.min(w/Math.max(4,name.length*.62),h/4,unit*19);
  const lotNumber=kind==='lot'&&/^Lot (\d{1,3})$/.exec(name);
  const road=kind==='road';
  const dash={sewer:'10 4',electric:'2 5',grade:'12 6 2 6'};
  const label=unavailable?'Unavailable':project?'Linked':padZ===null?'Pad —':number.format(padZ)+' ft';
  const {slope}=useMemo(()=>analyzeFeature(feature),[feature]);
  return <g data-feature={feature.id} className={active?'isPicked':''}>
    <title>{name}</title>
    {polygon(kind)?<>
      <polygon points={points.join(' ')} fill={kind==='lot'?(active?'#b1dbc3':'#e2ecdc'):'url(#basin)'}
        fillOpacity={topo ? (active ? .38 : .08) : 1} stroke={ink} vectorEffect="non-scaling-stroke" strokeWidth={active?3:1.2}/>
      {/* A concave lot can surround another lot at the center of its bounding box. */}
      <clipPath id={clip}><polygon points={points.join(' ')}/></clipPath>
      {size>unit*9&&<text className={lotNumber?'devLotLabel':reference?'farmLotLabel':''} clipPath={'url(#'+clip+')'} x={labelX} y={labelY} fontSize={size} fill={kind==='lot'?'#254e3e':'#125d76'} textAnchor="middle" fontWeight="700">
        {reference?(feature.id==='F'?'Farmstead':feature.id):name}
        {!reference&&kind==='lot'&&<tspan x={x} dy="1.3em" fontSize={Math.min(size*.82,w/(label.length*.65))} fontWeight="550">{label}</tspan>}
      </text>}
      {reference&&!proposal&&<polyline points={farmDrives[feature.id].join(' ')} stroke="#53685e" strokeWidth="7" strokeDasharray="11 6" fill="none"/>}
      {lotNumber&&<text className="devLotNumber" clipPath={'url(#'+clip+')'} x={x} y={y}
        fontSize={Math.min(unit*34,w/2.3,h/2)} textAnchor="middle" dominantBaseline="central"
        fill={unavailable?'#803d17':'#254e3e'} fontWeight="700">{lotNumber[1]}</text>}
    </>:<g fill="none" strokeLinejoin="round" strokeLinecap="round">
      {road&&<><polyline points={points.join(' ')} stroke={ink} strokeWidth={(width??unit*5)+unit*3}/>
        <polyline points={points.join(' ')} stroke={active?'#678982':'#929996'} strokeWidth={width??unit*5}/></>}
      <polyline points={points.join(' ')} stroke={road?'white':ink} strokeWidth={active?4:road?1.5:2.6}
        strokeDasharray={dash[kind]??'7 6'} vectorEffect="non-scaling-stroke"/>
      {!road&&points.map(([a,b],i)=><circle key={i} cx={a} cy={b} r={unit*(active?5:3)}
        fill="white" stroke={ink} strokeWidth={unit*2}/>)}
      {slope!==null&&<text x={points[0][0]} y={points[0][1]-unit*9} fontSize={font} fill={ink} fontWeight="700"
        stroke="#f3f5ec" strokeWidth={unit*5} paintOrder="stroke">{number.format(slope)}%</text>}
      <polyline points={points.join(' ')} stroke="transparent" strokeWidth="12" vectorEffect="non-scaling-stroke"/>
    </g>}
  </g>;
}
// Trial routes replace the source sewer and drive artwork only in this view.
// The proposed offsets and widths have no effect on the saved plan.
function RouteMap({plan,buildings,selected,lines,select}){
  const features=plan.features.filter(f=>['road','lot','retention'].includes(f.kind));
  const focus=selected?[...buildings.get(selected.project).outlines.flat(),
    ...lines.filter(line=>line.lot===selected.id).flatMap(line=>line.points)]:null;
  return <PlanMap {...{plan,buildings,selected,features,lines,focus}} farm topo missing={new Set()}
    select={id=>select(features.find(f=>f.id===id&&f.kind==='lot')?.id)}/>;
}
function Routes({lines,unit}){
  return <g className="trialRoutes" pointerEvents="none" stroke="var(--route)" fill="none" strokeLinejoin="round">
    {lines.map(({points,id,kind,label})=>{
      const width={drive:12,walk:4,main:unit*3.5,trunk:unit*3.5}[kind]??unit*2.75;
      const area=kind==='court'||kind==='basin';
      return <g key={id}>
        <title>{label}</title>
        <polyline points={points.join(' ')} stroke="#fff" strokeWidth={width+unit*2}/>
        <polyline points={points.join(' ')} strokeWidth={width} fill={area?'var(--route)':'none'} fillOpacity=".29"
          strokeDasharray={kind==='lateral'||kind==='walk'?'8 3':undefined}/>
        {!area&&points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={unit*3.5} fill="white" strokeWidth={2*unit}/>)}
      </g>;
    })}
  </g>;
}
function PlanMap({plan,farm,topo,buildings,features,selected,select,sketch,plot,preview,locked,missing,lines,focus}){
  const [view,setView]=useState(null);
  const drag=useRef(null);
  const ratio=lines?1:1.45;
  const full=useMemo(()=>frame(plan.features.length?plan.features.flatMap(f=>f.points):blank,farm?1.07:1.18,ratio),[plan,farm,ratio]);
  const {x,y,size}=view??(focus?frame(focus,1.46,ratio):full);
  const unit=size/(lines?720:1050),height=size/ratio;
  const step=10**Math.floor(Math.log10(size/6));
  const scale=step*(size/step>=20?2:1);
  const draft=preview??sketch?.points;
  function fit(){
    // Fit on request only. Moving the frame between taps would move the next corner.
    setView(draft?.length>=2?frame([...plan.features.flatMap(f=>f.points),...draft],1.18):full);
  }
  const ordered=features.slice().sort((a,b)=>kinds.indexOf(a.kind)-kinds.indexOf(b.kind));
  function zoom(factor){setView({x,y,size:Math.max(.01,Math.min(500000,size*factor))})}
  function down(event){
    if(event.button!==0)return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current={x:event.clientX,y:event.clientY,scale:event.currentTarget.getScreenCTM().a,
      id:event.target.closest('[data-feature]')?.dataset.feature,cx:x,cy:y};
  }
  function move(event){
    const d=drag.current;
    if(!d)return;
    const dx=event.clientX-d.x,dy=event.clientY-d.y;
    if(Math.abs(dx)+Math.abs(dy)>5){
      d.moved=true;
      setView({x:d.cx-dx/d.scale,y:d.cy-dy/d.scale,size});
    }
  }
  function up(event){
    const d=drag.current;
    drag.current=null;
    if(!d||d.moved)return;
    if(sketch){
      const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(event.currentTarget.getScreenCTM().inverse());
      plot([Math.round(p.x),Math.round(p.y)]);
    }else if(!locked)select(d.id);
  }
  return <div className="devCanvas">
    <svg className="devDrawing" viewBox={[x-size/2,y-height/2,size,height].join(' ')}
      role="img" aria-label={lines?"Proposed routes. Select a lot for detail.":"Neighborhood site plan. Use the feature list for details."}
      data-draw={!!sketch} onPointerDown={down} onPointerUp={up} onPointerMove={move} onPointerCancel={()=>{drag.current=null}}>
      <defs>
        <pattern id="devGrid" patternUnits="userSpaceOnUse" width={scale/2} height={scale/2}>
          <path d={'M0 '+scale/2+'V0H'+scale/2} fill="none" stroke="#cfdad0" strokeWidth={unit}/>
        </pattern>
        <pattern id="basin" width={unit*10} height={unit*10} patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect width={unit*10} height={unit*10} fill="#c0e4eb"/>
          <path d={'M0 0V'+unit*10} stroke="#81bdcd" strokeWidth={2*unit}/>
        </pattern>
      </defs>
      <rect x={x-size*3} y={y-size*3} width={size*6} height={size*6} fill="url(#devGrid)"/>
      {farm&&<polygon points={farmBoundary.join(' ')} fill="#f9f8ef" stroke="#456453" strokeWidth={unit*2} pointerEvents="none"/>}
      {topo&&<TerrainLayer/>}
      {ordered.map(f=><Shape farm={farm} proposal={!!lines} topo={topo} key={f.id} feature={f} active={selected?.id===f.id} unit={unit} unavailable={missing.has(f.id)}/>)}
      {farm&&features.filter(isFarmLot).map(f=>{
        const build=buildings.get(f.project);
        const outlines=build?build.outlines:[farmEnvelopes[f.id]];
        return outlines?.map((points,i)=><polygon key={f.id+'-'+i} data-feature={f.id} className={build?'placedHome':''}
          points={points.join(' ')} fill="#225942" stroke="white" strokeWidth={build?1:3}><title>{f.name}</title></polygon>);
      })}
      {lines&&<Routes {...{lines,unit}}/>}
      {draft&&<g stroke="#094537" strokeWidth={unit*3}>
        <polyline points={draft.join(' ')} fill="none" strokeDasharray={unit*7}/>
        {draft.map(([a,b],i)=><circle key={i} cx={a} cy={b} r={unit*5} fill="white"/>)}
      </g>}
      <g transform={'translate('+(x-size*.47)+' '+(y+height*.465)+')'} pointerEvents="none">
        <rect x={-8*unit} y={-28*unit} width={Math.max(scale,95*unit)+16*unit} height={37*unit} rx={4*unit} fill="#fff" opacity=".94"/>
        <path d={'M0 '+(-5*unit)+'V0H'+scale+'v'+(-5*unit)} stroke="#324e48" strokeWidth={unit*2} fill="none"/>
        <text fontSize={unit*15} y={-9*unit} fill="#29463d">{scale} ft</text>
      </g>
    </svg>
    <div className="devNorth" aria-hidden="true">N<svg viewBox="0 0 24 32"><path d="M12 0 1 30 12 23Z" fill="currentColor"/><path d="M12 0 23 30 12 23Z" fill="#a5bbb2"/></svg></div>
    <div className="devZoom">
      <button aria-label="Zoom in" onClick={()=>zoom(.65)}><Plus/></button>
      <button aria-label="Zoom out" onClick={()=>zoom(1.5)}><Minus/></button>
      <button aria-label="Fit plan" title="Fit plan and pending points" onClick={fit}><Scan/></button>
      {selected&&<button aria-label="Zoom to selection" title="Zoom to selection" onClick={()=>setView(focus?null:frame(selected.points,1.8))}><Focus/></button>}
    </div>
  </div>;
}

function FeatureIndex({farm,features,projects,select,query,search,filter,setFilter,missing}){
  const catalog=new Map(farmHouses.map(c=>[c.id,c]));
  const designs=new Map(projects.map(row=>[row.project,catalog.get(row.concept)]));
  const rows=features.filter(f=>(!filter||f.kind===filter)&&(f.name+' '+layers[f.kind].label+' '+(designs.get(f.project)?.name??'')).toLowerCase().includes(query.toLowerCase().trim()));
  return <div className="devIndex">
    <div className="devFind">
      <label><Search/><input aria-label="Find a lot or utility" placeholder="Find a lot or utility" type="search"
        value={query} onChange={e=>search(e.target.value)}/></label>
      <select aria-label="Filter feature list" className="control" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="">All visible layers</option>
        {kinds.map(k=><option key={k} value={k}>{layers[k].label}</option>)}
      </select>
    </div>
    {!rows.length&&<p>No matching features on visible layers.</p>}
    {kinds.map(kind=>{
      const group=rows.filter(f=>f.kind===kind);
      return group.length>0&&<section key={kind}>
        <h4>{layers[kind].label} · {group.length}</h4>
        {group.map(f=>{
          const design=designs.get(f.project);
          const {area,length,slope}=analyzeFeature(f);
          const summary=area!==null?measure(area,farm)+' ft²':measure(length,farm)+' ft';
          return <button key={f.id} onClick={()=>select(f.id)}>
            {design&&<img className="lotPhoto" src={design.image} alt=""/>}
            <span>{f.name}{design&&<small>{design.name}</small>}</span>{missing.has(f.id)?<Unlink aria-label="Home unavailable"/>:f.project&&<House aria-label="Linked home"/>}
            {!design&&<small>{slope===null?summary:number.format(slope)+'%'}</small>}<ChevronRight/>
          </button>;
        })}
      </section>;
    })}
  </div>;
}

function Rename({plan,finish}){
  const [name,set]=useState(plan.name),[error,fail]=useState('');
  return <form className="devRename" onSubmit={e=>{
    e.preventDefault();
    try{finish(validateDevelopment({...plan,name:name.trim()}))}catch(err){fail(err.message)}
  }}>
    <input aria-label="Development name" className="control" required maxLength={developmentLimits.name}
      value={name} onChange={e=>set(e.target.value)}/>
    <button className="primary">Rename</button>
    <button type="button" className="outline" onClick={()=>finish(plan)}>Cancel</button>
    {error&&<p role="alert">{error}</p>}
  </form>;
}

// BF-DEVELOPMENT. Read only linked, listed farm projects. Stale requests
// cannot put a previous revision or an unlinked building back on this map.
function useBuildings(plan,projects,readHome){
  const [saved,store]=useState(new Map());
  const ids=new Set(plan.features.filter(isFarmLot).map(l=>l.project));
  const key=JSON.stringify(projects.filter(r=>ids.has(r.project)).map(r=>[r.project,r.rev]));
  useEffect(()=>{
    const rows=JSON.parse(key);
    if(!rows.length)return;
    let active=true;
    Promise.all(rows.map(async ([id,rev])=>{
      try{
        const data=await readHome(id);
        return [id,{...data,listed:rev}];
      }catch{return [id,{listed:rev}]}
    })).then(entries=>{if(active)store(new Map(entries))});
    return ()=>{active=false};
  },[key,readHome]);
  return useMemo(()=>{
    const result=new Map();
    for(const [id,rev] of JSON.parse(key)){
      const home=saved.get(id);
      const lot=plan.features.find(f=>f.project===id);
      const row=home?.listed===rev?home:{};
      // Use an envelope only after confirming the template has no site inputs.
      if(row.rev&&!row.observed&&!row.model)continue;
      result.set(id,{...row,outlines:row.observed?null:row.model&&farmModelOutlines(lot,row.p,row.model)});
    }
    return result;
  },[saved,plan,key]);
}

export default function Development({value,readHome,project,projects,change,lock,busy,onCreate,onOpen,initial,revision,download,observed}){
  const example=useMemo(sampleDevelopment,[]);
  const plan=value??example;
  const [hidden,hide]=useState([]),[id,pick]=useState(initial),[kind,choose]=useState('lot');
  const [sketch,draw]=useState(null),[draft,setDraft]=useState(null),[preview,show]=useState(null);
  const [renaming,rename]=useState(false),[editing,onEditing]=useState(false);
  const [query,search]=useState(''),[filter,setFilter]=useState('');
  const [problem,warn]=useState('');
  const rail=useRef(null);
  const locked=!!(sketch||draft||editing||renaming);
  useEffect(()=>{lock(locked);return()=>lock(false)},[locked,lock]);
  const features=useMemo(()=>plan.features.filter(f=>!hidden.includes(f.kind)),[plan,hidden]);
  // BF-DEVELOPMENT. A backup carries IDs only. Never look up an unlisted home.
  const missing=useMemo(()=>{
    const available=new Set(projects.map(row=>row.project));
    available.delete(project);
    return new Set(plan.features.filter(f=>f.project&&!available.has(f.project)).map(f=>f.id));
  },[plan,project,projects]);
  const farm=plan.features.some(isFarmLot);
  const buildings=useBuildings(plan,projects,readHome);
  const [study,compare]=useState('plan');
  const proposed=farm&&study!=='plan';
  const [terrain,setTopo]=useState(true);
  const topo=farm&&terrain;
  const illustrative=plan.features.some(f=>f.id.startsWith('example-'));
  const selected=features.find(f=>f.id===id);
  const current=draft??selected;
  const build=buildings.get(current?.project);
  function select(next){
    pick(next);
    rail.current.scrollTop=0;
  }
  function update(next){
    setDraft(null);show(null);
    const others=plan.features.filter(f=>f.id!==id);
    const features=next&&selected?plan.features.map(f=>f.id===id?next:f):next?[...others,next]:others;
    change({...plan,features});
    select(next?.id);
  }
  function begin(){
    select(null);
    hide(hidden.filter(k=>k!==kind));
    draw({kind,points:[]});
  }
  function plot(p){
    if(sketch.points.length>=developmentLimits.points){warn('Use up to 64 points.');return}
    if(p.some(v=>Math.abs(v)>developmentLimits.coordinate)){warn('Choose a point within 100,000 ft of the origin.');return}
    warn('');
    draw({...sketch,points:[...sketch.points,p]});
  }
  function finish(manual){
    const points=manual?Array.from({length:polygon(kind)?3:2},()=>[null,null]):sketch.points;
    setDraft({kind,points,id:'',name:'',notes:'',...layers[kind].fields});
    show(manual?null:points);
    draw(null);warn('');
  }
  return <section className="development" data-farm={farm} aria-label="Neighborhood plan" inert={busy?true:undefined}>
    <div className="devHead">
      {renaming?<Rename plan={plan} finish={next=>{change(next);rename(false)}}/>:<div>
        <span className="caps">{farm?<><a href="https://bakerjamesfarm.com/development/sewer/" target="_blank" rel="noreferrer">Municipal sewer loop</a> · Concept plan</>:!value?'Example neighborhood':illustrative?'Neighborhood / PUD · Example data':'Neighborhood / PUD'}</span>
        <h2>{plan.name}{value&&<button disabled={locked} className="icon" aria-label="Rename development" onClick={()=>rename(true)}><SquarePen/></button>}</h2>
      </div>}
      {!value?<div className="wsRow">
        <button className="outline" onClick={()=>{select(null);hide([]);search('');setFilter('');change(emptyDevelopment())}}>Start blank</button>
        <button className="primary" onClick={()=>change(example)}>Use example</button>
      </div>:sketch?<div className="wsRow">
        <button className="outline" disabled={!sketch.points.length} aria-label="Undo point"
          onClick={()=>{warn('');draw({...sketch,points:sketch.points.slice(0,-1)})}}><Undo2/></button>
        <button className="outline" onClick={()=>{warn('');draw(null)}}>Cancel</button>
        <button className="primary" disabled={sketch.points.length<(polygon(kind)?3:2)} onClick={()=>finish(false)}><Check/>Finish drawing</button>
      </div>:!locked&&!proposed&&<div className="wsRow">
        <select className="control" aria-label="Feature type" value={kind} onChange={e=>choose(e.target.value)}>
          {kinds.map(k=><option key={k} value={k}>{layers[k].label}</option>)}
        </select>
        <button className="primary" disabled={plan.features.length>=developmentLimits.features} onClick={begin}><Plus/>Draw</button>
      </div>}
    </div>
    {farm&&<div className="optionNav" role="group" aria-label="Site views">
      {Object.entries({plan:'Plan',access:'Access',drainage:'Drainage',sewer:'Sanitary'}).map(([key,label])=>
        <button key={key} disabled={locked} aria-pressed={study===key} onClick={()=>compare(key)}>{label}</button>)}
    </div>}
    {proposed?<CivilOptions {...{plan,buildings,revision,download,observed,onOpen}} kind={study} lot={id} pick={pick} MapView={RouteMap}/>:<>
    <div className="devStrip">
    {farm&&!sketch&&<MapMode {...{topo,setTopo}}/>}
    {sketch?<div className="devInstructions" role="status">
      <span>{problem||'Tap the map to place points in order. Drag to pan. Snaps to whole feet.'} · {sketch.points.length} points</span>
      <button className="textlink" disabled={!!sketch.points.length} onClick={()=>finish(true)}>Enter coordinates</button>
    </div>:<Layers {...{plan,farm,hidden,locked,missing}} toggle={k=>{
      if(selected?.kind===k)select(null);
      hide(hidden.includes(k)?hidden.filter(x=>x!==k):[...hidden,k]);
    }}/>}
    </div>
    {missing.size>0&&<p className="devUnavailable" role="status">Unavailable home links · {missing.size}. Edit the affected lots to relink them.</p>}
    <div className="devBoard">
      <PlanMap key={String(!!value)} {...{plan,farm,topo,buildings,features,selected,select,sketch,plot,preview,locked,missing}}/>
      <aside ref={rail} className="devRail" aria-label="Plan features" inert={renaming}>
        {current?<DevelopmentEditor farm={farm} key={current.id||current.kind} feature={current} readOnly={!value}
          {...{plan,project,projects,onOpen,onCreate,onEditing}} onPreview={show} onSave={update}
          terrain={isFarmLot(current)&&(build?.observed?
            <p role="status">House survey on file. Open the house and select Survey &amp; civil to review its inputs. The regional contours are illustrative.</p>:
            build&&!build.model?
            <p role="status">{build.listed?'House model unavailable. Reopen the plan to retry.':'Loading house footprint…'}</p>:
            <TerrainStudy key={build?.rev} lot={current} house={build?.p} model={build?.model} apply={padZ=>update({...current,padZ})}/>)}
          onDelete={()=>update(null)} onCancel={()=>{setDraft(null);select(null)}}/>:
          sketch?<div className="devSketch">
            <h3>{layers[kind].label}</h3>
            <p>East / south offsets in feet. {polygon(kind)?'Place at least three corners. The outline closes automatically.':'Place at least two points.'}</p>
            <ol>{sketch.points.map(([a,b],i)=><li key={i}>{a}, {b}</li>)}</ol>
          </div>:<FeatureIndex {...{farm,features,projects,select,query,search,filter,setFilter,missing}}/>}
      </aside>
    </div>
    {farm&&!sketch&&<div className="planAudit">
      <FarmAreas plan={plan}/>
      <CorridorReview {...{plan,buildings,locked}} inspect={id=>{hide(hidden.filter(k=>k!=='lot'));select(id)}}/>
    </div>}
    <p className="devNoteLine">{farm&&'Source routes only. Compare proposed connections in Access, Drainage and Sanitary. '}Local feet · East and south · Totals include hidden layers. Verify the boundary and elevations.</p>
    </>}
  </section>;
}
