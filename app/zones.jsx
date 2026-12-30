'use client';
import {useState} from 'react';
import {coord,withCoord,currentModel} from '../domain/contract.js';

function Entry({previous,save,remove}){
  const [type,choose]=useState(previous?.type||'flat');
  const [reference,source]=useState(previous?.reference||'');
  const [readings,set]=useState(previous?.window||['','','']);
  const window=type==='bedroom';
  return <form onSubmit={e=>{
    e.preventDefault();
    save({type,reference:reference.trim(),window:window?readings.map(v=>v===''?null:Number(v)):null});
  }}>
  <div className="wsInputs">
    <label>Verified use and ceiling<select className="control" value={type} onChange={e=>choose(e.target.value)}>
      <option value="flat">Habitable · flat ceiling</option><option value="bedroom">Upper bedroom · flat ceiling</option><option value="manual">Other / review manually</option>
    </select></label>
    <label>Source reference<input value={reference} className="control" required minLength={2} maxLength={180} onChange={e=>source(e.target.value)}/></label>
  </div>
  {window&&<><p>One new escape window above grade floor. Enter actual unobstructed openings under normal operation. Leave unverified measurements blank.</p>
  <div className="wsInputs">{['Net clear width','Net clear height','Sill above finished floor'].map((label,i)=><label key={label}>{label} (in)<input className="control" type="number" step="any" min={i===2?0:0.01} max="1000" value={readings[i]??''} onChange={e=>set(readings.map((n,j)=>j===i?e.target.value:n))}/></label>)}</div></>}
  <div className="wsRow" style={{marginTop:15}}><button className="primary" disabled={reference.trim().length<2}>{previous?'Recheck room':'Record room'}</button>{previous&&<button className="textlink" type="button" onClick={remove}>Clear</button>}</div>
  </form>
}
export default function Zones({d,edit,r,hash}){
  const [selected,pick]=useState('');
  const zones=currentModel(d).spaces,w=coord(d),rooms=w.code.rooms||{};
  const zone=zones.find(z=>z.id===selected)||zones[0];
  if(!zone)return null;
  const previous=rooms[zone.id];
  function change(data){
    const next={...rooms};
    if(!data)delete next[zone.id];
    else next[zone.id]={...data,basis:hash};
    edit(withCoord(d,{code:{...w.code,rooms:next}}));
  }
  return <div className="wsBox">
    <h3>Room dimensions and escape windows</h3>
    <p>Choose a modeled room only after checking clear finished faces and the level height. Use manual review for kitchens, sloped ceilings, obstructions, exceptions and other uses.</p>
    <select aria-label="Room for review" value={zone.id} className="control" onChange={e=>pick(e.target.value)}>{zones.map(z=><option key={z.id} value={z.id}>{z.id} · {z.level} · {z.name} · {z.w} × {z.d} in</option>)}</select>
    {r.code.checks.filter(c=>c.zone===zone.id).map(c=><p key={c.id} style={{margin:'12px 0'}}><b>{c.state.toUpperCase()} · {c.ref}</b> {c.detail}</p>)}
    <Entry key={zone.id+JSON.stringify(previous)} previous={previous} save={change} remove={()=>change(null)}/>
  </div>
}
