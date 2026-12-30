import {template} from '../domain/model.js'
import {blood,vector,render} from '../domain/blood.js'
export const openings=p=>template(p).openings
export const rooms=p=>template(p).rooms
export const upperRooms=p=>template(p).upperRooms

export function view(name,params,option,kind){
  return vector(params.map(v=>Number.isFinite(v)?v:NaN),(p,n)=>render((q,m)=>{
    const length=blood()[name](p,n,option,q,m)
    if(length<0)throw Error('Invalid '+kind+' parameters')
    return length
  },65536))
}
function plan({width,depth,split,wall,hall,risers,tread,porch,pitch},upper){
  return view('svg_plan',[width,depth,split,wall,hall,risers,tread,1,1,porch,upper?pitch:1],upper,'plan')
}
export const floor=p=>plan(p,false)
export const upper=p=>plan(p,true)
