import {meshConflict} from './gradeMesh.js';
import labels from './engineering.json' with {type:'json'};
import {blood,vectors,text,render,describe} from './blood.js';
// BF-ENGINE. The editor shows the same limits and units as the Blood
// decoder. Resolve columns lazily after installing the browser's Wasm.
const version='fieldwork-engineering/1';
const names=['beams','thermal','power','water','easements','grades','utilities','drainage','disturbance','boundary'];
export const engineeringSchema=structuredClone(labels.schema);
const catalog=names.map(key=>{
  const {prefix,tab,name,fields}=labels.schema[key];
  return {key,prefix,tab,name,fields,review:labels.reviews[key],ref:labels.refs[key]};
});
for(const [kind,key] of names.entries()){
  for(const [name,field] of Object.entries(engineeringSchema[key].fields)){
    if(field.text)continue;
    let index;
    const column=()=>index??=text(name,(p,n)=>blood().eng_column(kind,p,n));
    Object.defineProperties(field,{
      accepts:{value:v=>blood().eng_accept(kind,column(),v)},
      lo:{enumerable:true,get:()=>blood().eng_limit(kind,column(),false)},
      hi:{enumerable:true,get:()=>blood().eng_limit(kind,column(),true)}
    });
  }
}

const editor=input=>JSON.parse(describe('eng_editor',{schema:labels.schema,...input}));
export const seedEngineering=()=>editor({action:'seed',version});
export const engineeringPanel=(data,tab,section,active)=>editor({action:'select',data,tab,section,active});
export function engineeringDraft(raw,label){
  const trimmed=raw.trim(),kind=text(trimmed,(p,n)=>blood().eng_draft(p,n,!!label));
  return kind===1?trimmed:kind===0?null:kind===2?Number(trimmed):NaN;
}
// Use an explicit sentinel only for scalar signed zero on the private
// wire. The worksheet validates the existing graph and the proposal.
export function editEngineeringRow(e,section,active,action,key,value){
  validateEngineering(e);
  assert(action==='discard'||action==='edit'&&(value===null||typeof value==='string'||Number.isFinite(value)),invalid);
  const packet=JSON.stringify({schema:labels.schema,rows:e[section],section,active,action,key,value},
    (_,v)=>Object.is(v,-0)?[0]:v);
  const rows=text(packet,(p,n)=>JSON.parse(render((o,m)=>blood().eng_editor(p,n,o,m))));
  const next=validateEngineering({...e,[section]:rows});
  if(section==='beams'&&action==='edit')checkTransfers(rows,active);
  return next;
}
function assert(ok,msg){if(!ok)throw new Error(msg)}
const invalid='Unexpected or missing engineering field';
function framing({id,length,width,depth,type,level,count}){
  return {id,length,width,depth,type,level,count};
}
// Keep invalid host numbers out of JSON, where they would become null
// and silently turn an invalid dimension into an unknown measurement.
// The workbook sees only the member schedule fields used for a comparison.
function worksheet(e,mode,site=[],points=[],parts=[],model){
  assert(e&&Object.keys(e).length===11&&Object.hasOwn(e,'version')&&names.every(k=>Object.hasOwn(e,k)),invalid);
  assert(e.version===version,'Unsupported engineering version');
  const rows=names.map((key,kind)=>{
    const list=key==='boundary'?[e[key]]:e[key];
    assert(Array.isArray(list)&&list.length<=blood().eng_count_limit(kind),'Too many rows or invalid collection for '+catalog[kind].name);
    for(const r of list)assert(r&&typeof r==='object'&&!Array.isArray(r)&&typeof r.toJSON!=='function'&&
      Object.values(r).every(v=>v===null||Number.isFinite(v)||typeof v==='string'&&v.length<=160),invalid);
    return list;
  });
  const packet=JSON.stringify([catalog,labels.comparisons,rows,model?.members.map(framing)]);
  const result=text(packet,(p,n)=>vectors([site,points,parts],(...args)=>
    JSON.parse(render((o,k)=>blood().eng_report(p,n,mode,...args,o,k),mode===-2?16384:512))));
  assert(typeof result!=='string',result);
  return result;
}
export function validateEngineering(e){
  worksheet(e,-1);
  return e;
}
// BF-ENGINE. Blood checks the case IDs and the two-reaction graph. A
// separate case ID may still refer to the same physical member. Follow
// the entire transfer path, even through cases without member links.
export function loadPath(beams,row){
  const path=[row];
  while(row.from){
    row=beams.find(b=>b.id===row.from);
    assert(row&&!path.includes(row),'Check the upstream beam references.');
    path.push(row);
  }
  return path;
}

function transferConflict(path){
  const seen=new Set();
  for(const {id,member} of path){
    if(!member)continue;
    if(seen.has(member))return 'Case '+id+' repeats '+member+' on the same load path. Identify each supporting member separately.';
    seen.add(member);
  }
  return null;
}
export function checkTransfers(beams,changed){
  for(const beam of beams){
    const path=loadPath(beams,beam);
    if(path.some(row=>row.id===changed)){
      const error=transferConflict(path);
      assert(!error,error);
    }
  }
}

// Older files remain editable. Withhold numerical results for any case
// receiving a repeated reaction, including downstream dependents. Keep
// independent section and geometry comparisons visible during correction.
function reviewTransfers(report,beams){
  for(const beam of beams){
    const detail=transferConflict(loadPath(beams,beam));
    if(!detail)continue;
    const id=beam.id,result=report.results[id],prefix='ENG-'+id+'-';
    result.state='fail';
    result.metrics=[];
    delete result.calculation;
    report.checks=report.checks.filter(c=>c.row!==id||
      ['SECTION','TYPE','GROUP','LENGTH','MEMBER'].some(key=>c.id===prefix+key));
    report.checks.push({id:prefix+'TRANSFER',key:'beams',tab:'engineering',row:id,title:id+' · Transferred reaction',
      state:'fail',detail:'Calculation withheld. '+detail,ref:'Building model · framing ID and reaction path',url:null});
  }
}
export function addEngineeringRow(e,k){
  const kind=names.indexOf(k);
  assert(kind>=0&&kind<9,'Invalid calculation type');
  const row=editor({action:'add',section:k,ordinal:worksheet(e,kind)});
  return validateEngineering({...e,[k]:[...e[k],row]});
}
export const formatEngineeringValue=v=>render((p,n)=>blood().eng_format(v,p,n),512);
const number=v=>typeof v==='number'?v:NaN;
export function engineeringReport(e,p,footprint,model,recordedSurvey=false){
  assert(p&&(!p.points||Array.isArray(p.points)&&p.points.length<=500&&p.points.every(pt=>Array.isArray(pt)&&pt.length===2)),'Invalid site projection');
  const parts=footprint??[];
  assert(Array.isArray(parts)&&parts.length<=500,'Invalid ground rectangle list');
  const site=[p.x,p.y,p.width,p.depth,p.porch,p.lotW,p.lotD,+(footprint==null)].map(number);
  const points=(p.points||[]).flatMap(pt=>[number(pt[0]),number(pt[1])]);
  const rects=parts.flatMap(({x,y,w,d})=>[x,y,w,d].map(number));
  const report={version,approval:false,...worksheet(e,-2,site,points,rects,model)};
  reviewTransfers(report,e.beams);
  // BF-ENGINE. Recheck after manual worksheet edits as well as import.
  // Unreferenced concept studies use their own interpolated local meshes.
  if(report.summary.earthwork&&(recordedSurvey||report.site.coordinates)){
    const issue=recordedSurvey&&!points.length?
      {id:e.grades[0].id,detail:'Record the parcel boundary before using surveyed grades.'}:meshConflict(e.grades,report.site);
    if(issue){
      delete report.summary.earthwork;
      report.summary.earthworkHold=issue.detail;
      const finding=report.checks.find(c=>c.id==='ENG-'+issue.id+'-MESH');
      finding.detail='Earthwork total withheld. '+issue.detail;
      finding.state='fail';
    }
  }
  return report;
}
