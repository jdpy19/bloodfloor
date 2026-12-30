'use client';
import React,{useState,useRef,useEffect} from 'react';
import {AlertTriangle,ArrowUpRight,ChevronLeft,ChevronRight,Download,FileText,FileUp,LockKeyhole,MapPin,Plus,Search} from 'lucide-react';
import {
  appendField,documentKinds,fieldDay,fieldFiles,fieldHandover,fieldKinds,fieldRows,
  fieldStates,officeKinds,parseIndex,validateField
} from '../domain/field.js';
import {fieldArchive} from '../domain/fieldArchive.js';

const sample={title:'Modern Farmhouse',edition:'Sample only',file:{id:'demo',name:'modern-farmhouse.pdf'},pages:['A101|Ground floor','A102|Upper floor','C101|Site plan','A201|Front elevation','A301|Stair section','A901|Cutaway'].map((s,i)=>({page:i+1,code:s.split('|')[0],title:s.split('|')[1]}))};
const key=s=>s.toLowerCase().replace(/[\s._-]+/g,'');
const label=p=>[p.title,p.edition,p.date].filter(Boolean).join(' · ');
const retired=(data,p)=>data.plans.some(s=>s.replaces===p.file.id);
const source=f=>f.id==='demo'?'/modern-farmhouse.pdf':'/api/files?id='+encodeURIComponent(f.id);
const pageURL=(p,n)=>source(p.file)+(p.file.id==='demo'?'':'&inline=1')+'#page='+n;
const coords=pin=>pin[0]+'% across · '+pin[1]+'% down';
const recordState=e=>(e.stale?'Recheck · ':'')+(e.overdue?'Overdue · ':'')+fieldStates[e.status];
const pending=f=>f.size>12*1024*1024||f.size<12;
const blankFile={id:'00000000-0000-4000-8000-000000000000',name:'new.pdf',type:'application/pdf',size:12,digest:'0'.repeat(64)};
const hint='Uploads remain private and stored even if this draft is discarded. Save a revision to keep the entry.';
function Query({value,onChange,label}){
  return <label className="fwFind"><Search/><input className="control" type="search" aria-label={label} placeholder={label} value={value} onChange={e=>onChange(e.target.value)}/></label>
}
function Pick({file,setFile,pdf=false}){
  return <label className="fwPick">
    <FileUp/><span><b>{file?.name||(pdf?'Choose a PDF':'Attach evidence')}</b>
    <small>{file?(file.size/1048576).toFixed(2)+' MB · Replace file':pdf?'PDF up to 12 MB':'PDF, JPG, WebP or PNG up to 12 MB'}</small></span>
    <input type="file" aria-label={pdf?'Choose a PDF':'Attach evidence'} accept={pdf?'application/pdf,.pdf':'application/pdf,image/png,image/webp,image/jpeg'} onChange={e=>{if(e.target.files?.[0])setFile(e.target.files[0]);e.target.value=''}}/>
  </label>
}
function FileLink({file}){
  return <a className="textlink" title={file.name} href={source(file)} download={file.name}><Download/>{file.name}</a>;
}
function PDFLink({plan,page}){
  return <a className="textlink" href={pageURL(plan,page)} target="_blank" rel="noopener noreferrer">Open PDF<ArrowUpRight/></a>;
}
function Submit({error,locked,cancel,title}){
  return <>
    <p className="fwNotice"><LockKeyhole/>{hint}</p>
    {error&&<div className="error" role="alert">{error}</div>}
    <div className="actions">
      <button className="outline" type="button" disabled={locked} onClick={cancel}>Cancel</button>
      <button type="submit" className="primary" disabled={locked}>{locked?'Saving…':title}</button>
    </div>
  </>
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
  const [pdf,setPDF]=useState(null),[title,setTitle]=useState(''),[edition,setEdition]=useState('');
  const [date,setDate]=useState(fieldDay),[raw,setRaw]=useState(''),[replaces,setReplaces]=useState('');
  const current=data.plans.filter(p=>!retired(data,p));
  return <form className="fwEntry" onSubmit={submit(async()=>{
    if(!pdf||pending(pdf))throw Error('Choose one PDF up to 12 MB.');
    if(await pdf.slice(0,5).text()!=='%PDF-')throw Error('This file is missing a PDF header.');
    const draft={file:blankFile,title:title.trim(),edition:edition.trim(),date,basis:hash,pages:parseIndex(raw),replaces:replaces||null};
    const add=file=>({...data,plans:[...data.plans,{...draft,file}]});
    validateField(add(blankFile));
    const file=await upload(pdf.type==='application/pdf'?pdf:new File([pdf],pdf.name,{type:'application/pdf'}));
    return add(file);
  })}>
    <h3>Add a drawing set</h3>
    <p>Match the title, revision and date to the original PDF. The design fingerprint records when this file was added. Verify the drawings against the model before use.</p>
    <fieldset disabled={locked}>
      <Pick file={pdf} pdf setFile={file=>{
        setPDF(file);
        if(!title.trim()||title===pdf?.name.replace(/\.pdf$/i,'').slice(0,100))setTitle(file.name.replace(/\.pdf$/i,'').slice(0,100));
      }}/>
      <div className="fwInputs">
        <label>Set title<input className="control" value={title} maxLength={100} placeholder="Architectural drawings" required onChange={e=>setTitle(e.target.value)}/></label>
        <label>Revision<input className="control" value={edition} maxLength={50} placeholder="Rev 1" required onChange={e=>setEdition(e.target.value)}/></label>
        <label>Issue date<input className="control" type="date" value={date} max={fieldDay()} required onChange={e=>setDate(e.target.value)}/></label>
      </div>
      {current.length>0&&<label>Supersedes
        <select className="control" value={replaces} onChange={e=>setReplaces(e.target.value)}>
          <option value="">Separate set</option>
          {current.map(p=><option key={p.file.id} value={p.file.id}>{label(p)}</option>)}
        </select>
        {replaces&&<small>Prior sheets stay accessible. All tickets tied to them will require a recheck.</small>}
      </label>}
      <label>Sheet index <small>Optional</small>
        <textarea className="control" maxLength={24000} value={raw} onChange={e=>setRaw(e.target.value)}
          placeholder={'1 | G001 | Cover sheet\n3 | A101 | Ground floor\n8 | S201 | Roof framing'} aria-describedby="fwGuide"/>
      </label>
      <small id="fwGuide">Enter PDF page | sheet code | title, one per line. You can paste three spreadsheet columns. Verify the page numbers against the PDF. Leave blank to index page 1. Limit 120 indexed sheets.</small>
    </fieldset>
    <Submit {...{error,locked,cancel}} title="Add set to draft"/>
  </form>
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
      const n=(x,l)=>Math.min(100,Math.max(0,Math.round(x/l*1000)/10));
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
  const active=plans.find(p=>p.file.id===choice?.id)||plans[0];
  const page=active.file.id===choice?.id?choice.page:active.pages[0].page;
  const selected=active.pages.find(s=>s.page===page);
  const prev=active.pages.filter(s=>s.page<page).sort((a,b)=>b.page-a.page)[0],next=active.pages.filter(s=>s.page>page).sort((a,b)=>a.page-b.page)[0];
  const linked=rows.filter(e=>e.plan===active.file.id&&e.page===page);
  const url=pageURL(active,page),term=key(query);
  const searchResults=(term?plans:[active]).map(plan=>({plan,pages:plan.pages.filter(s=>key(label(plan)+' '+s.code+' '+s.title+' '+s.page).includes(term))})).filter(g=>g.pages.length);
  const view=useRef(null);
  const show=(p,n,focus=false)=>{
    choose({id:p.file.id,page:n});
    if(focus&&window.matchMedia('(max-width:760px)').matches)view.current?.scrollIntoView({block:'nearest'});
  };
  const old=retired(data,active);
  return <>
    <div className="fwBar">
      <select aria-label="Drawing set and revision" className="control" value={active.file.id} onChange={e=>{
        const plan=plans.find(p=>p.file.id===e.target.value);show(plan,plan.pages[0].page);search('');
      }}>
        {plans.map(p=><option key={p.file.id} value={p.file.id}>{retired(data,p)?'Superseded · ':''}{label(p)}</option>)}
      </select>
      <button className="primary" type="button" disabled={locked||fileCount>=16} onClick={add}><Plus/>{fileCount>=16?'File limit reached':'Add PDF set'}</button>
    </div>
    {demo&&<p className="fwNotice">Six-sheet example · This separate study has 16 risers and does not follow edits to your project. Add an original PDF to start a private register.</p>}
    {old&&<div className="fwHold" role="alert"><AlertTriangle/>Superseded edition. Refer to the replacement set and confirm the issuer’s instructions.</div>}
    {!old&&!demo&&active.basis!==hash&&<div className="fwHold" role="alert"><AlertTriangle/>The design changed after this set was added. Confirm the applicable edition.</div>}
    <div className="fwGrid">
      <section className="fwSide">
        <Query value={query} onChange={search} label="Find a set, sheet or page"/>
        <div className="fwCount" aria-live="polite">{searchResults.reduce((n,r)=>n+r.pages.length,0)+(term?' results across all sets':' sheets indexed')}</div>
        <nav aria-label="PDF sheet index" className="fwList">
          {!searchResults.length&&<button className="textlink" onClick={()=>search('')}>Clear search</button>}
          {searchResults.map(({plan,pages})=><div key={plan.file.id}>
            {term&&<div className="fwGroup">{retired(data,plan)?'Superseded · ':''}{label(plan)}</div>}
            {pages.map(r=><button key={r.page} type="button" aria-current={plan===active&&r.page===page?'page':undefined} onClick={()=>show(plan,r.page,true)}>
              <span><b>{r.code}</b>{r.title}</span><small>p. {r.page}</small>
            </button>)}
          </div>)}
        </nav>
      </section>
      <section className="fwView" ref={view}>
        <div aria-live="polite"><h3>{selected?selected.code+' · '+selected.title:'PDF page '+page}</h3><small>{label(active)}</small></div>
        <div className="fwTools">
          <div>
            <button title="Previous indexed sheet" aria-label="Previous indexed sheet" className="icon" disabled={!prev} onClick={()=>show(active,prev.page)}><ChevronLeft/></button>
            <PageJump key={active.file.id} page={page} onGo={n=>show(active,n)}/>
            <button title="Next indexed sheet" aria-label="Next indexed sheet" className="icon" disabled={!next} onClick={()=>show(active,next.page)}><ChevronRight/></button>
          </div>
          <div className="fwInline">
            <PDFLink plan={active} page={page}/>
            <a href={source(active.file)} download={active.file.name} className="textlink"><Download/>Original</a>
          </div>
        </div>
        <iframe key={url} title={active.title+' · PDF page '+page} src={url} referrerPolicy="no-referrer"/>
        <small>Page jumps depend on your reader. If the preview is blank or opens elsewhere, open the PDF and go to page {page}.</small>
        {!demo&&<><div className="row">
          <h3>{linked.length} linked tickets</h3>
          {selected&&!old&&<button className="outline" type="button" onClick={()=>open({kind:'issue',plan:active.file.id,page})}><MapPin/>Log a sheet issue</button>}
        </div>
        {linked.some(r=>r.pin)&&<PinBoard key={url} points={linked.filter(e=>e.pin)} onSelect={id=>open({ticket:id})}/>}
        {linked.map(r=><button className="fwTicketLink" key={r.ticket} onClick={()=>open({ticket:r.ticket})}>
          <span>#{r.ticket} · {r.title}</span><small>{recordState(r)}</small>
        </button>)}</>}
      </section>
    </div>
  </>
}

function History({data,ticket,hash}){
  return <div className="fwHistory">
    {data.events.filter(e=>e.ticket===ticket).slice().reverse().map(e=>{
      const plan=data.plans.find(p=>p.file.id===e.plan),sheet=plan?.pages.find(p=>p.page===e.page);
      return <div className="fwEvent" key={e.id}>
        <div className="row">
          <strong>{e.owner} · {e.date}</strong>
          <small>Entry {e.id} · {fieldStates[e.status]}</small>
        </div>
        {(e.basis!==hash||plan&&(retired(data,plan)||plan.basis!==hash))&&<small className="warn">Check this entry against the current design and drawing set.</small>}
        <p style={{whiteSpace:'pre-wrap'}}>{e.note}</p>
        {e.reference&&<div>Reference · {e.reference}</div>}
        {e.due&&<small>Due {e.due}</small>}
        {plan&&<div className="fwLine">
          <PDFLink plan={plan} page={e.page}/>
          <span>{label(plan)} · {sheet.code} · p. {e.page}{e.pin?' · '+coords(e.pin):''}</span>
        </div>}
        {e.file&&<div className="fwLine"><FileLink file={e.file}/></div>}
      </div>
    })}
  </div>;
}

function EventForm(props){
  const {data,initial,hash,rows,locked,upload,cancel,files,tab}=props;
  const [error,submit]=useSave(props);
  const previous=rows.find(e=>e.ticket===initial.ticket);
  const [f,setForm]=useState(()=>({
    kind:previous?.kind||initial.kind||(tab==='reviews'?'review':'issue'),
    title:previous?.title||'',owner:previous?.owner||'',date:fieldDay(),due:previous?.due||'',
    reference:'',note:'',status:previous?.status==='hold'?'hold':'open',
    page:previous?.page??initial.page??null,plan:previous?.plan??initial.plan??null,pin:previous?.pin??null
  }));
  const [chosen,setChosen]=useState(''),[blob,setBlob]=useState(null);
  const set=patch=>setForm({...f,...patch});
  const plan=data.plans.find(p=>p.file.id===f.plan);
  const old=plan&&(retired(data,plan)||plan.basis!==hash);
  const closure=f.status==='closed',needs=closure&&documentKinds.includes(f.kind);
  const options=Object.entries(fieldKinds).filter(([k])=>tab==='reviews'?officeKinds.includes(k):!officeKinds.includes(k));
  const file=files.find(v=>v.id===chosen)||null;
  const input=(k,text,maxLength,other={})=><label>{text}<input type="text" className="control" value={f[k]} maxLength={maxLength} onChange={e=>set({[k]:e.target.value})} {...other}/></label>;
  const closeNote='Closing records your entry only. Check the decision, responsible party, scope and conditions against the source. A recorded closure never authorizes work or occupancy.';
  return <div className="fwEntry">
    <div className="row">
      <h3>{previous?'#'+previous.ticket+' · '+previous.title:'New '+(tab==='reviews'?'review or permit':'field ticket')}</h3>
      <button className="textlink" type="button" onClick={cancel} disabled={locked}>Back</button>
    </div>
    {previous&&<>
      <div className="row"><small>{fieldKinds[previous.kind]}</small><strong className={previous.active?'warn':''}>{recordState(previous)}</strong></div>
      <History data={data} ticket={previous.ticket} hash={hash}/>
      <h3>Add an update</h3>
      <p>The original entries stay in the history. Confirm the responsible person and the applicable drawing.</p>
    </>}
    <form onSubmit={submit(async()=>{
      const details={...f,title:f.title.trim(),owner:f.owner.trim(),reference:f.reference.trim(),note:f.note.trim(),...(previous?{ticket:previous.ticket}:{})};
      const make=evidence=>appendField(data,hash,{...details,file:evidence});
      if(!blob&&chosen==='upload')throw Error('Choose a file to upload or select “Do not attach”.');
      if(!blob)return make(file);
      if(pending(blob))throw Error('Choose a file up to 12 MB.');
      make(blankFile);
      return make(await upload(blob));
    })}>
      <fieldset disabled={locked}>
        {!previous&&<>
          <label>Record type
            <select className="control" value={f.kind} onChange={e=>set({kind:e.target.value})}>
              {options.map(([k,v])=><option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          {input('title','Subject',130,{required:true,placeholder:tab==='reviews'?'Drawing review scope or permit type':'Work area and item to verify'})}
        </>}
        <div className="fwInputs">
          {input('owner','Responsible person or office',120,{required:true,placeholder:'Name or organization'})}
          {input('date','Record date',10,{required:true,type:'date',max:fieldDay(),min:previous?.date||undefined})}
          {input('due','Due date',10,{type:'date'})}
        </div>
        <small>Assignments are local records. No notifications are sent.</small>
        <label>Status
          <select className="control" value={f.status} onChange={e=>set({status:e.target.value})}>
            <option value="open">{previous?.status==='closed'?'Reopen':'Open'}</option>
            <option value="hold">Hold for decision</option>
            <option value="closed">Record closure with evidence</option>
          </select>
        </label>
        {closure&&<div className="fwHold"><AlertTriangle/>{closeNote}</div>}
        <label>Details
          <textarea className="control short" required minLength={3} maxLength={2000} value={f.note} onChange={e=>set({note:e.target.value})}
            placeholder={closure?'Record the response, resolution and remaining conditions.':f.kind==='change'?'Describe the change, schedule and cost impacts, and the decision needed.':'Describe the scope, observation and next action.'}/>
        </label>
        {input('reference','External reference'+(closure?' · Required':''),180,{required:closure,minLength:closure?2:0,placeholder:'Permit, decision, report or correction number'})}
        {data.plans.length>0&&<>
          <div className="fwPair">
            <label>Drawing set
              <select className="control" value={f.plan||''} onChange={e=>{
                const p=data.plans.find(p=>p.file.id===e.target.value);
                set({plan:p?.file.id||null,page:p?.pages[0].page||null,pin:null});
              }}>
                <option value="">No linked sheet</option>
                {data.plans.slice().reverse().map(p=><option key={p.file.id} value={p.file.id}>
                  {retired(data,p)?'Superseded · ':p.basis!==hash?'Recheck · ':''}{label(p)}
                </option>)}
              </select>
            </label>
            {plan&&<label>Sheet
              <select className="control" value={f.page} onChange={e=>set({page:Number(e.target.value),pin:null})}>
                {plan.pages.map(p=><option key={p.page} value={p.page}>{p.code} · {p.title} · p. {p.page}</option>)}
              </select>
            </label>}
          </div>
          {plan&&<>
            {old&&<div className="fwHold"><AlertTriangle/>This edition is superseded or linked to an older design. Confirm the current sheet before closing this ticket.</div>}
            <div className="fwInline">
              <PDFLink plan={plan} page={f.page}/>
              <button type="button" className="textlink" onClick={()=>set({pin:f.pin?null:[50,50]})}><MapPin/>{f.pin?'Remove pin':'Add location pin'}</button>
            </div>
            {f.pin&&<>
              <PinBoard key={plan.file.id+'/'+f.page} points={[{ticket:initial.ticket||0,pin:f.pin}]} onPoint={pin=>set({pin})}/>
              <div className="fwPair">
                {['Across from left (%)','Down from top (%)'].map((title,i)=><label key={title}>{title}
                  <input className="control" type="number" value={f.pin[i]} step="any" min="0" max="100" required onChange={e=>{const pin=f.pin.slice();pin[i]=e.target.value===''?'':Number(e.target.value);set({pin})}}/>
                </label>)}
              </div>
            </>}
          </>}
        </>}
        <label>Source file{needs?' · Required':''}
          <select className="control" value={chosen} onChange={e=>{setChosen(e.target.value);setBlob(null)}}>
            <option value="">Do not attach</option>
            {files.length<16&&<option value="upload">Upload new file</option>}
            {files.map(v=><option value={v.id} key={v.id}>{v.name} · {v.digest.slice(0,8)}</option>)}
          </select>
        </label>
        {chosen==='upload'&&<Pick file={blob} setFile={setBlob}/>}
        {needs&&<small>Attach the original decision or supporting evidence. Storing a file cannot verify its contents or signature.</small>}
      </fieldset>
      <Submit {...{error,locked,cancel}} title={previous?'Add update to draft':'Add entry to draft'}/>
    </form>
  </div>
}

function Tickets({rows,tab,open,locked}){
  const [query,search]=useState(''),[scope,filter]=useState('all'),[type,choose]=useState('all');
  const office=tab==='reviews';
  const local=rows.filter(r=>officeKinds.includes(r.kind)===office);
  const openCount=local.filter(r=>r.active).length;
  const hold=local.filter(r=>r.status==='hold').length;
  const set=local.filter(e=>(type==='all'||type===e.kind)&&(
    scope==='all'||(scope==='open'&&e.active)||(scope==='hold'&&e.status==='hold')||(scope==='recheck'&&e.stale)||(scope==='closed'&&!e.active)
  )&&key([e.ticket,e.title,e.owner,e.reference,e.note,e.sheet?.code,e.kind,fieldKinds[e.kind]].join(' ')).includes(key(query)));
  return <>
    <div className="row">
      <div><h3>{office?'Reviews and permits':'Field register'}</h3>
        <p>{openCount} outstanding · {hold} on hold · {local.length-openCount} closed in the log</p>
      </div>
      <button type="button" className="primary" disabled={locked} onClick={()=>open({})}><Plus/>{office?'Add review or permit':'New field ticket'}</button>
    </div>
    <p className="fwNotice">{office?'Assign reviews, record external decisions and link their original documents. Verify seals and permit conditions with the issuing office.':'Track requests, changes, discrepancies, inspections and closeout documents. Recheck prior records when drawings change.'}</p>
    <div className="fwFilters">
      <Query value={query} onChange={search} label="Search tickets or people"/>
      <select className="control" aria-label="Filter by type" value={type} onChange={e=>choose(e.target.value)}>
        <option value="all">All types</option>
        {Object.entries(fieldKinds).filter(([k])=>officeKinds.includes(k)===office).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select>
      <select className="control" aria-label="Filter by status" value={scope} onChange={e=>filter(e.target.value)}>
        <option value="all">All statuses</option><option value="open">Outstanding</option><option value="hold">Holds</option><option value="recheck">Recheck</option><option value="closed">Closed in log</option>
      </select>
    </div>
    {!set.length&&<div className="fwEmpty"><FileText/><strong>{local.length?'No matching records':office?'No reviews or permits recorded':'No field entries yet'}</strong>
      <p>{local.length?'Change the search or filter.':office?'Start with a drawing review and record the reviewer and due date.':'Start with an observation or add a request for information.'}</p></div>}
    {set.map(e=><button className="fwRecord" type="button" key={e.ticket} onClick={()=>open({ticket:e.ticket})}>
      <span><small>#{e.ticket} · {fieldKinds[e.kind]}{e.sheet?' · '+e.sheet.code:''}</small><strong>{e.title}</strong></span>
      <span>{e.owner}<small>{e.due?'Due '+e.due:'Updated '+e.date}</small></span>
      <span className={'fwStatus '+(e.active?'fwPending':'')}>{recordState(e)}</span><ChevronRight/>
    </button>)}
  </>
}

export default function FieldEditor({tab,...props}){
  return <Register key={tab} tab={tab} {...props}/>;
}
function Archive({data,hash,lock,locked,download}){
  const [status,progress]=useState(''),[error,warn]=useState(''),running=useRef(false);
  const save=async()=>{
    if(running.current||locked)return;
    running.current=true;lock(true);warn('');
    try{
      const zip=await fieldArchive(data,hash,{onProgress:(n,count)=>progress('Verifying '+n+' of '+count)});
      download('field-archive.zip',zip,'application/zip');
    }catch(e){warn(e.message||'Could not create the archive. Check your connection and try again.')}
    finally{running.current=false;lock(false);progress('')}
  };
  return <>
    <button className="outline" type="button" disabled={locked||!hash} onClick={save}><Download/><span aria-live="polite">{status||'ZIP with files'}</span></button>
    {error&&<p role="alert" className="warn">{error}</p>}
  </>
}
function Register(props){
  const {tab,data,hash,locked,download}=props;
  const [mode,setMode]=useState('read'),[initial,prepare]=useState({}),[choice,choose]=useState(null),[notice,notify]=useState('');
  const rows=fieldRows(data,hash),files=fieldFiles(data);
  const start=mode=>{setMode(mode);notify('')};
  const open=initial=>{prepare(initial);start('ticket')};
  const cancel=()=>start('read');
  const done=next=>{
    if(mode==='set'){const p=next.plans.at(-1);choose({id:p.file.id,page:p.pages[0].page})}
    setMode('read');notify('Added to the working draft. Save a revision to keep this change.');
  };
  const context={...props,open,cancel,done,rows,files,fileCount:files.length};
  return <div className="fwRoom">
    <style>{styles}</style>
    {mode==='set'?<NewSet {...context}/>:mode==='ticket'?<EventForm {...context} initial={initial}/>:<>
      {notice&&<div className="fwNotice" role="status">{notice}</div>}
      {tab==='plans'?<Plans {...context} choice={choice} choose={choose} add={()=>start('set')}/>:<Tickets {...context}/>}
      <div className="fwFoot">
        <div><strong>Private register</strong><p>{files.length} of 16 files · {data.events.length} of 500 entries. Both exports include names and notes. The unencrypted ZIP also includes all register files, even superseded sets. Extract it and open index.html.</p></div>
        <div className="fwExports">
        <button className="outline" type="button" disabled={locked||!hash} onClick={()=>download('field-register.html',fieldHandover(data,hash),'text/html')}><Download/>Report only</button>
        <Archive {...props}/>
        </div>
      </div>
    </>}
  </div>
}
const styles=`
.fwRoom{font-size:14px;line-height:1.5;overflow-wrap:anywhere;min-width:0}
.fwRoom *{min-width:0}
.fwRoom p{margin:6px 0 10px;color:#4f6464;line-height:1.55;font-size:14px}
.fwRoom small{font-size:13px}
.fwRoom button,.fwRoom a{max-width:100%}
.fwRoom .textlink svg,.fwRoom svg.lucide{flex-shrink:0}
.fwRoom fieldset{padding:0;margin:0;border:0}
.fwRoom textarea.control{min-height:90px;resize:vertical}
.fwRoom .control{min-height:41px;margin:0;line-height:1.4}
.fwRoom .control:focus{outline:2px solid #267863;outline-offset:1px}
.fwRoom .fwEntry{max-width:730px;margin:0 auto}
.fwRoom .fwEntry fieldset label:not(.fwPick,.fwLocal){display:block;margin-top:14px;font-size:14px;font-weight:620}
.fwRoom .fwEntry label .control,.fwRoom .fwEntry label small{margin-top:5px}
.fwRoom .fwEntry label small{display:inline-block}
.fwRoom .fwInputs,.fwRoom .fwPair,.fwRoom .fwFilters{display:grid;grid-template-columns:1.7fr 1.05fr 1.05fr;gap:0 12px;align-items:end}
.fwRoom .fwPair{grid-template-columns:1fr 1fr}
.fwRoom .fwFilters{grid-template-columns:1.6fr 1fr 1fr;gap:9px;margin:16px 0}
.fwRoom .fwPick{display:flex;align-items:center;gap:12px;position:relative;border-radius:9px;border:1px dashed #89ada0;background:var(--fog);color:var(--green);padding:14px 18px;margin-top:12px}
.fwRoom .fwLocal{position:relative;margin:0}
.fwRoom .fwPick:focus-within,.fwRoom .fwLocal:focus-within{outline:3px solid #20947980}
.fwRoom .fwPick input,.fwRoom .fwLocal input{cursor:pointer;position:absolute;inset:0;width:100%;height:100%;opacity:0}
.fwRoom .fwPick span small,.fwRoom .fwList b{display:block}
.fwRoom .fwNotice,.fwRoom .fwHold{display:flex;align-items:flex-start;gap:8px;border-radius:7px;font-size:14px;line-height:1.5;padding:11px 13px;color:#245446;background:#edf6f1;margin:12px 0 16px}
.fwRoom .fwHold{background:#fff4e7;color:#8c411e}
.fwRoom .fwBar,.fwRoom .fwTools,.fwRoom .fwTools>div,.fwRoom .fwJump,.fwRoom .fwJump label,.fwRoom .fwInline,.fwRoom .fwLine{display:flex;align-items:center}
.fwRoom .fwBar{gap:12px;margin-bottom:14px}
.fwRoom .fwBar .control{flex:1;height:42px;text-overflow:ellipsis}
.fwRoom .fwGrid{display:grid;grid-template-columns:minmax(215px,26%) minmax(0,1fr);gap:17px}
.fwRoom .fwSide,.fwRoom .fwView{display:flex;flex-direction:column;min-width:0;gap:9px}
.fwRoom .fwSide{border-right:1px solid var(--line);padding-right:14px;max-height:clamp(300px,60dvh,820px)}
.fwRoom .fwFind{position:relative;display:block}
.fwRoom .fwFind svg{position:absolute;top:12px;left:10px;color:var(--muted)}
.fwRoom .fwFind input{padding-left:34px}
.fwRoom .fwCount{font-size:13px;color:#536866;margin:2px 0 0}
.fwRoom .fwList{overflow:auto;scrollbar-width:thin;min-height:0}
.fwRoom .fwList button:not(.textlink){justify-content:space-between;text-align:left;padding:11px 10px;border-radius:7px;width:100%;line-height:1.3;font-weight:480;min-height:49px}
.fwRoom .fwList button:hover,.fwRoom .fwGroup,.fwRoom .fwRecord:hover,.fwRoom .fwTicketLink:hover{background:var(--fog)}
.fwRoom .fwList button[aria-current]{background:var(--mint);color:var(--dark)}
.fwRoom .fwList small{white-space:nowrap;flex:none}
.fwRoom .fwList b{font-size:14px;margin-bottom:3px;color:var(--green)}
.fwRoom .fwGroup{font-weight:640;font-size:13px;padding:8px 9px;border-radius:6px;margin-top:7px}
.fwRoom .fwView iframe{background:var(--fog);border:1px solid var(--line);border-radius:8px;width:100%;height:clamp(260px,calc(78dvh - 230px),700px)}
.fwRoom .fwTools{flex-wrap:wrap;gap:7px;justify-content:space-between}
.fwRoom .fwInline,.fwRoom .fwLine{gap:12px;flex-wrap:wrap}
.fwRoom .fwLine,.fwRoom .fwEntry .fwInline{margin-top:10px}
.fwRoom .fwJump label{gap:7px;font-size:14px}
.fwRoom .fwJump .control{width:61px;min-height:33px;padding:4px 6px;text-align:center;appearance:textfield}
.fwRoom .fwJump .plain{padding:6px 8px;color:var(--green)}
.fwRoom .fwFoot{display:flex;align-items:center;gap:12px;justify-content:space-between;border-top:1px solid var(--line);padding:14px 0 4px;margin-top:18px}
.fwRoom .fwFoot p{margin:2px 0;color:#546966;max-width:65ch;font-size:13px}
.fwRoom .fwFoot button{flex:none}
.fwRoom .fwExports{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.fwRoom .fwRecord,.fwRoom .fwTicketLink{width:100%;font-size:14px;text-align:left;display:grid;grid-template-columns:minmax(125px,1.6fr) minmax(100px,1fr) minmax(95px,.72fr) 20px;gap:12px;align-items:center;min-height:54px;padding:12px 9px;border-bottom:1px solid var(--line)}
.fwRoom .fwTicketLink{grid-template-columns:1fr auto}
.fwRoom .fwRecord strong,.fwRoom .fwRecord small{display:block}
.fwRoom .fwRecord strong{font-weight:630;font-size:15px}
.fwRoom .fwStatus{color:var(--green);font-weight:610}
.fwRoom .fwStatus.fwPending{color:#854016}
.fwRoom .fwHistory{margin:12px 0 18px;padding:0 14px;background:var(--fog);border-radius:8px;max-height:300px;overflow:auto}
.fwRoom .fwEvent{padding:11px 0}
.fwRoom .fwEvent+.fwEvent{border-top:1px solid var(--line)}
.fwRoom .fwEmpty{padding:clamp(24px,5vw,60px) 15px;text-align:center;border-radius:8px;background:var(--fog)}
.fwRoom .fwEmpty svg{display:block;margin:0 auto 10px;color:var(--green);width:24px;height:24px}
.fwRoom .fwEmpty strong{font-size:16px}
.fwRoom .fwPins{max-width:100%;margin-top:16px;border:1px solid var(--line);border-radius:8px;padding:18px}
.fwRoom .fwPinMap{position:relative;width:min(100%,440px);margin:20px auto 5px;border:1px solid #668579;background:#f9fcfa}
.fwRoom .fwPinMap img{width:100%;display:block;pointer-events:none}
.fwRoom .fwPinMap.fwAim{cursor:crosshair}
.fwRoom .fwOutline{aspect-ratio:1.5;display:grid;place-items:center;text-align:center;color:#4e625c;font-size:13px;padding:16px;background-image:linear-gradient(#94b1af50 1px,transparent 1px),linear-gradient(90deg,#94b1af50 1px,transparent 1px);background-size:10% 10%}
.fwRoom .fwMark{position:absolute;transform:translate(-50%,-50%);display:grid;place-items:center;background:#91461f;color:white;min-height:28px;min-width:28px;border-radius:50%;box-shadow:0 0 0 2px white;font-size:13px}
.fwRoom .fwAim .fwMark{pointer-events:none}
@media(max-width:760px){
.fwRoom .fwGrid{grid-template-columns:minmax(0,1fr);gap:12px}
.fwRoom .fwSide{border-right:none;border-bottom:1px solid var(--line);padding:0 0 10px;max-height:230px}
.fwRoom .fwView iframe{height:42dvh;min-height:232px}
.fwRoom .fwInputs,.fwRoom .fwFilters{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.fwRoom .fwInputs label:first-child,.fwRoom .fwFilters label:first-child{grid-column:1/-1}
.fwRoom .fwBar{gap:7px}.fwRoom .fwBar button{padding:8px 10px}
.fwRoom .control{font-size:16px}
.fwRoom .fwTools a,.fwRoom .fwTools button{min-height:40px}
.fwRoom .fwFoot{align-items:flex-start;flex-direction:column}
.fwRoom .fwRecord{grid-template-columns:1fr auto;gap:7px}
.fwRoom .fwRecord>span:first-child{grid-column:1/-1}
.fwRoom .fwRecord svg{display:none}
.fwRoom .fwEntry .fwPair{grid-template-columns:1fr}
.fwRoom .fwTicketLink{grid-template-columns:1fr;gap:5px}
}
@media(max-width:410px){.fwRoom .fwInputs,.fwRoom .fwFilters{grid-template-columns:1fr}.fwRoom .actions{margin-top:14px}}
`;
