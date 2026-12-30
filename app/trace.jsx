'use client'
import {useEffect,useRef,useState} from 'react'
import {blood,frame,bytes,text,render,describe,vector} from '../domain/blood.js'
import {fields} from '../domain/project.js'

import {nativeView} from './native'
const labels=Object.fromEntries(Object.entries(fields).map(([key,field])=>[key,field[0]]))
const update=data=>JSON.parse(describe('trace_edit',data))
const empty=()=>update({mode:'reset'}).points
async function raster(file){
  const type=bytes(new Uint8Array(await file.slice(0,12).arrayBuffer()),blood().trace_raster)
  if(!type)throw Error('Select a PNG, JPEG or WebP plan.')
  return [null,null,'image/png','image/jpeg','image/webp'][type]
}

export default function Trace({d,apply}){
  const picker=useRef(null)
  const [file,setFile]=useState(null),[photo,setPhoto]=useState(null),[error,setError]=useState('')
  const [points,setPoints]=useState(empty),[active,setActive]=useState(0),[zoom,setZoom]=useState(1)
  const [known,setKnown]=useState(''),[unit,setUnit]=useState(1),[target,setTarget]=useState('width')
  const [,,lo,hi]=fields[target]

  useEffect(()=>{
    if(!file)return
    let stopped=false,url
    async function load(){
      const type=await raster(file)
      if(stopped)return
      url=URL.createObjectURL(file.slice(0,file.size,type))
      const img=new Image()
      img.src=url
      try{await img.decode()}catch{throw Error('The image could not be decoded. Try a different file.')}
      if(!stopped)setPhoto({url,w:img.naturalWidth,h:img.naturalHeight})
    }
    load().catch(e=>{
      if(url)URL.revokeObjectURL(url)
      if(!stopped)setError(e.message)
    })
    return ()=>{stopped=true;if(url)URL.revokeObjectURL(url)}
  },[file])

  function reset(){
    setPoints(empty());setActive(0)
  }
  function choose(next){
    setPhoto(null);setFile(next);setError('');setKnown('');setZoom(1);reset()
  }
  function parameters(values){
    const xy=values.flat().map(v=>v===''?NaN:Number(v))
    return [photo?.w,photo?.h,...xy,known,unit,lo,hi,d.p[target]]
  }
  const trace=points=>frame('studio_trace',parameters(points),19)
  const values=trace(points)
  const overlay=JSON.parse(describe('trace_overlay',{active,zoom,values}))
  function edit(patch){
    const next=update({points,...patch})
    setPoints(next.points)
    setActive(next.active??trace(next.points)[0])
  }
  function place(e){
    if(active<0)return
    const {left,top,width,height}=e.currentTarget.getBoundingClientRect()
    if(!width||!height)return
    edit({mode:'place',index:active,x:e.clientX-left,y:e.clientY-top,width,height,w:photo.w,h:photo.h})
  }
  function commit(){
    const patch=text(target,(p,n)=>vector(parameters(points),(v,l)=>
      render((o,m)=>blood().trace_change(p,n,v,l,o,m),128)))
    const change=JSON.parse(patch)
    if(change)apply(change)
  }
  const pickerSlot=<input hidden ref={picker} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
      const item=e.target.files?.[0]
      e.target.value=''
      if(item)choose(item)
    }}/>
  const image=photo&&<div style={{border:'1px solid var(--line)',borderRadius:9,maxHeight:'41dvh',overflow:'auto',background:'var(--fog)',overscrollBehavior:'contain'}}>
        <div onClick={place} style={{position:'relative',margin:'auto',width:overlay.width,cursor:overlay.cursor,userSelect:'none',touchAction:'manipulation'}}>
          <img alt="Local plan for reference measurements" src={photo.url} draggable={false} style={{display:'block',width:'100%',height:'auto',pointerEvents:'none'}}/>
          <svg aria-hidden="true" style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}>
            {overlay.lines.map((line,i)=><line key={i} {...line}/>)}
          </svg>
          {overlay.markers.map(({letter,x,y,ink,left,top})=><span key={letter} style={{position:'absolute',left:x,top:y,
            transform:'translate(-50%,-50%)',width:11,height:11,borderRadius:'50%',background:'white',border:'3px solid '+ink,boxShadow:'0 0 0 1px white',pointerEvents:'none'}}>
            <b style={{position:'absolute',left,top,fontSize:12,padding:'1px 5px',borderRadius:4,color:'white',background:ink}}>{letter}</b>
          </span>)}
        </div>
      </div>
  return nativeView('calibration_view',{
    file:!!file,w:photo?.w,h:photo?.h,error,active,zoom,known,unit,target,labels,lo,hi,points,values,current:d.p[target]
  },{
    choose:()=>picker.current.click(),remove:()=>choose(null),reference:setKnown,unit:v=>setUnit(+v),
    target:v=>{setTarget(v);edit({mode:'target',target:v,reference:values[1]})},
    activate:setActive,reset,zoom:setZoom,
    point:(value,index)=>edit({mode:'point',value,index}),apply:commit
  },{picker:pickerSlot,image})
}
