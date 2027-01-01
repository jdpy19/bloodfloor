'use client';
import {useState,useEffect,useRef} from 'react';
import {ArrowUpRight,ArrowLeft,ChevronRight,Download,FileUp,BookOpen,ArrowRight,SquareTerminal,History,ShieldAlert} from 'lucide-react';
import {coord,withCoord,currentModel} from '../domain/contract.js';
import {describe} from '../domain/blood.js';
import {measurements,authorityTable,references,publicReview} from '../domain/review.js';
import {projectDay,tasks,recordState} from '../domain/project.js';
import {stages} from '../domain/stages.js';
import {reviewRequest,receiveComment} from '../drawings/review.js';
import PermitExport from './permit';
import AsBuilt from './asbuilt';
import Zones from './zones';
import ModelEditor from './model';
import EngineeringEditor from './engineering';
import FieldEditor from './field';
import {isFarmLot} from '../domain/bakerJamesFarm.js';
import {hasSurvey} from '../domain/inputLog.js';
import ObservedGrades from './observed-grades.jsx';
import HouseDesk from './house-desk.jsx';
import {farmHouses} from '../domain/farmConcepts.js';
import {TerrainStudy} from './terrain.jsx';

// BF-DEVELOPMENT. A development owns the lots. A house only owns its design.
export const destinations={concept:'Concept',overview:'Overview',model:'Building',code:'Code review',engineering:'Engineering',civil:'Survey & civil',plans:'Plan room',reviews:'Reviews',field:'Field log'};
import {nativeView} from './native';
const labels=Object.fromEntries(stages.flatMap(s=>s.tasks.map(t=>[t.id,t.title])));
const icons={external:<ArrowUpRight/>,next:<ChevronRight/>,book:<BookOpen/>,right:<ArrowRight/>,download:<Download/>,upload:<FileUp/>};
function Overview({r,go,open,download,record}){
  const [filter,set]=useState(''),[area,discipline]=useState(''),[q,query]=useState(''),[gate,select]=useState(-1);
  return nativeView('worksheet_view',{checks:r.checks,gates:r.gates,labels,destinations,filter,area,q,gate},{
    go,open,record,query,area:discipline,filter:set,all:()=>select(-1),
    gate:i=>{select(i===''?-1:Number(i));set('');discipline('');query('')},
    report:()=>download('coordination.json',JSON.stringify(publicReview(r),null,2))
  },icons);
}
function Reading({r,hash,save,remove}){
  const [value,set]=useState(r?.value??''),[reference,source]=useState(r?.reference||''),[except,exception]=useState(r?.exception||false);
  return nativeView('reading_view',{value,reference,except,previous:!!r,design:!!hash},{
    measure:set,reference:source,exception:(_,key,input)=>exception(input.checked),remove,
    submit:e=>{e.preventDefault();save({value:value===''?null:Number(value),basis:hash,exception:except,reference:reference.trim()})}
  });
}
function Code({d,r,hash,edit,go,download,locked,lock}){
  const {code,field}=coord(d),office=r.code.location?{link:r.code.office,note:r.code.officeNote}:authorityTable[r.code.jurisdiction];
  const {location:route,permits:workflow}=r.code;
  const {facts={},evidence={}}=code.permit||{};
  const [editKey,choose]=useState(''),[proof,write]=useState('');
  const set=patch=>edit(withCoord(d,{code:{...code,...patch}}));
  const record=(id,entry)=>{
    const rows={...evidence};
    if(entry)rows[id]=entry;else delete rows[id];
    set({permit:{facts,evidence:rows}});
    choose('');
  };
  const entries=measurements(currentModel(d));
  const [selected,pick]=useState('');
  const {key}=entries.find(a=>a.key===selected)||entries[0],reading=code.readings[key];
  const change=(group,key,entry)=>{const patch={...code[group]};if(entry)patch[key]=entry;else delete patch[key];set({[group]:patch})};
  // Only the labels and identity needed to select a sheet cross this boundary.
  const plans=field.plans.map(({file,title,edition,basis,replaces,pages})=>({
    id:file.id,title,edition,current:basis===hash,replaces,pages:pages.map(({page,code})=>({page,code}))
  }));
  return nativeView('code_view',{route,workflow,facts,evidence,editKey,proof,ready:!!hash,jurisdiction:d.jurisdiction==='Unconfirmed'?'Unconfirmed':r.code.jurisdiction,scope:code.scope,asOf:code.asOf,today:projectDay(),
    reviewed:r.code.reviewed,checks:r.code.checks,entries,selected:key,plans,office,documents:code.documents,references},{
    fact:(value,field,input)=>{
      if(!input.validity.valid)return;
      const next={...facts};
      if(value==='')delete next[field];
      else next[field]=input.type==='number'?Number(value):value;
      choose('');set({permit:{facts:next,evidence}});
    },
    chooseAction:id=>{choose(id);write(evidence[id]?.reference||'')},
    proof:write,cancelProof:()=>choose(''),clearProof:id=>record(id),
    recordProof:e=>{
      e.preventDefault();
      const item=workflow.groups.flatMap(g=>g.items).find(row=>row.key===editKey);
      const sheet=code.documents[item.category];
      record(editKey,{basis:hash,catalog:route.catalog,rules:workflow.rules,reference:proof.trim(),sheet:sheet?sheet.set+'#'+sheet.page:''});
    },
    printPermits:()=>download('permit-checklist.html',describe('permit_print',{workflow,route,hash,asOf:code.asOf}),'text/html'),
    pick,plans:()=>go('plans'),jurisdiction:v=>edit({...d,jurisdiction:v}),scope:v=>set({scope:v}),
    date:(asOf,_,input)=>{if(input.validity.valid)set({asOf})},
    document:(v,category)=>{const [set,n]=v.split('#');change('documents',category,set?{set,page:Number(n)}:null)}
  },{...icons,
    reading:<Reading key={key+hash+JSON.stringify(reading)} hash={hash} r={reading} save={v=>change('readings',key,v)} remove={()=>change('readings',key)}/>,
    zones:<Zones {...{d,edit,r,hash}}/>,permit:<PermitExport {...{d,hash,download,locked,lock}}/>
  });
}
function Exchange({r,w,hash,project,rev,dirty,download,commit}){
  const [reply,show]=useState(null),[error,fail]=useState('');
  const receive=input=>receiveComment(project,rev,hash,w.field,input);
  return nativeView('exchange_view',{dirty,saved:!!rev,design:!!hash,error,reply},{
    request:()=>download('request-review.html',reviewRequest(project,rev,r),'text/html'),
    read:async(_,key,input)=>{
      const file=input.files[0];input.value='';show(null);fail('');if(!file)return;
      try{
        if(file.size>15000)throw Error('Comment is too large.');
        const comment=JSON.parse(await file.text());receive(comment);show(comment);
      }catch(err){fail(err.message)}
    },
    commit:()=>{commit(receive(reply));show(null)}
  },icons);
}
export default function Workspace({tab,page,setPage,lot,d,hash,r,edit,go,locked,lock,download,upload,open,history,project,rev,dirty,record,development}){
  const w=coord(d),m=currentModel(d),scroll=useRef(null);
  useEffect(()=>{scroll.current.scrollTop=0;scroll.current.querySelector('[aria-current="page"]')?.scrollIntoView({block:'nearest',inline:'nearest'})},[tab]);
  const on=k=>value=>edit(withCoord(d,{[k]:value}));
  const reference=w.model&&farmHouses.find(c=>c.id===d.concept);
  const {concept,model,...other}=destinations;
  const observed=hasSurvey(d);
  const identity={lot:observed?null:lot,placement:d.p,concept:w.model&&d.concept,name:d.name,revision:dirty?'draft':rev,hash};
  const editor=<ModelEditor identity={identity} importModel={()=>open('intake')} model={m} report={r.model} onChange={on('model')} download={download}/>;
  return <main ref={scroll} className="fwWorkspace">{nativeView('workspace_view',{
    tab,detailed:!!reference,destinations:reference?{model:'House plans',...other}:destinations,locked,dirty,rev,prefix:hash.slice(0,8),custom:!!w.model
  },{
    go,history,agent:()=>open('agent'),
    reset:()=>{if(confirm('Replace edited geometry with the concept template? You can undo until the next save.'))on('model')(null)}
  },{
    development,left:<ArrowLeft/>,alert:<ShieldAlert/>,history:<History/>,agent:<SquareTerminal/>,
    overview:<Overview {...{r,go,open,download,record}}/>,
    code:<Code {...{d,r,hash,edit,go,download,locked,lock}}/>,
    model:reference?<HouseDesk {...{d,reference,editor,identity,page,setPage,open,go,download,lot}} report={r}/>:editor,
    engineering:<>
      {tab==='civil'&&<ObservedGrades d={d} report={r.eng}/>}
      {tab==='civil'&&!observed&&lot&&isFarmLot(lot)&&<TerrainStudy lot={lot} house={d.p} model={w.model}/>}
      <EngineeringEditor project={d} model={m} key={tab} data={w.engineering} report={r.eng} tab={tab} onChange={on('engineering')} download={download}/></>,
    asbuilt:<AsBuilt key={hash} model={m} field={w.field} hash={hash} onChange={on('field')} locked={locked}/>,
    exchange:<Exchange key={hash+rev} {...{r,w,hash,project,rev,dirty,download}} commit={on('field')}/>,
    field:<FieldEditor key={tab} context={r.code&&{
      milestones:tasks.map(id=>recordState(d,id,hash)),scope:r.code.scope,
      open:r.code.permits?.open??null,gap:!!r.code.permits?.gap
    }} data={w.field} hash={hash} report={r.field} tab={tab} onChange={on('field')} {...{download,upload,locked,lock}}/>
  })}</main>
}
