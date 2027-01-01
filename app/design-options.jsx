'use client';
import {useMemo,useState} from 'react';
import {Download} from 'lucide-react';
import {siteOptions} from '../domain/siteOptions.js';
import {serviceOptions} from '../domain/serviceOptions.js';
import {frameOptions} from '../domain/frameOptions.js';
import {isFarmLot} from '../domain/bakerJamesFarm.js';
import {escapeMarkup as esc} from '../drawings/markup.js';
import './design-options.css';

// BF-DEVELOPMENT. Trial controls live only in this view. Never apply them to
// the project, a reviewed schedule, an evidence record or a release decision.
const controls={
  drainage:['Effective runoff','in',[.5,1,2,3,4,6,8,12]],
  sewer:['Receiving invert','ft',[770,775,780,785,790,795]],
  structure:['Variable roof load','psf',[20,30,45,60]],
  services:['Outdoor temperature','°F',[-10,0,10]]
};
const notice='Preliminary study · Assumed inputs · No construction release';
function basis(kind,value){
  const [label,unit]=controls[kind];
  return label+' '+value+' '+unit;
}

// A standalone, script-free snapshot includes every assumption, including
// notes under closed disclosures. Keep the handoff separate from issued sheets.
function report(title,scope,sections){
  const cells=(tag,items)=>items.map(v=>'<'+tag+'>'+esc(v)+'</'+tag+'>').join('');
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>'+esc(title)+'</title>'+
    '<style>@page{size:landscape;margin:15mm}body{font:15px/1.5 system-ui;color:#153b35;max-width:1100px;margin:3% auto;padding:0 12px}b{color:#854311}h1{font-size:25px}h2{font-size:19px;border-top:2px solid;padding-top:12px;margin:24px 0 4px}h2,p{break-after:avoid}p{margin:6px 0}table{font-size:14px;width:100%;border-collapse:collapse}tr{break-inside:avoid}th,td{text-align:left;padding:7px;border-bottom:1px solid #b2bdb7}li{margin-bottom:4px}@media print{body{font-size:10pt}table{font-size:9pt}}</style>'+
    '<body><b>'+notice+'</b><h1>'+esc(title)+'</h1><p>'+esc(scope)+'</p>'+
    sections.map(s=>'<h2>'+esc(s.title)+'</h2><p>'+esc(s.summary)+'</p>'+
      '<table><thead><tr>'+cells('th',s.columns)+'</tr></thead><tbody>'+
      s.rows.map(row=>'<tr>'+cells('td',row)+'</tr>').join('')+'</tbody></table>'+
      '<ul>'+cells('li',s.notes)+'</ul>').join('')+'</body></html>';
}
const attention=/Over limit|Over 200 A|Outside target|Unknown|shortfall|Insufficient fall|Below 3 ft/;
function Schedule({title,scope,kind,value,change,sections,download,focus}){
  const control=controls[kind];
  return <section className="optionBook" aria-label={title}>
    <div className="optionBar">
      {control&&<label>{control[0]}<select className="control" value={value} onChange={e=>change(Number(e.target.value))}>
        {control[2].map(n=><option key={n} value={n}>{n} {control[1]}</option>)}
      </select></label>}
      <button className="textlink" onClick={()=>download(kind+'-study.html',report(title,scope+(control?' · '+basis(kind,value):''),sections),'text/html')}>
        <Download/>Printable study</button>
    </div>
    <p className="optionNotice">{notice}</p>
    {sections.map(({title,summary,columns,rows,notes})=><section key={title} className="optionSection">
      <h3>{title}</h3>
      <p aria-live="polite" data-attention={attention.test(summary)}>{summary}</p>
      {rows.length>0&&<div role="region" aria-label={title+' schedule'} tabIndex={0} className="optionScroll">
        <table><thead><tr>{columns.map(col=><th key={col} scope="col">{col}</th>)}</tr></thead>
          <tbody>{rows.map(([name,...cells],i)=><tr key={i} data-focus={name===focus}>
            <th scope="row">{name}</th>{cells.map((cell,j)=><td key={j} data-attention={attention.test(cell)}>{cell}</td>)}
          </tr>)}</tbody>
        </table>
      </div>}
      <details><summary>Assumptions and checks</summary>
        <ul>{notes.map((text,i)=><li key={i}>{text}</li>)}</ul>
      </details>
    </section>)}
  </section>;
}

export function BuildingOptions({d,identity,download}){
  const [kind,choose]=useState('structure');
  const [roofPsf,roof]=useState(30),[outside,temp]=useState(0);
  const structural=kind==='structure';
  const {sections}=useMemo(()=>structural?frameOptions(d,{roofPsf}):serviceOptions(d,{outside}),[d,structural,roofPsf,outside]);
  return <div className="buildingOptions">
    <div className="optionNav" role="group" aria-label="Building proposals">
      <button aria-pressed={structural} onClick={()=>choose('structure')}>Structure</button>
      <button aria-pressed={!structural} onClick={()=>choose('services')}>Building services</button>
    </div>
    {sections.length?<Schedule title={structural?'Structural sizing':'Building services'} scope={identity.name+' · Revision '+identity.revision+' · '+identity.hash.slice(0,12)}
      key={kind} {...{kind,sections,download}} value={structural?roofPsf:outside} change={structural?roof:temp}/>:
      <p className="optionEmpty">This layout differs from the reference design. Use the Engineering worksheets for the current model.</p>}
  </div>;
}

const titles={access:'Access',drainage:'Drainage',sewer:'Sanitary sewer'};
const legends={access:'Drive · parking court · dashed walk',drainage:'Storm routes · detention basin',sewer:'Gravity mains · dashed laterals'};
export function CivilOptions({plan,buildings,kind,lot,pick,onOpen,download,revision,observed,MapView}){
  const [rainIn,rain]=useState(2),[receiverFt,level]=useState(780);
  const proposal=useMemo(()=>!observed&&siteOptions(plan,buildings,{rainIn,receiverFt}),[observed,plan,buildings,rainIn,receiverFt]);
  if(!proposal)return <p className="optionEmpty" role="status">This comparison requires the seven original study models and revised Option 1 placements. If a house is loading, wait for its outline. For a changed or surveyed plan, use the current project inputs or start a fresh Option 1 study.</p>;
  const lots=plan.features.filter(isFarmLot),selected=lots.find(f=>f.id===lot);
  const {sections,lines}=proposal[kind];
  const scope=plan.name+' · Revision '+revision+' · House revisions '+lots.map(f=>f.id+' / '+buildings.get(f.project).rev).join(', ');
  const runoff=kind==='drainage';
  return <div className="optionBoard" data-kind={kind}>
    <div className="optionMap">
      <div className="optionBar">
        <select className="control" aria-label="Focus on lot" value={selected?.id??''} onChange={e=>pick(e.target.value)}>
          <option value="">Whole site</option>
          {lots.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        {selected&&<button className="textlink" onClick={()=>onOpen(selected.project)}>Open home</button>}
      </div>
      <MapView key={kind+lot} {...{plan,buildings,selected,lines}} select={pick}/>
      <p><i/>{legends[kind]}</p>
    </div>
    <Schedule title={titles[kind]} key={kind} {...{scope,kind,sections,download}} focus={lot}
      value={runoff?rainIn:receiverFt} change={runoff?rain:level}/>
  </div>;
}
