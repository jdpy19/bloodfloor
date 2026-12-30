'use client'
import {useEffect,useRef,useState} from 'react'
import {blood} from '../domain/blood.js'
import {fields} from '../domain/project.js'

const dimensions={
  width:'Measure the exterior from the west wall to the east wall.',
  depth:'Measure the north and south outside faces, excluding the porch.',
  porch:'Measure from the south wall to the outer edge of the porch.',
  split:'Measure from the west exterior face to the first partition centerline.'
}
const empty=()=>Array.from({length:4},()=>['',''])
const markers='ABCD'
const ink=i=>i<2?'#08614d':'#ac431b'
const distance=([x,y],[u,v])=>blood().measure_trace(x,y,u,v)
const pairGrid={display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)',gap:10}
const length=n=>Math.floor(n/12)+'′ '+n%12+'″'

async function raster(file){
  const b=new Uint8Array(await file.slice(0,12).arrayBuffer())
  const matches=(...bytes)=>bytes.every((x,i)=>b[i]===x)
  if(matches(137,80,78,71,13,10,26,10))return 'image/png'
  if(matches(255,216,255))return 'image/jpeg'
  if(matches(82,73,70,70)&&String.fromCharCode(...b.slice(8))==='WEBP')return 'image/webp'
  throw Error('Select a PNG, JPEG or WebP plan.')
}

export default function Trace({d,apply}){
  const picker=useRef(null)
  const [file,setFile]=useState(null),[photo,setPhoto]=useState(null),[error,setError]=useState('')
  const [points,setPoints]=useState(empty),[active,setActive]=useState(0),[zoom,setZoom]=useState(1)
  const [known,setKnown]=useState(''),[unit,setUnit]=useState(1),[target,setTarget]=useState('width')
  const [label,,lo,hi]=fields[target]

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
  const valid=pt=>Boolean(photo)&&pt.every((v,k)=>v!==''&&Number.isFinite(+v)&&+v>=0&&+v<=(k?photo.h:photo.w))
  const segment=i=>valid(points[i])&&valid(points[i+1])?distance(points[i],points[i+1]):null
  const ab=segment(0),cd=segment(2),reference=Number(known)*unit
  const result=blood().measure_length(ab,cd,known,unit,0)
  const rounded=blood().measure_length(ab,cd,known,unit,1)
  const allowed=!!blood().within_bounds(rounded,lo,hi)
  const same=rounded===d.p[target]
  function place(e){
    if(active<0)return
    const bounds=e.currentTarget.getBoundingClientRect()
    const pixel=(v,total,max)=>Math.max(0,Math.min(max,Math.round(v*max/total)))
    const next=points.slice()
    next[active]=[pixel(e.clientX-bounds.left,bounds.width,photo.w),pixel(e.clientY-bounds.top,bounds.height,photo.h)]
    setPoints(next)
    setActive(next.findIndex(pt=>!valid(pt)))
  }
  const advice=ab===0?'Choose two distinct points for A and B.':
    cd===0?'Choose two distinct points for C and D.':
    !(reference>0&&Number.isFinite(reference))?'Enter a positive reference length.':
    !Number.isFinite(result)?'Place both pairs inside the image.':
    !allowed?'Template range is '+lo+'–'+hi+' inches.':same?'This matches the current plan.':'Rounded to the nearest inch.'

  return <>
    <p style={{marginTop:0}}>Use a flat, uniformly scaled plan with a verified dimension. <strong>Perspective photos and AI images cannot establish scale.</strong></p>
    <input hidden ref={picker} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
      const item=e.target.files?.[0]
      e.target.value=''
      if(item)choose(item)
    }}/>
    <div className="row">
      <button type="button" className="outline" onClick={()=>picker.current.click()}>{file?'Replace image':'Choose image'}</button>
      {file?<button type="button" className="plain" onClick={()=>choose(null)}>Remove</button>:<small>PNG, JPEG or WebP</small>}
    </div>
    <small style={{display:'block',marginTop:8}}>The image stays on this device. Only the dimension you apply enters the project.</small>
    {error&&<p role="alert" style={{color:'var(--orange)'}}>{error}</p>}
    {file&&!photo&&!error&&<p role="status">Opening image…</p>}
    {photo&&<>
      <div style={pairGrid}>
        <label className="formLabel">Known A–B length
          <input className="control" type="number" step="any" min="0" inputMode="decimal" placeholder={unit===1?'e.g. 120':'e.g. 10'} value={known} onChange={e=>setKnown(e.target.value)}/>
        </label>
        <label className="formLabel">Reference unit
          <select className="control" value={unit} onChange={e=>setUnit(+e.target.value)}>
            <option value={1}>Inches</option><option value={12}>Feet</option>
          </select>
        </label>
      </div>
      <label className="formLabel">Measure C–D
        <select className="control" value={target} onChange={e=>{
          setTarget(e.target.value);setPoints([...points.slice(0,2),['',''],['','']]);setActive(ab>0?2:0)
        }}>
          {Object.keys(dimensions).map(key=><option value={key} key={key}>{fields[key][0]}</option>)}
        </select>
      </label>
      <small>{dimensions[target]}</small>

      <div className="row" style={{margin:'14px 0 9px',gap:4}}>
        <div role="group" aria-label="Choose a point to place" style={{display:'flex',gap:5}}>
          {points.map((pt,i)=><button type="button" key={i} aria-label={'Place point '+markers[i]} aria-pressed={active===i} onClick={()=>setActive(i)}
            className="outline" style={{padding:0,width:40,minHeight:40,borderColor:ink(i),background:active===i?ink(i):'white',color:active===i?'white':ink(i)}}>
            {markers[i]}{valid(pt)?' ✓':''}
          </button>)}
        </div>
        <button type="button" className="plain" onClick={reset}>Reset</button>
      </div>
      <div role="status" style={{fontSize:14,fontWeight:600,color:active>=0?ink(active):'var(--ink)',marginBottom:7}}>
        {active<0?'Select a point above to reposition it.':'Tap '+markers[active]+' · '+(active<2?'known length':'new measurement')}
      </div>
      <div style={{border:'1px solid var(--line)',borderRadius:9,maxHeight:'41dvh',overflow:'auto',background:'var(--fog)',overscrollBehavior:'contain'}}>
        <div onClick={place} style={{position:'relative',margin:'auto',width:zoom*100+'%',cursor:active<0?'default':'crosshair',userSelect:'none',touchAction:'manipulation'}}>
          <img alt="Local plan for reference measurements" src={photo.url} draggable={false} style={{display:'block',width:'100%',height:'auto',pointerEvents:'none'}}/>
          <svg aria-hidden="true" style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}>
            {[0,2].filter(i=>segment(i)>0).map(i=><g key={i}>
              {[5,2.5].map(sw=><line key={sw} x1={100*points[i][0]/photo.w+'%'} y1={100*points[i][1]/photo.h+'%'}
                x2={100*points[i+1][0]/photo.w+'%'} y2={100*points[i+1][1]/photo.h+'%'} strokeWidth={sw} stroke={sw===5?'white':ink(i)}/>)}
            </g>)}
          </svg>
          {points.map(([x,y],i)=>valid(points[i])&&<span key={i} style={{position:'absolute',left:x/photo.w*100+'%',top:y/photo.h*100+'%',
            transform:'translate(-50%,-50%)',width:11,height:11,borderRadius:'50%',background:'white',border:'3px solid '+ink(i),boxShadow:'0 0 0 1px white',pointerEvents:'none'}}>
            <b style={{position:'absolute',left:x/photo.w>.85?-27:10,top:y/photo.h<.16?9:-23,fontSize:12,padding:'1px 5px',borderRadius:4,color:'white',background:ink(i)}}>{markers[i]}</b>
          </span>)}
        </div>
      </div>
      <div className="row" style={{marginTop:6}}>
        <small>{photo.w} × {photo.h} px</small>
        <div style={{display:'flex',gap:4}}>
          {[1,2,4].map(z=><button key={z} type="button" className="plain" aria-pressed={zoom===z} style={{padding:'8px 11px',background:zoom===z?'var(--mint)':''}} onClick={()=>setZoom(z)}>{z}×</button>)}
        </div>
      </div>
      <details style={{fontSize:14,marginTop:6}}>
        <summary style={{cursor:'pointer',fontWeight:550}}>Enter or refine pixel coordinates</summary>
        <small>Origin at top left. X increases right, Y down.</small>
        {points.map((pt,i)=><div key={i} style={{display:'grid',gridTemplateColumns:'20px 1fr 1fr',gap:8,alignItems:'center',marginTop:6}}>
          <strong style={{color:ink(i)}}>{markers[i]}</strong>
          {pt.map((value,j)=><input key={j} type="number" step="any" inputMode="decimal" min="0" max={j?photo.h:photo.w}
            aria-label={markers[i]+' '+(j?'Y':'X')+' pixels'} className="control" placeholder={j?'Y':'X'} value={value}
            onChange={e=>{
              const next=points.map(pair=>pair.slice())
              next[i][j]=e.target.value
              setPoints(next);setActive(next.findIndex(pair=>!valid(pair)))
            }}/>)}
        </div>)}
      </details>
      <div aria-live="polite" style={{padding:'12px 14px',marginTop:15,background:allowed?'var(--mint)':'var(--fog)',borderRadius:9}}>
        <div className="row" style={{fontSize:14}}><strong>{label}</strong><small>Current {length(d.p[target])}</small></div>
        {Number.isFinite(result)&&<strong style={{display:'block',fontSize:19,margin:'4px 0'}}>{result.toFixed(2)}″{allowed?' · '+length(rounded):''}</strong>}
        <small style={{color:Number.isFinite(result)&&!allowed?'var(--orange)':'var(--muted)'}}>{advice}</small>
      </div>
      <div className="actions" style={{marginTop:14}}>
        <button type="button" className="primary" disabled={!allowed||same} onClick={()=>{if(allowed&&!same)apply({[target]:rounded})}}>
          {allowed&&!same?'Apply '+rounded+'″':'Apply measurement'}
        </button>
      </div>
    </>}
  </>
}
