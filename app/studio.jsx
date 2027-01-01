'use client';
import {nativeView} from './native';
import {blood,describe,text as wire,render} from '../domain/blood.js';
import {useReducer,useState,useRef,useMemo,useEffect} from 'react';
import {ChevronRight,ChevronDown,Download,Plus,History,FolderOpen,Layers3,ShieldCheck,PenTool,Map,House,FileText,FileCheck2,SlidersHorizontal,ClipboardList,HardHat,Wrench,SquareTerminal,Undo2,Redo2,Menu,X,TriangleAlert,ArrowUpRight,ScanLine,BookOpen,Save,CodeXml,Maximize,Clock3,Info,CircleCheck,CircleDashed,FileJson,Building2,SquarePen,FileUp,SearchCheck,PanelsTopLeft} from 'lucide-react';
import {replaceDimensions,starter,designKey,projectDay,observations,validate,propose,basis,recordState,delta,fields,policy,tasks} from '../domain/project.js';
import {sitePreview,placeProject} from '../domain/site.js';
import {load,sources} from '../domain/verify.js';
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
import Development from './development';
import {Projects,PlanBar,rootProjects} from './projects';
import {developmentProject,validateStoredProject,linkedHouses} from '../domain/developmentProject.js';
import {emptyDevelopment,sampleDevelopment} from '../domain/development.js';
import {farmHouses,farmHouse,farmStarter} from '../domain/farmHouses.js';
import {bakerJamesFarm,farmStudyPlacement,isFarmLot} from '../domain/bakerJamesFarm.js';
import {coord,currentModel,withCoord} from '../domain/contract.js';
import {previewProposal} from '../domain/proposals.js';
import {checkProject,publicReview} from '../domain/review.js';
import {gallery} from '../drawings/gallery.js';
import {documentSet} from '../drawings/documents.js';
import {fieldHandover} from '../domain/field.js';
import InputDesk from './input-desk.jsx';
import {linkedSurvey} from '../domain/inputReview.js';
import {hasSurvey,restoreWithInputs} from '../domain/inputLog.js';
import Trace from './trace';
import Viewer,{sheetTags} from './viewer';
import {External,Inspector,Findings,Milestones} from './panels';

const icons=[FileText,Map,House,Wrench,FileCheck2,HardHat,SearchCheck,ClipboardList];
const pictures={
  ...Object.fromEntries(icons.map((Icon,i)=>['stage'+i,<Icon/>])),
  save:<Save/>,download:<Download/>,menu:<Menu/>,folder:<FolderOpen/>,down:<ChevronDown/>,workspace:<PanelsTopLeft/>,
  undo:<Undo2/>,redo:<Redo2/>,expand:<Maximize/>,pen:<SquarePen/>,layers:<Layers3/>,chevron:<ChevronRight/>,
  issue:<TriangleAlert className="warn"/>,complete:<CircleCheck className="recorded"/>,pending:<CircleDashed/>,
  history:<History/>,terminal:<SquareTerminal/>,book:<BookOpen/>,info:<Info/>,arrow:<ArrowUpRight/>,model:<SlidersHorizontal/>,
  checks:<ShieldCheck/>,stage:<ClipboardList/>,close:<X/>,plus:<Plus/>,house:<House/>,clock:<Clock3/>,scan:<ScanLine/>,
  cad:<PenTool/>,bim:<Building2/>,hardhat:<HardHat/>,json:<FileJson/>,code:<CodeXml/>,neighborhood:<Map/>
};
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
// Only request a listed house revision. Do not copy its private evidence to the plan.
async function readHome(id){
  const {data,rev}=await api('projects?id='+id);
  validate(data);
  return {p:data.p,model:data.work?.model,rev,observed:hasSurvey(data)};
}
function checkedFile(kind,file){
  const error=wire(kind,(p,n)=>render((q,m)=>blood().studio_file(p,n,file?.size,q,m),128));
  if(error)throw Error(error);
  return file;
}
function uploadFile(file){
  return api('files?name='+encodeURIComponent(file.name),{method:'POST',headers:{...headers,'Content-Type':file.type},body:file});
}
// BF-DEVELOPMENT. Restore the validated 0.001 ft grid after Blood subtracts
// the origin. Binary64 subtraction can move an exact span below a limit.
// Direct parcel and GeoJSON imports retain their original precision.
function developmentParcel(points){
  const lot=readParcel(JSON.stringify(points));
  const grid=value=>Math.round(value*1000)/1000;
  return {points:lot.points.map(point=>point.map(grid)),lotW:grid(lot.lotW),lotD:grid(lot.lotD)};
}
function parcelPatch(lot,{width,depth}){
  return JSON.parse(describe('studio_parcel',{lot,width,depth}));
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
// BF-UI. React serializes browser events. The engine owns the route,
// including batched stage, sheet and dialog changes.
function transition(state,{event,value}){
  return JSON.parse(describe('studio_route',{state,event,value,destinations}));
}
export default function Studio(){
  const [d,setD]=useState(starter),[saved,setSaved]=useState(starter),[project,setProject]=useState('sample'),[rev,setRev]=useState(0),[stampKey,setStamp]=useState({key:null,hash:''});
  const [engine,setEngine]=useState(null),[fatal,setFatal]=useState(''),[ready,setReady]=useState(false);
  const [projects,P]=useState([]);
  const [focus,setFocus]=useState(null),[origin,setOrigin]=useState(null);
  const lobby=project==='projects',parent=d.kind==='development',house=!parent&&!lobby;
  const concept=farmHouses.find(c=>c.id===d.concept);
  const [lotContext,setLotContext]=useState(null);
  const [sourcesOpen,showSources]=useState(false),[linked,setLinked]=useState(null);
  const [page,setPage]=useState('A101');
  const roots=rootProjects(projects);
  const owners=projects.filter(row=>row.children?.includes(project));
  const owner=lotContext&&(owners.find(row=>row.project===origin)??owners[0]);
  const houses=projects.filter(row=>row.kind!=='development');
  // The engineering defaults used in the design key require a loaded engine.
  const key=useMemo(()=>engine&&house?designKey(d):null,[engine,d,house]),hash=stampKey.key===key?stampKey.hash:'';
  const [{tab,stage,sheet,part,panel,sidebar,showTools,dialog,caption},dispatch]=useReducer(transition,{});
  const send=(event,value)=>dispatch({event,value});
  const go=value=>{if(!busy)send('go',value)};
  const [rotate,setRotate]=useState(0);
  const [err,error]=useState(''),[toast,note]=useState(''),[busy,setBusy]=useState(false);
  const [drawing,setDrawing]=useState(false);
  const [undo,U]=useState([]),[redo,R]=useState([]),[revs,H]=useState([]),[comparison,cmp]=useState(null);
  const [finding,F]=useState(null),[task,T]=useState(null),[form,update]=useState({}),[text,setText]=useState(''),[upload,setUpload]=useState(null),[draftPatch,setPatch]=useState(null);
  const [measures,setMeasures]=useState({});
  const pending=useRef(null), timer=useRef(null), booted=useRef(false);
  const report=useMemo(()=>house&&engine?.(d,hash),[engine,d,hash,house]);
  const review=useMemo(()=>house&&engine?checkProject(d,hash,engine):null,[d,hash,engine,house]);
  const custom=!!d.work?.model;
  const detailed=!!(concept&&custom);
  // A gallery model owns the plans. Older concept bookmarks open that model too.
  const activeTab=detailed&&tab==='concept'?'model':tab;
  const dirty=(!lobby&&!rev&&project!=='sample')||JSON.stringify(d)!==JSON.stringify(saved);
  const issued=dirty||!rev?'draft':rev;
  const slug=d.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,60).replace(/^-|-$/g,'')||'project';
  const message=msg=>{note(msg);clearTimeout(timer.current);timer.current=setTimeout(()=>note(''),4500)};
  const close=()=>{error('');send('close')};
  const open=name=>{error('');send('open',name)};
  const fail=e=>{const msg=e.message||String(e);if(dialog)error(msg);else message(msg)};
  async function work(fn){if(busy)return;setBusy(true);error('');try{await fn()}catch(e){fail(e)}finally{setBusy(false)}}
  function swap(data,id,version,from=null,selected=null){
    validateStoredProject(data);
    setOrigin(from);setFocus(selected);setPage('A101');setLotContext(null);setLinked(null);note('');send('reset',!!data.work?.model);setD(data);setSaved(data);
    setProject(id);setRev(version);U([]);R([]);error('');
  }
  function edit(data){
    validateStoredProject(data);
    if(JSON.stringify(data)===JSON.stringify(d))return;
    U(t=>[...t.slice(-39),d]);R([]);setD(data);
  }
  const moveHistory=back=>{const a=back?undo:redo;if(!a.length)return;(back?U:R)(a.slice(0,-1));(back?R:U)(t=>[...t,d]);setD(a.at(-1))};
  function change(patch){try{if(!wire(JSON.stringify(Object.keys(patch)),(p,n)=>blood().studio_editable(p,n,custom)))throw Error('Open Building to edit this design.');edit(replaceDimensions(d,patch));return true}catch(e){message(e.message);return false}}
  const chooseStage=i=>send('stage',i),select=i=>send('sheet',i);
  const choosePart=id=>send('part',id),showPanel=id=>send('panel',id);
  function inspect(check){F(check);error('');send('inspect',{sheet:check.sheet,part:check.part})}
  function taskOpen(t){
    const {form,measures}=JSON.parse(describe('studio_task',{record:d.records[t.id],today:day()}));
    T(t);setMeasures(measures);update(form);setUpload(null);open('task');
  }
  const [sourceQuery,setSourceQuery]=useState('');
  function agentInput(example){
    const selection=example?{stair:d.work?.model?.stairs[0]}:{
      building:currentModel(d),jurisdiction:review.code.jurisdiction,fields,checks:review.checks,standards:standardsReview(review),policy
    };
    return JSON.parse(describe('studio_agent',{project,base:rev,design:hash,model:d.p,custom,example,...selection}));
  }
  function dialogOpen(name,source=''){
    if(name==='standards')setSourceQuery(source);
    if(name==='brief')update({name:d.name,notes:d.notes,location:d.location,jurisdiction:d.jurisdiction,pin:d.site?[d.site.latitude,d.site.longitude].join(', '):''});
    if(name==='save')setText(rev?'':'Initial design');
    if(name==='agent')setText(pretty(agentInput(true)));
    if(name==='parcel'||name==='intake')setText('');
    open(name);
  }
  const guarded=fn=>{if(!dirty){fn();return}pending.current=fn;open('discard')};
  const readRevision=(id,revision)=>api('projects?id='+id+(revision?'&rev='+revision:''));
  async function loadProject(id,from=null,child=null,rows=projects){
    if(id==='sample'){swap(starter(),'sample',0);return}
    const row=await readRevision(id);
    const selected=child&&row.data.development.features.find(f=>f.project===child);
    // Match only links returned by this owner's project list. The parent
    // supplies site context, never a change to a saved house or its evidence.
    const candidates=rows.filter(r=>r.children?.includes(id));
    const linked=candidates.find(r=>r.project===from)??candidates[0];
    const site=linked&&(linked.project===project?d:(await readRevision(linked.project)).data);
    swap(row.data,id,row.rev,from,selected&&selected.id);
    if(site){
      const lot=site.development.features.find(f=>f.project===id);
      setLotContext(lot);
      if(lot)setLinked(await linkedSurvey(site,lot));
    }
  }
  function allProjects(){
    guarded(()=>{swap(starter(),'projects',0);work(async()=>P(await api('projects')))});
  }
  function newHouse(){update({name:'',location:'',pin:''});open('new')}
  function newPlan(plan){swap(developmentProject(plan),crypto.randomUUID(),0)}
  function drillDown(id){
    if(dirty){message('Save the development revision before opening the home.');dialogOpen('save');return}
    work(()=>loadProject(id,project));
  }
  useEffect(()=>{
    if(booted.current)return;booted.current=true;
    async function boot(){
      try{
        const mod=await fetch('/fieldwork.wasm',{cache:'no-store'});
        if(!mod.ok)throw Error('Verification engine unavailable');
        const verify=await load(await mod.arrayBuffer());verify(starter());send('reset',false);setEngine(()=>verify);
      }catch{setFatal('The Blood verification engine could not start. Reload to retry.');return}
      try{
        const params=new URLSearchParams(location.search);
        const requested=params.get('project');
        if(!requested||requested==='projects')setProject('projects');
        const list=await api('projects');P(list);
        const link=JSON.parse(describe('studio_link',{projects:list.map(r=>r.project),destinations,sheets:sheetTags,
          project:params.get('project'),view:params.get('view'),sheet:params.get('sheet')}));
        if(requested==='sample'&&params.get('view')==='development'){
          // Existing links still open the original read-only teaching example.
          swap(developmentProject(sampleDevelopment()),'sample',0);
        }else if(requested&&requested!=='projects'&&link.id)await loadProject(link.id,params.get('parent'),null,list);
        if(link.view)send('tab',link.view);
        if(link.sheet>=0)select(link.sheet);
        if(/^[GCASQ]\d{3}$/.test(params.get('sheet')))setPage(params.get('sheet'));
      }catch(e){message(e.message)}
      setReady(true);
    }boot();
  },[]);
  useEffect(()=>{
    if(!ready)return;
    const u=new URL(location.href);
    for(const key of ['sheet','project','view','parent'])u.searchParams.delete(key);
    if(!lobby){
      u.searchParams.set('project',project);
      u.searchParams.set('view',parent?'development':activeTab);
      if(house)u.searchParams.set('sheet',detailed?page:sheetTags[sheet]);
      if(owner)u.searchParams.set('parent',owner.project);
    }
    history.replaceState(null,'',u);
  },[page,detailed,sheet,project,ready,activeTab,house,lobby,parent,owner]);
  useEffect(()=>{
    if(!key||stampKey.key===key)return;
    let valid=true;
    basis(d).then(hash=>{if(valid)setStamp({key,hash})}).catch(()=>{if(valid)setFatal('The design reference could not be computed. Reload this secure page.')});
    return()=>{valid=false};
  },[d,key,stampKey.key]);
  useEffect(()=>{
    function before(e){if(dirty||drawing){e.preventDefault();e.returnValue=''}}
    function keys(e){if(lobby||(house&&stampKey.key!==key)||!ready||busy||drawing||sourcesOpen||dialog||['TEXTAREA','INPUT','SELECT'].includes(e.target.tagName))return;
      if(e.ctrlKey||e.metaKey){
        if(e.key==='s'){e.preventDefault();dialogOpen('save')}
        if(e.key.toLowerCase()==='z'){e.preventDefault();moveHistory(!e.shiftKey)}
      }
      if(e.key==='Escape'){send('escape')}
    }
    window.addEventListener('beforeunload',before);window.addEventListener('keydown',keys);return()=>{window.removeEventListener('beforeunload',before);window.removeEventListener('keydown',keys)};
  });
  const openList=()=>{open('projects');api('projects').then(P).catch(e=>error(e.message))};
  const openHistory=()=>work(async()=>{H(rev?await api('projects?id='+project+'&history'):[]);open('history')});
  async function append(id,base,data,reason){
    const result=await api('projects',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({id,base,data,reason})});
    const kind=data.kind==='development'?{kind:'development',children:linkedHouses(data)}:{kind:'house'};
    P(rows=>[{...result,title:data.name,...kind,concept:data.concept,modeled:!!data.work?.model},...rows.filter(row=>row.project!==id)]);
    return result;
  }
  async function save(){
    const id=project==='sample'?crypto.randomUUID():project;
    const result=await append(id,rev,d,text.trim());
    setProject(id);setRev(result.rev);setSaved(d);U([]);R([]);close();message('Revision '+result.rev+' saved privately');
  }
  // BF-DEVELOPMENT. Copy the local boundary once. A later sketch edit
  // cannot shift a home's placement, evidence or geographic coordinates.
  function prepareHome(lot,plan,sample){
    const id=crypto.randomUUID();
    const title=lot.name+' · Home · '+plan.name;
    const design=sample&&farmHouse(lot.id);
    const home=design?farmStarter(design,lot.name+' · '+design.name):
      starter(title.length<=90?title:lot.name+' · '+id.slice(0,6),false);
    Object.assign(home.p,parcelPatch(developmentParcel(lot.points),home.p));
    if(design){
      Object.assign(home.p,farmStudyPlacement(lot,home.p));
      home.location='Baker James Farm · Noblesville, IN';
    }else home.p.risers=16;
    return {id,home:validate(home)};
  }
  function createHome(lot){
    if(!confirm('Save a new template home on a copy of '+lot.name+'? Check placement and fit in the home project. Later lot edits stay separate. Save the development revision to keep the link.'))return;
    work(async()=>{
      const {id,home}=prepareHome(lot,d.development,false);
      await append(id,0,home,'Initial home concept');
      const features=d.development.features.map(f=>f.id===lot.id?{...f,project:id}:f);
      edit(restoreWithInputs(d,developmentProject({...d.development,features})));
      message('Home created. Save this revision to keep the lot link.');
    });
  }
  // BF-DEVELOPMENT. Validate the full example before saving any houses.
  // Retain completed IDs on a failed request so retrying can resume the copy.
  const pendingFarm=useRef(null);
  async function copyFarm(){
    if(!pendingFarm.current){
      const plan=bakerJamesFarm();
      const homes=plan.features.filter(f=>f.kind==='lot').map(lot=>{
        const child=prepareHome(lot,plan,true);
        lot.project=child.id;
        return child;
      });
      pendingFarm.current={id:crypto.randomUUID(),data:validateStoredProject(developmentProject(plan)),homes};
    }
    const {id,data,homes}=pendingFarm.current;
    while(homes.length){
      const child=homes[0];
      await append(child.id,0,child.home,'Baker James Farm sample house');
      homes.shift();
    }
    await append(id,0,data,'Option 1 · Municipal sewer loop');
    pendingFarm.current=null;
    swap(data,id,1);
  }
  async function record(){
    const {details,error,review}=JSON.parse(describe('studio_record',{
      task:task.id,today:day(),measures,form:{...form,basis:await basis(d)}
    }));
    if(error)throw Error(error);
    validate({...d,records:{...d.records,[task.id]:details}});
    const file=upload?await uploadFile(checkedFile('evidence',upload)):form.file;
    const data={...d,records:{...d.records,[task.id]:{...details,file}}};
    edit(data);close();if(review)showPanel('checks');message('Added to draft. Save a revision to keep this record.');
  }
  async function proposal(){
    const result=await previewProposal(d,project,rev,JSON.parse(text),engine);
    setPatch(result);open('patch');
  }
  function importProject(file){
    work(async()=>{
      const data=validateStoredProject(JSON.parse(await checkedFile('project',file).text()));
      if(data.kind==='development'){guarded(()=>newPlan(data.development));return}
      if(!engine(data).lot.valid)throw Error('Invalid parcel.');
      guarded(()=>{swap(data,crypto.randomUUID(),0);message('Imported as a new draft. Save a revision to keep it.')});
    });
  }
  if(fatal)return <div className="loading">{fatal}<button className="primary" onClick={()=>location.reload()}>Reload</button></div>
  if(!ready||(house&&(!report||!stampKey.hash)))return <div className="loading"><img src="/favicon.svg" width="40" alt=""/>Opening Bloodfloor…</div>;
  const log=house&&progress(d,hash,report);
  const download=(name,txt,type)=>{saveAs(slug+'-'+name,txt,type);close();message('Download prepared')};
  const fileIn=(cb,accept='.json,.geojson')=><label className="outline file"><FileUp/>Choose file<input type="file" accept={accept} onChange={e=>{const f=e.target.files[0];if(f)cb(f);e.target.value=''}}/></label>;
  const historyState={undo:!!undo.length,redo:!!redo.length};
  const openRecord=id=>{
    const i=stages.findIndex(s=>s.tasks.some(t=>t.id===id));
    chooseStage(i);taskOpen(stages[i].tasks.find(t=>t.id===id));
  };
  const room=(level,id)=>{select(level);choosePart(id);close()};
  const view=(data,actions={},slots={})=>nativeView('studio_dialog',{dialog,busy,...data},{
    close,dialog:dialogOpen,text:setText,edit:(value,key)=>update({...form,[key]:value,...(key==='pin'?{jurisdiction:'Unconfirmed'}:{})}),...actions
  },{...pictures,...slots});
  const submit=fn=>()=>work(fn);
  function contents(){
    switch(dialog){
      case 'standards':return <Standards review={review} download={saveAs} initial={sourceQuery}/>;
      case 'projects':return view({rows:roots.map(({title,rev,saved})=>({title,rev,stamp:stamp(saved)}))},{
        new:newHouse,
        sample:()=>guarded(()=>loadProject('sample')),load:i=>guarded(()=>work(()=>loadProject(roots[i].project)))
      },{picker:fileIn(importProject,'.json')});
      case 'discard':return view({},{apply:submit(()=>pending.current?.())});
      case 'new':case 'brief':{
        const {pin,...values}=form;
        const preview=sitePreview(pin,dialog==='new'?{}:{...d,jurisdiction:form.jurisdiction});
        return view({form,route:preview.match,invalidPin:preview.invalid},{apply:submit(()=>{
        if(dialog==='brief'){edit(placeProject({...d,...values},preview));close();return}
        const data={...starter(form.name.trim(),false),location:form.location};data.p.risers=16;
        guarded(()=>{swap(placeProject(data,preview),crypto.randomUUID(),0);chooseStage(0)});
        })});
      }
      case 'save':if(parent)return <form onSubmit={e=>{e.preventDefault();work(save)}}>
        <p>{d.name} · Revision {rev+1}</p>
        <p>Save the site plan and lot links. Each house keeps its own revisions.</p>
        <label>Change summary<input className="control" maxLength="160" value={text} onChange={e=>setText(e.target.value)}/></label>
        <button className="primary" disabled={!text.trim()||busy}>Save revision</button>
      </form>;
      return view({text,name:d.name,rev,summary:review.summary,total:review.checks.length,discrepancies:review.field.discrepancies},{apply:submit(save)});
      case 'trace':return <Trace d={d} apply={changes=>{if(change(changes)){close();select(0);message('Assumed dimension applied. Verify against measured plans.')}}}/>;
      case 'inspiration':if(concept)return <>
        <img className="reference" src={concept.image} alt={concept.alt}/>
        <h3>{concept.name}</h3><p>{concept.material}</p>
        <p>The watercolor guides the exterior style. The editable plan uses assumed dimensions.</p>
        {detailed&&<p>{concept.assumptions}</p>}
        <button className="primary" onClick={()=>{setPage('A201');select(2);close()}}>View front elevation</button>
      </>;
      return view({},{select:i=>{select(i);close()}});
      case 'check':return view({finding,hash,custom,risers:d.p.risers,rise:d.p.rise,tread:d.p.tread,run:report.run},{
        standards:()=>dialogOpen('standards',standardsFor(finding)[0]),task:openRecord,inspect:()=>{close();showPanel('model')},
        apply:submit(()=>{edit(propose(d,finding.patch));close();showPanel('model');message('Design updated. Review the stair section.')})
      },{source:<External href={finding.url}>{finding.ref}</External>});
      case 'overview':return view({log},{next:()=>openRecord(log.next.id),choose:i=>{chooseStage(i);close()}});
      case 'task':return view({task,form,hash,observations:observations[task.id],measures,risers:d.p.risers,custom,today:day(),upload:upload?.name},{
        status:value=>update({...form,blocked:value==='issue'}),
        observe:(value,key)=>update({...form,values:{...Object.fromEntries(Object.keys(observations[task.id].values).map(k=>[k,null])),...form.values,[key]:value===''?null:Number(value)}}),
        measure:(value,key)=>setMeasures({...measures,[key]:value}),clear:()=>setUpload(null),detach:()=>update({...form,file:null}),apply:submit(record)
      },{source:<External href={task.url}>{task.source}</External>,picker:fileIn(setUpload,'.pdf,.png,.jpg,.jpeg,.webp')});
      case 'intake':return view({text},{
        definitions:()=>saveAs('building-fields.json',pretty(modelTypes)),
        apply:submit(async()=>{const preview=await inspectBuilding(d,JSON.parse(text),engine);setPatch(preview);open('replace')})
      },{picker:fileIn(file=>work(async()=>{setText(await checkedFile('building',file).text())}),'.json')});
      case 'agent':return view({text},{
        input:()=>saveAs(slug+'-input.json',pretty(agentInput(false))),
        apply:submit(proposal)
      });
      case 'replace':case 'patch':{
        const {changes,result,effects,updated}=draftPatch;
        return view({changes,effects,checks:result.checks,before:review.summary.fail,after:result.summary.fail},{
          apply:submit(()=>{edit(updated);close();send('tab',dialog==='replace'?'model':'overview')})
        });
      }
      case 'parcel':return view({text},{apply:submit(()=>{
        const patch=parcelPatch(readParcel(text),d.p);
        const nd=validate(replaceDimensions(d,patch));
        if(!engine(nd).lot.valid)throw Error('Check for overlapping edges or a self-intersecting parcel.');
        edit(nd);select(1);close();
      })},{picker:fileIn(file=>work(async()=>{setText(await checkedFile('parcel',file).text())}))});
      case 'export':return view({name:d.name,issued,custom,sheet:sheetTags[sheet]},{
        gallery:()=>download('gallery.html',gallery(currentModel(d)),'text/html'),
        building:()=>download('building.html',documentSet(currentModel(d),{lot:hasSurvey(d)?null:lotContext,placement:d.p,concept:custom&&d.concept,name:d.name,revision:issued,hash}),'text/html'),
        drawings:()=>download('drawings.html',showcase(d,issued),'text/html'),
        sheet:()=>download(sheetTags[sheet]+'.svg',svgFile(d,issued,sheet,rotate),'image/svg+xml'),
        cad:()=>download('A101.dxf',dxf(d.p),'image/vnd.dxf'),bim:()=>download('massing.ifc',ifc(d.p),'application/x-step'),
        review:()=>download('review.json',pretty({project,revision:issued,design:hash,...publicReview(review),stages:log.states,evidence:tasks.map(id=>({id,status:recordState(d,id,hash)}))})),
        field:()=>download('field.html',fieldHandover(coord(d).field,hash),'text/html'),
        handover:()=>download('handover.html',handover(d,issued,report,hash),'text/html'),backup:()=>download('backup.json',pretty(d))
      });
      case 'history':return view({...historyState,rows:revs.map(({rev,reason,saved})=>({rev,reason,stamp:stamp(saved)}))},{
        undo:()=>{moveHistory(true);close()},redo:()=>{moveHistory(false);close()},
        compare:n=>work(async()=>{const earlier=await readRevision(project,n);cmp({...earlier,hash:parent?null:await basis(earlier.data)});open('compare')})
      });
      case 'compare':{
        const old=comparison.data;
        if(parent)return <>
          <p>Revision {comparison.rev} → current draft</p>
          <div className="diff"><strong>Development</strong>
            <span>{JSON.stringify(old)===JSON.stringify(d)?'Unchanged':'Changed'}</span></div>
          <p>{old.name} · {old.development.features.length} features · {linkedHouses(old).length} linked houses</p>
          <button className="primary" onClick={()=>{edit(restoreWithInputs(d,old));close()}}>Restore as draft</button>
        </>;
        return view({old:{...old,work:coord(old)},draft:{...d,work:coord(d)},tasks,fields,rev:comparison.rev,diffs:delta(old,d),
          before:checkProject(old,comparison.hash,engine).summary.fail,after:review.summary.fail},{
          earlier:()=>saveAs('revision-'+comparison.rev+'.html',documentSet(currentModel(old),{concept:coord(old).model&&old.concept,name:old.name,revision:comparison.rev,hash:comparison.hash}),'text/html'),
          apply:submit(()=>{edit(restoreWithInputs(d,withCoord(clone(old),{field:coord(d).field})));close();message('Draft restored. Saved history is unchanged.')})
        });
      }
      case 'ranges':return view({fields});
      case 'schedule':return view({rooms:report.rooms,upper:report.upper},{lower:id=>room(0,id),upper:id=>room(5,id)});
      case 'help':return view({policy},{},{register:<External href={sources.IN}>Indiana code register</External>});
    }
  }
  const inputs=<button className="srcOpen" aria-label="Project inputs" title="Project inputs" disabled={busy||drawing}
    onClick={()=>showSources(true)}><ScanLine/><span>Project inputs</span></button>;
  const overlays=<>
    {sourcesOpen&&<Modal title="Project inputs" close={()=>showSources(false)} busy={busy}>
      <InputDesk locked={busy} saving={setBusy} {...{d,linked}} upload={uploadFile} download={saveAs} apply={next=>{
        edit(next);showSources(false);message('Input applied to draft. Save a revision to retain the source record.');
      }}/>
    </Modal>}
    {dialog&&<Modal key={dialog} title={caption} close={close} busy={busy}>{err&&<div className="error" role="alert">{err}</div>}{contents()}</Modal>}
    {toast&&<div className="toast" role="status">{toast}</div>}
  </>;
  if(lobby)return <>
    <Projects rows={projects} busy={busy} choose={id=>work(()=>loadProject(id))} newHouse={newHouse}
      startDesign={choice=>swap(farmStarter(choice),crypto.randomUUID(),0)}
      newPlan={()=>newPlan(emptyDevelopment())} demo={()=>work(copyFarm)}/>
    {overlays}
  </>;
  if(parent)return <div className="app parentPlan">
    <PlanBar inputs={inputs} leave={allProjects} busy={busy||drawing} {...{dirty,rev}} history={openHistory}
      undo={undo.length?()=>moveHistory(true):null} redo={redo.length?()=>moveHistory(false):null}
      backup={()=>download('development.json',pretty(d))} save={()=>dialogOpen('save')}/>
    <main className="fwWorkspace"><div className="wsContent">
      <Development key={project} project={project} projects={houses} busy={busy} initial={focus}
        value={project==='sample'&&!d.inputs?null:d.development} lock={setDrawing} readHome={readHome}
        observed={hasSurvey(d)} revision={dirty?'draft':rev} download={saveAs}
        change={plan=>project==='sample'&&!d.inputs?newPlan(plan):edit(restoreWithInputs(d,developmentProject(plan)))}
        onCreate={createHome} onOpen={drillDown}/>
    </div></main>
    {overlays}
  </div>;
  return <>
  <nav className="housePath" aria-label="Project hierarchy" inert={busy}>
    <button onClick={allProjects}><FolderOpen/>All projects</button>
    {owner&&<><ChevronRight/><button onClick={()=>guarded(()=>work(()=>loadProject(owner.project,null,project)))}><span>{owner.title}</span></button></>}
    <ChevronRight/><span>{owner?lotContext.name:'Standalone house'}</span>
    {inputs}
    {lotContext&&isFarmLot(lotContext)&&<button className="terrainShortcut" onClick={()=>go('civil')}>Terrain</button>}
    {d.development&&<button title="Copy legacy plan to a separate development" onClick={()=>guarded(()=>newPlan(d.development))}>Neighborhood</button>}
  </nav>
  <div className="app" inert={stampKey.key!==key?true:undefined}>
   {nativeView('studio_layout',{destinations,...historyState,busy:busy||drawing,tab:activeTab,detailed,stage,panel,sheet,log,sidebar,showTools,dirty,custom,sample:d.sample,name:d.name,location:d.location},{
     go,open,dialog:dialogOpen,list:openList,history:openHistory,sidebar:()=>send('menu',true),hide:()=>send('menu',false),concept:()=>go('concept'),
     panel:showPanel,stage:chooseStage,collapse:()=>send('collapse'),undo:()=>moveHistory(true),redo:()=>moveHistory(false)
   },{...pictures,
    conceptImage:concept&&<img src={concept.image} alt={concept.alt}/>,
    viewer:<Viewer {...{sheet,select,part,rev,dirty,rotate,setRotate}} p={d.p} setPart={choosePart}/>,
    'body-model':<Inspector key={sheet+'-'+part} {...{d,report,part,setPart:choosePart,sheet,change,showPanel}} openCheck={inspect} open={dialogOpen}/>,
    'body-checks':<Findings hash={hash} report={report} openCheck={inspect}/>,
    'body-stage':<Milestones go={go} key={stage} open={dialogOpen} {...{d,log,stage,chooseStage,taskOpen,select}}/>,
    workspaceBody:<Workspace lot={lotContext} key={project} tab={activeTab} {...{page,setPage,d,hash,edit,go,project,rev,dirty}} r={review} locked={busy||drawing} lock={setBusy} open={dialogOpen} history={openHistory} download={saveAs}
      record={id=>{const stage=stages.find(s=>s.tasks.some(t=>t.id===id));taskOpen(stage.tasks.find(t=>t.id===id))}} upload={uploadFile}/>
   })}
   {overlays}
  </div>
  </>
}
