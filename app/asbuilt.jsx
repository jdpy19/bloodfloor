'use client';
import {useState} from 'react';
import {Ruler} from 'lucide-react';
import {fieldDay} from '../domain/field.js';
import {nativeView} from './native.jsx';
import {blood,text,describe} from '../domain/blood.js';
import {appendAsBuilt,measurement} from '../domain/asbuilt.js';

const revise=(current,key,value)=>JSON.parse(describe('measurement_edit',{current,key,value}));
function Measurement({model,field,hash,onChange,locked}){
  const [input,change]=useState(()=>revise({},'reset')),[error,fail]=useState(''),[saved,confirm]=useState(0),[busy,saving]=useState(false);
  const checked=measurement(model,input);
  const enabled=!!text(hash,(p,n)=>blood().measurement_enabled(busy,locked,p,n));
  function edit(value,key){change(revise(input,key,value));fail('');confirm(0)}
  async function save(e){
    e.preventDefault();
    if(!enabled)return;
    saving(true);fail('');confirm(0);
    try{
      const next=appendAsBuilt(model,field,hash,input);
      if(await onChange(next)===false)throw Error('The project could not store this measurement.');
      confirm(next.events.at(-1).id);
      change(revise(input,'saved'));
    }catch(err){fail(err.message)}
    finally{saving(false)}
  }
  return nativeView('measurement_view',{...checked,input,enabled,error,saved,today:fieldDay()},{edit,save});
}
export default function AsBuilt(props){
  return <details className="fwAsBuilt">
    <summary><Ruler/> Compare an as-built measurement</summary>
    <Measurement key={props.hash} {...props}/>
  </details>
}
