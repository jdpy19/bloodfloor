import {blood,outVector,render,text,vector} from '../domain/blood.js'
import {validateModel} from '../domain/model.js'
import {tape} from './geometry.js'

// BF-CAD. The native writer owns every entity and extents calculation.
// The platform provides Unicode NFKD and the legacy array-of-lines API.
const normalized=value=>String(value).normalize('NFKD')
export function planWriter(){
  const body=[],extents=[]
  function write(layer,values,content=''){
    let result
    const box=outVector(4,(bounds,k)=>{
      result=vector(values.map(v=>Number.isFinite(v)?v:NaN),(a,b)=>text(layer,(c,d)=>text(normalized(content),(e,f)=>render((q,n)=>{
        const used=blood().dxf_record(a,b,c,d,e,f,bounds,k,q,n)
        if(used===-2)throw Error('Invalid CAD rectangle')
        if(used<0)throw Error('Invalid CAD coordinate')
        return used
      },1024))))
    })
    if(result){extents.push(...box);body.push(...result.slice(0,-2).split('\r\n'))}
  }
  function bounds(){
    const [,[left,top,right,bottom]]=tape('draw_bounds',6,extents,true)
    return {left,top,right,bottom}
  }
  return {body,bounds,
    line:(layer,x,y,X,Y)=>write(layer,[0,x,y,X,Y]),
    rect:(layer,{x,y,w,d})=>write(layer,[1,x,y,w,d]),
    text:(layer,x,y,value,height=5,rotation=0)=>write(layer,[2,x,y,height,rotation],value)}
}

export function modelDxf(model){
  const m=validateModel(model)
  const names=Object.fromEntries([...m.levels,...m.spaces].map(({id,name})=>[id,normalized(name)]))
  return text(JSON.stringify([m,names]),(p,n)=>render((q,l)=>blood().dxf_model(p,n,q,l),131072))
}
