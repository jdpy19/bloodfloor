'use client';
import {cloneElement,useEffect,useMemo,useState} from 'react';
import {Download,Minus,Plus,Scan,SquarePen,ClipboardList,FileText} from 'lucide-react';
import {reviewSheets,documentSet} from '../drawings/documents.js';
import {farmCoordination} from '../domain/farmCoordination.js';
import WallStudy from './wall-study.jsx';
import HousePlan,{area,inches,feet} from './house-plan.jsx';
import {BuildingOptions} from './design-options.jsx';
import './house-desk.css';

const schedules={
  rooms:['Rooms',['Level','Room','Inside dimensions','Zone area','Doors / passages','Windows','Route']],
  walls:['Walls',['Level','Side','Assembly','Run','Thickness','Start X, Y','End X, Y','Chain from wall start · gaps and openings']],
  openings:['Openings',['Level','Type','Wall','Offset','Width × height','Sill / head','Room IDs','Proposed detail']],
  members:['Framing',['Level','Type','Axis','Run','Base','Width × depth','Count','Spacing','Case · support span','Specification']],
  footings:['Footings',['Level','Axis','Length','Base','Width','Depth','Specification']],
  assemblies:['Assemblies',['Component','Thickness','Proposed specification']]
};
const size=v=>v===null?'TBD':inches(v);
const pair=(x,y)=>inches(x)+' × '+inches(y);
const station=(x,y)=>inches(x)+', '+inches(y);
const names=ids=>ids.join(', ')||'—';
function values(kind,r,beams){
  switch(kind){
    case 'rooms':return [r.level,r.name,pair(r.w,r.d),area(r.areaSqFt),names(r.doors),names(r.windows),r.access?'Traced':'Check'];
    case 'walls':return [r.level,r.side,r.assembly,inches(r.length),inches(r.thickness),station(r.x,r.y),station(r.endX,r.endY),
      r.chain.map(c=>(c.id?c.id+' ':'')+inches(c.length)).join(' · ')];
    case 'openings':return [r.level,r.type,r.host,inches(r.offset),pair(r.w,r.h),inches(r.sill)+' / '+inches(r.head),names(r.rooms),r.detail];
    case 'members':return [r.level,r.type,r.axis,inches(r.length),inches(r.z),size(r.width)+' × '+size(r.depth),r.count,
      r.count>1?inches(r.spacing):'—',names(beams.filter(b=>b.member===r.id).map(b=>b.id+' · '+(b.span===null?'TBD':b.span+' ft'))),r.spec];
    case 'footings':return [r.level,r.axis,inches(r.length),size(r.base),size(r.width),size(r.depth),r.spec];
    case 'assemblies':return [r.name,inches(r.thickness),r.spec];
  }
}

function Schedules({coord,model,edit,beams}){
  const [kind,choose]=useState('rooms');
  const rows={...coord,members:model.members,assemblies:model.assemblies,footings:coord.foundation.footings}[kind];
  return <section className="hdSchedules">
    <div className="hdButtons">{Object.entries(schedules).map(([k,[name]])=>
      <button key={k} aria-pressed={kind===k} onClick={()=>choose(k)}>{name}</button>)}</div>
    <p>Select an ID to edit its model object. {kind==='members'?
      'Run is the modeled length. Confirm clear spans, end bearings, material and load cases separately.':
      'Verify dimensions, rough openings and door handing before ordering.'}</p>
    <div className="hdTable" tabIndex={0} role="region" aria-label={schedules[kind][0]+' schedule'}>
      <table><thead><tr><th>ID</th>{schedules[kind][1].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r=><tr key={r.id}>
          <th><button onClick={()=>edit(kind==='rooms'?'spaces':kind,r)}>{r.id} <SquarePen/></button></th>
          {values(kind,r,beams).map((v,i)=><td key={i}>{v}</td>)}
        </tr>)}</tbody></table>
    </div>
    <small>{coord.limits} A signed gap can indicate stacked openings. Check sill and head heights.</small>
  </section>;
}

function Review({coord,report,go,reference,register}){
  return <section className="hdReview">
    <h3>Design coordination</h3>
    <button className="textlink" onClick={register}><ClipboardList/>Open review register · G002</button>
    <p><b>{reference.name} · Original design assumptions</b> {reference.assumptions}</p>
    <p>Check the project boundary, entrances, service routes and grading with the site designer. This house uses local axes. Its placement does not establish access.</p>
    <div className="hdChecks">
      <div><h4>Model coordination</h4>
        {coord.issues.map(({code,id,message},i)=><p key={i}><b>{id||code}</b> {message}</p>)}
        <p>{coord.foundation.count} footing runs · {coord.foundation.incomplete} incomplete · {feet(coord.foundation.lengthIn)} total length</p>
        <p>{coord.framing.incomplete} of {coord.framing.count} framing rows need member sizes.</p>
        {coord.porchSupport&&<p><b>Porch supports</b> · {coord.porchSupport.message}</p>}
        <small>Confirm bearing, reinforcement, foundation elevations and stair clearances. A modeled route does not establish egress.</small>
        <button className="textlink" onClick={()=>go('engineering')}>Engineering</button>
      </div>
      <div><h4>Building checks</h4>
        {report.model.checks.map(check=><div className="hdCheck" key={check.id}>
          <span>{check.id} · {check.title}</span><strong data-state={check.state}>{check.state}</strong>
        </div>)}
        <button className="textlink" onClick={()=>go('overview')}>All findings and evidence</button>
      </div>
      <div><h4>Documents and release</h4>
        <p>Obtain the current survey and grading plan. Coordinate foundations, framing and load paths with the floor plans. Confirm door, window, stair and MEP details.</p>
        <p>Attach the reviewed sets to this revision. Resolve the applicable permit and inspection requirements before field use.</p>
        <button className="textlink" onClick={()=>go('plans')}>Plan room</button>
        <button className="textlink" onClick={()=>go('code')}>Code review</button>
      </div>
    </div>
  </section>;
}

function RoomDetails({rooms,selected,select,edit,inspect}){
  const room=rooms.find(r=>r.id===selected)??rooms[0];
  if(!room)return <p>No room zones on this level.</p>;
  return <div className="hdRoom">
    <label>Inspect room<select className="control" value={room.id} onChange={e=>select(e.target.value)}>
      {rooms.map(r=><option key={r.id} value={r.id}>{r.id} · {r.name}</option>)}</select></label>
    <dl>
      <div><dt>Inside zone</dt><dd>{feet(room.w)} × {feet(room.d)}</dd></div>
      <div><dt>Area</dt><dd>{area(room.areaSqFt)}</dd></div>
      {[['Doors / passages',room.doors],['Windows',room.windows]].map(([label,ids])=>
        <div key={label}><dt>{label}</dt><dd>{ids.length?ids.map(id=>
          <button key={id} className="hdTag" aria-label={'Inspect '+id+' on wall'} onClick={()=>inspect(id)}>{id}</button>):'—'}</dd></div>)}

    </dl>
    <button className="textlink" onClick={()=>edit('spaces',room)}>Edit room</button>
  </div>;
}

// BF-DEVELOPMENT. Every floor, sheet, schedule and export below reads the
// same revision of the object model. Artwork never supplies measurements.
export default function HouseDesk({d,reference,editor,identity,page,setPage,open,go,download,report}){
  const model=d.work.model;
  const {hash,name,revision}=identity;
  const coord=useMemo(()=>farmCoordination(model),[model]);
  const {concept,lot,placement}=identity;
  const sheets=useMemo(()=>reviewSheets(model,{hash,name,revision,concept,lot,placement}),[model,hash,name,revision,concept,lot,placement]);
  const conflicts=coord.issues.filter(i=>i.code!=='footings');
  const [opening,inspect]=useState('');
  // A1 sheets follow elevation order. The G registers can span multiple pages.
  const plans=sheets.filter(s=>s.code.startsWith('A1'));
  const sheet=sheets.find(s=>s.code===page)??plans[0];
  const level=coord.levels[plans.indexOf(sheet)];
  const [mode,setMode]=useState(level?'plan':'sheets');
  const [focus,target]=useState(),[selected,select]=useState(''),[zoom,scale]=useState(100);
  const rooms=level?coord.rooms.filter(r=>r.level===level.id):[];
  const totals=coord.totals;
  const plan=mode==='plan'&&!!level;
  function switchView(next,code){
    scale(100);setMode(next);select('');target(undefined);
    if(code)setPage(code);
  }
  function edit(kind,row){
    const floor=coord.levels.findIndex(l=>l.id===row.level);
    switchView('editor',floor<0?sheet.code:plans[floor].code);
    target({kind,id:row.id});
  }
  useEffect(()=>{if(sheet.code!==page)setPage(sheet.code)},[page,sheet.code,setPage]);
  return <section className="houseDesk" aria-label="House construction study">
    <div className="hdTitle">
      <div><h2>{reference.name}</h2><p>{reference.material}</p></div>
      <div className="hdNumbers">
        <span><b>{area(totals.enclosedSqFt)}</b>Gross enclosed</span>
        <span><b>{area(totals.porchSqFt)}</b>Porch</span>
        <span><b>{totals.rooms}</b>Room zones</span>
      </div>
    </div>
    {conflicts.length>0&&<div className="hdFlag" role="status">
      <span><b>Coordination needed · {conflicts.length}</b> {conflicts[0].message}</span>
      <button onClick={()=>switchView('review')}>Review findings</button>
    </div>}
    <div className="hdTabs hdButtons" role="group" aria-label="House views">
      {coord.levels.map((l,i)=><button key={l.id} onClick={()=>switchView('plan',plans[i].code)}
        aria-pressed={plan&&level===l}>{l.name}</button>)}
      <button aria-pressed={mode==='options'} onClick={()=>switchView('options')}>Design options</button>
      <button aria-pressed={mode==='sheets'||mode==='plan'&&!plan} onClick={()=>switchView('sheets',sheet.code)}>Drawings</button>
      <button onClick={()=>switchView('sheets','G001')}><FileText/>Sheet index</button>
      <button aria-pressed={mode==='schedules'} onClick={()=>switchView('schedules')}>Schedules</button>
      <button aria-pressed={mode==='review'} onClick={()=>switchView('review')}>Construction review</button>
      <button aria-pressed={mode==='editor'} onClick={()=>switchView('editor')}><SquarePen/>Edit model</button>
    </div>
    {mode==='options'?<BuildingOptions {...{d,identity,download}}/>:
      mode==='editor'?cloneElement(editor,{focus,initialSheet:sheet.code}):mode==='schedules'?<Schedules {...{coord,model,edit}} beams={d.work.engineering.beams}/>:
      mode==='review'?<Review {...{coord,report,go,reference}} register={()=>switchView('sheets','G002')}/>:
      mode==='wall'&&coord.openings.some(o=>o.id===opening)?<WallStudy key={hash} {...{coord,edit}} initial={opening} back={()=>setMode('plan')}/>:<div className="hdLayout">
      <div className="hdDrawing">
        <div className="hdTools">
          {plan?<strong>{sheet.code} · {area(level.enclosedSqFt)} enclosed</strong>:
            <select className="control" value={sheet.code} aria-label="Drawing sheet" onChange={e=>switchView('sheets',e.target.value)}>
              {sheets.map(s=><option key={s.code} value={s.code}>{s.code} · {s.title}</option>)}
            </select>}
          <div>
            <button aria-label="Zoom out" disabled={zoom<=100} onClick={()=>scale(zoom-50)}><Minus/></button>
            <button aria-label="Fit drawing" onClick={()=>scale(100)}><Scan/></button><span>{zoom}%</span>
            <button aria-label="Zoom in" disabled={zoom>=400} onClick={()=>scale(zoom+50)}><Plus/></button>
          </div>
        </div>
        <div className="hdPaper" role="region" aria-label="Drawing viewport" tabIndex={0} key={sheet.code+mode}>
          {plan?<div style={{width:zoom+'%',height:zoom+'%'}}><HousePlan {...{model,rooms,select}} level={level.id} selected={selected||rooms[0]?.id}/></div>:
            <div style={{width:zoom+'%',height:zoom+'%'}} dangerouslySetInnerHTML={{__html:sheet.svg}}/>}
        </div>
        <div className="hdCaption">{plan?'Blue marks glazing. Confirm door swings. Dimensions include grouped plate offsets.':'Schematic design · Verify the print bar on scaled views. See G002 for open items.'}</div>
      </div>
      <aside className="hdSide">
        <button className="hdArt" aria-label="View reference elevation study" onClick={()=>open('inspiration')}>
          <img alt={reference.alt} src={reference.image}/><span>View reference</span>
        </button>
        <button className="textlink" onClick={()=>switchView('sheets','A201')}>South elevation</button>
        {plan?<RoomDetails {...{rooms,selected,select,edit}} inspect={id=>{inspect(id);setMode('wall')}}/>:<>
          <h3>{sheet.code} · {sheet.title}</h3>
          <p>Derived from the editable building. The reference painting does not establish dimensions or concealed details.</p>
          <button className="outline" onClick={()=>download(sheet.code+'.svg',sheet.svg,'image/svg+xml')}>Sheet SVG <Download/></button>
        </>}
      </aside>
    </div>}
    {mode!=='options'&&<div className="hdFoot">
      <span>Gross areas include walls and stairs · {coord.foundation.status} · No construction release</span>
      <button className="textlink" onClick={()=>download('coordination.json',JSON.stringify({name,revision,hash,...coord},null,2),'application/json')}><Download/>Coordination JSON</button>
      <button className="primary" onClick={()=>download('drawing-set.html',documentSet(model,identity),'text/html')}><Download/>Printable set</button>
    </div>}
  </section>;
}
