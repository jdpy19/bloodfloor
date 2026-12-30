'use client';
import React,{useMemo,useRef,useState} from 'react';
import {modelTypes,modelLabels,validateModel,patchModel} from '../domain/model.js';
import {modelDxf} from '../drawings/model-cad.js';
import {modelSheets,documentSet} from '../drawings/documents.js';

const kinds=Object.keys(modelTypes);
const prefixes={levels:'L',assemblies:'A',floors:'F',walls:'W',openings:'O',roofs:'R',stairs:'ST',members:'M',footings:'B',spaces:'Z'};
const label=r=>r.id+' · '+(r.name||[r.host||r.level,r.type||r.side||r.shape||r.dir||r.axis].filter(Boolean).join(' / '));
function createObject(model,k,base){
  const ids=new Set(kinds.flatMap(t=>model[t].map(o=>o.id)));
  let i=1;
  while(ids.has(prefixes[k]+i))i++;
  const id=prefixes[k]+i;
  if(base)return {...base,id};
  const fields={level:model.levels[0].id,to:model.levels[1]?.id??'',host:model.walls[0]?.id??'',assembly:model.assemblies[0].id,
    name:'New '+id,x:12,y:12,z:0,w:120,d:120,h:80,length:120,width:k==='stairs'?42:null,depth:null,base:null,spacing:16,count:1,
    height:96,thickness:6,pitch:6,knee:96,risers:16,tread:10,sill:30,offset:12,detail:'Product pending',spec:'Specification pending'};
  return {id,...Object.fromEntries(Object.entries(modelTypes[k]).map(([key,f])=>[key,f.type==='enum'?f.items[0]:fields[key]]))};
}
const hints={
  walls:'Start on centerline. Length advances east on X, south on Y. The face names the outside edge.',
  openings:'Measure from the wall start to the near jamb. Height is measured above the sill.',
  stairs:'Place the northwest corner of the flight. The run equals tread depth times the number of risers minus one tread.',
  roofs:'X and Y describe the ridge direction. Eave height is relative to the level. Flat roofs require zero pitch.',
  members:'Start on centerline. Repeat in the positive perpendicular direction. Z is the bottom above the floor. Leave unknown sizes blank.',
  footings:'Use centerline coordinates. Base is relative to floor elevation. Leave unknown sizes blank.',
  spaces:'These are manual rectangular zones. Check room limits again after moving walls.',
  assemblies:'Changing thickness affects every component using this assembly.',
  levels:'Set elevations from one shared datum. Floor layers extend downward from each level.',
  floors:'Place the northwest corner. Width extends east and depth extends south.'
};
const css=`
.modelEditor{display:grid;gap:16px;min-width:0}
.modelEditor .meGrid{display:grid;grid-template-columns:minmax(0,1fr) 302px;gap:16px;align-items:start}
.modelEditor .meDeck{min-width:0;display:grid;gap:10px}
.modelEditor .meActions{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.modelEditor .meActions .outline,.modelEditor .meActions .primary{padding:8px 11px;font-size:13px}
.modelEditor .meActions select{flex:1;min-width:min(172px,100%);width:0}
.modelEditor .meViewport{overflow:auto;max-height:68vh;min-width:0;border:1px solid var(--line);background:#fff;border-radius:8px}
.modelEditor .meViewport svg{width:100%;height:auto;display:block;max-width:none}
.modelEditor .meViewport [data-entity]{cursor:pointer}
.modelEditor .meViewport [data-entity]:hover>*:not(text){stroke:#c86228;stroke-width:2px}
.modelEditor .meViewport [data-entity]:hover text{fill:#be4b0c}
.modelEditor .mePanel{border-radius:12px;background:#f4f8f6;display:grid;gap:12px;padding:14px;min-width:0}
.modelEditor .meFields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:end}
.modelEditor .meFields label{min-width:0}
.modelEditor .meFull{grid-column:1/-1}
.modelEditor .mePanel .control{min-width:0;padding:8px;font-size:14px}
.modelEditor .mePanel select.control{padding-right:30px;text-overflow:ellipsis}
.modelEditor .mePanel textarea.control{min-height:80px}
.modelEditor .mePanel .formLabel{font-size:12px;display:block;line-height:1.4}
.modelEditor summary{cursor:pointer;font-size:14px;font-weight:620;padding:8px 0}
.modelEditor .meCheck{font-size:13px;padding:11px 0;border-top:1px solid var(--line);line-height:1.55;overflow-wrap:anywhere}
.modelEditor .meCheck span{font-size:11px;text-transform:uppercase;letter-spacing:.05em;margin-right:8px;color:#964018}
.modelEditor .meCheck span[data-state=pass]{color:var(--green)}
.modelEditor .meWarning{color:#913c1f;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
@media(max-width:1020px){.modelEditor .meGrid{grid-template-columns:minmax(0,1fr)}}
`;
function Field({f,value,set,model}){
  const props={className:'control',required:!f.optional,value:value??'',onChange:e=>set(e.target.value)};
  const choices=f.type==='ref'?model[f.source].map(r=>[r.id,label(r)]):f.items?.map(v=>[v,v]);
  return <label className={'formLabel '+(f.type==='text'||f.type==='ref'&&f.source==='assemblies'?'meFull':'')}>{f.label}
    {choices?<select {...props}>{!value&&<option value="">Select…</option>}{choices.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select>
      :f.type==='text'?f.max>64?<textarea {...props} maxLength={f.max} rows={3}/>:<input {...props} maxLength={f.max}/>
      :<input {...props} type="number" min={f.min} max={f.max} step={f.type==='integer'?1:'any'} placeholder={f.optional?'TBD':''}/>}
  </label>;
}

export default function ModelEditor({model,onChange,report,download,identity,importModel}){
  const sheets=useMemo(()=>modelSheets(model,identity),[model,identity]);
  const viewport=useRef(null);
  const [code,setCode]=useState('A101'),[zoom,setZoom]=useState(100);
  const [kind,setKind]=useState('walls'),[id,setId]=useState('');
  const [draft,storeDraft]=useState(null),[error,setError]=useState(''),[deleting,setDeleting]=useState(false);
  const [basis,setBasis]=useState('');
  function setDraft(row){if(!basis&&row)setBasis(JSON.stringify(model));storeDraft(row)}
  const index=Math.max(0,sheets.findIndex(s=>s.code===code)),sheet=sheets[index];
  const saved=model[kind].find(row=>row.id===id)||model[kind][0],row=draft||saved;
  const adding=!!draft&&!model[kind].some(r=>r.id===draft.id);
  const active=draft||deleting;
  const stale=!!active&&basis!==JSON.stringify(model);
  const open=report.checks.filter(c=>c.state!=='pass').length;
  function show(i){setCode(sheets[i].code);setZoom(100);viewport.current?.scrollTo(0,0)}
  function cancel(){setBasis('');setDraft(null);setDeleting(false);setError('')}
  function select(k,id){if(!active){cancel();setKind(k);setId(id)}}
  function pick(e){
    const id=e.target.closest('[data-entity]')?.dataset.entity;
    const k=id&&kinds.find(k=>model[k].some(r=>r.id===id));
    if(k)select(k,id);
  }
  function commit(update,nextId){
    if(stale)return;
    try{
      onChange(update());
      setId(nextId);
      cancel();
    }catch(err){setError(err.message)}
  }
  function submit(e){
    e.preventDefault();
    if(!draft)return;
    commit(()=>{
      const {id,...changes}=draft;
      for(const [key,f] of Object.entries(modelTypes[kind]))if(['number','integer'].includes(f.type)){
        const value=changes[key];
        changes[key]=value===''||value==null?null:Number(value);
      }
      return adding?validateModel({...model,[kind]:[...model[kind],{id,...changes}]}):patchModel(model,{collection:kind,id,changes});
    },draft.id);
  }
  function remove(){
    commit(()=>validateModel({...model,[kind]:model[kind].filter(r=>r.id!==saved.id)}),'');
  }
  return <div className="modelEditor">
    <style>{css+(saved&&!adding?'.modelEditor .meViewport [data-entity="'+saved.id+'"]>*:not(text){stroke:#c66332;stroke-width:2.6px}':'')}</style>
    <div className="row">
      <strong>Building model · {sheets.length} preliminary sheets</strong>
      <div className="meActions">
        {importModel&&<button className="outline" disabled={!!active} onClick={importModel}>Import model</button>}
        <button className="outline" disabled={!!active} onClick={()=>download('building.json',JSON.stringify(model,null,2),'application/json')}>Model JSON</button>
        <button className="outline" disabled={!!active} onClick={()=>download(sheet.code+'.svg',sheet.svg,'image/svg+xml')}>Sheet SVG</button>
        <button className="outline" title="R12 in inches. Switch levels with CAD layers." disabled={!!active} onClick={()=>download('building-plans.dxf',modelDxf(model),'application/dxf')}>Plan DXF</button>
        <button className="primary" disabled={!!active} onClick={()=>download('model-study.html',documentSet(model,identity),'text/html')}>Offline set</button>
      </div>
    </div>
    <div className="subtle">Edit the custom model independently of the concept template. Sheets and checks update when you apply changes. Review every sheet before printing. For design review only.</div>
    <div className="meGrid">
      <div className="meDeck">
        <div className="meActions">
          <button className="outline" aria-label="Previous model sheet" disabled={!index} onClick={()=>show(index-1)}>←</button>
          <select className="control" aria-label="Model sheet" value={index} onChange={e=>show(Number(e.target.value))}>{sheets.map((s,i)=><option key={s.code} value={i}>{s.code} · {s.title}</option>)}</select>
          <button className="outline" aria-label="Next model sheet" disabled={index===sheets.length-1} onClick={()=>show(index+1)}>→</button>
          <button className="outline" aria-label="Zoom out" disabled={zoom===100} onClick={()=>setZoom(zoom-50)}>−</button>
          <button className="outline" title="Fit to width" onClick={()=>setZoom(100)}>{zoom}%</button>
          <button className="outline" aria-label="Zoom in" disabled={zoom>=600} onClick={()=>setZoom(zoom+50)}>+</button>
        </div>
        <div ref={viewport} className="meViewport" tabIndex={0} role="region" aria-label="Drawing preview">
          <div style={{width:zoom+'%'}} onClick={pick} dangerouslySetInnerHTML={{__html:sheet.svg}}/>
        </div>
        <div className="subtle">{active?'Apply or cancel the current edit before selecting another object.':'Select a component on the sheet or use the object list.'} All lengths in inches. X increases east and Y south from the local northwest origin.</div>
        <details>
          <summary>{open} of {report.checks.length} model checks need attention</summary>
          {report.checks.map(c=><div key={c.id} className="meCheck"><span data-state={c.state}>{c.state}</span><b>{c.title}</b><br/>{c.detail}</div>)}
        </details>
      </div>
      <form className="mePanel" onSubmit={submit}>
        <label className="formLabel">Collection<select className="control" value={kind} disabled={!!active} onChange={e=>select(e.target.value,'')}>{kinds.map(k=><option key={k} value={k}>{modelLabels[k]} · {model[k].length}</option>)}</select></label>
        {!adding&&saved&&<label className="formLabel">Object<select className="control" value={saved.id} disabled={!!active} onChange={e=>select(kind,e.target.value)}>{model[kind].map(r=><option key={r.id} value={r.id}>{label(r)}</option>)}</select></label>}
        {adding?<strong>New object · {draft.id}</strong>:!active&&<div className="meActions">
          <button type="button" className="outline" onClick={()=>setDraft(createObject(model,kind))}>Add</button>
          {saved&&<><button type="button" className="outline" onClick={()=>setDraft(createObject(model,kind,saved))}>Duplicate</button>
            <button type="button" className="plain" onClick={()=>{setBasis(JSON.stringify(model));setDeleting(true)}}>Delete</button></>}
        </div>}
        <div className="subtle">{hints[kind]}</div>
        {stale?<div role="alert" className="meWarning">The building changed. Cancel this edit and reselect the object.</div>:deleting?<div className="meWarning">Remove {saved.id} from the model and all sheets?</div>:row&&<div className="meFields">
          {Object.entries(modelTypes[kind]).map(([key,f])=><Field key={key} f={f} model={model} value={row[key]} set={value=>{setDraft({...row,[key]:value});setError('')}}/>)}
        </div>}
        {error&&<div role="alert" className="meWarning">{error}</div>}
        {active&&<div className="meActions">{stale?null:deleting?<button type="button" className="outline" onClick={remove}>Remove {saved.id}</button>:<button className="primary" type="submit">Apply changes</button>}
          <button type="button" className="plain" onClick={cancel}>Cancel</button></div>}
      </form>
    </div>
  </div>;
}
