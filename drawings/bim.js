import {blood,render,text,vector} from '../domain/blood.js'

// Clock and CSPRNG are host capabilities. Blood encodes UUIDs and writes
// all IFC4 data. Neither a site address nor a survey is part of this ABI.
export function ifc({width,depth,wall,rise,pitch,porch}){
  const input=[width,depth,wall,rise,pitch,porch].map(v=>Number.isFinite(v)?v:NaN)
  const ids=Array.from({length:22},()=>crypto.randomUUID()).join('')
  const metadata=new Date().toISOString().slice(0,19)+ids
  return vector(input,(p,n)=>text(metadata,(q,m)=>render((out,size)=>{
    const count=blood().ifc_model(p,n,q,m,out,size)
    if(count<0)throw new RangeError('Invalid massing dimensions')
    return count
  })))
}
