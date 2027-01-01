'use client';
import {useEffect,useState} from 'react';
import {coord} from '../domain/contract.js';
import {formatEngineeringValue as number} from '../domain/engineering.js';
import {inputStatus} from '../domain/inputReview.js';
import './observed-grades.css';

// BF-INPUT. This panel uses the current civil worksheet only. A source
// match compares saved values and never establishes surveyed accuracy.
export default function ObservedGrades({d,report}){
  if(!d.inputs?.some(i=>i.kind==='grades'))return null;
  const data=coord(d).engineering;
  return <section className="observedGrades" aria-label="Recorded elevations">
    <h3>Recorded elevations</h3>
    {report.summary.earthwork?<Study d={d} data={data} report={report}/>:
      <p className="ogHold">Quantities unavailable. {report.summary.earthworkHold||'Check the grade rows for missing values, deleted triangles, overlap or zero area.'}</p>}
  </section>;
}

const codes=['A','B','C'];
const categories={Cut:'#dc975b',Fill:'#78bcd6',Mixed:'#b2a1d3',Unchanged:'#dce4df'};
function category({cut,fill}){
  if(cut>0)return fill>0?'Mixed':'Cut';
  return fill>0?'Fill':'Unchanged';
}

// A single horizontal scale keeps the plan north-up. Only tag the three
// selected vertices, and use the table alone when the markers would touch.
function MapView({grades,results,active,pick}){
  const xs=grades.flatMap(r=>codes.map(k=>r['x'+k])),ys=grades.flatMap(r=>codes.map(k=>r['y'+k]));
  const left=Math.min(...xs),top=Math.min(...ys);
  const w=Math.max(...xs)-left,h=Math.max(...ys)-top;
  const scale=Math.min(416/w,246/h);
  const point=(row,k)=>[235+scale*(row['x'+k]-left-w/2),149+scale*(row['y'+k]-top-h/2)];
  const vertices=codes.map(k=>point(active,k));
  const clear=vertices.every(([x,y],i)=>{
    const [a,b]=vertices[(i+1)%3];
    return Math.hypot(x-a,y-b)>34;
  });
  return <div>
    <svg className="ogPlan" viewBox="0 0 470 298" role="img" aria-label={'Grade triangles, grid north up. '+active.id+' selected.'}>
      {grades.map(r=>{
        const type=category(results[r.id].calculation);
        return <polygon key={r.id} data-grade={r.id} points={codes.map(k=>point(r,k)).join(' ')}
          fill={categories[type]} stroke="#56736d" strokeWidth="1" onClick={()=>pick(r.id)}>
          <title>{r.id} · {type}</title>
        </polygon>;
      })}
      <g pointerEvents="none">
        <polygon points={vertices.join(' ')} fill="none" stroke="#133d32" strokeWidth="4"/>
        {clear&&vertices.map(([x,y],i)=><g key={i}>
          <circle cx={x} cy={y} r="14" fill="#133d32"/>
          <text x={x} y={y+6} textAnchor="middle" fontSize="18" fontWeight="650" fill="white">{codes[i]}</text>
        </g>)}
      </g>
    </svg>
    <div className="ogKey">{Object.entries(categories).map(([label,color])=>
      <span key={label}><i style={{background:color}}/>{label}</span>)}</div>
    <small>Grid north up · {number(w)} × {number(h)} ft extent · Blank areas have no triangles.</small>
  </div>;
}

// The detail view fits only the triangle set. Show its true location against
// the parcel and the same ground plates used by the project review.
function Coverage({site,area,grades}){
  const points=site.poly.concat(...site.rects);
  const xs=points.map(([x])=>x),ys=points.map(([,y])=>y);
  const x=Math.min(...xs),y=Math.min(...ys);
  const width=Math.max(...xs)-x,height=Math.max(...ys)-y,pad=Math.max(width,height)*.04;
  const remainder=Math.max(0,site.area-area);
  return <div className="ogCoverage">
    <svg viewBox={[x-pad,y-pad,width+2*pad,height+2*pad].join(' ')} role="img" aria-label="Parcel, triangle coverage and building footprint, grid north up">
      <polygon points={site.poly.join(' ')} fill="#f5f7f4" stroke="#566862"/>
      {grades.map(r=><polygon key={r.id} points={codes.map(k=>[r['x'+k],r['y'+k]]).join(' ')} fill="#6bb7b0"/>)}
      {site.rects.map((part,i)=><polygon key={i} points={part.join(' ')} fill="none" stroke="#17372e"/>)}
    </svg>
    <div>
      <strong>{number(area)} of {number(site.area)} ft² mapped</strong>
      <small>Unmapped area ≈ {number(remainder)} ft². Quantities cover the green triangles only. The dark outline shows the building footprint.</small>
      {!site.fits&&<p className="ogHold">Check building placement against the parcel.</p>}
    </div>
  </div>;
}

function Study({d,data,report}){
  const {grades,boundary:b}=data;
  const [selection,pick]=useState(''),[review,setReview]=useState(null);
  const active=grades.find(r=>r.id===selection)??grades[0];
  const {area,cut,fill}=report.summary.earthwork;
  useEffect(()=>{
    const records=d.inputs.filter(i=>i.kind==='grades'||i.kind==='boundary');
    let current=true;
    Promise.allSettled(records.map(i=>inputStatus(d,i))).then(checks=>{
      const matches=new Map();
      records.forEach((r,n)=>r.target.split(',').forEach(id=>matches.set(id,checks[n].value==='Matches draft')));
      if(current)setReview({d,ok:matches.get('parcel')&&matches.size===grades.length+1&&grades.every(r=>matches.get(r.id))});
    });
    return ()=>{current=false};
  },[d,grades]);
  const linked=review?.d===d&&review.ok;
  const located=b.east!==null&&b.north!==null;
  const calc=report.results[active.id].calculation;
  return <>
    <div className="ogTotals">
      <span>Triangle area <b>{number(area)} ft²</b></span>
      <span>Cut <b>{number(cut)} yd³</b></span>
      <span>Fill <b>{number(fill)} yd³</b></span>
    </div>
    <Coverage site={report.site} {...{area,grades}}/>
    <div className="ogBody">
      <MapView grades={grades} results={report.results} active={active} pick={pick}/>
      <div>
        <label>Inspect grade triangle
          <select className="control" value={active.id} onChange={e=>pick(e.target.value)}>
            {grades.map(r=><option key={r.id} value={r.id}>{r.id} · {category(report.results[r.id].calculation)} · {r.name}</option>)}
          </select>
        </label>
        <p className="ogCell">{number(calc.area)} ft² · Cut {number(calc.cut)} yd³ · Fill {number(calc.fill)} yd³</p>
        <table>
          <caption>{active.id} · Local offsets and elevations in feet</caption>
          <thead><tr>{['Point','East','South','Existing','Finished'].map(key=><th scope="col" key={key}>{key}</th>)}</tr></thead>
          <tbody>{codes.map(k=><tr key={k}><th scope="row">{k}</th>
            {['x','y','z','f'].map(axis=><td key={axis}>{number(active[axis+k])}</td>)}
          </tr>)}</tbody>
        </table>
        <p>{b.grid||'Grid missing'} · {b.datum||'Datum missing'}<br/>
          {located?'Origin E '+number(b.east)+' ft · N '+number(b.north)+' ft':'Grid origin missing'}</p>
        <small>{active.id} · {active.source||'No worksheet reference'}</small>
      </div>
    </div>
    <p role="status" className={linked?'ogNotice':'ogHold'}>
      {review?.d!==d?'Comparing the worksheet with the source records…':linked?
        'The parcel and grade rows match the recorded inputs.':'Recheck edited, missing or unlinked grade rows, parcel and survey control.'}
      {' '}Current worksheet quantities only. Confirm datum, field accuracy and design limits before use.
    </p>
  </>;
}
