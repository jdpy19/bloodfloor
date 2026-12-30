// Orthogonal construction model. Inches, +X east, +Y south, +Z above datum.
// Stable identifiers let dimensions, sheets, schedules and AI patches refer to
// the same objects. No supplied quantity or analysis result is trusted.
import {blood,describe,vector,outText,render,text as wireText} from './blood.js';

export const modelLabels={levels:'Levels',assemblies:'Assemblies',floors:'Floor plates',walls:'Walls',openings:'Openings',roofs:'Roofs',stairs:'Stairs',members:'Framing',footings:'Footings',spaces:'Spaces'};
const wireOrder=['levels','floors','walls','openings','roofs','stairs','members','footings','spaces','assemblies'];
// BF-MODEL. The editor, AI catalog and batch validator share a schema.
// Access keys at module load, resolve fields only after Wasm installation.
let catalog;
export const modelTypes=Object.defineProperties({},Object.fromEntries(Object.keys(modelLabels).map(k=>
  [k,{enumerable:true,get(){
    catalog??=JSON.parse(render(blood().model_catalog));
    return catalog[wireOrder.indexOf(k)];
  }}])));
const assert=(v,err)=>{if(!v)throw Error(err)};
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
function exact(v,keys,msg){
  assert(plain(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k)),msg);
}
// BF-MODEL. Reject non-JSON values before serialization can silently
// turn NaN, infinity, undefined or a sparse field into a missing size.
// The Blood decoder owns all field types, relationships and wire order.
function modelWire(m,report){
  exact(m,['version',...Object.keys(modelTypes)],'Expected all construction model collections.');
  assert(typeof m.version==='string'&&typeof m.toJSON!=='function','Unsupported building format.');
  for(const [kind,k] of wireOrder.entries()){
    const list=m[k],limit=blood().geom_count_limit(kind);
    assert(Array.isArray(list)&&list.length<=limit&&typeof list.toJSON!=='function',modelLabels[k]+' must be a list of at most '+limit+'.');
    for(const row of list){
      assert(plain(row)&&typeof row.toJSON!=='function'&&Object.values(row).every(value=>value===null||Number.isFinite(value)||
        typeof value==='string'&&value.length<=200),'Check the fields for '+modelLabels[k]+'.');
    }
  }
  const packet=JSON.stringify(m);
  const value=wireText(packet,(p,n)=>JSON.parse(render((dst,k)=>blood().model_report(p,n,report,dst,k))));
  assert(typeof value!=='string',value);
  return value??m;
}
export const validateModel=m=>modelWire(m,false);
export const modelReport=m=>modelWire(m,true);
// BF-MODEL. Edits retain a serialized basis until commit or cancellation.
// The editor consumes validated models and literal form values only.
export function modelEdit(model,state,action,key='',value=''){
  return JSON.parse(describe('model_edit',[model,state,action,key,value]))
}
export function patchModel(m,request){
  validateModel(m);
  exact(request,['collection','id','changes'],'Supply collection, id and changes.');
  const {collection:k,id,changes}=request;
  assert(typeof k==='string'&&Object.hasOwn(modelTypes,k)&&plain(changes)&&Object.keys(changes).length,'Missing edit or unknown collection.');
  const keys=Object.keys(changes);
  const index=wireText(JSON.stringify([m[k],id,keys]),blood().revision_patch);
  assert(index!==-1,'Unknown object.');
  assert(index>=0,'Cannot change '+keys[-index-2]+'.');
  const row=m[k][index];
  return validateModel({...m,[k]:m[k].map(t=>t===row?{...t,...changes}:t)});
}
// BF-DRAW. These labels and IDs are stable parts of the interchange format.
// geom_template supplies the grid shared by model, sheets and room review.
let zoneLabels;
export function roomLabels(){
  return zoneLabels??=Object.freeze(JSON.parse(outText(1024,blood().seed_labels)[1]).map(Object.freeze));
}
// BF-MODEL. The same template supplies the API and the validated starter.
// Do not let the typed-array boundary coerce strings into dimensions.
function templateData({width,depth,split,wall,hall,risers,tread,rise,height,porch,pitch},building){
  const values=[width,depth,split,wall,hall,risers,tread,rise,height]
  if(building)values.push(porch,pitch)
  const fn=building?blood().seed_model:blood().seed_template
  const encoded=vector(values.map(v=>Number.isFinite(v)?v:NaN),(p,n)=>outText(32768,(q,m)=>fn(p,n,q,m))[1])
  const result=JSON.parse(encoded)
  assert(typeof result!=='string',result)
  return result
}
export const template=p=>templateData(p,false)
export const seedModel=p=>templateData(p,true)

function boxFrom(fn,...args){
  const [x,y,w,d]=[0,1,2,3].map(k=>fn(...args,k));
  return {x,y,w,d};
}
const northSouth=s=>['North','South'].includes(s.dir);
const profile=r=>modelTypes.roofs.shape.items.indexOf(r.shape);
export function stairBox(s){
  return boxFrom(blood().geom_stair,s.x,s.y,northSouth(s),s.width,s.risers,s.tread);
}
export function lineBox(r,thickness=0,offset=0,length=r.length){
  return boxFrom(blood().geom_line,r.x,r.y,r.axis==='Y',thickness,offset,length);
}
export function repeatMember(r,i){
  const at=blood().geom_repeat;
  return {...r,x:at(r.x,r.axis==='Y',i,r.spacing),y:at(r.y,r.axis==='X',i,r.spacing)};
}
export function roofRise(r){
  return blood().geom_rise(r.w,r.d,r.pitch,profile(r));
}
export function roofHeight(r,x,y){
  const h=blood().geom_height(r.x,r.y,r.w,r.d,r.knee,r.pitch,profile(r),x,y);
  return h<0?null:h;
}
export function indexModel(m){
  const byId=Object.fromEntries(Object.keys(modelTypes).flatMap(k=>m[k].map(e=>[e.id,e])));
  const levels=[...m.levels].sort((a,b)=>a.z-b.z);
  const on=(k,l)=>m[k].filter(r=>r.level===l);
  const hosted=id=>m.openings.filter(o=>o.host===id).sort((a,b)=>a.offset-b.offset);
  const thickness=r=>byId[r.assembly].thickness;
  const wallDepth=r=>lineBox(r,thickness(r));
  const outline=(l,includePorch=false)=>on('floors',l).filter(f=>includePorch||f.use!=='Porch');
  return {byId,levels,on,hosted,thickness,wallDepth,outline};
}
