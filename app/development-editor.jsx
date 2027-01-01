'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight,HousePlus,Plus,SquarePen,Trash2,X} from 'lucide-react';
import {developmentLimits as limits,validateDevelopment} from '../domain/development.js';
import {analyzeFeature} from '../domain/developmentAnalysis.js';
import {farmHouses} from '../domain/farmConcepts.js';
import './development-editor.css';

const kinds={road:'Road',sewer:'Sewer',electric:'Electric',grade:'Grade',retention:'Retention',lot:'Lot'};
const measures={
  road:[['width','Road width','ft']],
  sewer:[['startZ','Start invert','ft'],['endZ','End invert','ft']],
  electric:[],
  grade:[['startZ','Start elevation','ft'],['endZ','End elevation','ft']],
  retention:[['storage','Planned storage','ft³'],['required','Required storage','ft³']],
  lot:[['padZ','Pad elevation','ft']]
};
const help={
  road:'Length follows the centerline.',
  sewer:'Enter invert elevations on one datum. A negative slope falls from first to last point.',
  electric:'Length follows the drawn route. Allow separately for vertical runs and slack.',
  grade:'Enter elevations on one datum. Slope is the signed change along the full route.',
  retention:'Enter volumes from the drainage study. Surface area alone cannot establish storage.',
  lot:'Open the latest saved home. Return using the development name. Boundary edits stay separate in each project.'
};
// Preserve the sign and magnitude of small slopes that would round to zero.
const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:3,maximumSignificantDigits:3,roundingPriority:'morePrecision'});
function Metric({label,value,unit}){
  return <div><dt>{label}</dt><dd>{value===null?'Unknown':number.format(value)+' '+unit}</dd></div>;
}

// A project reference may come from another workspace. Resolve only against
// the signed-in user's project list and never fetch an unlisted identifier.
function HomeLink({feature,home,onOpen,onCreate}){
  const design=farmHouses.find(c=>c.id===home?.concept);
  if(home)return <div className="devHome">
    {design&&<img className="homeStudy" src={design.image} alt={design.alt}/>}
    <strong>{home.title}</strong><small>Last seen · Revision {home.rev}</small>
    <button className="primary" onClick={()=>onOpen(home.project)}>Open home <ArrowUpRight/></button>
  </div>;
  if(feature.project)return <p className="devMissing" role="status">Home unavailable. Edit this lot to choose another project or clear the link.</p>;
  return <div className="devHome">
    <small>No linked home. Edit the lot to link a saved project.</small>
    {onCreate&&<button className="primary" onClick={()=>onCreate(feature)}><HousePlus/>Create home</button>}
  </div>;
}

function Details({farm,feature,home,terrain,onOpen,onCreate,onCancel,onDelete,edit,readOnly}){
  const [removing,remove]=useState(false);
  const {kind,name,notes}=feature;
  const {area,length,slope}=analyzeFeature(feature);
  return <>
    <div className="devEditHead">
      <span>{kinds[kind]}</span>
      <button className="icon" aria-label="Clear selection" onClick={onCancel}><X/></button>
    </div>
    <h3>{name}</h3>
    {kind==='lot'&&!readOnly&&<HomeLink {...{feature,home,onOpen,onCreate}}/>}
    {terrain}
    <dl>
      {area!==null&&(farm?<div><dt>Gross mapped area</dt><dd>{(area/43560).toFixed(2)} ac</dd></div>:
        <Metric label="Area" value={area} unit="ft²"/>)}
      {length!==null&&<Metric label="Length" value={farm?Math.round(length):length} unit="ft"/>}
      {measures[kind].map(([key,label,unit])=><Metric key={key} label={label} value={feature[key]} unit={unit}/>)}
      {'startZ' in feature&&<Metric label="Average slope" value={slope} unit="%"/>}
    </dl>
    <small>{help[kind]}</small>
    {notes&&<p className="devNote">{notes}</p>}
    {!readOnly&&(removing?<div className="devRemove">
      <p role="alert">Remove {name} from this plan? Linked projects will be kept.</p>
      <div className="devEditActions">
        <button className="outline" onClick={()=>remove(false)}>Keep feature</button>
        <button className="plain" onClick={()=>onDelete(feature.id)}>Remove from plan</button>
      </div>
    </div>:<div className="devEditActions">
      <button className="outline" onClick={edit}><SquarePen/>Edit feature</button>
      <button className="icon" aria-label="Delete feature" title="Delete feature" onClick={()=>remove(true)}><Trash2/></button>
    </div>)}
  </>;
}

const read=input=>input.value===''?null:input.valueAsNumber;
function Vertices({points,polygon,update}){
  function move(i,axis,value){
    const next=points.slice();
    next[i]=points[i].slice();
    next[i][axis]=value;
    update(next);
  }
  return <fieldset className="devPoints">
    <legend>Local coordinates (ft)</legend>
    <small>East and south from the plan origin.{polygon&&' The last point connects to the first.'}</small>
    <div className="devPoint" aria-hidden="true"><span>#</span><span>East</span><span>South</span></div>
    {points.map((point,i)=><div className="devPoint" key={i}>
      <span>{i+1}</span>
      {['East','South'].map((label,axis)=><input key={label} aria-label={label+' '+(i+1)+' (ft)'} className="control"
        value={point[axis]??''} type="number" step="any" required min={-limits.coordinate} max={limits.coordinate}
        onChange={event=>move(i,axis,read(event.target))}/>)}
      <button className="icon" aria-label={'Remove point '+(i+1)} type="button" disabled={points.length<=(polygon?3:2)}
        onClick={()=>update(points.filter((_,j)=>j!==i))}><X/></button>
    </div>)}
    <button type="button" className="textlink" disabled={points.length>=limits.points}
      onClick={()=>update([...points,[null,null]])}><Plus/>Add point</button>
  </fieldset>;
}

function Form({feature,plan,projects,home,onPreview,onEditing,onSave,finish}){
  const [draft,set]=useState(feature),[error,fail]=useState('');
  useEffect(()=>{onEditing(true);return()=>onEditing(false)},[onEditing]);
  const {kind,points}=draft;
  function update(patch){set({...draft,...patch});fail('')}
  function plot(next){
    update({points:next});
    const complete=next.flat().every(v=>v!==null&&Math.abs(v)<=limits.coordinate);
    onPreview(complete?next:null);
  }
  function submit(event){
    event.preventDefault();
    const next={...draft,id:draft.id||crypto.randomUUID(),name:draft.name.trim(),notes:draft.notes.trim()};
    const features=draft.id?plan.features.map(item=>item.id===next.id?next:item):[...plan.features,next];
    try{
      validateDevelopment({...plan,features});
      onSave(next);
      finish(false);
    }catch(err){fail(err.message)}
  }
  return <form onSubmit={submit}>
    <h3>{feature.id?'Edit':'Add'} {kinds[kind].toLowerCase()}</h3>
    <label>Feature name<input className="control" maxLength={limits.name} required value={draft.name}
      onChange={e=>update({name:e.target.value})}/></label>
    {kind==='lot'&&<label>Home project
      <select className="control" value={draft.project??''} onChange={e=>update({project:e.target.value||null})}>
        <option value="">No linked home</option>
        {feature.project&&!home&&<option value={feature.project} disabled>Home unavailable</option>}
        {projects.map(row=><option key={row.project} value={row.project}>{row.title} · Rev {row.rev} · {row.project.slice(0,8)}</option>)}
      </select>
    </label>}
    {measures[kind].map(([key,label,unit])=><label key={key}>{label} ({unit})
      <input className="control" value={draft[key]??''} type="number" step="any" placeholder="Unknown"
        onChange={e=>update({[key]:read(e.target)})}/>
    </label>)}
    <small>{help[kind]}</small>
    <Vertices points={points} polygon={kind==='lot'||kind==='retention'} update={plot}/>
    <label>Notes<textarea className="control short" maxLength={limits.notes} value={draft.notes}
      placeholder="Source, datum or coordination notes" onChange={e=>update({notes:e.target.value})}/></label>
    {error&&<p className="devMissing" role="alert">{error}</p>}
    <div className="devEditActions">
      <button className="primary" type="submit">{feature.id?'Apply changes':'Add to plan'}</button>
      <button type="button" className="outline" onClick={()=>finish(true)}>Cancel</button>
    </div>
  </form>;
}

// Mount by feature identity. Incomplete numeric input stays local to the form
// until the entire proposed plan passes the same validation used on save.
export default function DevelopmentEditor({feature,plan,project,projects,onCancel,onPreview,...actions}){
  const [editing,edit]=useState(!feature.id);
  const taken=new Set(plan.features.filter(item=>item.id!==feature.id).map(item=>item.project));
  const choices=projects.filter(row=>row.project!==project&&!taken.has(row.project));
  const home=choices.find(row=>row.project===feature.project);
  function finish(cancelled){
    onPreview(null);
    edit(false);
    if(cancelled&&!feature.id)onCancel();
  }
  return <section className="devEditor" aria-label="Feature details">
    {editing?<Form {...{feature,plan,projects:choices,home,onPreview,finish,...actions}}/>:
      <Details {...{feature,home,onCancel,...actions}} edit={()=>edit(true)}/>}
  </section>;
}
