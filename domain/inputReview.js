// BF-INPUT. Bind source and reviewed cells to their actual target, not to
// unrelated parts of the house. Preserve the old stamp on history restore.
import {validateStoredProject} from './developmentProject.js';
import {buildingKeys,canonical,coord} from './contract.js';
import {digest} from './project.js';
import {applySchedule,scheduleSnapshot} from './scheduleInput.js';
import {applySurvey,surveySnapshot} from './surveyInput.js';
import {hasSurvey,validateInputs} from './inputLog.js';
import {engineeringReport} from './engineering.js';
import {modelReport} from './model.js';
import {analyzeFeature} from './developmentAnalysis.js';

const survey=k=>k==='boundary'||k==='grades';
const snapshot=(d,kind,target)=>(survey(kind)?surveySnapshot:scheduleSnapshot)(d,kind,target);
// BF-INPUT. The winter zone depends on the building and its location.
// A route can also change with placement, service corridors and grading.
// Keep notes, unrelated worksheet cases and reviewer data out of this basis.
// Older service records lack these dependencies and need a new comparison.
export const serviceKinds=['thermal','power','water','utilities'];
const hash=value=>digest(new TextEncoder().encode(JSON.stringify(canonical(value))));
function serviceBasis(d,zone){
  const {model,engineering:{boundary,grades,easements}}=coord(d);
  const {x,y,points,lotW,lotD}=d.p;
  const building=model??[...buildingKeys,'height','wall'].map(k=>d.p[k]);
  return hash({building,site:d.site,route:zone?null:{x,y,points,lotW,lotD,boundary,grades,easements}});
}
async function fingerprint(d,{stamp,file,...review},state,cache){
  const inputs=[review,state];
  if(serviceKinds.includes(review.kind)){
    const zone=review.kind==='thermal';
    inputs.push(await (cache[zone]??=serviceBasis(d,zone)));
  }
  return hash(inputs);
}
async function status(d,item,cache){
  const {kind,target}=item;
  if(d.inputs.slice(d.inputs.indexOf(item)+1).some(x=>x.kind===kind&&x.target===target))return 'Replaced';
  const plans=d.work?.field.plans??[];
  if(plans.some(p=>p.file.digest===item.digest&&plans.some(q=>q.replaces===p.file.id)))return 'Source replaced';
  const state=snapshot(d,kind,target);
  return item.stamp===await fingerprint(d,item,state,cache)?'Matches draft':'Recheck';
}

// Share the two geometry digests only inside one immutable draft read.
export const inputStatus=(d,item)=>status(d,item,{});
export function inputStatuses(d){
  const cache={};
  return Promise.all(d.inputs.map(item=>status(d,item,cache)));
}
export function serviceSources(d,data){
  const cache={};
  return Promise.all(serviceKinds.flatMap(kind=>data[kind].map(async({id})=>{
    const item=d?.inputs?.findLast(i=>i.kind===kind&&i.target===id);
    if(!item)return {kind,id,status:'No source record'};
    const {sheet,edition,page}=item;
    return {kind,id,sheet,edition,page,status:await status(d,item,cache)};
  })));
}

// Keep control fixed across lots. A drawing translation must be a separate,
// coordinated site change including roads, services and all linked parcels.
function sameGrid(d,values){
  const first=d.inputs?.[0]?.values;
  if(first&&(first.grid.trim()!==values.grid.trim()||first.datum.trim()!==values.datum.trim()||
    Number(first.east)!==Number(values.east)||Number(first.north)!==Number(values.north)))
    throw Error('Use the same projected grid, datum and origin for all development lots.');
}

export async function prepareInput(d,fields){
  const {kind,values}=fields;
  const parent=d.kind==='development';
  let target=fields.target;
  if(kind==='boundary'){
    if(parent)sameGrid(d,values);
    else target='parcel';
  }
  const source=fields.sheet+' · '+fields.edition+' · p. '+fields.page;
  const before=snapshot(d,kind,target);
  const updated=(survey(kind)?applySurvey:applySchedule)(d,kind,target,values,source);
  if(!target){
    const book=updated.work.engineering;
    target=kind==='grades'?book.grades.slice(coord(d).engineering.grades.length).map(r=>r.id).join(','):book[kind].at(-1).id;
  }
  const after=snapshot(updated,kind,target);
  const record={...fields,target};
  record.stamp=await fingerprint(updated,record,after,{});
  const previous=d.inputs?.findLast(i=>i.kind===kind&&i.target===target);
  if(previous?.stamp===record.stamp&&await inputStatus(d,previous)!=='Recheck')
    throw Error('The same review is already recorded for this target.');
  const draft=validateStoredProject({...updated,inputs:[...(d.inputs??[]),record]});
  if(parent){
    const lot=draft.development.features.find(f=>f.id===target);
    return {draft,before,after,metrics:[{label:'Mapped lot',value:analyzeFeature(lot).area,unit:'ft²'}],checks:[]};
  }
  const {engineering,model}=draft.work;
  const report=engineeringReport(engineering,draft.p,model?modelReport(model).footprint:undefined,model,hasSurvey(draft));
  const ids=kind==='boundary'?[engineering.boundary.id]:target.split(',');
  const checks=report.checks.filter(c=>c.key===kind&&ids.includes(c.row));
  const result=report.results[ids[0]];
  let metrics=result?.key===kind?result.metrics:[];
  if(kind==='grades'){
    const {area,cut,fill}=report.summary.earthwork;
    metrics=[{label:'All grade triangles',value:area,unit:'ft²'},{label:'Cut',value:cut,unit:'yd³'},{label:'Fill',value:fill,unit:'yd³'}];
  }
  return {draft,before,after,metrics,checks};
}

export function attachOriginal(d,file){
  const inputs=d.inputs.slice();
  inputs[inputs.length-1]={...inputs.at(-1),file};
  const linked={...d,inputs};
  validateInputs(linked);
  return linked;
}

// A parent may use a common development origin. A child uses its own
// northwest bounding corner. Copy the source coordinates, never the parent
// offsets, and require a separate review before modifying the house.
export async function linkedSurvey(parent,lot){
  const row=parent.inputs?.findLast(i=>i.target===lot.id);
  if(!row||await inputStatus(parent,row)!=='Matches draft')return null;
  const pts=lot.points;
  const east=(Number(row.values.east)+Math.min(...pts.map(p=>p[0]))).toFixed(3);
  const north=(Number(row.values.north)-Math.min(...pts.map(p=>p[1]))).toFixed(3);
  return {...row,values:{...row.values,east,north}};
}
