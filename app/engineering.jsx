'use client';
import {describe} from '../domain/blood.js';
import {nativeView} from './native.jsx';
import {useEffect,useState} from 'react';
import {serviceKinds,serviceSources} from '../domain/inputReview.js';
import {ArrowUpRight,ChevronRight,Download,Plus,Trash2} from 'lucide-react';
import {addEngineeringRow,editEngineeringRow,engineeringDraft,engineeringPanel,engineeringSchema} from '../domain/engineering.js';

const simple=(label,suffix)=>label+(suffix?' ('+suffix+')':'');
const str=(value)=>value==null?'':String(value);

// Browser-local drafts retain incomplete decimals until blur or Enter.
function Input({field,value,set}){
  const [draft,update]=useState(str(value));
  const inputLabel=simple(field.label,field.unit);
  function save(){
    if(draft===str(value))return;
    const next=engineeringDraft(draft,field.text);
    if(!set(next))update(str(value));
    else update(str(next));
  }
  return <input className="control" type="text" inputMode={field.text?'text':'decimal'} aria-label={inputLabel} placeholder={field.text?field.label:'—'} value={draft}
      title={field.text?field.label:field.lo+' to '+field.hi+' '+field.unit} maxLength={field.text?160:24}
      onChange={ev=>update(ev.target.value)}
      onBlur={save} onKeyDown={ev=>{
        if(ev.key==='Enter'){ev.preventDefault();ev.currentTarget.blur()}
        if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();update(str(value))}
      }}/>;
}

function Diagram({civil,site,data,row,calc}){
  const {grades,utilities,easements}=data;
  const packet=civil?{site,grades,utilities,easements,selected:row?.id}:{beam:true,span:row?.span,total:calc?.total};
  const __html=describe('engineering_diagram',packet);
  const sketch=<div dangerouslySetInnerHTML={{__html}}/>;
  if(!civil)return sketch;
  return <div>{sketch}<div className="engLegend"><span>North up · Local feet</span><span>■ Footprint</span><span style={{color:'#954a18'}}>━ Exclusion</span><span style={{color:'#246895'}}>━ Utility</span><span>△ Grade</span></div></div>
}
// BF-ENGINE. Worksheet comparisons can still calculate after a design edit.
// Report source currency independently from each numerical comparison.
function ServiceReview({civil,rows,section,row}){
  const kinds=serviceKinds.filter(k=>(k==='utilities')===civil);
  const selected=rows.find(r=>r.kind===section&&r.id===row?.id);
  return <div className="fwEngineering" aria-label="Service coordination" role="status">
    <div className="engFlex">
      <strong>Service inputs</strong>
      {kinds.map(kind=>{
        const cases=rows.filter(r=>r.kind===kind);
        const open=cases.filter(r=>r.status!=='Matches draft').length;
        return <span key={kind} className={'engBadge '+(!cases.length||open?'eng-review':'')}>
          {engineeringSchema[kind].name} · {!cases.length?'No cases':open?open+' to review':cases.length+' on file'}
        </span>;
      })}
    </div>
    <p>{selected&&<strong>{selected.id} · {selected.status}{selected.sheet&&
      ' · '+selected.sheet+' · '+selected.edition+' · p. '+selected.page}. </strong>}
      Check the source in Project inputs. A calculation can meet its limits after the design or source has changed.</p>
  </div>;
}

export default function EngineeringEditor({project,data,report,onChange,download,tab,model}){
  const [review,show]=useState(null);
  useEffect(()=>{
    let current=true;
    serviceSources(project,data).then(rows=>{if(current)show({project,data,rows})});
    return ()=>{current=false};
  },[project,data]);
  const sources=review&&review.project===project&&review.data===data?review.rows:null;
  const [group,pick]=useState(''),[active,select]=useState(''),[error,setError]=useState(''),[remove,setRemove]=useState('');
  const {section,civil,groups,row}=engineeringPanel(data,tab,group,active);
  const schema=engineeringSchema[section],result=report.results[row?.id];
  const selection=next=>{select(next);setError('');setRemove('')};
  function apply(change,after){
    try{
      const next=change();
      if(onChange(next)===false)throw Error('The project could not accept these changes.');
      setError('');after?.(next);return true;
    }catch(err){setError(err.message);return false}
  }
  const setField=(key,value)=>apply(()=>editEngineeringRow(data,section,row.id,'edit',key,value));
  const append=()=>apply(()=>addEngineeringRow(data,section),next=>selection(next[section].at(-1).id));
  const discard=()=>apply(()=>editEngineeringRow(data,section,row.id,'discard'),()=>selection(''));
  function csv(){
    download('survey-grid-study.csv',describe('engineering_grid',report.site.coordinates),'text/csv');
  }
  async function privateReport(){
    const snapshot=sources??await serviceSources(project,data);
    download('private-engineering-study.json',JSON.stringify({
      notice:'Preliminary comparisons only. Recheck service records against the current design. No approval.',
      serviceSources:snapshot,inputs:data,analysis:report
    },null,2),'application/json');
  }
  const fields=Object.entries(schema.fields);
  const inputs={};
  if(row)for(const [k,f] of fields){
    inputs['input-'+k]=<Input key={row.id+'-'+k+'-'+str(row[k])} field={f} value={row[k]} set={v=>setField(k,v)}/>;
  }
  return <>
    {sources?<ServiceReview civil={civil} rows={sources} section={section} row={row}/>:<p role="status">Checking service records…</p>}
    {nativeView('engineering_view',{
    data,report,civil,section,error,remove,fields,row,members:model?.members??[],
    name:schema.name,explain:schema.explain,groups
  },{
    pick:k=>{pick(k);selection('')},select:selection,append,discard,csv,
    edit:(value,key)=>setField(key,value),mark:()=>setRemove(row.id),keep:()=>setRemove(''),
    download:privateReport
  },{
    ...inputs,download:<Download/>,plus:<Plus/>,trash:<Trash2/>,chevron:<ChevronRight/>,arrow:<ArrowUpRight size={15}/>,
    diagram:<Diagram civil={civil} site={report.site} data={data} row={row} calc={result?.calculation}/>
  })}</>;
}
