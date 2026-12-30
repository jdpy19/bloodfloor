'use client';
import {useState,useEffect,useRef} from 'react';
import {ArrowUpRight,ArrowLeft,ChevronRight,Download,FileUp,BookOpen,ArrowRight,SquareTerminal,History,ShieldAlert} from 'lucide-react';
import {coord,withCoord,currentModel} from '../domain/contract.js';
import {measurements,authorityTable,references,publicReview} from '../domain/review.js';
import {projectDay} from '../domain/project.js';
import {stages} from '../domain/stages.js';
import {reviewRequest,receiveComment} from '../drawings/review.js';
import PermitExport from './permit';
import AsBuilt from './asbuilt';
import Zones from './zones';
import ModelEditor from './model';
import EngineeringEditor from './engineering';
import FieldEditor from './field';

export const destinations={concept:'Concept',overview:'Overview',model:'Building',code:'Code review',engineering:'Engineering',civil:'Survey & civil',plans:'Plan room',reviews:'Reviews',field:'Field log'};
const status={pass:'Passed',fail:'Failed',unknown:'Missing data',review:'Manual review',unimplemented:'Outside scope'};
const labels=Object.fromEntries(stages.flatMap(s=>s.tasks.map(t=>[t.id,t.title])));
const link=(url,label)=><a className="textlink" target="_blank" rel="noopener noreferrer" href={url}>{label}<ArrowUpRight/></a>;
function CheckItem({c,go}){
  return <div className="wsItem"><div><span className={'wsStatus '+c.state}>{status[c.state]||c.state}</span> <small>{c.id}</small></div>
    <div><b>{c.title}</b><p>{c.detail}</p>{c.url?link(c.url,c.ref||'Source'):<small>{c.ref}</small>}</div>
    {go&&<button className="textlink" onClick={()=>go(c.category?'code':c.area)}>{c.category?'Document links':destinations[c.area]}<ChevronRight/></button>}
  </div>
}
function Overview({r,go,open,download,record}){
  const [filter,set]=useState(''),[area,discipline]=useState(''),[q,query]=useState(''),[gate,select]=useState(-1);
  const list=r.checks.filter(c=>(gate<0||r.gates[gate].blockers.includes(c.id))&&(!filter||filter===c.state)&&(!area||c.area===area)&&[c.id,c.title,c.ref,c.detail].join(' ').toLowerCase().includes(q.trim().toLowerCase())).sort((a,b)=>['fail','unknown','review','unimplemented','pass'].indexOf(a.state)-['fail','unknown','review','unimplemented','pass'].indexOf(b.state));
  return <>
    <div className="wsHead"><div><h2>Project review</h2><p>Check design assumptions, coordinate drawings and track evidence as work advances.</p></div>
    <div className="wsRow"><button className="outline" onClick={()=>open('standards')}><BookOpen/>Standards</button><button className="outline" onClick={()=>open('overview')}><BookOpen/>Stage records</button><button className="outline" onClick={()=>download('coordination.json',JSON.stringify(publicReview(r),null,2))}><Download/>Report</button></div></div>
    <div className="wsGates">{r.gates.map((g,i)=><button key={g.name} className={gate===i?'active':''} aria-pressed={gate===i} onClick={()=>{select(gate===i?-1:i);set('');discipline('');query('')}}>
      <span>0{i+1} <ArrowRight/></span><strong>{g.name}</strong><span>{g.blockers.length} open checks</span><span>{g.missing.length} records needed</span></button>)}</div>
    {gate>=0&&<div className="wsBox"><div className="wsHead"><h3>{r.gates[gate].name} · Missing or unresolved records</h3><button className="textlink" onClick={()=>select(-1)}>Show all stages</button></div>
    <div className="wsRow">{r.gates[gate].missing.map(id=><button key={id} onClick={()=>record(id)} className="outline">{labels[id]}<ChevronRight/></button>)}</div></div>}
    <div className="wsBox"><div className="wsHead"><h3>Findings · {list.length}</h3><div className="wsRow">
      <input className="control" aria-label="Search findings" type="search" placeholder="Search findings" value={q} onChange={e=>query(e.target.value)}/>
      <select className="control" aria-label="Discipline" value={area} onChange={e=>discipline(e.target.value)}><option value="">All disciplines</option>{[...new Set(r.checks.map(c=>c.area))].map(a=><option key={a} value={a}>{destinations[a]}</option>)}</select>
    </div></div>
    <div className="wsRow">{Object.entries(status).map(([k,s])=><button className={'wsStatus '+k} aria-pressed={filter===k} key={k} onClick={()=>set(filter===k?'':k)}>{s} · {r.checks.filter(c=>c.state===k&&(gate<0||r.gates[gate].blockers.includes(c.id))&&(!area||c.area===area)).length}</button>)}</div>
    {list.map(c=><CheckItem key={c.id} c={c} go={go}/>)}{!list.length&&<p>No matching findings. Clear a filter to see more.</p>}</div>
  </>
}
function Reading({row,r,hash,save,remove}){
  const [value,set]=useState(r?.value??''),[ref,source]=useState(r?.reference||''),[except,exception]=useState(r?.exception||false);
  return <form className="wsReading" onSubmit={e=>{e.preventDefault();save({value:value===''?null:Number(value),basis:hash,exception:except,reference:ref.trim()})}}>
   <label>Measurement (in)<input className="control" required={!except} type="number" step="any" min="0" max="10000" value={value} onChange={e=>set(e.target.value)}/></label>
   <label>Sheet, detail or field reference<input className="control" required minLength={2} maxLength={180} value={ref} onChange={e=>source(e.target.value)}/></label>
   <label><input type="checkbox" checked={except} onChange={e=>exception(e.target.checked)}/> Exception / N/A</label>
   <button type="submit" className="primary" disabled={!hash||ref.trim().length<2}>{r?'Recheck':'Record'}</button>
   {r&&<button className="textlink" type="button" onClick={remove}>Clear</button>}
  </form>
}
function Code({d,r,hash,edit,go,download,locked,lock}){
  const w=coord(d),{code,field}=w,office=authorityTable[d.jurisdiction];
  const set=patch=>edit(withCoord(d,{code:{...code,...patch}}));
  const entries=measurements(currentModel(d));
  const options=field.plans.flatMap(p=>p.pages.map(s=>({key:p.file.id+'#'+s.page,title:p.title+' · '+p.edition+' · '+s.code+' · p. '+s.page+(p.basis!==hash||field.plans.some(n=>n.replaces===p.file.id)?' (recheck)':'')})));
  const [selected,pick]=useState('');
  const row=entries.find(a=>a.key===selected)||entries[0];
  const change=(group,key,entry)=>{const patch={...code[group]};if(entry)patch[key]=entry;else delete patch[key];set({[group]:patch})};
  return <>
    <div className="wsHead"><div><h2>Indiana residential review</h2><p>Selected 2020 Indiana Residential Code provisions · Sources checked {r.code.reviewed}. Confirm local authority and applicable amendments.</p></div></div>
    <div className="wsBox"><div className="wsInputs">
      <label>Permitting office<select className="control" value={d.jurisdiction} onChange={e=>edit({...d,jurisdiction:e.target.value})}>{['Unconfirmed','City of Noblesville','Hamilton County','Other'].map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Project scope<select className="control" value={code.scope} onChange={e=>set({scope:e.target.value})}><option value="unconfirmed">Unconfirmed</option><option value="new">New detached single-family house</option><option value="other">Other · manual review</option></select></label>
      <label>Governing date<input className="control" type="date" max={projectDay()} value={code.asOf} onChange={e=>{if(e.target.validity.valid)set({asOf:e.target.value})}}/></label>
    </div>
    <CheckItem c={r.code.checks[0]}/><div className="wsRow">{link(references.amendments,'Indiana amendments')}{link(references.model,'Base code')}{d.jurisdiction==='City of Noblesville'&&link(references.inspections,'Inspection guide')}</div></div>
    <div className="wsBox"><h3>Finished dimensions</h3><p>Record clearances from the reviewed sheet or field measurement. Mark exceptions and unused rail configurations for review.</p>
      <select aria-label="Measurement" className="control" value={row.key} onChange={e=>pick(e.target.value)}>{entries.map(a=><option key={a.key} value={a.key}>{a.title} · {a.ref}</option>)}</select>
      <CheckItem c={r.code.checks.find(c=>c.input===row.key)??{title:row.title,id:row.ref,state:'review',detail:'The alternate handrail arrangement is recorded. Use only the applicable configuration.'}}/>
      <Reading key={row.key+hash+JSON.stringify(code.readings[row.key])} {...{row,hash}} r={code.readings[row.key]} save={v=>change('readings',row.key,v)} remove={()=>change('readings',row.key)}/>
    </div>
    <Zones {...{d,edit,r,hash}}/>
    <div className="wsBox"><div className="wsHead"><h3>Submittal index</h3><button className="outline" onClick={()=>go('plans')}>Open plan room<ArrowRight/></button></div>
    {!office?<p>Select a supported permitting office for the residential checklist.</p>:<><p>{office.note} {link(office.link,'Office checklist')}</p>
    {r.code.checks.filter(c=>c.category).map(c=>{
      const doc=code.documents[c.category];
      return <div className="wsDoc" key={c.id}><div><b>{c.title}{c.conditional?' · If applicable':''}</b><p>{c.detail}</p></div>
      <select className="control" aria-label={c.title} value={doc?doc.set+'#'+doc.page:''} onChange={e=>{const [set,n]=e.target.value.split('#');change('documents',c.category,set?{set,page:Number(n)}:null)}}><option value="">No linked sheet</option>{options.map(o=><option key={o.key} value={o.key}>{o.title}</option>)}</select></div>
    })}</>}
    </div>
    <PermitExport {...{d,hash,download,locked,lock}}/>
    <div className="wsBox"><h3>Dimensional findings</h3>{r.code.checks.slice(1).filter(c=>!c.category).map(c=><CheckItem key={c.id} c={c}/>)}</div>
  </>
}
function Exchange({r,w,hash,project,rev,dirty,download,commit}){
  const [reply,show]=useState(null),[error,fail]=useState('');
  const receive=input=>receiveComment(project,rev,hash,w.field,input);
  return <details className="wsBox wsExchange"><summary>Exchange a review with a consultant</summary>
    <p>Save this revision first. Send the downloaded HTML and the matching drawings separately. The request includes design findings and measurements. It omits attachments, log entries and reviewer names. Confirm the sender independently.</p>
    <div className="wsRow"><button className="outline" disabled={dirty||!rev||!hash} onClick={()=>download('request-review.html',reviewRequest(project,rev,r),'text/html')}><Download/>Request review</button>
    <label className="outline file"><FileUp/>Read comment<input disabled={dirty||!rev||!hash} type="file" accept=".json" onChange={async e=>{
      const f=e.target.files[0];e.target.value='';show(null);fail('');if(!f)return;
      try{if(f.size>15000)throw Error('Comment is too large.');const input=JSON.parse(await f.text());receive(input);show(input)}catch(err){fail(err.message)}
    }}/></label></div>
    {error&&<p className="error" role="alert">{error}</p>}
    {reply&&<><h4>{reply.title}</h4><p>{reply.author} · {reply.note}</p><button className="primary" disabled={dirty||!rev} onClick={()=>{commit(receive(reply));show(null)}}>Add as open review</button></>}
  </details>
}
export default function Workspace({tab,d,hash,r,edit,go,locked,lock,download,upload,open,history,project,rev,dirty,record}){
  const w=coord(d),m=currentModel(d),scroll=useRef(null);
  useEffect(()=>{scroll.current.scrollTop=0;scroll.current.querySelector('[aria-current="page"]')?.scrollIntoView({block:'nearest',inline:'nearest'})},[tab]);
  const on=k=>value=>edit(withCoord(d,{[k]:value}));
  return <main ref={scroll} className="fwWorkspace">
    <div className="wsBand"><nav>{Object.entries(destinations).map(([id,label])=><button key={id} disabled={locked} aria-current={id===tab?'page':undefined} onClick={()=>go(id)}>{id==='concept'&&<ArrowLeft/>}{label}</button>)}</nav></div>
    <div className="wsContent">
      <div className="wsBar"><span><ShieldAlert/>Preliminary · No construction release</span>
        <div className="wsRow"><small>{dirty?'Unsaved changes':rev?'Rev. '+rev:'Sample'} · {hash.slice(0,8)}</small>
        <button className="textlink" disabled={locked} onClick={history}><History/>History</button><button className="textlink" disabled={locked} onClick={()=>open('agent')}><SquareTerminal/>AI workspace</button></div>
      </div>
      {tab==='overview'&&<Overview {...{r,go,open,download,record}}/>}
      {tab==='code'&&<Code {...{d,r,hash,edit,go,download,locked,lock}}/>}
      {tab==='model'&&<><div className="wsHint">{w.model?<><span>Edited building · Concept dimensions are frozen. Use these sheets for this draft.</span><button className="textlink" onClick={()=>{if(confirm('Replace edited geometry with the concept template? You can undo until the next save.'))on('model')(null)}}>Reset to concept</button></>:<span>Linked to the concept. Your first object edit creates an independent building model. Site placement stays linked.</span>}</div>
        <ModelEditor identity={{name:d.name,revision:dirty?'draft':rev,hash}} importModel={()=>open('intake')} model={m} report={r.model} onChange={on('model')} download={download}/></>}
      {['engineering','civil'].includes(tab)&&<EngineeringEditor model={m} key={tab} data={w.engineering} p={d.p} report={r.eng} tab={tab} onChange={on('engineering')} download={download}/>}
      {tab==='field'&&<AsBuilt key={hash} model={m} field={w.field} hash={hash} onChange={on('field')} locked={locked}/>}
      {tab==='reviews'&&<Exchange key={hash+rev} {...{r,w,hash,project,rev,dirty,download}} commit={on('field')}/>}
      {['plans','reviews','field'].includes(tab)&&<FieldEditor key={tab} data={w.field} hash={hash} report={r.field} tab={tab} onChange={on('field')} {...{download,upload,locked,lock}}/>}
    </div>
  </main>
}
