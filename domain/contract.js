// Persistent extensions are optional so all original project snapshots still open.
import {seedModel,validateModel,patchModel} from './model.js';
import {blood,text} from './blood.js';
import {seedEngineering,validateEngineering} from './engineering.js';
import {dateOK,seedField,validateField} from './field.js';
export {dateOK};
export const codeVersion='IN-2020-residential.2';
export const buildingKeys=['width','depth','split','hall','porch','pitch','rise','risers','tread'];
export const coord=d=>d.work||{model:null,engineering:seedEngineering(d.p),field:seedField(),code:{scope:'unconfirmed',asOf:'',readings:{},documents:{}}};
export const currentModel=d=>d.work?.model??seedModel(d.p);
export const withCoord=(d,patch)=>({...d,work:{...coord(d),...patch}});
export function canonical(x){
  if(!x||typeof x!=='object')return x;
  if(Array.isArray(x))return x.map(canonical);
  return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
}
export function designExtension(d){
  const w=coord(d);
  return canonical([codeVersion,w.model,w.engineering,w.code.scope,w.code.asOf,...(w.code.permit&&Object.keys(w.code.permit.facts).length?[w.code.permit.facts]:[])]);
}
function ck(v,msg){if(!v)throw Error(msg)}
function shape(x,keys){ck(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)),'Unexpected review field')}
// R311 minima, maxima and applicability are defined in engine/verification.blood.
export const bounds=[
  ['exitWidth','Egress door clear width','R311.2','Measure at 90° between the door face and stop.'],
  ['exitHeight','Egress door clear height','R311.2','Measure from threshold to bottom of stop.'],
  ['hall','Narrowest hallway','R311.6','Measure unobstructed finished width.'],
  ['head','Stair headroom','R311.7.2','Minimum vertical clearance above the nosing line and landings. Refer exceptions.'],
  ['rail','Handrail height','R311.7.8.1','Check the regular run above the nosing line. Transitions and exceptions require review.'],
  ['nosing','Nosing projection','R311.7.5.3','Regular tread under 11 inches. Confirm profile and maximum ⅜ inch variation.'],
  ['stairClear','Above-rail stair width','R311.7.1','Clear between finished surfaces above the permitted handrail height.'],
  ['railOne','One-rail stair clearance','R311.7.1','Only at or below handrail height on a flight with one handrail.'],
  ['railTwo','Two-rail stair clearance','R311.7.1','Only at or below handrail height on a flight with two handrails.']
].map(([key,title,ref,detail])=>{
  // Keep the original public tuple. The browser installs Wasm after module
  // evaluation, so only resolve a limit when a client reads that column.
  const limit=upper=>text(key,(ptr,n)=>blood().rule_limit(ptr,n,upper));
  return Object.defineProperties([key,title,null,null,ref,detail],{
    2:{get:()=>limit(false)},
    3:{get:()=>{const hi=limit(true);return hi<0?null:hi}}
  });
});
export const categories={
  application:'Signed and dated Improvement Location Permit application',parcel:'Parcel identification and owner / contractor contacts',site:'Surveyed site plan',construction:'Construction plans',foundation:'Foundation plans',mep:'MEP plans',wall:'Wall or building section',floors:'All floor plans',
  landscape:'Landscaping plans',engineered:'Engineered construction plans',elevations:'Front, rear and side elevations',truss:'Manufactured truss drawings and calculations',deed:'Recorded deed',drainage:'Drainage sign-off'
};
export function validateCoord(w){
  shape(w,['model','engineering','field','code']);
  if(w.model!==null)validateModel(w.model);
  validateEngineering(w.engineering);validateField(w.field);
  const index=Object.fromEntries(w.field.plans.map(p=>[p.file.id,p.pages.map(s=>s.page)]));
  // A non-finite value, undefined or a sparse cell must not serialize as
  // a legitimate null observation. No review scalar accepts an empty list.
  const packet=JSON.stringify([w.code,index],(_,v)=>v===undefined||typeof v==='number'&&!Number.isFinite(v)?[]:v);
  const status=text(packet,blood().coord_validate);
  if(status)throw Error(reviewIssues[status]);
}
const reviewIssues=[
  null,'Unexpected review field','Invalid room readings','Check room ID, use and source.',
  'Use inches for net clear width, height and sill.','Invalid scope or code date','Invalid record group',
  'Unknown document type','Choose an indexed plan sheet','Unknown code input',
  'Add a valid measurement and a drawing or field reference.',
  'Check permit site conditions, evidence and catalog revision.'
];
export function proposeObjects(d,ops){
  ck(Array.isArray(ops)&&blood().revision_count(ops.length),'Provide 1 to 50 object edits');
  let m=currentModel(d);
  for(const op of ops)m=patchModel(m,op);
  ck(JSON.stringify(canonical(m))!==JSON.stringify(canonical(currentModel(d))),'No change to the model');
  return withCoord(d,{model:m});
}
