import {blood,vector,outVector,render,text,outText} from '../domain/blood.js'
// Parcel import. Local arrays use east-positive X and south-positive Y in feet.
// GeoJSON uses longitude, latitude in decimal degrees. Altitude is ignored.
export function readParcel(input) {
  let count
  const data=text(input,(p,n)=>outVector(1004,(q,m)=>{
    const [size,error]=outText(160,(r,len)=>blood().parcel_input(p,n,q,m,r,len))
    if(error)throw Error(error)
    count=size
  }))
  return {points:Array.from({length:count},(_,i)=>data.slice(2*i,2*i+2)),lotW:data[count*2],lotD:data[count*2+1]}
}

export function plot(p) {
  const {lotW,lotD,x,y,width,depth,porch,front,rear,side,points=[]}=p
  if(!Array.isArray(points)||points.length>500||!points.every(pt=>Array.isArray(pt)&&pt.length===2))
    throw Error('Invalid parcel drawing data')
  const input=[lotW,lotD,x,y,width,depth,porch,front,rear,side].map(n=>Number.isFinite(n)?n:NaN)
  let svg
  const view=vector(input,(a,b)=>vector(points.flat(),(q,m)=>outVector(4,(r,k)=>{
    svg=render((out,n)=>{
      const size=blood().svg_plot(a,b,q,m,r,k,out,n)
      if(size<0)throw Error('Invalid parcel drawing data')
      return size
    })
  })))
  return {svg,view}
}
