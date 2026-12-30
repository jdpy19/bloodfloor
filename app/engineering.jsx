'use client';
import {useState} from 'react';
import {ArrowUpRight,ChevronRight,Download,Plus,Trash2} from 'lucide-react';
import {addEngineeringRow,engineeringSchema,validateEngineering} from '../domain/engineering.js';

const format=n=>Number(n.toFixed(5)).toLocaleString('en-US',{maximumFractionDigits:5});
const labels={pass:'Within input limit',unknown:'Incomplete',review:'Review',fail:'Conflict'};
const fmtPoint=pt=>pt.join(',');
const simple=(label,suffix)=>label+(suffix?' ('+suffix+')':'');
const str=(value)=>value==null?'':String(value);
const method={
  beams:'For each service case, w = (area load × tributary width + permanent line load) / 12 in lb/in. P includes the midspan point load and optional upstream reaction. Each end carries (wL + P)/2. M = wL²/8 + PL/4, S = bh²/6, I = bh³/12. Elastic bending = M/S and maximum rectangular shear = 1.5V/(bh). Midspan deflection = 5wL⁴/(384EI) + PL³/(48EI). Bearing uses actual seat area. Gross footing pressure includes the additional supplied force. Compare each case to its own adjusted limits.',
  thermal:'For the stated winter conditions, Q = Σ(U × area) × (indoor − outdoor temperature) + other losses. No automatic inference from the visual floor plan.',
  power:'I = VA / nominal V. Drop = I × resistance × 2 × distance / 1,000. Voltage at load estimates the supply less that drop at the assumed current.',
  water:'Residual psi = flowing inlet psi − rise in feet / 2.31 − losses. Speed is the volumetric flow in ft³/s divided by the clear cross-sectional area in ft².',
  boundary:'Test a simple closed polygon against every ground rectangle. Clearance uses shortest Euclidean segment distance. Survey uncertainty overlapping a threshold requires review. Grid output uses only translation and Y-axis reversal. Do not use approximate GeoJSON projections to establish control.',
  easements:'Distance to a finite line segment includes both endpoints. An exclusion corridor is the centerline plus the radius on either side. Zero-length segments represent circular exclusions.',
  grades:'Positive elevation change represents fill. Split each triangle where the interpolated change is zero, integrate signed thickness over each resulting surface, then divide ft³ by 27. Overlapping interiors suppress the aggregate.',
  utilities:'Cover = grade elevation − invert elevation − (inside diameter + top wall thickness) / 12. Slope = 100 × vertical fall / horizontal run.',
  drainage:'Peak flow uses the supplied intensity for both conditions. Confirm suitability, time of concentration, storm return period and adopted intensity with a drainage engineer. Do not sum catchment peaks without checking timing.',
  disturbance:'Each lot group contributes count × min(0.5, acres per lot). Other groups contribute count × entered disturbed area per item. Review roads, common areas, pond excavation, stockpiles and utilities across construction phases. Commercial and multifamily lot assumptions are outside this worksheet.'
};

function Field({field,value,set,beamIds,members}){
  const [draft,update]=useState(str(value));
  const inputLabel=simple(field.label,field.unit);
  const options=members?.map(m=>m.id)||beamIds||field.options;
  function save(){
    if(draft===str(value))return;
    const text=draft.trim();
    const next=field.text?text:text===''?null:/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text)?Number(text):NaN;
    if(!set(next))update(str(value));
    else update(str(next));
  }
  return <label className="engLabel"><span>{field.label}{field.unit&&<small>{field.unit}</small>}</span>
    {options?<select className="control" value={value??''} aria-label={inputLabel} onChange={ev=>set(ev.target.value)}>
      <option value="">{members?'Unlinked':beamIds?'None':'Choose basis'}</option>
      {members&&value&&!options.includes(value)&&<option disabled value={value}>{value} · Missing</option>}
      {members?members.map(m=><option key={m.id} value={m.id}>{m.id} · {m.type} · {m.level}</option>)
        :options.map(opt=><option key={opt} value={opt}>{opt}</option>)}
    </select>:<input className="control" type="text" inputMode={field.text?'text':'decimal'} aria-label={inputLabel} placeholder={field.text?field.label:'—'} value={draft}
      title={field.text?field.label:field.lo+' to '+field.hi+' '+field.unit} maxLength={field.text?160:24}
      onChange={ev=>update(ev.target.value)}
      onBlur={save} onKeyDown={ev=>{
        if(ev.key==='Enter'){ev.preventDefault();ev.currentTarget.blur()}
        if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();update(str(value))}
      }}/>}
  </label>
}

function BeamView({row,calc}){
  const span=row?.span,w=calc?.total.line,load=calc?.total.point,reaction=calc?.total.reaction;
  const text=(x,y,s)=><text x={x} y={y} textAnchor="middle" fontSize="12" fill="#29483e">{s}</text>;
  return <svg className="engSketch" viewBox="0 0 440 150" role="img" aria-label="Simple beam and two support reactions, schematic">
    <rect x="45" y="69" width="350" height="10" rx="2" fill="#236554"/>
    <path d="M45 79l-10 15h20z M395 79l-10 15h20zM30 97h30m320 0h30" fill="none" stroke="#173c39" strokeWidth="1.5"/>
    <path d="M45 32H395 M45 109v8 M45 113H395 M395 109v8" stroke="#567a70"/>
    {Array.from({length:15},(_,i)=><path key={i} d={'M'+(45+25*i)+' 32v30m-3 -5l3 5l3 -5'} fill="none" stroke={w===0?'#b2c3bf':'#567a70'}/>)}
    {text(114,22,w!=null?format(w)+' lb/ft':'Uniform load')}
    {load>0&&<><path d="M220 12V64m-5 -6l5 6l5 -6" fill="none" stroke="#b94f2a" strokeWidth="2"/>{text(280,22,format(load)+' lb')}</>}
    {text(220,106,span?format(span)+' ft':'Support span')}
    {text(70,136,reaction!=null?format(reaction)+' lb':'Reaction A')}
    {text(370,136,reaction!=null?format(reaction)+' lb':'Reaction B')}
  </svg>
}
function SiteView({site,data,selected}){
  const all=[...site.poly,...site.rects.flat()],segments=[];
  for(const [key,ink] of [['easements','#b86830'],['utilities','#2675ae']]){
    for(const v of data[key])if([v.ax,v.ay,v.bx,v.by].every(Number.isFinite)){
      const radius=v.radius||0;
      segments.push({...v,ink});
      for(const [x,y] of [[v.ax,v.ay],[v.bx,v.by]])all.push([x-radius,y-radius],[x+radius,y+radius]);
    }
  }
  const tris=data.grades.flatMap(v=>{
    const t=['A','B','C'].map(i=>[v['x'+i],v['y'+i]]);
    if(!t.flat().every(Number.isFinite))return [];
    all.push(...t);return [{id:v.id,points:t}];
  });
  const xs=all.map(v=>v[0]),ys=all.map(v=>v[1]),xmin=Math.min(...xs),ymin=Math.min(...ys);
  const w=Math.max(...xs)-xmin,h=Math.max(...ys)-ymin,unit=Math.max(w/420,h/186,.01);
  const path=points=>points.map(fmtPoint).join(' ');
  return <div><svg className="engSketch" viewBox={[xmin-14*unit,ymin-14*unit,w+28*unit,h+28*unit].join(' ')} style={{height:208}} role="img" aria-label="Local plan, bounding origin at the northwest, east right and north up">
    <polygon points={path(site.poly)} fill="#eaf2e7" stroke={site.valid?'#356955':'#b73b1f'} strokeWidth={unit*1.5}/>
    {tris.map(t=><polygon key={t.id} points={path(t.points)} fill="#9b904632" stroke="#8a8248" strokeWidth={unit*(t.id===selected?3:1)}/>)}
    {site.rects.map((r,i)=><polygon key={i} points={path(r)} fill="#244c4b" stroke="#fff" strokeWidth={unit*.7}/>)}
    {segments.map(v=><g key={v.id} stroke={v.ink} strokeLinecap="round">
      {v.radius>0&&<line x1={v.ax} y1={v.ay} x2={v.bx} y2={v.by} strokeWidth={2*v.radius} opacity=".23"/>}
      <line x1={v.ax} y1={v.ay} x2={v.bx} y2={v.by} strokeWidth={unit*(v.id===selected?3:1.6)}/>
    </g>)}
  </svg><div className="engLegend"><span>North up · Local feet</span><span>■ Footprint</span><span style={{color:'#954a18'}}>━ Exclusion</span><span style={{color:'#246895'}}>━ Utility</span><span>△ Grade</span></div></div>
}
function Summary({summary}){
  const {earthwork:a,disturbance:d}=summary;
  if(!a&&!d)return null;
  return <div className="engTotals">
    {a&&<span>{format(a.area)} ft² · Cut {format(a.cut)} yd³ · Fill {format(a.fill)} yd³</span>}
    {d&&<span>Common plan · {format(d.acres)} ac {d.complete?'entered':'subtotal'}{d.threshold==='reached'?' · Check CSGP coverage':''}</span>}
  </div>
}
function Checks({checks}){
  return <div>{checks.map(c=><div key={c.id} className="engCheck">
    <div className="engFlex"><b>{c.title}</b><span className={'engBadge eng-'+c.state}>{labels[c.state]}</span></div>
    <p>{c.detail}</p>
  </div>)}</div>
}
export default function EngineeringEditor({data,report,onChange,download,tab,model}){
  const groups=Object.keys(engineeringSchema).filter(k=>engineeringSchema[k].tab===tab);
  const [group,pick]=useState(groups[0]),[active,select]=useState(''),[error,setError]=useState(''),[remove,setRemove]=useState('');
  const section=groups.includes(group)?group:groups[0],schema=engineeringSchema[section];
  const rows=section==='boundary'?[data.boundary]:data[section];
  const row=rows.find(r=>r.id===active)||rows[0],result=report.results[row?.id];
  const checks=report.checks.filter(c=>c.key===section&&(!c.row||c.row===row?.id));
  const link=checks.find(c=>c.url);
  const members=model?.members??[],linked=members.find(m=>m.id===row?.member);
  const selection=next=>{select(next);setError('');setRemove('')};
  function apply(next){
    try{
      validateEngineering(next);
      if(onChange(next)===false)throw Error('The project could not accept these changes.');
      setError('');return true;
    }catch(err){setError(err.message);return false}
  }
  function setField(key,value){
    const adjusted={...row,[key]:value};
    return apply({...data,[section]:section==='boundary'?adjusted:rows.map(r=>r.id===row.id?adjusted:r)});
  }
  function append(){
    try{
      const next=addEngineeringRow(data,section);
      if(apply(next))selection(next[section].at(-1).id);
    }catch(err){setError(err.message)}
  }
  function discard(){
    if(apply({...data,[section]:rows.filter(r=>r.id!==row.id)}))selection('');
  }
  function csv(){
    const lines=report.site.coordinates.map(([e,n],i)=>[i+1,e,n].join(','));
    download('survey-grid-study.csv',['vertex,easting_ft,northing_ft',...lines].join('\r\n'),'text/csv');
  }
  const scale=section==='boundary'&&report.site.coordinates;
  const civil=tab==='civil';
  return <div className="fwEngineering">
    <style>{styles}</style>
    <div className="engFlex engTop"><div><h3>{civil?'Site and development':'Engineering studies'}</h3>
      <p>Preliminary comparisons only. Each case uses your stated limits and references. Confirm all inputs with the responsible professional.</p></div>
      <button type="button" className="outline" onClick={()=>download('private-engineering-study.json',JSON.stringify({notice:'Preliminary owner inputs. No approval.',inputs:data,analysis:report},null,2),'application/json')}><Download/>Private report</button>
    </div>
    {civil&&<Summary summary={report.summary}/>}
    <div className="engGrid">
      <nav aria-label="Calculation worksheets" className="engList">
        {groups.map(k=>{
          const issues=report.checks.filter(c=>c.key===k&&c.state==='fail').length;
          return <button key={k} aria-current={k===section?'page':undefined} onClick={()=>{pick(k);selection('')}}>
            <span>{engineeringSchema[k].name}</span><small className={issues?'eng-fail':''}>{issues?issues+' !':k==='boundary'?null:data[k].length}</small><ChevronRight/>
          </button>
        })}
      </nav>
      <div className="engStudy">
        <div className="engFlex"><h3>{schema.name}</h3>
          {section!=='boundary'&&<button className="outline" onClick={append}><Plus/>Add case</button>}
        </div>
        <p>{schema.explain}</p>
        {error&&<div role="alert" className="engError">{error}</div>}
        {section!=='boundary'&&rows.length>0&&<div className="engPicker">
          <select className="control" aria-label="Active case" value={row.id} onChange={ev=>selection(ev.target.value)}>{rows.map(r=><option key={r.id} value={r.id}>{r.id+' · '+(r.name||'Untitled')+' · '+labels[report.results[r.id].state]}</option>)}</select>
          {remove!==row.id?<button className="icon" aria-label="Remove case" onClick={()=>setRemove(row.id)}><Trash2/></button>:<><button className="outline" onClick={()=>setRemove('')}>Keep</button><button className="outline eng-fail" onClick={discard}>Remove</button></>}
        </div>}
        {civil&&<SiteView site={report.site} data={data} selected={row?.id}/>}
        {section==='beams'&&<BeamView row={row} calc={result?.calculation}/>}
        {section==='beams'&&row&&<p className="engNote">{linked?
          <><b>{linked.id} · {linked.type} · {linked.level}</b> · {linked.width??'TBD'} × {linked.depth??'TBD'} in · {linked.length} in long · {linked.count} modeled. </>:
          !members.length?'Add a member under Building → Framing to compare its section and length. ':'Select a framing ID to compare its section and length. '}
          Confirm actual support spacing, loads and material ratings separately.</p>}
        {row&&<><div className="engFields"  key={row.id}>
          {Object.entries(schema.fields).map(([k,f])=><Field key={k+'-'+str(row[k])} field={f} value={row[k]} members={k==='member'?members:undefined} set={v=>setField(k,v)} beamIds={k==='from'?rows.filter(b=>b!==row).map(b=>b.id):undefined}/>)}
        </div><p className="engNote">Press Enter or leave a field to recalculate. Save a revision to retain the draft.</p></>}
        {scale&&<button className="outline" onClick={csv}><Download/>Grid study CSV</button>}
        <details><summary>Calculation method</summary><p>{method[section]}</p></details>
        {link&&<a target="_blank" rel="noopener noreferrer" href={link.url}>{link.ref}<ArrowUpRight size={15}/></a>}
      </div>
      <div className="engResults" aria-live="polite">
        <h3>{row?row.id+' · Results':'Inputs needed'}</h3>
        {!row&&<p>Choose Add case to start. Blank entries stay unresolved.</p>}
        {result?.metrics.length>0&&<div className="engMetrics">{result.metrics.map(m=><span key={m.label}>{m.label}<b>{format(m.value)} {m.unit}</b></span>)}</div>}
        <Checks checks={checks}/>
      </div>
    </div>
  </div>
}
const styles=`
.fwEngineering{font-size:14px;color:var(--ink);overflow-wrap:anywhere;line-height:1.45}
.fwEngineering p{line-height:1.5;margin:7px 0 12px;color:#506668;font-size:14px}
.fwEngineering .engFlex,.fwEngineering .engPicker,.fwEngineering .engLegend,.fwEngineering .engTotals{display:flex;flex-wrap:wrap;align-items:center;gap:8px;justify-content:space-between}
.fwEngineering .engTop{align-items:start;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:16px}
.fwEngineering .engTop>div{flex:1;min-width:min(100%,340px)}
.fwEngineering .engGrid{display:grid;grid-template-columns:minmax(145px,18%) minmax(0,1fr) minmax(215px,29%);gap:18px;align-items:start}
.fwEngineering .engList{display:flex;flex-direction:column;gap:5px}
.fwEngineering .engList button{font-size:14px;text-align:left;border-radius:8px;gap:4px;justify-content:flex-start;padding:10px 8px;min-height:42px}
.fwEngineering .engList button:hover{background:var(--fog)}
.fwEngineering .engList button[aria-current]{background:var(--mint);color:var(--dark);font-weight:700}
.fwEngineering .engList small{margin-left:auto;padding:0 3px}
.fwEngineering .engPicker{margin:10px 0}.fwEngineering .engPicker select{flex:1;min-width:94px;max-width:100%;text-overflow:ellipsis}
.fwEngineering .engFields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px;align-items:end;margin:17px 0}
.fwEngineering .engLabel>span{display:flex;flex-wrap:wrap;align-items:center;gap:3px;justify-content:space-between;font-weight:580;margin-bottom:4px}
.fwEngineering .engLabel .control{min-width:0;width:100%;font-weight:500}
.fwEngineering .engSketch{width:100%;display:block;background:#f5f8f6;border-radius:9px;margin-bottom:8px}
.fwEngineering .engLegend,.fwEngineering .engNote{font-size:13px;color:#51686a}
.fwEngineering .engResults{border:1px solid var(--line);border-radius:12px;padding:13px;min-width:0}
.fwEngineering .engMetrics{margin:8px 0 16px}
.fwEngineering .engMetrics span{display:flex;flex-wrap:wrap;gap:4px;justify-content:space-between;padding:5px 0}
.fwEngineering .engCheck{border-top:1px solid var(--line);padding-top:9px;margin-top:10px}
.fwEngineering .engCheck b{font-weight:600}
.fwEngineering .engBadge{padding:3px 6px;border-radius:6px;font-size:13px;font-weight:600}
.fwEngineering .eng-pass,.fwEngineering .engTotals{color:#175d42;background:#e7f4ec}
.fwEngineering .eng-review,.fwEngineering .eng-unknown{background:#f9f1e4;color:#805522}
.fwEngineering .eng-fail,.fwEngineering .engError{color:#952e20;background:#fcece8}
.fwEngineering .engError,.fwEngineering .engTotals{padding:10px 12px;border-radius:7px;margin-bottom:12px}
.fwEngineering details{border-top:1px solid var(--line);margin:15px 0 10px;padding-top:12px}
.fwEngineering summary{cursor:pointer;font-weight:600}
.fwEngineering a{color:var(--green);display:inline-flex;align-items:center;gap:6px;font-weight:600;margin:8px 0}
@media(max-width:970px){.fwEngineering .engGrid{grid-template-columns:minmax(0,1fr) minmax(210px,34%)}.fwEngineering .engList{grid-column:1/-1;flex-direction:row;overflow-x:auto;padding:3px}.fwEngineering .engList button{white-space:nowrap;flex:none}.fwEngineering .engList svg{display:none}}
@media(max-width:680px){.fwEngineering .engGrid{grid-template-columns:minmax(0,1fr);gap:12px}.fwEngineering .control{font-size:16px}.fwEngineering .engFields{gap:10px}.fwEngineering .engLabel>span{font-size:14px}.fwEngineering .engCheck .engFlex{align-items:start}}
@media(max-width:380px){.fwEngineering .engFields{grid-template-columns:1fr}}
`;
