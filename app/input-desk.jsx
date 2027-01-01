'use client';
import {useState,useEffect,useRef} from 'react';
import {FileScan,ArrowRight,Download} from 'lucide-react';
import {projectDay} from '../domain/project.js';
import {coord,currentModel} from '../domain/contract.js';
import {disciplines,inputFields} from '../domain/inputLog.js';
import {inputStatus,prepareInput,attachOriginal} from '../domain/inputReview.js';
import {suggestValues} from '../domain/inputSuggestions.js';
import {readSource} from './read-source.jsx';
import './input-desk.css';

const fixed=['members','footings'];
const survey=['boundary','grades'];
const hints={
  boundary:'Use projected international feet. Enter the grid, vertical datum and benchmark. List perimeter corners in order, one E N pair per line. Omit the repeated closing point.',
  grades:'Use the boundary grid and benchmark. Enter E N existing Z finished Z, three lines per triangle. Do not mix datums or estimate missing corners.',
  members:'Use actual section dimensions. Changing a template creates an editable building. Confirm material, grade, bearing and connections separately.',
  footings:'Use actual dimensions in inches. Base is a local height relative to the level. A survey elevation must be converted separately.',
  beams:'Use the engineer’s load case. A linked section can set an unsized framing member. Confirm span, material, reactions and bearing.',
  thermal:'Enter a heating case for one zone. Cooling, ventilation and equipment selection require separate design.',
  power:'Enter one supply path. Confirm demand, protective devices and conductor selection with the electrical design.',
  water:'Enter one supply path at the design flow. Confirm fixture demand and pressure losses separately.',
  utilities:'Enter one gravity segment in the local site frame. Verify connections, cover and utility capacity separately.'
};

function SourceList({d,download}){
  const [states,show]=useState([]);
  useEffect(()=>{Promise.all(d.inputs.map(i=>inputStatus(d,i))).then(show)},[d]);
  return <section className="srcLog">
    <div><h3>Source register · {d.inputs.length}</h3>
      <button type="button" className="textlink" onClick={()=>download('private-source-register.json',JSON.stringify({
        project:d.name,approval:false,inputs:d.inputs},null,2))}><Download/>Export private register</button></div>
    <p>Names and dates record an attestation. A match compares recorded inputs with the draft. It does not verify a signature, license or approval.</p>
    {d.inputs.map((i,n)=><details key={n}>
      <summary><strong>{disciplines[i.kind]} · {i.target}</strong> {i.sheet} · {i.edition} · p. {i.page}
        <span>{states[n]}</span></summary>
      <p>{i.document} · {i.method} · Checked by {i.reviewer} on {i.checked}</p>
      {i.file?<a href={'/api/files?id='+encodeURIComponent(i.file.id)} download>Download original</a>:<p>Original held separately</p>}
      {i.digest&&<small>Source SHA-256 · {i.digest}</small>}
      <dl>{Object.entries(i.values).map(([key,value])=>{
        const [label,unit]=inputFields(i.kind)[key];
        return <div key={key}><dt>{label} {unit}</dt><dd>{value||'Unknown'}</dd></div>;
      })}</dl>
    </details>).reverse()}
  </section>;
}

function SourcePage({src,read}){
  const [page,set]=useState(src.page);
  return <>
    <h4>{src.name}</h4>
    {src.pages&&<small>Imported transcript. Check the claimed source fingerprint and page against the original.</small>}
    <div className="srcActions">
      {src.pages?<label>Scan page<select className="control" value={src.page} onChange={e=>read(+e.target.value,false)}>
        {src.pages.map(p=><option key={p}>{p}</option>)}</select></label>:
        src.count>1&&<><label>Page of {src.count}<input type="number" className="control" min="1" max={src.count} value={page} onChange={e=>set(e.target.value)}/></label>
          <button className="outline" type="button" disabled={!page} onClick={()=>read(Number(page),false)}>Read page</button></>}
      {src.file&&src.method==='text'&&<button className="outline" type="button" onClick={()=>read(src.page,true)}>Use OCR</button>}
    </div>
    <p>Showing page {src.page} · {src.method==='ocr'?'Optical character recognition':'Text extraction'}</p>
    {src.preview&&<details open className="srcImage"><summary>Page preview</summary>
      <div tabIndex={0} role="region" aria-label="Document preview"><img src={src.preview} alt="Source sheet"/></div></details>}
    <details open><summary>Recognized text</summary><pre>{src.text}</pre></details>
    <small>Check the original, including annotations and forms. A missing digit, decimal or unit can change the design.</small>
  </>;
}

function targets(d,kind){
  if(d.kind==='development')return d.development.features.filter(f=>f.kind==='lot');
  if(kind==='boundary')return [];
  if(fixed.includes(kind))return currentModel(d)[kind];
  return coord(d).engineering[kind];
}

function Comparison({proposal,values,kind,confirm}){
  const {metrics,checks,before,after,draft}=proposal;
  const prior=before?.row;
  return <section className="srcCompare" aria-label="Proposed input changes">
    <h3>Review changes · {draft.inputs.at(-1).target}</h3>
    <dl>{Object.entries(values).filter(([,v])=>v).map(([key,value])=>{
      const [label,unit]=inputFields(kind)[key];
      return <div key={key}><dt>{label} {unit}</dt><dd>{prior?.[key]!=null&&<>{prior[key]} → </>}{value}</dd></div>;
    })}</dl>
    {kind==='boundary'&&<p>{after.points.length} vertices. Review placement and service routes. House boundary changes clear location, jurisdiction, setbacks and grade readings. Other projects stay unchanged.</p>}
    {after.member&&<p>Linked framing · {after.member.id} · Review the section and connection details.</p>}
    {metrics.map(m=><p key={m.label}>{m.label} · <b>{Number(m.value.toFixed(4))} {m.unit}</b></p>)}
    {checks.map(c=><p key={c.id}><b>{c.title} · {c.state}</b> {c.detail}</p>)}
    <label className="srcAttest"><input type="checkbox" required onChange={e=>confirm(e.target.checked)}/>I compared the values, units and target with the cited source.{survey.includes(kind)&&' I confirmed international feet.'}</label>
    <small>Applies to this draft only. No design approval or construction release.</small>
  </section>;
}

function InputForm({d,src,kind,upload,apply,saving}){
  const parent=d.kind==='development',rows=targets(d,kind);
  const required=parent||fixed.includes(kind);
  const [target,select]=useState('');
  const [values,set]=useState(()=>src?.linked?.values??suggestValues(kind,src?.text??''));
  const [meta,update]=useState({document:src?.name??'',sheet:src?.linked?.sheet??'',edition:src?.linked?.edition??'',
    reviewer:'',checked:projectDay(),page:src?.page??1});
  const [proposal,stage]=useState(null),[accepted,confirm]=useState(false);
  const [keep,retain]=useState(false),[busy,lock]=useState(false),[error,fail]=useState('');
  const preview=useRef(null);
  const sourceFile=src?.file?d.inputs?.find(r=>r.file&&r.digest===src.digest)?.file??
    d.work?.field.plans.find(p=>p.file.digest===src.digest)?.file??null:src?.linked?.file??null;
  function invalidate(){stage(null);confirm(false);fail('')}
  function field(key,label,max,type='text'){
    return <label key={key}>{label}<input className="control" type={type} required maxLength={max}
      value={meta[key]} readOnly={key==='page'&&!!src} onChange={e=>{invalidate();update({...meta,[key]:e.target.value})}}/></label>;
  }
  async function submit(e){
    e.preventDefault();
    lock(true);saving(true);fail('');
    try{
      if(!proposal){
        const next=await prepareInput(d,{...meta,page:Number(meta.page),kind,target,values,
          method:src?.method??'manual',digest:src?.digest??null,file:sourceFile});
        stage(next);
      }else if(accepted){
        const result=keep?attachOriginal(proposal.draft,await upload(src.file)):proposal.draft;
        apply(result);
      }
    }catch(err){fail(err.message)}
    finally{lock(false);saving(false)}
  }
  useEffect(()=>{if(proposal)preview.current.scrollIntoView({block:'nearest'})},[proposal]);
  return <form onSubmit={submit}><fieldset disabled={busy}>
    <p>{hints[kind]}</p>
    {survey.includes(kind)&&<p>Use up to three decimal places. {kind==='boundary'&&(parent?'All lots must use one common origin.':'Use minimum E and maximum N as the house origin.')}</p>}
    {(parent||kind!=='boundary')&&<label>Destination<select required={required} className="control" value={target} onChange={e=>{invalidate();select(e.target.value)}}>
      <option value="">{required?'Choose a target':'Add to worksheet'}</option>
      {rows.map(r=><option key={r.id} value={r.id}>{r.id} · {r.name||r.type||r.level}</option>)}
      {kind==='grades'&&d.inputs?.filter(i=>i.kind===kind&&i.target.includes(',')).map((i,n)=>
        <option key={n} value={i.target}>Replace group · {i.target}</option>)}
    </select></label>}
    {required&&!rows.length&&<p>Add a target to the plan or model first.</p>}
    <div className="srcGrid">
      {Object.entries(inputFields(kind)).map(([key,[label,unit]])=><label className={key==='points'?'srcWide':''} key={key}>
        {label}{unit?' ('+unit+')':''}
        {key==='points'?<textarea className="control" rows="5" maxLength="30000" required value={values[key]??''}
          onChange={e=>{invalidate();set({...values,[key]:e.target.value})}}/>:
          <input className="control" maxLength="160" value={values[key]??''} onChange={e=>{invalidate();set({...values,[key]:e.target.value})}}/>}
      </label>)}
    </div>
    <h4>Trace to source</h4>
    {field('document','Document or calculation',180)}
    <div className="srcGrid">{field('sheet','Sheet or reference',40)}{field('edition','Edition',40)}
      {field('page','Source page',4,'number')}{field('checked','Checked on',10,'date')}
      {field('reviewer','Checked by',80)}</div>
    {src?.file&&!sourceFile&&<label className="srcAttest"><input type="checkbox" checked={keep} onChange={e=>retain(e.target.checked)}/>
      Store the original privately with the project. Requires document storage.</label>}
    {error&&<p className="error" role="alert">{error}</p>}
    <div ref={preview}>
      {proposal&&<Comparison {...{proposal,values,kind,confirm}}/>}
      <button className="primary" disabled={!!proposal&&!accepted}>{proposal?'Apply to draft':'Review changes'} <ArrowRight/></button>
    </div>
  </fieldset></form>;
}

export default function InputDesk({d,linked,upload,apply,download,saving,locked}){
  const parent=d.kind==='development';
  const [kind,choose]=useState('boundary'),[src,show]=useState(null);
  const [busy,lock]=useState(false),[error,fail]=useState(''),[version,bump]=useState(0);
  const original=useRef(null);
  const [retryPage,jump]=useState('1');
  function reset(next){show(next);fail('');bump(v=>v+1)}
  async function read(page,force){
    lock(true);reset(null);
    try{reset(await readSource(original.current,page,force))}
    catch(e){fail(e.message)}
    finally{lock(false)}
  }
  return <div className="sourceDesk" inert={locked}>
    <p>{d.name} · Scan locally or transcribe a source. Only reviewed values and their references enter the draft. Save a revision to retain them.</p>
    {!!d.inputs&&<SourceList {...{d,download}}/>}
    <div className="srcColumns">
      <section className="srcPane" aria-label="Source document">
        <h3><FileScan/>Source document</h3>
        <label>Read a document<input className="control" type="file" disabled={busy} accept=".pdf,.jpg,.jpeg,.png,.txt,.csv,.json"
          onChange={e=>{original.current=e.target.files[0];jump('1');e.target.value='';read(null,false)}}/></label>
        <small>PDF, PNG or JPEG up to 12 MiB · English OCR<br/>Text, CSV or offline scan JSON</small>
        {busy?<p role="status">Reading the page on this device…</p>:<>
          {error&&<p className="error" role="alert">{error}</p>}
          {error&&/\.pdf$/i.test(original.current.name)&&<>
            <label>Try PDF page<input className="control" type="number" min="1" max="5000" value={retryPage} onChange={e=>jump(e.target.value)}/></label>
            <button type="button" className="outline" onClick={()=>read(Number(retryPage),true)}>Read with OCR</button>
          </>}
          {linked&&<button className="outline" onClick={()=>{choose('boundary');reset({linked,name:linked.document,...linked})}}>Use linked lot survey</button>}
          {src&&<button type="button" className="textlink" onClick={()=>{original.current=null;reset(null)}}>Clear source</button>}
          {src?.linked?<p>Copied from the linked lot. Confirm the local origin and check the original before applying.</p>:
            src?<SourcePage {...{src,read}}/>:<p>Recognized labels with matching units can fill fields for review. Unclear values stay blank. You can enter values directly from the original.</p>}
        </>}
      </section>
      <section className="srcForm" aria-label="Reviewed inputs">
        <h3>Project inputs</h3>
        <label>Input type<select className="control" disabled={busy||parent||!!src?.linked} value={kind} onChange={e=>choose(e.target.value)}>
          {Object.entries(disciplines).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>
        {!busy&&<InputForm key={kind+version} {...{d,kind,src,upload,apply,saving}}/>}
      </section>
    </div>
  </div>;
}
