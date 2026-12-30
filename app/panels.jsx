'use client';
import {useState,useEffect,useRef} from 'react';
import {ArrowUpRight,ChevronRight,CircleAlert,CircleCheck,TriangleAlert,Plus,Minus,MapPinned,Info,FileCheck2,Ruler,Layers,X,Clock3,FileText} from 'lucide-react';
import {fields,defaults,optional} from '../domain/project.js';
import {describe} from '../domain/blood.js';
import {sources} from '../domain/verify.js';
import {stages} from '../domain/stages.js';

import {nativeView} from './native';
export function External({href,children}){return <a className="textlink" href={href} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={14}/></a>}
function Value({field,p,change}){
  const [label,unit]=fields[field], [val,setVal]=useState(p[field]??'');
  const dirty=useRef(false);
  useEffect(()=>{setVal(p[field]??'');dirty.current=false},[p[field],field]);
  function commit(){
    if(!dirty.current)return;
    dirty.current=false;
    const value=val===''&&optional.includes(field)?null:val===''?NaN:Number(val);
    if(!change({[field]:value}))setVal(p[field]??'');
  }
  return nativeView('studio_dimension',{field,label,unit,current:p[field],value:String(val)},{
    commit,adjust:value=>change({[field]:value}),
    change:value=>{setVal(value);dirty.current=true},
    key:e=>{
      if(e.key==='Enter')e.target.blur();
      if(e.key==='Escape'){dirty.current=false;setVal(p[field]??'');e.target.blur()}
    }
  },{minus:<Minus/>,plus:<Plus/>});
}

const icons={alert:<CircleAlert/>,pass:<CircleCheck/>,fail:<TriangleAlert/>,chevron:<ChevronRight/>};
export function Inspector({d,report,part,setPart,sheet,change,open,openCheck,showPanel}){
  const p=d.p;
  const controls=Object.fromEntries(Object.keys(fields).map(field=>[field,<Value {...{field,p,change}}/>]));
  return nativeView('panel_inspector',{p,report,part,sheet},{
    open,panel:showPanel,clear:()=>setPart(''),check:i=>openCheck(report.checks[i]),
    reset:()=>change(JSON.parse(describe('studio_parcel',{lot:defaults,reset:true})))
  },{...controls,...icons,map:<MapPinned/>,clear:<X/>,info:<Info/>,layers:<Layers/>});
}

export function Findings({hash,report:{checks},openCheck}){
  const [filter,setFilter]=useState('all');
  return nativeView('panel_findings',{checks,filter,hash},{
    filter:setFilter,check:i=>openCheck(checks[i])
  },{...icons,register:<External href={sources.IN}>Indiana code register</External>});
}

export function Milestones({go,d,log,stage,chooseStage,taskOpen,open,select}){
  const {summary,tasks}=stages[stage];
  return nativeView('panel_stages',{states:log.states,notes:d.notes,stage,summary},{
    go,open,select,stage:chooseStage,task:i=>taskOpen(tasks[i])
  },{...icons,ruler:<Ruler/>,recorded:<FileCheck2/>,clock:<Clock3/>,file:<FileText/>});
}
