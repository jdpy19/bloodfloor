'use client';
import {useState} from 'react';
import {Ruler} from 'lucide-react';
import {fieldDay} from '../domain/field.js';
import {appendAsBuilt,compareDimension,dimensionOptions} from '../domain/asbuilt.js';

const blank={id:'',key:'',observed:'',tolerance:'',by:'',date:'',reference:''};
function Measurement({model,field,hash,onChange,locked}){
  const [input,change]=useState(blank),[error,fail]=useState(''),[saved,confirm]=useState(''),[busy,saving]=useState(false);
  const choices=dimensionOptions(model);
  const item=choices.find(c=>c.id===input.id);
  const dim=item?.dimensions.find(d=>d.key===input.key);
  const comparison=compareDimension(model,input);
  const inactive=busy||locked||!/^[a-f0-9]{64}$/.test(hash);
  function edit(patch){change({...input,...patch});fail('');confirm('')}
  function bind(key){return {value:input[key],onChange:e=>edit({[key]:e.target.value})}}
  async function submit(e){
    e.preventDefault();
    if(inactive)return;
    saving(true);fail('');confirm('');
    try{
      const next=appendAsBuilt(model,field,hash,input);
      if(await onChange(next)===false)throw Error('The project could not store this measurement.');
      confirm('Added open entry #'+next.events.at(-1).id+'. Save the revision to keep it.');
      change({...blank,id:input.id,by:input.by,date:input.date});
    }catch(err){fail(err.message)}
    finally{saving(false)}
  }
  return <form onSubmit={submit}>
    <p>Use decimal inches and the same datum as the model. Cite the measurement and tolerance source, including the location for repeated items. A comparison opens a ticket for review.</p>
    <fieldset disabled={inactive}>
      <label>Component<select className="control" value={input.id} required onChange={e=>edit({id:e.target.value,key:'',observed:'',tolerance:''})}>
        <option value="">Choose an ID</option>
        {choices.map(c=><option key={c.id} value={c.id}>{[c.id,c.label,c.name].filter(Boolean).join(' · ')}</option>)}
      </select></label>
      <label>Dimension<select className="control" value={input.key} disabled={!item} required onChange={e=>edit({key:e.target.value,observed:'',tolerance:''})}>
        <option value="">Choose dimension</option>
        {item?.dimensions.map(d=><option key={d.key} value={d.key}>{d.label}{d.value==null?' · Unset':''}</option>)}
      </select></label>
      <label>Observed (in)<input className="control" inputMode="decimal" required maxLength={15} {...bind('observed')}/></label>
      <label>Tolerance ± (in)<input className="control" inputMode="decimal" required maxLength={15} {...bind('tolerance')}/></label>
      <label>Measured by<input className="control" required maxLength={120} {...bind('by')}/></label>
      <label>Measured on<input className="control" type="date" required max={fieldDay()} {...bind('date')}/></label>
      <label className="abSource">External reference<input className="control" required maxLength={180} placeholder="Field notes and tolerance specification" {...bind('reference')}/></label>
    </fieldset>
    <div className="abRow">
      <div role="status"><b>Model {dim?.value!=null?dim.value+' in':'—'}</b> · {comparison.state==='unmeasured'?<>Unmeasured <small>{comparison.reason}</small></>:
        <>Difference {comparison.difference} in · <b className={comparison.state}>{comparison.state==='outside'?'Outside':'Within'} entered tolerance</b></>}</div>
      <button type="submit" className="primary" disabled={inactive||comparison.state==='unmeasured'}>{comparison.state==='outside'?'Open discrepancy':'Open as-built review'}</button>
    </div>
    {error&&<p role="alert" className="error">{error}</p>}
    {saved&&<p role="status">{saved}</p>}
  </form>
}
export default function AsBuilt(props){
  return <details className="fwAsBuilt">
    <style>{css}</style>
    <summary><Ruler/> Compare an as-built measurement</summary>
    <Measurement key={props.hash} {...props}/>
  </details>
}
const css=`
.fwAsBuilt{border:1px solid var(--line);border-radius:12px;margin:0 0 16px;padding:13px 16px}
.fwAsBuilt summary{cursor:pointer;font-weight:650}
.fwAsBuilt summary svg{vertical-align:middle;color:var(--green);margin:0 4px}
.fwAsBuilt p{margin:12px 0;color:#52666a;font-size:14px;line-height:1.5}
.fwAsBuilt fieldset{padding:0;border:0;margin:0;display:grid;min-width:0;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.fwAsBuilt label{font-size:14px;font-weight:560;min-width:0}
.fwAsBuilt .control{margin-top:5px;width:100%;min-width:0;font-weight:450}
.fwAsBuilt .abSource{grid-column:span 2}
.fwAsBuilt .abRow{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-top:13px;font-size:15px}
.fwAsBuilt .abRow>div{flex:1 1 300px;overflow-wrap:anywhere}
.fwAsBuilt .outside,.fwAsBuilt .error{color:#953d20}
@media(max-width:820px){.fwAsBuilt fieldset{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:420px){.fwAsBuilt fieldset{grid-template-columns:minmax(0,1fr)}.fwAsBuilt .abSource{grid-column:1}}
`;
