'use client';
import {useState} from 'react';
import {inches,feet} from './house-plan.jsx';

// BF-DEVELOPMENT. Unfold the wall in increasing model station order.
// Each opening uses its saved host offset and level-relative sill.
// Wall height is a reference only. A gable cut needs a roof section.
export default function WallStudy({coord,initial,edit,back}){
  const [id,pick]=useState(initial);
  const active=coord.openings.find(o=>o.id===id);
  const wall=coord.walls.find(w=>w.id===active.host);
  const level=coord.levels.find(l=>l.id===wall.level);
  const rows=coord.openings.filter(o=>o.host===wall.id);
  const width=Math.max(wall.length,...rows.map(o=>o.end));
  const height=Math.max(level.height,...rows.map(o=>o.head));
  const scale=Math.min(730/width,288/height);
  const start=74,base=360,end=start+wall.length*scale,top=base-level.height*scale;
  const left=start+active.offset*scale,right=start+active.end*scale;
  const direction=wall.axis==='X'?'east':'south';
  return <section className="hdWall" aria-label="Wall and opening detail">
    <header>
      <div><h3>{wall.id} · {level.name} · {wall.side}</h3>
        <p>Stations increase {direction} from the wall start. The vertical datum is this floor.</p></div>
      <button className="outline" onClick={back}>Return to plan</button>
    </header>
    <div className="hdLayout">
      <div className="hdUnfold">
        <div role="region" tabIndex={0} aria-label="Wall elevation drawing">
          <svg viewBox="0 0 940 450" role="img" aria-label={wall.id+' in station order with '+id+' selected'}>
            <rect x={start} y={top} width={wall.length*scale} height={level.height*scale} fill="#f4f4ed" stroke="#3e564f" strokeWidth="2"/>
            {rows.map(o=><g key={o.id} data-aperture={o.id} onClick={()=>pick(o.id)}>
              <title>{o.id} · {o.type} · {inches(o.w)} × {inches(o.h)}</title>
              <rect x={start+o.offset*scale} y={base-o.head*scale} width={o.w*scale} height={o.h*scale}
                fill={o===active?'#addbd2':'white'} stroke={o===active?'#0f544a':'#4b6964'} strokeWidth="2"/>
              <text x={start+(o.offset+o.w/2)*scale} y={base-(o.sill+o.h/2)*scale+5}
                fontWeight="700" textAnchor="middle" fontSize={Math.min(17,o.w*scale/(o.id.length*.75))}>{o.id}</text>
            </g>)}
            <g fill="none" stroke="#285751" strokeWidth="1.5">
              <path d={'M'+left+' '+(base-active.head*scale)+'V39m-4 8l8 -8m-4 4H'+right+'m-4 4l8 -8m-4 0V'+(base-active.head*scale)}/>
              <path d={'M'+start+' '+base+'V407m-5 -2l10 -10m-5 5H'+end+'m-5 5l10 -10m-5 12V'+base}/>
              {[active.head,active.sill].map((z,i)=><path key={i} d={'M'+right+' '+(base-z*scale)+'H820'} strokeDasharray="5 4"/>)}
              <path d={'M60 '+base+'H820M55 '+top+'H'+start}/>
            </g>
            <g textAnchor="middle" fontSize="16" fontWeight="650">
              <text x={(left+right)/2} y="30">{inches(active.w)}</text>
              <text x={(start+end)/2} y="428">{feet(wall.length)} overall</text>
              <text x="33" y={(top+base)/2} transform={'rotate(-90 33 '+(top+base)/2+')'}>{inches(level.height)}</text>
              <text x="870" y={base-active.head*scale-5}>Head {inches(active.head)}</text>
              <text x="870" y={base-active.sill*scale+17}>Sill {inches(active.sill)}</text>
            </g>
          </svg>
        </div>
        <p>Wall start ({inches(wall.x)}, {inches(wall.y)}) · End ({inches(wall.endX)}, {inches(wall.endY)}) · {inches(wall.thickness)} thick · {wall.assembly}</p>
      </div>
      <aside className="hdSide hdRoom">
        <label>Opening on {wall.id}<select className="control" value={id} onChange={e=>pick(e.target.value)}>
          {rows.map(o=><option value={o.id} key={o.id}>{o.id} · {o.type}</option>)}</select></label>
        <dl>{[['Start station',active.offset],['End station',active.end],['To wall end',wall.length-active.end],['Sill',active.sill],['Head',active.head],['Above head',level.height-active.head]].map(([label,v])=>
          <div key={label}><dt>{label}</dt><dd>{inches(v)}</dd></div>)}</dl>
        <p>{active.detail}</p>
        <button className="textlink" onClick={()=>edit('openings',active)}>Edit opening</button>
      </aside>
    </div>
    <p>Model opening dimensions only. Confirm rough openings, clearances, header bearing and product details before fabrication.</p>
  </section>;
}
