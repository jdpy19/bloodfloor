// BF-DRAW / BF-CAD. Copy-owned f64 slices keep the SVG and R12 writers
// independent of Wasm memory growth. Variable records return a used length.
import {blood,outVector,vector} from '../domain/blood.js';
export function tape(name,size,inputs,...args){
  return vector(inputs,(p,n)=>{
    let used;
    const data=outVector(size,(q,m)=>{used=blood()[name](p,n,...args,q,m)});
    return [used,data];
  });
}

// Named template parameters are checked before crossing the f64 boundary.
// JS coercion would otherwise turn strings and booleans into valid lengths.
// The three variable-length scene streams return a count. Copy just the
// used section before freeing the Wasm buffer, without boxing unused slots.
const blank=new Float64Array(32768);
export function scene(name,inputs,...args){
  const engine=blood();
  return vector(inputs.map(v=>Number.isFinite(v)?v:NaN),(p,n)=>vector(blank,(q,m)=>{
    const used=engine[name](p,n,...args,q,m);
    return [used,new Float64Array(engine.memory.buffer,q,m).slice(0,Math.max(0,used))];
  },engine),engine);
}

export const values=(name,size,...args)=>outVector(size,(p,n)=>blood()[name](...args,p,n));
export const boxData=({x,y,w,d})=>[x,y,w,d];
export const limits=rows=>tape('draw_bounds',6,rows.flatMap(boxData),false)[1];
export const mid=r=>[blood().draw_mid(r.x,r.w),blood().draw_mid(r.y,r.d)];
export const member=(axis,item)=>tape('draw_member',6,boxData(axis),item.axis==='Y')[1];
export const ridge=r=>tape('draw_ridge',6,boxData(r),r.shape==='Gable Y')[1];
export const cuts=(w,t,holes,k)=>tape('draw_wall',7+4*holes.length,holes.flatMap(o=>[o.offset,o.w]),w.x,w.y,w.axis==='Y',w.length,t,k)[1];
export const jambs=(r,w,t)=>tape('draw_opening',22,[...boxData(r),w.x,w.y,t],w.axis==='Y',w.side==='West',w.side==='North')[1];
export function flight(r,s,level){
  const vertical=['North','South'].includes(s.dir),up=level===s.level;
  const dir=up?s.dir:({North:'South',South:'North',East:'West',West:'East'})[s.dir];
  const [,v]=tape('draw_stairs',4*(s.risers-1),boxData(r),vertical,s.tread);
  return {v,vertical,label:(up?'UP ':'DN ')+dir.toUpperCase()};
}
