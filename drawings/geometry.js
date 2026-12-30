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
