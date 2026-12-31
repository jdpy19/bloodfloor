'use client';
import {nativeView} from './native.jsx';
import {blood,describe} from '../domain/blood.js';
import {useState,useRef,useEffect} from 'react';
import {AlertTriangle,ArrowUpRight,ChevronLeft,ChevronRight,Download,FileText,FileUp,LockKeyhole,MapPin,Plus,Search} from 'lucide-react';
import {
  appendField,fieldDay,fieldFiles,fieldHandover,fieldKinds,fieldRows,
  parseIndex,validateField
} from '../domain/field.js';
import {fieldArchive,tradeArchive} from '../domain/fieldArchive.js';

const sample={title:'Modern Farmhouse',edition:'Sample only',file:{id:'demo',name:'modern-farmhouse.pdf'},pages:['A101|Ground floor','A102|Upper floor','C101|Site plan','A201|Front elevation','A301|Stair section','A901|Cutaway'].map((s,i)=>({page:i+1,code:s.split('|')[0],title:s.split('|')[1]}))};
const source=f=>f.id==='demo'?'/modern-farmhouse.pdf':'/api/files?id='+encodeURIComponent(f.id);
const pageURL=(p,n)=>source(p.file)+(p.file.id==='demo'?'':'&inline=1')+'#page='+n;
const pending=f=>blood().field_upload(f.size,false,false);
function Pick({file,setFile,pdf=false}){
  const pick=(_value,_arg,target)=>{if(target.files?.[0])setFile(target.files[0]);target.value=''};
  return nativeView('field_picker',{pdf,name:file?.name,size:file?.size},{pick},{file:<FileUp/>});
}
async function stageFile(blob,pdf,chosen,files,upload,make){
  const header=pdf&&blob?await blob.slice(0,5).text():'';
  const stage=JSON.parse(describe('field_stage',{pdf,chosen,files,size:blob?.size,type:blob?.type,header}));
  if(stage.error)throw Error(stage.error);
  const draft=make(stage.file);
  if(!stage.upload)return draft;
  validateField(draft);
  const file=stage.normalize?new File([blob],blob.name,{type:'application/pdf'}):blob;
  return make(await upload(file));
}
function PDFLink({plan,page}){
  return <a className="textlink" href={pageURL(plan,page)} target="_blank" rel="noopener noreferrer">Open PDF<ArrowUpRight/></a>;
}
function useSave({locked,lock,onChange,done}){
  const [error,setError]=useState(''),active=useRef(false);
  function submit(fn){
    return async e=>{
      e.preventDefault();
      if(active.current||locked)return;
      active.current=true;setError('');lock(true);
      try{
        const next=await fn();
        const result=await onChange(validateField(next));
        if(result===false)throw Error('The parent project could not accept this entry.');
        done(next);
      }catch(err){setError(err.message||'Check your inputs and retry.')}
      finally{active.current=false;lock(false)}
    };
  }
  return [error,submit];
}

function NewSet(props){
  const {data,hash,locked,cancel,upload}=props;
  const [error,submit]=useSave(props);
  const [pdf,setPDF]=useState(null);
  const [form,setForm]=useState(()=>({title:'',edition:'',date:fieldDay(),raw:'',replaces:''}));
  const edit=(value,key)=>setForm({...form,[key]:value});
  const save=submit(()=>{
    const {title,edition,date,raw,replaces}=form;
    let pages;
    return stageFile(pdf,true,'',[],upload,file=>{
      const plan={title:title.trim(),edition:edition.trim(),date,basis:hash,pages:pages??=parseIndex(raw),replaces:replaces||null,file};
      return {...data,plans:[...data.plans,plan]};
    });
  });
  const pick=<Pick file={pdf} pdf setFile={file=>{
    setPDF(file);
    if(!form.title.trim()||form.title===pdf?.name.replace(/\.pdf$/i,'').slice(0,100))edit(file.name.replace(/\.pdf$/i,'').slice(0,100),'title');
  }}/>;
  return nativeView('field_edition_view',{...form,today:fieldDay(),error,locked,plans:data.plans},
    {save,cancel,edit},{pick,lock:<LockKeyhole/>});
}

function PageJump({page,onGo}){
  return <form className="fwJump" onSubmit={e=>{e.preventDefault();onGo(Number(e.currentTarget.elements.jump.value))}}>
    <label>Page <input key={page} className="control" type="number" inputMode="numeric" name="jump" min="1" max="5000" required defaultValue={page}/></label>
    <button type="submit" className="plain">Go</button>
  </form>
}
function PinBoard({points,onPoint,onSelect}){
  const [url,setURL]=useState(''),[error,warn]=useState('');
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url]);
  const failed=()=>{warn('Choose a valid WebP, JPEG or PNG image up to 12 MB.');setURL('')};
  return <div className="fwPins">
    <div className="row"><b>Sheet location</b>
      <div className="fwInline">
        <label className="fwLocal textlink"><FileUp/>Local sheet image<input type="file" aria-label="Use image of the whole sheet" accept="image/png,image/jpeg,image/webp" onChange={e=>{
          const f=e.target.files?.[0];e.target.value='';
          if(!f)return;
          if(!['image/png','image/jpeg','image/webp'].includes(f.type)||pending(f))return failed();
          warn('');setURL(URL.createObjectURL(f));
        }}/></label>
        {url&&<button type="button" className="textlink" onClick={()=>setURL('')}>Remove</button>}
      </div>
    </div>
    {error&&<div role="alert" className="warn">{error}</div>}
    <p>{onPoint?'Tap the diagram or enter the coordinates below. ':''}Pins are percentages from the top left of the whole page. Use a full, uncropped image to align this guide. The optional image stays on this device.</p>
    <div className={'fwPinMap '+(onPoint?'fwAim':'')} onClick={onPoint?e=>{
      const b=e.currentTarget.getBoundingClientRect();
      if(!b.width||!b.height)return;
      const n=(x,l)=>blood().studio_pixel(x,l,0);
      onPoint([n(e.clientX-b.left,b.width),n(e.clientY-b.top,b.height)]);
    }:undefined}>
      {/* A local blob URL must stay on this device, outside any image optimization service. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url?<img alt="Local full sheet" src={url} onError={failed}/>:<div className="fwOutline">Sheet boundary · Approximate location</div>}
      {points.map(({pin,ticket,title})=>{
        const style={left:pin[0]+'%',top:pin[1]+'%'};
        return onSelect?<button key={ticket} type="button" className="fwMark" style={style} aria-label={'Open #'+ticket+' '+title} title={title} onClick={()=>onSelect(ticket)}>{ticket}</button>:
          <span className="fwMark" key={ticket} style={style}><MapPin/></span>;
      })}
    </div>
  </div>
}

function Plans(props){
  const {data,hash,rows,locked,open,choice,choose,add,fileCount}=props;
  const [query,search]=useState('');
  const plans=data.plans.slice().reverse();
  const demo=plans.length===0;
  if(demo)plans.push(sample);
  const indexData=plans.map(({file,title,edition,date,replaces,pages})=>({file:{id:file.id},title:title.toLowerCase(),
    edition:edition.toLowerCase(),date,replaces,pages:pages.map(s=>({page:s.page,code:s.code.toLowerCase(),title:s.title.toLowerCase()}))}));
  const result=JSON.parse(describe('studio_pages',[indexData,choice,query.toLowerCase(),rows.map(r=>[r.plan,r.page])]));
  const {activeIndex,page,tickets}=result;
  const active=plans[activeIndex],url=pageURL(active,page);
  const linked=tickets.map(i=>rows[i]);
  const points=linked.filter(e=>e.pin);
  const view=useRef(null);
  const show=(p,n,focus=false)=>{
    choose({id:p.file.id,page:n});
    if(focus&&window.matchMedia('(max-width:760px)').matches)view.current?.scrollIntoView({block:'nearest'});
  };
  const advance=n=>show(active,n);
  const select=ticket=>open({ticket});
  const preview=nativeView('field_preview_view',{
    result,plan:active,pins:points.length>0,
    linked:linked.map(({ticket,title,status,stale,overdue})=>({ticket,title,status,stale,overdue}))
  },{advance,open:select,issue:()=>open({kind:'issue',plan:active.file.id,page})},{
    marker:<MapPin/>,previousIcon:<ChevronLeft/>,nextIcon:<ChevronRight/>,
    jump:<PageJump key={active.file.id} page={page} onGo={advance}/>,
    links:<div className="fwInline">
      <PDFLink plan={active} page={page}/>
      <a href={source(active.file)} download={active.file.name} className="textlink"><Download/>Original</a>
    </div>,
    pdf:<iframe key={url} title={active.title+' · PDF page '+page} src={url} referrerPolicy="no-referrer"/>,
    board:<PinBoard key={url} points={points} onSelect={select}/>
  });
  const actions={
    search,add,clear:()=>search(''),
    choose:id=>{const plan=plans.find(p=>p.file.id===id);show(plan,plan.pages[0].page);search('')},
    show:code=>{const [i,n]=code.split('/');show(plans[i],Number(n),true)}
  };
  return nativeView('field_index_view',{plans,result,fileCount,hash,locked,query},actions,{
    plus:<Plus/>,warning:<AlertTriangle/>,searchIcon:<Search/>,viewer:<section className="fwView" ref={view}>{preview}</section>
  });
}

function EventForm(props){
  const {data,initial,hash,rows,locked,upload,cancel,files,tab}=props;
  const [error,submit]=useSave(props);
  const previous=rows.find(e=>e.ticket===initial.ticket);
  const [f,setForm]=useState(()=>JSON.parse(describe('field_form_seed',{previous,initial,tab,today:fieldDay()})));
  const [chosen,setChosen]=useState(''),[blob,setBlob]=useState(null);
  const set=patch=>setForm({...f,...patch});
  const save=submit(()=>{
    const details={...f,title:f.title.trim(),owner:f.owner.trim(),reference:f.reference.trim(),note:f.note.trim(),...(previous?{ticket:previous.ticket}:{})};
    return stageFile(blob,false,chosen,files,upload,file=>appendField(data,hash,{...details,file}));
  });
  const locate=(action,value,axis)=>set(JSON.parse(describe('field_location',{action,value,axis,pin:f.pin,plans:data.plans})));
  const actions={
    save,cancel,edit:(value,key)=>set({[key]:value}),
    plan:value=>locate('plan',value),page:value=>locate('page',value),toggle:()=>locate('toggle'),
    pin:(value,i)=>locate('pin',value===''?'':Number(value),i),
    source:value=>{setChosen(value);setBlob(null)}
  };
  const slots={
    warning:<AlertTriangle/>,lock:<LockKeyhole/>,marker:<MapPin/>,download:<Download/>,arrow:<ArrowUpRight/>,
    board:<PinBoard key={f.plan+'/'+f.page} points={[{ticket:initial.ticket||0,pin:f.pin}]} onPoint={pin=>set({pin})}/>,
    pick:<Pick file={blob} setFile={setBlob}/>
  };
  return nativeView('field_event_view',{form:f,data,files,hash,previous,chosen,locked,error,tab,today:fieldDay()},actions,slots);
}

// Case-fold in the browser to retain Unicode behavior in ticket searches.
const fold=data=>JSON.parse(JSON.stringify(data).toLowerCase());
function Tickets({rows,tab,open,locked}){
  const [query,search]=useState(''),[scope,filter]=useState('all'),[type,choose]=useState('all');
  const input=rows.map(({ticket,title,owner,reference,note,sheet,kind,status,active,stale,overdue,due,date})=>({
    ticket,title,owner,reference,note,sheet,kind,status,active,stale,overdue,due,date
  }));
  const result=JSON.parse(describe('studio_tickets',[tab,scope,type,query.toLowerCase(),fold(fieldKinds),fold(input)]));
  return nativeView('field_queue_view',{rows:input,result,tab,scope,type,query,locked},
    {search,choose,filter,create:()=>open({}),open:ticket=>open({ticket})},
    {plus:<Plus/>,searchIcon:<Search/>,nextIcon:<ChevronRight/>,file:<FileText/>});
}

export default function FieldEditor({tab,...props}){
  return <Register key={tab} tab={tab} {...props}/>;
}
function Archive({data,hash,lock,locked,download,context}){
  const [status,progress]=useState({}),[error,warn]=useState(''),running=useRef(false);
  const save=async(archive,filename)=>{
    if(running.current||locked)return;
    running.current=true;lock(true);warn('');
    try{
      const zip=await archive(data,hash,{context,onProgress:(current,total)=>progress({current,total})});
      download(filename,zip,'application/zip');
    }catch(e){warn(e.message||'Could not create the archive. Check your connection and try again.')}
    finally{running.current=false;lock(false);progress({})}
  };
  return nativeView('field_archive_view',{...status,hash,error,locked},{
    save:()=>save(fieldArchive,'field-archive.zip'),trade:()=>save(tradeArchive,'trade-sheets.zip')
  },{download:<Download/>});
}
function Register(props){
  const {tab,data,hash,locked,download}=props;
  const [mode,setMode]=useState('read'),[initial,prepare]=useState({}),[choice,choose]=useState(null),[notice,notify]=useState(false);
  const rows=fieldRows(data,hash),files=fieldFiles(data);
  const start=mode=>{setMode(mode);notify(false)};
  const open=initial=>{prepare(initial);start('ticket')};
  const cancel=()=>start('read');
  const done=next=>{
    if(mode==='set'){const p=next.plans.at(-1);choose({id:p.file.id,page:p.pages[0].page})}
    setMode('read');notify(true);
  };
  const context={...props,open,cancel,done,rows,files,fileCount:files.length};
  const report=()=>download('field-register.html',fieldHandover(data,hash),'text/html');
  return nativeView('field_room_view',{mode,tab,notice,files:files.length,entries:data.events.length,locked,hash},{report},{
    edition:<NewSet {...context}/>,event:<EventForm {...context} initial={initial}/>,
    plans:<Plans {...context} choice={choice} choose={choose} add={()=>start('set')}/>,queue:<Tickets {...context}/>,
    download:<Download/>,archive:<Archive {...props}/>
  });
}
