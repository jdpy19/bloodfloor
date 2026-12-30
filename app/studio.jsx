'use client';
import {blood} from '../domain/blood.js';
import {useState,useRef,useMemo,useEffect} from 'react';
import {ChevronRight,ChevronDown,Check,CloudCheck,Download,Plus,History,FolderOpen,Layers3,ShieldCheck,PenTool,Map,House,FileText,FileCheck2,SlidersHorizontal,ClipboardList,HardHat,Wrench,SquareTerminal,Undo2,Redo2,Menu,X,TriangleAlert,ArrowUpRight,ScanLine,BookOpen,Save,CodeXml,Upload,Copy,Maximize,Clock3,Info,MapPin,CircleCheck,CircleDashed,Ellipsis,FileJson,Building2,SquarePen,FileUp,SearchCheck,ShieldAlert,Eye,Route,PanelsTopLeft} from 'lucide-react';
import {starter,designKey,projectDay,observations,designFields,validate,propose,basis,recordState,delta,fields,policy,defaults,tasks} from '../domain/project.js';
import {load,fmt,sources} from '../domain/verify.js';
import {stages,progress} from '../domain/stages.js';
import {readParcel} from '../drawings/plot.js';
import {showcase,svgFile} from '../drawings/deliver.js';
import {handover} from '../drawings/handover.js';
import {dxf} from '../drawings/cad.js';
import {ifc} from '../drawings/bim.js';
import {inspectBuilding} from '../domain/intake.js';
import {modelTypes} from '../domain/model.js';
import Standards from './standards';
import {standardsFor,standardsReview} from '../domain/standards.js';
import Workspace,{destinations} from './workspace';
import {coord,currentModel,withCoord,buildingKeys} from '../domain/contract.js';
import {previewProposal} from '../domain/proposals.js';
import {checkProject,publicReview} from '../domain/review.js';
import {gallery} from '../drawings/gallery.js';
import {documentSet} from '../drawings/documents.js';
import {fieldHandover} from '../domain/field.js';
import Trace from './trace';
import Viewer,{sheetTags} from './viewer';
import {External,Inspector,Findings,Milestones,ft,counts} from './panels';

const icons=[FileText,Map,House,Wrench,FileCheck2,HardHat,SearchCheck,ClipboardList];
const clone=val=>structuredClone(val),pretty=val=>JSON.stringify(val,null,2);
const day=projectDay;
const stamp=s=>new Date(s).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
const headers={'X-Fieldwork':'1'};
async function api(url,opts){
  const response=await fetch('/api/'+url,{cache:'no-store',...opts});
  const value=await response.json().catch(()=>null);
  if(!response.ok||!value)throw Error(value?.error||'No connection to project storage. Export a backup and retry.');
  return value;
}
function uploadFile(file){
  return api('files?name='+encodeURIComponent(file.name),{method:'POST',headers:{...headers,'Content-Type':file.type},body:file});
}
function saveAs(name,text,type='application/json'){
  const href=URL.createObjectURL(new Blob([text],{type}));const link=document.createElement('a');
  link.href=href;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),20000);
}
function Modal({title,children,close,busy}){
  const ref=useRef(null);
  useEffect(()=>{ref.current.showModal();const el=ref.current;return()=>el?.close()},[]);
  return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();if(!busy)close()}} onClick={e=>{if(!busy&&e.target===e.currentTarget)close()}}>
   <article><div className="modalHead"><h2>{title}</h2><button className="icon" aria-label="Close" disabled={busy} onClick={close}><X/></button></div>{children}</article></dialog>
}
function Option({icon:Icon,title,info,action}){return <button className="option" onClick={action}><Icon/><span>{title}<small>{info}</small></span><ChevronRight/></button>}
function CodeEntry({value,setValue}){return <textarea spellCheck={false} className="control code" aria-label="JSON input" value={value} onChange={e=>setValue(e.target.value)}/>}
const captions={standards:'Standards & evidence',intake:'Import a building',replace:'Review building import',trace:'Measure a plan image',projects:'Projects',save:'Save revision',new:'New project',brief:'Project brief',check:'Review finding',overview:'Project record',task:'Document evidence',agent:'AI workspace',patch:'Review proposal',export:'Export project',parcel:'Import lot boundary',history:'Revision history',compare:'Compare revisions',ranges:'Template limits',schedule:'Room schedule',discard:'Unsaved changes',help:'About Fieldwork',inspiration:'Design reference'};
export default function Studio(){
  const [d,setD]=useState(starter),[saved,setSaved]=useState(starter),[project,setProject]=useState('sample'),[rev,setRev]=useState(0),[stampKey,setStamp]=useState({key:null,hash:''});
  const key=useMemo(()=>designKey(d),[d]),hash=stampKey.hash;
  const [engine,setEngine]=useState(null),[fatal,setFatal]=useState(''),[ready,setReady]=useState(false);
  const [tab,setTab]=useState('concept');
  const go=id=>{if(!busy&&Object.hasOwn(destinations,id)){setTab(id);setSidebar(false);setTools(false)}};
  const [rotate,setRotate]=useState(0);
  const [stage,setStage]=useState(2),[sheet,setSheet]=useState(0),[part,setPart]=useState(''),[panel,setPanel]=useState('model');
  const [sidebar,setSidebar]=useState(false),[showTools,setTools]=useState(false),[dialog,setDialog]=useState(null),[err,error]=useState(''),[toast,note]=useState(''),[busy,setBusy]=useState(false);
  const [undo,U]=useState([]),[redo,R]=useState([]),[projects,P]=useState([]),[revs,H]=useState([]),[comparison,cmp]=useState(null);
  const [finding,F]=useState(null),[task,T]=useState(null),[form,update]=useState({}),[text,setText]=useState(''),[upload,setUpload]=useState(null),[draftPatch,setPatch]=useState(null);
  const [measures,setMeasures]=useState({});
  const pending=useRef(null), timer=useRef(null), booted=useRef(false);
  const report=useMemo(()=>engine?.(d,hash),[engine,d,hash]);
  const review=useMemo(()=>engine?checkProject(d,hash,engine):null,[d,hash,engine]);
  const custom=!!d.work?.model;
  const dirty=(!rev && project!=='sample')||JSON.stringify(d)!==JSON.stringify(saved);
  const issued=dirty||!rev?'draft':rev;
  const slug=d.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,60).replace(/^-|-$/g,'')||'project';
  const message=msg=>{note(msg);clearTimeout(timer.current);timer.current=setTimeout(()=>note(''),4500)};
  const close=()=>{error('');setDialog(null)};
  const open=name=>{error('');setDialog(name);setSidebar(false)};
  const fail=e=>{const msg=e.message||String(e);if(dialog)error(msg);else message(msg)};
  async function work(fn){if(busy)return;setBusy(true);error('');try{await fn()}catch(e){fail(e)}finally{setBusy(false)}}
  function swap(data,id,version){
    validate(data);setTab(data.work?.model?'model':'concept');setD(data);setSaved(data);setProject(id);setRev(version);U([]);R([]);close();setPart('');setPanel('model');setStage(2);setSheet(0);setTools(false);
  }
  function edit(data){
    validate(data);
    if(JSON.stringify(data)===JSON.stringify(d))return;
    U(t=>[...t.slice(-39),d]);R([]);setD(data);
  }
  const moveHistory=back=>{const a=back?undo:redo;if(!a.length)return;(back?U:R)(a.slice(0,-1));(back?R:U)(t=>[...t,d]);setD(a.at(-1))};
  function change(patch){try{if(custom&&buildingKeys.some(k=>Object.hasOwn(patch,k)))throw Error('Open Building to edit this design.');edit({...d,p:{...d.p,...patch}});return true}catch(e){message(e.message);return false}}
  function chooseStage(i){setTab('concept');setSidebar(false);setStage(i);setTools(true);setPanel('stage');setPart('');if(i===1||i===3)setSheet(1);else if([0,2,4,5,7].includes(i))setSheet(0);else setSheet(3)}
  function select(i){setSheet(i);setPart('');setPanel('model');if(i===1)setStage(1);else setStage(2)}
  function choosePart(id){setPart(id);if(id){setPanel('model');setTools(true)}}
  function showPanel(id){setTools(true);setPanel(id)}
  function inspect(check){F(check);open('check');setSheet(check.sheet);setPart(check.part)}
  function taskOpen(t){
    const r=d.records[t.id];
    setMeasures({risers:r?.readings?.risers.join(', ')||'',treads:r?.readings?.treads.join(', ')||''});
    T(t);update(r?{...r}:{by:'',note:'',date:day(),file:null});setUpload(null);open('task');
  }
  const [sourceQuery,setSourceQuery]=useState('');
  function dialogOpen(name,source=''){
    if(name==='standards')setSourceQuery(source);
    if(name==='brief')update({name:d.name,notes:d.notes,location:d.location,jurisdiction:d.jurisdiction});
    if(name==='save')setText(rev?'':'Initial design');
    if(name==='agent'){
      const stair=currentModel(d).stairs[0];
      setText(pretty({project,base:rev,design:hash,...(custom&&stair?{objects:[{collection:'stairs',id:stair.id,changes:{risers:stair.risers===16?17:16}}]}:{changes:custom?{x:d.p.x===84?85:84}:{risers:d.p.risers===16?17:16}})}));
    }
    if(name==='parcel'||name==='intake')setText('');
    open(name);
  }
  const guarded=fn=>{if(!dirty){fn();return}pending.current=fn;open('discard')};
  const readRevision=(id,revision)=>api('projects?id='+id+(revision?'&rev='+revision:''));
  async function loadProject(id){
    if(id==='sample'){swap(starter(),'sample',0);return}
    const row=await readRevision(id);
    swap(row.data,id,row.rev);
  }
  useEffect(()=>{
    if(booted.current)return;booted.current=true;
    async function boot(){
      try{
        const mod=await fetch('/fieldwork.wasm',{cache:'no-store'});
        if(!mod.ok)throw Error('Verification engine unavailable');
        const verify=await load(await mod.arrayBuffer());verify(starter());setEngine(()=>verify);
      }catch(e){setFatal('The Blood verification engine could not start. Reload to retry.');return}
      try{
        const list=await api('projects');P(list);
        const params=new URLSearchParams(location.search);
        const requested=params.get('project');const id=requested==='sample'||list.some(r=>r.project===requested)?requested:list[0]?.project;
        if(id)await loadProject(id);
        const view=params.get('view');
        if(view&&Object.hasOwn(destinations,view))setTab(view);
        const i=sheetTags.indexOf(params.get('sheet'));if(i>=0)select(i);
      }catch(e){message(e.message)}
      setReady(true);
    }boot();
  },[]);
  useEffect(()=>{if(!ready)return;const u=new URL(location.href);u.searchParams.set('sheet',sheetTags[sheet]);u.searchParams.set('project',project);u.searchParams.set('view',tab);history.replaceState(null,'',u)},[sheet,project,ready,tab]);
  useEffect(()=>{
    if(stampKey.key===key)return;
    let valid=true;
    basis(d).then(hash=>{if(valid)setStamp({key,hash})}).catch(()=>{if(valid)setFatal('The design reference could not be computed. Reload this secure page.')});
    return()=>{valid=false};
  },[d,key,stampKey.key]);
  useEffect(()=>{
    function before(e){if(dirty){e.preventDefault();e.returnValue=''}}
    function keys(e){if(stampKey.key!==key||!ready||busy||dialog||['TEXTAREA','INPUT','SELECT'].includes(e.target.tagName))return;
      if(e.ctrlKey||e.metaKey){
        if(e.key==='s'){e.preventDefault();dialogOpen('save')}
        if(e.key.toLowerCase()==='z'){e.preventDefault();moveHistory(!e.shiftKey)}
      }
      if(e.key==='Escape'){setSidebar(false);setTools(false);setPart('')}
    }
    window.addEventListener('beforeunload',before);window.addEventListener('keydown',keys);return()=>{window.removeEventListener('beforeunload',before);window.removeEventListener('keydown',keys)};
  });
  const openList=()=>{open('projects');api('projects').then(P).catch(e=>error(e.message))};
  const openHistory=()=>work(async()=>{H(rev?await api('projects?id='+project+'&history'):[]);open('history')});
  async function save(){
    const id=project==='sample'?crypto.randomUUID():project;
    const reason=text.trim();
    const result=await api('projects',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({id,base:rev,data:d,reason})});
    setProject(id);setRev(result.rev);setSaved(d);U([]);R([]);close();message('Revision '+result.rev+' saved privately');
  }
  async function record(){
    if(form.note.trim().length<3||!form.by.trim()||!form.date||form.date>day())throw Error('Add an existing reference, responsible person and date through today.');
    const details={...form,basis:await basis(d)};
    if(task.id==='final'){
      delete details.readings;
      if(measures.risers.trim()||measures.treads.trim()){
        const parse=value=>value.trim().split(/[,;\s]+/).map(x=>/^([0-9]+(\.[0-9]*)?|\.[0-9]+)$/.test(x)?Number(x):NaN);
        details.readings={risers:parse(measures.risers),treads:parse(measures.treads)};
      }
    }
    validate({...d,records:{...d.records,[task.id]:details}});
    let file=form.file;
    if(upload){
      if(upload.size>12582912)throw Error('Choose a file under 12 MB.');
      file=await uploadFile(upload);
    }
    const data={...d,records:{...d.records,[task.id]:{...details,file}}};
    edit(data);close();if(details.readings||details.values)showPanel('checks');message('Added to draft. Save a revision to keep this record.');
  }
  async function proposal(){
    const result=await previewProposal(d,project,rev,JSON.parse(text),engine);
    setPatch(result);open('patch');
  }
  function importProject(file){
    work(async()=>{
      if(!file||file.size>4500000)throw Error('Choose a Fieldwork JSON file under 4.5 MB.');
      const data=validate(JSON.parse(await file.text()));
      if(!engine(data).lot.valid)throw Error('Invalid parcel.');
      guarded(()=>{swap(data,crypto.randomUUID(),0);message('Imported as a new draft. Save a revision to keep it.')});
    });
  }
  if(fatal)return <div className="loading">{fatal}<button className="primary" onClick={()=>location.reload()}>Reload</button></div>
  if(!ready||!report||!hash)return <div className="loading"><img src="/favicon.svg" width="40" alt=""/>Opening Bloodfloor…</div>;
  const log=progress(d,hash,report);
  const keyset=tasks.filter(t=>recordState(d,t,hash)==='recorded');
  const issues=counts(report,'fail'),good=review.summary.pass;
  const action=(txt,fn,disabled=false)=><div className="actions"><button className="outline" onClick={close} disabled={busy}>Cancel</button><button className="primary" disabled={disabled||busy} onClick={()=>work(fn)}>{busy?'Working…':txt}</button></div>
  const input=(k,label,type='text',max=120)=><label className="formLabel">{label}<input className="control" type={type} maxLength={max} max={type==='date'?day():undefined} value={form[k]} onChange={e=>update({...form,[k]:e.target.value})}/></label>;
  const download=(name,txt,type)=>{saveAs(slug+'-'+name,txt,type);close();message('Download prepared')};
  const fileIn=(cb,accept='.json,.geojson')=><label className="outline file"><FileUp/>Choose file<input type="file" accept={accept} onChange={e=>{const f=e.target.files[0];if(f)cb(f);e.target.value=''}}/></label>;
  function contents(){
    switch(dialog){
      case 'standards':return <Standards review={review} download={saveAs} initial={sourceQuery}/>;
      case 'projects':return <>
        <Option icon={Plus} title="New project" info="Start from the editable farmhouse template" action={()=>{update({name:'',location:''});open('new')}}/>
        <Option icon={House} title="Modern Farmhouse" info="Bloodfloor Studio · Sample concept" action={()=>guarded(()=>loadProject('sample'))}/>
        {projects.map(row=><Option icon={FolderOpen} key={row.project} title={row.title} info={'Rev. '+row.rev+' · '+stamp(row.saved)} action={()=>guarded(()=>work(()=>loadProject(row.project)))}/>)}
        <h4>Import a project backup</h4><p>Open a JSON backup as a new draft. Attachment links work only in this private account.</p>{fileIn(importProject,'.json')}
      </>;
      case 'discard':return <><p>Opening another project will discard this draft. Export a backup or save it first.</p><button className="textlink" onClick={()=>dialogOpen('save')}>Save this draft</button>{action('Discard changes',()=>pending.current?.())}</>;
      case 'new':return <>{input('name','Project name','text',90)}{input('location','Site or location','text',180)}<p>The starting layout is conceptual. Confirm all dimensions and site assumptions.</p>{action('Create draft',()=>{const data={...starter(form.name.trim(),false),location:form.location};data.p.risers=16;guarded(()=>{swap(data,crypto.randomUUID(),0);chooseStage(0)})},!form.name.trim())}</>;
      case 'save':return <><p>{d.name} · Revision {rev+1}</p><label className="formLabel">Change summary<input autoFocus className="control" maxLength={160} value={text} onChange={e=>setText(e.target.value)} placeholder="Describe the change"/></label>
        <p>Failed checks · {review.summary.fail} / Manual or unresolved · {review.checks.length-good-review.summary.fail} / Field discrepancies · {review.field.discrepancies}. Saves retain the model and evidence history. This never issues a construction approval.</p>{action('Save revision',save,!text.trim())}</>;
      case 'brief':return <>{input('name','Project name','text',90)}{input('location','Site or location','text',180)}
        <label className="formLabel">Review jurisdiction<select className="control" value={form.jurisdiction} onChange={e=>update({...form,jurisdiction:e.target.value})}>{['Unconfirmed','City of Noblesville','Hamilton County','Other'].map(v=><option key={v}>{v}</option>)}</select></label><p>Checks use selected Indiana rules for a new residence. Confirm the applicable code and jurisdiction with the relevant authority.</p>
        <label className="formLabel">Brief, constraints and goals<textarea className="control" value={form.notes} maxLength={5000} onChange={e=>update({...form,notes:e.target.value})}/></label>
        {action('Update brief',()=>{edit({...d,...form});close()})}</>;
      case 'trace':return <Trace d={d} apply={changes=>{if(change(changes)){close();select(0);message('Assumed dimension applied. Verify against measured plans.')}}}/>;
      case 'inspiration':return <><img src="/house.svg" alt="Farmhouse elevation study" className="reference"/><p>Bloodfloor Studio · Modern Farmhouse. This elevation study guides exterior style. All modeled dimensions are design assumptions.</p><button className="primary" onClick={()=>{select(2);close()}}>View front elevation</button><p><a className="textlink" href="/modern-farmhouse.html" target="_blank" rel="noopener">Open sample concept set<ArrowUpRight/></a></p></>;
      case 'check':return <><span className={'state '+finding.state}>{finding.state} · {finding.id}</span><h2>{finding.title}</h2><p>{finding.detail}</p>{finding.url?<External href={finding.url}>{finding.ref}</External>:<small>{finding.ref}</small>}
        <p><button className="textlink" onClick={()=>dialogOpen('standards',standardsFor(finding)[0])}>Review standards & evidence</button></p>
        {finding.evidenceDesign&&finding.evidenceDesign!==hash&&<p className="notice">Earlier design record. Recheck all measurements before using them.</p>}
        {finding.task?<div className="actions"><button className="primary" onClick={()=>{const i=stages.findIndex(s=>s.tasks.some(t=>t.id===finding.task));chooseStage(i);taskOpen(stages[i].tasks.find(t=>t.id===finding.task))}}>Edit measurements</button></div>:finding.patch&&!custom?<><div className="diff"><span>Risers <b>{d.p.risers} → {finding.patch.risers}</b></span><span>New rise per step <b>{fmt(engine(propose(d,finding.patch)).riser)}″</b></span><span>Stair run <b>{ft(report.run)} → {ft(engine(propose(d,finding.patch)).run)}</b></span></div>
          <p>Adjusts the drawings and reruns all checks. Existing evidence will require review.</p>
          {action('Apply to draft',()=>{edit(propose(d,finding.patch));close();showPanel('model');message('Design updated. Review the stair section.')})}</>:<div className="actions"><button className="primary" onClick={()=>{close();showPanel('model')}}>Inspect drawing</button></div>}</>;
      case 'overview':return <><p>{keyset.length} of {tasks.length} records are linked to this design. {log.stale.length} need rechecking. Open issues · {log.blocked.length}. A record does not certify the work.</p>
        {log.next&&<><h4>{log.next.state==='blocked'?'Resolve first':'Next record'}</h4><Option icon={ClipboardList} title={log.next.title} info={stages[log.next.stage].name+' · '+log.next.role} action={()=>{chooseStage(log.next.stage);taskOpen(stages[log.next.stage].tasks.find(t=>t.id===log.next.id))}}/></>}
        <h4>All stages</h4>{stages.map((s,i)=><Option icon={icons[i]} key={i} title={s.name} info={s.tasks.filter(t=>keyset.includes(t.id)).length+' of '+s.tasks.length+' recorded'} action={()=>{chooseStage(i);close()}}/>)}</>;
      case 'task':return <><span className="caps">{task.role}</span><h2>{task.title}</h2><p>{task.detail}</p>
       {task.url&&<External href={task.url}>{task.source}</External>}
       {d.records[task.id]&&d.records[task.id].basis!==hash&&<p className="notice">The design changed. Recheck the record against this revision before confirming.</p>}
       <label className="formLabel">Status<select className="control" value={form.blocked?'issue':'recorded'} onChange={e=>update({...form,blocked:e.target.value==='issue'})}><option value="recorded">On file</option><option value="issue">Open issue · Follow up</option></select></label>
       <label className="formLabel">Record or reference<textarea className="control short" value={form.note} maxLength={2400} onChange={e=>update({...form,note:e.target.value})} placeholder="Record number, scope, decision or unresolved items"/></label>
       <div className="row two">{input('by','Responsible person')}{input('date','Evidence date','date')}</div>
       {observations[task.id]&&<><h4>{observations[task.id].label}</h4><p>{observations[task.id].help}</p><div className="observe">{Object.entries(observations[task.id].values).map(([k,[label,min,max]])=><label key={k} className="formLabel">{label}<input type="number" step="any" min={min} max={max} className="control" placeholder="Unknown" value={form.values?.[k]??''} onChange={e=>update({...form,values:{...Object.fromEntries(Object.keys(observations[task.id].values).map(v=>[v,null])),...form.values,[k]:e.target.value===''?null:Number(e.target.value)}})}/></label>)}</div></>}
       {task.id==='final'&&!custom&&<><h4>Optional stair measurements</h4><p>Report one full straight flight, bottom to top. Enter decimal inches separated by commas. The design has {d.p.risers} risers and {d.p.risers-1} treads. Leave both blank if unknown.</p>
         {['risers','treads'].map(k=><label key={k} className="formLabel">{k==='risers'?'Measured riser heights':'Measured tread depths'}<textarea className="control short" value={measures[k]} maxLength={500} onChange={e=>setMeasures({...measures,[k]:e.target.value})}/></label>)}</>}
       {form.file&&!upload&&<a className="textlink" download href={'/api/files?id='+form.file.id}>{form.file.name}<Download/></a>}
       {(upload||form.file)&&<button className="plain" onClick={()=>{if(upload)setUpload(null);else update({...form,file:null})}}>{upload?'Clear selected file':'Detach file from draft'}</button>}
       <p>{upload?.name||'Optional JPG, PNG, WebP or PDF up to 12 MB.'}</p>
       {fileIn(setUpload,'.pdf,.png,.jpg,.jpeg,.webp')}
       <p>Recording uploads the file to private storage. It stays there even if you discard this draft or detach it later.</p>
       {action('Record evidence',record,!form.by.trim()||!form.note.trim())}</>;
      case 'intake':return <><p>Load a building/1 model from another design or an AI draft. The lot, project brief, engineering cases and register stay in place. Use local inches, east-positive X, south-positive Y and elevations above your floor datum.</p>
        <div className="row">{fileIn(file=>work(async()=>{if(file.size>1500000)throw Error('Choose a building JSON file up to 1.5 MB.');setText(await file.text())}),'.json')}
        <button className="textlink" onClick={()=>saveAs('building-fields.json',pretty(modelTypes))}>Field definitions<Download/></button></div>
        <CodeEntry value={text} setValue={setText}/>
        {action('Validate and compare',async()=>{const preview=await inspectBuilding(d,JSON.parse(text),engine);setPatch(preview);open('replace')},!text.trim())}</>;
      case 'replace':return <><p>Import replaces building geometry in this draft. The concept becomes a reference. Check room labels, assemblies, loads, placement and evidence against the new geometry.</p>
        <h4>{draftPatch.changes.length} changed objects · {draftPatch.result.summary.fail} failures</h4>
        <div className="diff">{draftPatch.changes.map(t=><span key={t.kind+t.id}>{t.kind} / {t.id}<b>{t.action} {t.properties.map(c=>c.key+' '+(c.before??'—')+' → '+(c.after??'—')).join(', ')}</b></span>)}</div>
        {draftPatch.result.checks.filter(c=>c.state==='fail').map(c=><p key={c.id} className="warn">{c.title} · {c.detail}</p>)}
        {action('Replace in draft',()=>{edit(draftPatch.updated);setTab('model');close()})}</>;
      case 'agent':return <><p>Give an agent the model and review JSON. Paste its parameter changes here to preview the effects. Use changes for template dimensions or placement. Use objects for edits to building components. Object edits detach the building from the template. The input includes parcel geometry, building specs and check results. Proposals cannot change parcel boundaries, setbacks, evidence or rules.</p>
        <div className="row"><button className="outline" onClick={()=>saveAs(slug+'-input.json',pretty({project,base:rev,design:hash,model:d.p,building:currentModel(d),custom,jurisdiction:d.jurisdiction,fields:designFields,checks:review.checks,standards:standardsReview(review),policy}))}><Download/>Agent input</button>
        <a className="outline" href="/fieldwork-kit.zip" download><CodeXml/>CLI & source</a></div><h4>Proposed changes</h4>
        <CodeEntry value={text} setValue={setText}/><p>Lengths in inches. Lot dimensions, offsets, elevations and setbacks in feet. Pitch is rise per 12. Use the same project and revision.</p>{action('Check proposal',proposal)}</>;
      case 'patch':return <><p>Compare this proposal with your working draft.</p><div className="diff">{draftPatch.changes.map(c=><span key={c.key}>{c.key} <b>{c.before??'—'} → {c.after??'—'} {c.unit}</b></span>)}<span>Failed checks<b>{review.summary.fail} → {draftPatch.result.summary.fail}</b></span></div>
      {draftPatch.effects.map(e=><p key={e.id}>{e.id} · {e.before} → {e.after}</p>)}
      {draftPatch.result.checks.filter(c=>c.state==='fail').map(c=><p key={c.id} className="warn">{c.title} · {c.detail}</p>)}
      <p>Unresolved checks remain open. Recheck all affected evidence before relying on it.</p>
      {action('Apply to draft',()=>{edit(draftPatch.updated);close();setTab('overview')})}</>;
      case 'parcel':return <><p>Paste a single GeoJSON polygon in longitude and latitude, or local [x,y] points in feet. Local X runs east and Y south. Use a simple boundary with up to 500 vertices and no holes.</p>
        {fileIn(file=>work(async()=>{if(file.size>500000)throw Error('Choose a file smaller than 500 KB.');setText(await file.text())}))}
        <CodeEntry value={text} setValue={setText}/><p>The import uses a local bounding origin. Geographic conversion is approximate. Existing setbacks and placement will reset. Retain the original survey separately.</p>
        {action('Import boundary',()=>{
          const a=readParcel(text);
          const nd=validate({...d,p:{...d.p,...a,x:blood().measure_center(a.lotW,d.p.width),y:blood().measure_center(a.lotD,d.p.depth),front:null,side:null,rear:null,accuracy:null,startZ:null,endZ:null,run:null}});
          if(!engine(nd).lot.valid)throw Error('Check for overlapping edges or a self-intersecting parcel.');
          edit(nd);select(1);close();
        },!text.trim())}</>;
      case 'export':return <><p>{d.name} · {issued==='draft'?'Working draft':'Revision '+issued}</p>
        <Option icon={House} title="Bloodfloor Studio gallery" info="Shareable web page · Building views with neutral labels · No site or private records" action={()=>download('gallery.html',gallery(currentModel(d)),'text/html')}/>
        <Option icon={Layers3} title="Building sheets and schedules" info="Coordinated model · Printable HTML · Preliminary" action={()=>download('building.html',documentSet(currentModel(d),{name:d.name,revision:issued,hash}),'text/html')}/>
        {custom?<p>Template exports are disabled for edited buildings. Get individual vector sheets in Building.</p>:<>
        <Option icon={PanelsTopLeft} title="Offline drawing set" info="Interactive HTML · All six sheets · Print to PDF" action={()=>download('drawings.html',showcase(d,issued),'text/html')}/>
        <Option icon={ScanLine} title={'Current sheet · '+sheetTags[sheet]} info="Scalable vector drawing · SVG" action={()=>download(sheetTags[sheet]+'.svg',svgFile(d,issued,sheet,rotate),'image/svg+xml')}/>
        <Option icon={PenTool} title="CAD floor plan" info="Ground floor · DXF R12 · Model units in inches" action={()=>download('A101.dxf',dxf(d.p),'image/vnd.dxf')}/>
        <Option icon={Building2} title="BIM massing model" info="IFC4 · Exterior shell without openings or framing" action={()=>download('massing.ifc',ifc(d.p),'application/x-step')}/>
        </>}
        <Option icon={ShieldCheck} title="Verification report"   info="Checks, sources and milestone status · JSON" action={()=>download('review.json',pretty({project,revision:issued,design:hash,...publicReview(review),stages:log.states,evidence:tasks.map(id=>({id,status:recordState(d,id,hash)}))}))}/>
        <Option icon={HardHat} title="Field register" info="Plan register, reviews and field history · Private HTML" action={()=>download('field.html',fieldHandover(coord(d).field,hash),'text/html')}/>
        {!custom&&<Option icon={ClipboardList} title="Private milestone report"  info="Evidence log, open issues and checks · Printable HTML" action={()=>download('handover.html',handover(d,issued,report,hash),'text/html')}/>}
        <Option icon={FileJson} title="Private project backup" info="Model and evidence references · JSON" action={()=>download('backup.json',pretty(d))}/>
        <p>The Bloodfloor Studio gallery shows building geometry. The six-sheet concept export also shows the project name and lot sketch. Review specifications and locations before sharing. Keep the originals of all documents.</p></>;
      case 'history':return <><div className="row"><button className="outline" disabled={!undo.length} onClick={()=>{moveHistory(true);close()}}><Undo2/>Undo</button><button className="outline" disabled={!redo.length} onClick={()=>{moveHistory(false);close()}}><Redo2/>Redo</button></div>{!revs.length&&<p>Save your first revision to start a history of decisions and drawings.</p>}
        {revs.map(r=><Option icon={Clock3} key={r.rev} title={'Rev. '+r.rev+' · '+r.reason} info={stamp(r.saved)} action={()=>work(async()=>{const earlier=await readRevision(project,r.rev);cmp({...earlier,hash:await basis(earlier.data)});open('compare')})}/>)}
        <button className="primary fill" onClick={()=>dialogOpen('save')}>Save revision</button></>;
      case 'compare':{
        const old=comparison.data,diffs=delta(old,d),changed=tasks.filter(t=>pretty(d.records[t])!==pretty(old.records[t]));
        return <><p>Revision {comparison.rev} → current draft</p><div className="diff">{diffs.map(c=><span key={c.key}>{fields[c.key][0]}<b>{c.before??'—'} → {c.after??'—'}</b></span>)}
        <span>Brief or location<b>{['name','location','jurisdiction','notes'].some(k=>d[k]!==old[k])?'Changed':'Unchanged'}</b></span><span>Site polygon<b>{pretty(old.p.points)!==pretty(d.p.points)?'Changed':'Unchanged'}</b></span>
        {['model','engineering','code','field'].map(k=><span key={k}>{k}<b>{pretty(coord(old)[k])===pretty(coord(d)[k])?'Unchanged':'Changed'}</b></span>)}
        <span>Evidence edits<b>{changed.length}</b></span><span>Failed checks<b>{checkProject(old,comparison.hash,engine).summary.fail} → {review.summary.fail}</b></span></div>
        <button className="textlink" onClick={()=>saveAs('revision-'+comparison.rev+'.html',documentSet(currentModel(old),{name:old.name,revision:comparison.rev,hash:comparison.hash}),'text/html')}>Download earlier sheets<Download/></button>
        <p>Restoring keeps the latest drawing register and field history. Recheck links and measurements.</p>{action('Restore as draft',()=>{edit(withCoord(clone(old),{field:coord(d).field}));close();message('Draft restored. Saved history is unchanged.')})}</>}
      case 'ranges':return <><p>This parametric template supports the ranges below. Limits describe the template, not legal requirements. The 3D view is an illustrative cutaway.</p><div className="diff">{Object.entries(fields).slice(0,9).map(([k,[name,unit,l,h]])=><span key={k}>{name}<b>{l}–{h} {unit}</b></span>)}</div></>;
      case 'schedule':return <><p>Open-plan zones are approximate. The upper floor includes low areas under the main roof. Select a room to inspect its dimensions.</p>{[0,5].map(i=><div key={i}><h4>{i===0?'Ground floor · A101':'Upper floor · A102'}</h4><div className="diff">{(i===5?report.upper:report.rooms).map(r=><button className="roomRow" key={r.id} onClick={()=>{select(i);choosePart(r.id);close()}}><span>{r.name}<b>{ft(r.w)} × {ft(r.h)} · {r.area.toFixed(1)} ft²</b></span></button>)}</div></div>)}</>;
      case 'help':return <><p>Start with the farmhouse concept or edit individual objects in Building. Open Project tools for drawings, engineering studies, plan review and the field log. Use it to study dimensions, compare revisions and collect project evidence. The sample is inspired by the Bloodfloor Studio elevation study.</p><p>The program screens selected Indiana rules for a new, straight residential stair and flat-ceiling rooms, simple lot containment, user-supplied setbacks, and selected reported survey, grade and upper escape-window measurements. They do not cover every exception or certify a survey, engineering design, permit or occupancy.</p><p>Manual and missing items stay visible. Consult the relevant authority and qualified professionals. The drawing set must remain preliminary.</p><External href={sources.IN}>Indiana code register</External><p><a className="textlink" target="_blank" rel="noopener" href="/modern-farmhouse-study.pdf">20-sheet study · PDF<ArrowUpRight/></a></p>
      <p><a className="textlink" target="_blank" rel="noopener" href="/modern-farmhouse-gallery.html">Bloodfloor Studio gallery sample<ArrowUpRight/></a></p><p>Blood 0.0.27 · {policy}</p><a href="/fieldwork-kit.zip" className="textlink" download>Get the verification source<Download/></a></>;
    }
  }
  return <div className="app" inert={stampKey.key!==key?true:undefined}>
   <header className="topbar" inert={busy?true:undefined}>
    <button className="icon hamburger" aria-label="Project navigation" onClick={()=>tab==="concept"?setSidebar(true):go("concept")}><Menu/></button>
    <button className="brand" onClick={()=>dialogOpen('help')}><img src="/favicon.svg" width="33" alt=""/>Bloodfloor</button>
    <button className="projectName" title="Open projects" onClick={openList}><FolderOpen/><span>{d.name}</span><ChevronDown/></button>
    <div className="topActions"><button className="outline wsSwitch" aria-label={tab==='concept'?'Project tools':'Concept'} onClick={()=>go(tab==='concept'?'overview':'concept')}><PanelsTopLeft/><span>{tab==='concept'?'Project tools':'Concept'}</span></button><div className="toolsCompact"><button className="icon" title="Undo" aria-label="Undo" disabled={!undo.length} onClick={()=>moveHistory(true)}><Undo2/></button><button className="icon" aria-label="Redo" title="Redo" disabled={!redo.length} onClick={()=>moveHistory(false)}><Redo2/></button></div>
    <button className="outline save" onClick={()=>dialogOpen('save')}>{dirty?<span className="dot"/>:<Save/>}<span>Save<span className="desktop"> revision</span></span></button>
    <button className="primary export" aria-label="Export" onClick={()=>open('export')}><Download/><span>Export</span></button></div>
   </header>
   {tab==='concept'?<>
   {sidebar&&<button aria-label="Close navigation" className="backdrop" onClick={()=>setSidebar(false)}/>}
   <aside className={'sidebar '+(sidebar?'visible':'')}>
     <div className="projectCard">
       {d.sample?<button className="thumb" aria-label="View reference elevation study" onClick={()=>open('inspiration')}><img src="/house.svg" alt="The Modern Farmhouse"/><Maximize/></button>:<button className="outline fill" onClick={openList}><FolderOpen/>Projects</button>}
       <button className="labelTitle" onClick={()=>dialogOpen('brief')}><span>{d.name}</span><SquarePen/></button>
       <p>{d.location||'Set project location'}</p>
     </div>
     <button className="wsProject" onClick={()=>go('overview')}><Layers3/>Project tools<ChevronRight/></button>
     <div className="navLabel"><span className="caps">Project stages</span><button aria-label={"Review stage progress, "+(log.blocked.length?log.blocked.length+" open":keyset.length+"/"+tasks.length)} onClick={()=>open('overview')}>{log.blocked.length?<strong className="warn">{log.blocked.length} open</strong>:keyset.length+'/'+tasks.length}</button></div>
     <nav className="stages" aria-label="Project stages">{stages.map((s,i)=>{
       const completed=s.tasks.every(t=>keyset.includes(t.id)),Icon=icons[i];
       return <button className={stage===i?'current':''} key={i} onClick={()=>chooseStage(i)}><Icon/><span>{s.name}</span>{log.blocked.some(t=>t.stage===i)?<TriangleAlert className="warn"/>:completed?<CircleCheck className="recorded"/>:stage===i?<ChevronRight/>:<CircleDashed/>}</button>})}</nav>
     <nav className="bottom"><button onClick={openHistory}><History/>Revision history</button><button onClick={()=>dialogOpen('agent')}><SquareTerminal/>AI workspace</button><button onClick={()=>dialogOpen('standards')}><BookOpen/>Standards</button><button onClick={()=>dialogOpen('help')}><Info/>About & scope</button></nav>
   </aside>
   {custom&&<button className="wsFrozen" onClick={()=>go('model')}>Template reference only · Open current building<ArrowUpRight/></button>}
   <Viewer {...{sheet,select,part,rev,dirty,report,rotate,setRotate}} p={d.p} setPart={choosePart} review={report}/>
   <aside className={'panel '+(showTools?'opened':'')}>
     <nav className="tabs">{[['model','Design',SlidersHorizontal],['checks','Checks',ShieldCheck],['stage','Stage',ClipboardList]].map(([id,label,Icon])=><button key={id} className={panel===id?'chosen':''} onClick={()=>showPanel(id)}><Icon/>{label}{id==='checks'&&issues>0&&<b>{issues}</b>}</button>)}<button className="icon mobileClose" aria-label="Close inspector" onClick={()=>setTools(false)}><X/></button></nav>
     {custom&&panel!=='stage'&&(panel==='checks'||sheet!==1)?<div className="panelcontent"><h3>Edited building</h3><p className="subtle">These concept sheets are frozen for reference. Open the current building for drawings and dimensions.</p><button className="primary fill" onClick={()=>go('model')}>Open building</button><button className="outline fill" onClick={()=>go('overview')}>All findings</button></div>:panel==='model'?<Inspector key={sheet+'-'+part} {...{d,engine,report,part,setPart,sheet,select,change,showPanel,stage,hash}} openCheck={inspect} open={dialogOpen}/>:panel==='checks'?<Findings hash={hash} report={report} openCheck={inspect}/>:<Milestones go={go} key={stage} open={dialogOpen} {...{d,hash,stage,chooseStage,taskOpen,report,select}}/>}
   </aside>
   <nav className="mobileNav"><button onClick={()=>showPanel('model')}><SlidersHorizontal/>Design</button><button onClick={()=>showPanel('checks')}><ShieldCheck/>Checks {issues>0?'('+issues+')':''}</button><button onClick={()=>showPanel('stage')}><ClipboardList/>Stage</button></nav>
   </>:<Workspace key={project} {...{tab,d,hash,edit,go,project,rev,dirty}} r={review} locked={busy} lock={setBusy} open={dialogOpen} history={openHistory} download={saveAs}
    record={id=>{const stage=stages.find(s=>s.tasks.some(t=>t.id===id));taskOpen(stage.tasks.find(t=>t.id===id))}}
    upload={uploadFile}/>}
   {dialog&&<Modal key={dialog} title={captions[dialog]} close={close} busy={busy}>{err&&<div className="error" role="alert">{err}</div>}{contents()}</Modal>}
   {toast&&<div className="toast" role="status">{toast}</div>}
  </div>
}
