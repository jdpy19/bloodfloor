'use client';
import {cloneElement,useEffect,useMemo,useState} from 'react';
import {Download,Minus,Plus,Scan,SquarePen,ArrowRight,ArrowUpRight} from 'lucide-react';
import {modelSheets,documentSet} from '../drawings/documents.js';
import {farmCoordination} from '../domain/farmCoordination.js';
import HousePlan,{area,inches} from './house-plan.jsx';
import './house-desk.css';

const schedules={
  rooms:['Rooms',['Level','Room','Inside dimensions','Zone area','Doors / passages','Windows','Route']],
  walls:['Walls',['Level','Side','Assembly','Run','Thickness','Start X, Y','End X, Y','Chain from wall start · gaps and openings']],
  openings:['Openings',['Level','Type','Wall','Offset','Width × height','Sill / head','Room IDs','Proposed detail']],
  footings:['Footings',['Level','Axis','Length','Base','Width','Depth','Specification']],
  assemblies:['Assemblies',['Component','Thickness','Proposed specification']]
};
const size=v=>v===null?'TBD':inches(v);
const pair=(x,y)=>inches(x)+' × '+inches(y);
const station=(x,y)=>inches(x)+', '+inches(y);
const names=ids=>ids.join(', ')||'—';
function values(kind,r){
  switch(kind){
    case 'rooms':return [r.level,r.name,pair(r.w,r.d),area(r.areaSqFt),names(r.doors),names(r.windows),r.access?'Traced':'Check'];
    case 'walls':return [r.level,r.side,r.assembly,inches(r.length),inches(r.thickness),station(r.x,r.y),station(r.endX,r.endY),
      r.chain.map(c=>(c.id?c.id+' ':'')+inches(c.length)).join(' · ')];
    case 'openings':return [r.level,r.type,r.host,inches(r.offset),pair(r.w,r.h),inches(r.sill)+' / '+inches(r.head),names(r.rooms),r.detail];
    case 'footings':return [r.level,r.axis,inches(r.length),size(r.base),size(r.width),size(r.depth),r.spec];
    case 'assemblies':return [r.name,inches(r.thickness),r.spec];
  }
}

function Schedules({coord,model,edit}){
  const [kind,choose]=useState('rooms');
  const rows={...coord,assemblies:model.assemblies,footings:coord.foundation.footings}[kind];
  return <section className="hdSchedules">
    <div className="hdButtons">{Object.entries(schedules).map(([k,[name]])=>
      <button key={k} aria-pressed={kind===k} onClick={()=>choose(k)}>{name}</button>)}</div>
    <p>Select an ID to edit its model object. Verify dimensions, rough openings and door handing before ordering.</p>
    <div className="hdTable" tabIndex={0} role="region" aria-label={schedules[kind][0]+' schedule'}>
      <table><thead><tr><th>ID</th>{schedules[kind][1].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r=><tr key={r.id}>
          <th><button onClick={()=>edit(kind==='rooms'?'spaces':kind,r)}>{r.id} <SquarePen/></button></th>
          {values(kind,r).map((v,i)=><td key={i}>{v}</td>)}
        </tr>)}</tbody></table>
    </div>
    <small>{coord.limits} A signed gap can indicate stacked openings. Check sill and head heights.</small>
  </section>;
}

function Review({coord,report,go,reference}){
  return <section className="hdReview">
    <h3>Before construction</h3>
    <p><b>{reference.name} · Original design assumptions</b> {reference.assumptions}</p>
    <p>All dimensions and product choices are proposed. Confirm survey control, soils, structural design, services and permit documents with the responsible professionals.</p>
    <div className="hdChecks">
      <div><h4>Model coordination</h4>
        {coord.issues.map(({code,id,message},i)=><p key={i}><b>{id||code}</b> {message}</p>)}
        <p>{coord.foundation.count} footing runs · {coord.foundation.incomplete} incomplete · {inches(coord.foundation.lengthIn)} total length</p>
        <small>Confirm bearing, frost protection, reinforcement and foundation elevations. A modeled route does not establish egress.</small>
        <button className="textlink" onClick={()=>go('engineering')}>Engineering <ArrowRight/></button>
      </div>
      <div><h4>Building checks</h4>
        {report.model.checks.map(check=><div className="hdCheck" key={check.id}>
          <span>{check.id} · {check.title}</span><strong data-state={check.state}>{check.state}</strong>
        </div>)}
        <button className="textlink" onClick={()=>go('overview')}>All findings and evidence <ArrowRight/></button>
      </div>
      <div><h4>Documents and release</h4>
        <p>Obtain the current survey and grading plan. Coordinate foundations, framing and load paths with the floor plans. Confirm door, window, stair and MEP details.</p>
        <p>Attach the reviewed sets to this revision. Resolve the applicable permit and inspection requirements before field use.</p>
        <button className="textlink" onClick={()=>go('plans')}>Plan room <ArrowRight/></button>
        <button className="textlink" onClick={()=>go('code')}>Code review <ArrowRight/></button>
      </div>
    </div>
  </section>;
}

function RoomDetails({rooms,selected,select,edit}){
  const room=rooms.find(r=>r.id===selected)??rooms[0];
  if(!room)return <p>No room zones on this level.</p>;
  return <div className="hdRoom">
    <label>Inspect room<select className="control" value={room.id} onChange={e=>select(e.target.value)}>
      {rooms.map(r=><option key={r.id} value={r.id}>{r.id} · {r.name}</option>)}</select></label>
    <dl>
      <div><dt>Inside zone</dt><dd>{pair(room.w,room.d)}</dd></div>
      <div><dt>Area</dt><dd>{area(room.areaSqFt)}</dd></div>
      <div><dt>Doors / passages</dt><dd>{names(room.doors)}</dd></div>
      <div><dt>Windows</dt><dd>{names(room.windows)}</dd></div>
    </dl>
    <button className="textlink" onClick={()=>edit('spaces',room)}>Edit room <ArrowUpRight/></button>
  </div>;
}

// BF-DEVELOPMENT. Every floor, sheet, schedule and export below reads the
// same revision of the object model. Artwork never supplies measurements.
export default function HouseDesk({d,reference,editor,identity,page,setPage,open,go,download,report}){
  const model=d.work.model;
  const {hash,name,revision}=identity;
  const coord=useMemo(()=>farmCoordination(model),[model]);
  const sheets=useMemo(()=>modelSheets(model,{hash,name,revision}),[model,hash,name,revision]);
  // The drawing set starts with one floor plan per level, in elevation order.
  const sheet=sheets.find(s=>s.code===page)??sheets[0];
  const level=coord.levels[sheets.indexOf(sheet)];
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
    switchView('editor',floor<0?sheet.code:sheets[floor].code);
    target({kind,id:row.id});
  }
  useEffect(()=>{if(sheet.code!==page)setPage(sheet.code)},[page,sheet.code,setPage]);
  return <section className="houseDesk" aria-label="House construction study">
    <div className="hdTitle">
      <div><h2>{reference.name}</h2><p>{reference.material} · Proposed design</p></div>
      <div className="hdNumbers">
        <span><b>{area(totals.enclosedSqFt)}</b>Enclosed plates</span>
        <span><b>{area(totals.porchSqFt)}</b>Porch</span>
        <span><b>{totals.openings}</b>Openings</span>
      </div>
    </div>
    <div className="hdTabs hdButtons" role="group" aria-label="House views">
      {coord.levels.map((l,i)=><button key={l.id} onClick={()=>switchView('plan',sheets[i].code)}
        aria-pressed={plan&&level===l}>{l.name}</button>)}
      <button aria-pressed={mode==='sheets'||mode==='plan'&&!plan} onClick={()=>switchView('sheets',sheet.code)}>Drawings · {sheets.length}</button>
      <button aria-pressed={mode==='schedules'} onClick={()=>switchView('schedules')}>Schedules</button>
      <button aria-pressed={mode==='review'} onClick={()=>switchView('review')}>Construction review</button>
      <button aria-pressed={mode==='editor'} onClick={()=>switchView('editor')}><SquarePen/>Edit model</button>
    </div>
    {mode==='editor'?cloneElement(editor,{focus,initialSheet:sheet.code}):mode==='schedules'?<Schedules {...{coord,model,edit}}/>:
      mode==='review'?<Review {...{coord,report,go,reference}}/>:<div className="hdLayout">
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
        <div className="hdCaption">{plan?'Select a room to label its openings. Blue marks glazing. Dashed lines mark doors with handing to verify. Dimensions are proposed.':'Use the printed scale check. Review open items before field use.'}</div>
      </div>
      <aside className="hdSide">
        <button className="hdArt" aria-label="View reference elevation study" onClick={()=>open('inspiration')}>
          <img alt={reference.alt} src={reference.image}/><span>View reference <ArrowUpRight/></span>
        </button>
        <button className="textlink" onClick={()=>switchView('sheets','A201')}>South elevation <ArrowRight/></button>
        {plan?<RoomDetails {...{rooms,selected,select,edit}}/>:<>
          <h3>{sheet.code} · {sheet.title}</h3>
          <p>Derived from the editable building. The reference painting does not establish dimensions or concealed details.</p>
          <button className="outline" onClick={()=>download(sheet.code+'.svg',sheet.svg,'image/svg+xml')}>Sheet SVG <Download/></button>
        </>}
      </aside>
    </div>}
    <div className="hdFoot">
      <span>Proposed dimensions · {coord.foundation.status} · No construction release</span>
      <button className="textlink" onClick={()=>download('coordination.json',JSON.stringify({name,revision,hash,...coord},null,2),'application/json')}><Download/>Coordination JSON</button>
      <button className="primary" onClick={()=>download('drawing-set.html',documentSet(model,identity),'text/html')}><Download/>Printable set</button>
    </div>
  </section>;
}
