'use client';
import {useState,useMemo,useEffect,useRef} from 'react';
import {ArrowUpRight,ChevronRight,CircleAlert,CircleCheck,TriangleAlert,Plus,Minus,FileUp,SlidersHorizontal,MapPinned,CodeXml,ClipboardList,Info,FileCheck2,Ruler,House,ScanLine,Layers,ChevronDown,Settings2,Maximize,RotateCcw,Check,X,BookOpen,SquareMousePointer,Clock3,FileText} from 'lucide-react';
import {fields,recordState,defaults,optional} from '../domain/project.js';
import {fmt,sources} from '../domain/verify.js';
import {stages,progress} from '../domain/stages.js';

export const counts=(report,state)=>report.checks.filter(c=>c.state===state).length;
const status={fail:'Issue',review:'Review',unknown:'Missing input',unimplemented:'Manual check',pass:'Passed'};
export const ft=n=>Math.floor(n/12)+'′ '+Number((n%12).toFixed(2))+'″';
export function External({href,children}){return <a className="textlink" href={href} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={14}/></a>}
export function Value({field,p,change}){
  const [label,unit,lo,hi,step]=fields[field], [val,setVal]=useState(p[field]??'');
  const dirty=useRef(false);
  useEffect(()=>{setVal(p[field]??'');dirty.current=false},[p[field],field]);
  function commit(){
    if(!dirty.current)return;
    dirty.current=false;
    const value=val===''&&optional.includes(field)?null:val===''?NaN:Number(val);
    if(!change({[field]:value}))setVal(p[field]??'');
  }
  const count=field==='risers';
  const display=unit==='in'&&p[field]>=36?ft(p[field]):null;
  return <label className="field"><span>{label}{display&&<small>{display}</small>}</span><span className="num">
    {count&&<button aria-label="Decrease risers" disabled={p[field]<=lo} onClick={e=>{e.preventDefault();change({[field]:p[field]-1})}}><Minus/></button>}
    <input aria-label={label} type="number" min={lo} max={hi} step={step} value={val} placeholder="—" onChange={e=>{setVal(e.target.value);dirty.current=true}} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.target.blur();if(e.key==='Escape'){dirty.current=false;setVal(p[field]??'');e.target.blur()}}}/>
    {count?<button aria-label="Increase risers" disabled={p[field]>=hi} onClick={e=>{e.preventDefault();change({[field]:p[field]+1})}}><Plus/></button>:<span>{unit}</span>}</span></label>
}
export function Inspector({d,engine,report,part,setPart,sheet,select,change,open,openCheck,showPanel,apply,stage,hash}){
  const p=d.p,room=(sheet===5?report.upper:report.rooms).find(r=>r.id===part),site=sheet===1;
  const controls=keys=>keys.map(f=><Value key={f} field={f} p={p} change={change}/>);
  const problem=report.checks.find(c=>c.state==='fail');
  const land=()=> <>
    <h3>Site placement</h3>
    <div className="metricline"><span>Lot area</span><b>{report.lot.valid?fmt(engine.blood.rule_acres(report.lot.area))+' ac':'Invalid'}</b></div>
    <p className="subtle">{p.points.length?'Imported polygon · Local projection':'Illustrative rectangle · South frontage'}. Offsets use the northwest bounding corner.</p>
    <div className="fields">{!p.points.length&&controls(['lotW','lotD'])}{controls(['x','y'])}</div>
    <button className="outline fill" onClick={()=>open('parcel')}><MapPinned/>Import parcel</button>
    {!!p.points.length&&<button className="plain" onClick={()=>change({lotW:240,lotD:360,x:84,y:90,points:[],front:null,rear:null,side:null,accuracy:null,startZ:null,endZ:null,run:null})}>Reset to sample rectangle</button>}
    {!p.points.length&&<><hr/><h3>Setbacks</h3><p className="subtle">Enter confirmed minima and survey uncertainty in feet. Blank values stay unresolved.</p><div className="fields">{controls(['front','side','rear','accuracy'])}</div></>}
    <hr/><h3>Grade study</h3><div className="fields">{controls(['startZ','endZ','run'])}</div>
    <div className="metricline"><span>Signed slope</span><b>{report.slope==null?'—':fmt(report.slope)+'%'}</b></div><p className="subtle">Use one elevation datum. This slope alone cannot establish drainage performance.</p>
  </>;
  const stairs=()=> <><h3>Main stair</h3><div className="fields">{controls(sheet===2?['risers','tread']:['rise','risers','tread'])}</div>
    <div className="metricline"><span>Riser height</span><b className={report.checks[0].state==='fail'?'warn':''}>{fmt(report.riser)}″</b></div>
    <div className="metricline"><span>Total run</span><b>{ft(report.run)}</b></div></>;
  return <div className="scroll panelcontent">
    {site?land():<>
      {part&&<div className="selection"><div className="row"><strong>{room?.name||(part==='stair'?'Main stair':part==='porch'?'Front porch':'Building')}</strong><button className="icon mini" aria-label="Clear selection" onClick={()=>setPart('')}><X/></button></div>
      {room?<><p>{ft(room.w)} × {ft(room.h)} · {Number(room.area.toFixed(1))} ft²</p><small>{sheet===5?'Nominal area at 5′ or higher · '+room.above5.toFixed(1)+' ft². At 7′ or higher · '+room.above7.toFixed(1)+' ft².':'Clear zone in this schematic'}</small></>:part==='porch'?<p>24′ × {ft(p.porch)}</p>:null}</div>}
      {sheet===5&&<p className="subtle">Select a room to study height under the sloped roof. Calculations assume a 52″ knee wall and exclude dormers and finish thickness.</p>}
      {(part==='stair'||sheet===3)&&stairs()}
      {part!=='stair'&&sheet!==3&&<>
        <div className="row"><h3>{sheet===2?'Exterior':'Building dimensions'}</h3><button className="icon mini" title="Dimension ranges" aria-label="Dimension ranges" onClick={()=>open('ranges')}><Info/></button></div>
        <div className="fields">{controls(sheet===5?['width','depth','split','pitch']:sheet===2?['width','rise','pitch','porch']:['width','depth','split','porch'])}</div>
        {sheet===2?<div className="metricline"><span>Ridge above floor</span><b>{ft(report.ridge)}</b></div>:<div className="metricline"><span>Footprint with porch</span><b>{Number(report.footprint.toFixed(1)).toLocaleString('en-US')} ft²</b></div>}
        <hr/>{stairs()}
      </>}
      {problem?<div className="problem"><div className="problemTitle"><TriangleAlert/><strong>{problem.title}</strong></div><p>{problem.detail}</p>
       <button className="textlink" onClick={()=>openCheck(problem)}>{problem.patch?'Review fix':'Inspect finding'}<ChevronRight/></button></div>:
       <button className="passed" onClick={()=>showPanel('checks')}><CircleCheck/>No failed automated checks. Review open items.</button>}
      <details className="details"><summary>More dimensions</summary>{controls(sheet===2||sheet===5?['hall']:['hall','pitch'])}<p className="subtle">The template assumes 6″ exterior walls, 4″ partitions and a 108″ clear first-floor ceiling.</p></details>
      <button className="textlink" onClick={()=>open('schedule')}><Layers/>View room schedule</button>
    </>}
  </div>
}
export function Findings({hash,report,openCheck,active,setActive}){
  const [filter,setFilter]=useState('all');
  const checks=[...report.checks].sort((a,b)=>['fail','unknown','review','unimplemented','pass'].indexOf(a.state)-['fail','unknown','review','unimplemented','pass'].indexOf(b.state))
     .filter(c=>filter==='all'||(filter==='manual'?['unimplemented','review','unknown'].includes(c.state):filter===c.state));
  return <div className="scroll panelcontent">
    <div className="row"><h3>Verification</h3><span className="caps">IN · 2020</span></div>
    <p className="subtle">Selected Indiana comparisons only. Confirm all assumptions, measurements, local amendments and exceptions.</p>
    <select aria-label="Filter checks" className="control" value={filter} onChange={e=>setFilter(e.target.value)}>
    <option value="all">All findings ({report.checks.length})</option><option value="fail">Failed ({counts(report,'fail')})</option>
    <option value="manual">Needs input or review ({report.checks.length-counts(report,'pass')-counts(report,'fail')})</option>
    <option value="pass">Passed ({counts(report,'pass')})</option></select>
    <div className="findings">{checks.map(c=><button key={c.id} className={'finding '+c.state} onClick={()=>openCheck(c)}><span>{c.state==='fail'?<TriangleAlert/>:c.state==='pass'?<CircleCheck/>:<CircleAlert/>}</span><div>{c.title}<small>{c.evidenceDesign&&c.evidenceDesign!==hash?'Recheck · ':''}{status[c.state]} · {c.id}</small></div><ChevronRight/></button>)}
    {!checks.length&&<p>No findings in this filter.</p>}</div>
    <External href={sources.IN}>Indiana code register</External>
  </div>
}
export function Milestones({go,d,hash,stage,chooseStage,taskOpen,open,report,select}){
  const current=stages[stage], log=progress(d,hash,report);
  const prior=log.states.slice(0,stage).find(s=>s.recorded<s.entries.length);
  return <div className="scroll panelcontent"><div className="row"><span className="caps">Stage {stage+1} of 8</span><button className="textlink" onClick={()=>open('overview')}>All stages</button></div>
   <h2>{current.name}</h2><p className="subtle">{current.summary}</p>
   <button className="outline fill" onClick={()=>go(['overview','civil','model','engineering','code','plans','field','field'][stage])}>{['Project review','Survey and civil tools','Building sheets','Engineering studies','Code and document checks','Plan room','Field log','Handover records'][stage]}<ChevronRight/></button>
   {prior&&<button className="textlink" onClick={()=>chooseStage(prior.stage)}><CircleAlert/>Earlier records open · {prior.name}</button>}
   {stage===0&&<><p className="brief">{d.notes||'Add your design goals, constraints and budget.'}</p><button className="outline fill" onClick={()=>open('brief')}>Edit project brief</button><button className="textlink" onClick={()=>open("trace")}><Ruler/>Measure a plan image</button></>}
   {(stage===1||stage===2)&&<button className="outline fill" onClick={()=>select(stage===1?1:0)}>Edit {stage===1?'site placement':'building dimensions'}</button>}
   {stage===6&&<button className="outline fill" onClick={()=>taskOpen(current.tasks.find(t=>t.id==='final'))}><Ruler/>Compare stair measurements</button>}
   <h4>Evidence to collect</h4>
   {current.tasks.map(t=>{
     const state=recordState(d,t.id,hash);
     return <button className={'task '+state} key={t.id} onClick={()=>taskOpen(t)}>
       {state==='recorded'?<FileCheck2/>:state==='outdated'?<Clock3/>:<FileText/>}<div>{t.title}<small>{t.role} · {state==='blocked'?'Open issue':state==='open'?'Add evidence':state==='recorded'?'Recorded':'Recheck'}</small></div><ChevronRight/></button>
   })}
   <p className="subtle">Records track supporting evidence. Only the responsible professional or authority can approve the work.</p>
   <button className="outline fill" onClick={()=>stage<7?chooseStage(stage+1):open('overview')}>{stage<7?'View '+stages[stage+1].name.toLowerCase():'Review project record'}</button>
  </div>
}
