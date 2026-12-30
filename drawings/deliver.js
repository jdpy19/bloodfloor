import {blood,render,text,vector} from '../domain/blood.js'
import {checkInputs} from '../domain/project.js'

// BF-DRAW. The engine receives drawing parameters and the title block only.
// Project records, attachments and private notes stay outside the public set.
function header(d,rev) {
  if(d.work?.model)throw Error('Template sheets are frozen. Export current building sheets instead.')
  const name=typeof d.name==='string'?d.name.slice(0,90).trim().replace(/[\ud800-\udfff]/gu,' '):''
  const date=new Intl.DateTimeFormat('en-CA',{
    timeZone:'America/Indiana/Indianapolis',year:'numeric',month:'2-digit',day:'2-digit'
  }).format(new Date())
  return [name,String(rev).replace(/[\ud800-\udfff]/gu,' '),date]
}

function portable(d,rev,mode,rotation=0){
  const {width,depth,split,wall,hall,risers,tread,rise,height,porch,pitch,lotW,lotD,x,y,front,rear,side,points}=checkInputs(d.p)
  const params=[width,depth,split,wall,hall,risers,tread,rise,height,porch,pitch,lotW,lotD,x,y,front,rear,side,rotation]
  const input=params.map(v=>Number.isFinite(v)?v:NaN).concat(points.flat())
  const meta=JSON.stringify(mode===-2?[]:header(d,rev))
  // The complete six-view set typically exceeds 300 KiB. Size its first
  // pass separately from a standalone sheet to avoid rendering twice.
  const capacity=mode<0?524288:131072
  return vector(input,(p,n)=>text(meta,(a,b)=>text(mode===-1?css:'',(c,e)=>text(mode===-1?controls:'',(f,g)=>
    render((out,size)=>blood().paper_set(p,n,a,b,c,e,f,g,mode,out,size),capacity)))))
}

export function drawings(p,rotation=0){
  return JSON.parse(portable({p},null,-2,rotation))
}

export function svgFile(d,rev,i,rotation=0){
  if(!Number.isInteger(i)||i<0||i>=6)throw new RangeError('Select a sheet from 0 to 5')
  return portable(d,rev,i,rotation)
}

export function showcase(d,rev){return portable(d,rev,-1)}

// Offline viewer assets. Navigation, zoom, pan and printing require a DOM.
const css=`
*{box-sizing:border-box}body{margin:0;font:16px/1.35 system-ui,sans-serif;color:#172b42;background:#edf1f4}
header,nav,footer,.tools,.actions{display:flex;align-items:center;gap:.7rem}
header,nav,footer{padding:.85rem clamp(.8rem,3vw,2rem);background:white}
header{justify-content:space-between;border-bottom:1px solid #cbd6de}
header div{min-width:0}h1{margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 1.55rem/1.3 Georgia,serif}
small,footer{font-size:.85rem;color:#4a6073}.warning{font-weight:700;color:#9d4029;letter-spacing:.04em;font-size:.85rem}
nav{justify-content:space-between;background:#edf1f4}button,select{font:inherit;font-size:.95rem;border:1px solid #b9c7d2;padding:.5rem .8rem;border-radius:6px;color:inherit;background:white;min-height:44px;cursor:pointer}
select{max-width:100%;font-weight:600}button:focus-visible,select:focus-visible,article:focus-visible{outline:3px solid #467eae;outline-offset:-3px}button:disabled{opacity:.45;cursor:default}
button:hover:enabled{background:#dfeaf1}button#print{background:#172b42;color:white;white-space:nowrap}
.tools{gap:.35rem}.tools button{min-width:44px}output{min-width:3.6rem;text-align:center;font-variant-numeric:tabular-nums}
footer{justify-content:space-between}main{min-height:0;padding:0 clamp(.5rem,2vw,2rem) 1rem}article{height:75vh;position:relative;overflow:hidden;border:1px solid #c3cdd5;background:white}
.figure{display:block;width:100%;height:100%;transform-origin:0 0;pointer-events:none}.paper{display:none}
@media screen{
  body.ready{height:100vh;height:100dvh;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto}
  .ready article{display:none;height:100%;touch-action:none;user-select:none;cursor:grab}.ready article.active{display:block}.ready article:active{cursor:grabbing}
  body:not(.ready) nav,body:not(.ready) #print{display:none}body:not(.ready) article::before{content:attr(aria-label);position:absolute;top:.4rem;left:.5rem;font-weight:bold}
}
@media screen and (max-width:670px){
  header,nav,footer{padding:.55rem .75rem;gap:.35rem}h1{font-size:1.25rem}.warning{font-size:.72rem}
  .actions,.tools{gap:.25rem}nav{flex-wrap:wrap;justify-content:center}.actions{flex:1 1 auto}select{width:0;min-width:10rem;flex:1}
  button,select{font-size:.9rem;padding:.4rem .55rem}.tools{flex:1;justify-content:center}
  footer{font-size:.75rem;flex-wrap:wrap}footer span:last-child{display:none}
}
@media screen and (max-height:490px){header{padding:.25rem .6rem}header small,footer{display:none}header h1{font-size:1rem}nav{padding:.25rem .6rem}main{padding-bottom:.25rem}}
@page{size:36in 24in;margin:0}
@media print{
  html,body,main{display:block;width:36in;margin:0;padding:0;background:white;print-color-adjust:exact;-webkit-print-color-adjust:exact}
  nav,header,footer,noscript{display:none}
  article{position:relative;display:block;width:36in;height:24in;margin:0;border:0;break-inside:avoid;break-after:page;overflow:hidden}
  article:last-child{break-after:auto}
  .paper{display:block;position:absolute;inset:0;width:36in;height:24in}
  .figure{position:absolute;left:var(--x);top:var(--y);width:var(--w);height:var(--h);transform:none!important}
}
`

// The exported viewer needs no runtime dependencies. The script contains no
// interpolated model data, and print CSS ignores all screen pan/zoom state.
const controls=`
(()=>{
  const $=id=>document.getElementById(id), pages=[...document.querySelectorAll('article')]
  const select=$('view'), pointers=new Map()
  let index=0,z=1,x=0,y=0
  function paint(){
    const page=pages[index]
    x=Math.max((1-z)*page.clientWidth,Math.min(0,x))
    y=Math.max((1-z)*page.clientHeight,Math.min(0,y))
    page.querySelector('.figure').style.transform='translate('+x+'px,'+y+'px) scale('+z+')'
    $('amount').textContent=Math.round(z*100)+'%'
    $('out').disabled=z<=1;$('in').disabled=z>=10
  }
  function zoom(f,cx,cy){
    const page=pages[index], next=Math.max(1,Math.min(10,f))
    cx=cx??page.clientWidth/2;cy=cy??page.clientHeight/2
    x=cx-(cx-x)*next/z;y=cy-(cy-y)*next/z
    z=next;paint()
  }
  function change(next){
    pointers.clear()
    index=Math.min(pages.length-1,Math.max(0,next))
    pages.forEach((page,i)=>page.classList.toggle('active',i===index))
    select.selectedIndex=index
    $('prev').disabled=index===0;$('next').disabled=index===pages.length-1
    $('count').textContent=(index+1)+' / '+pages.length+' · '+pages[index].getAttribute('aria-label')
    zoom(1)
  }
  select.onchange=()=>change(select.selectedIndex)
  $('prev').onclick=()=>change(index-1);$('next').onclick=()=>change(index+1)
  $('out').onclick=()=>zoom(z/1.35);$('in').onclick=()=>zoom(z*1.35)
  $('fit').onclick=()=>zoom(1);$('print').onclick=()=>window.print()
  function gesture(){
    const [a,b]=pointers.values()
    if(!b)return {x:a.x,y:a.y,d:0}
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}
  }
  for(const el of pages){
    const point=e=>{const r=el.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
    el.addEventListener('wheel',e=>{
      if(e.ctrlKey&&e.deltaY===0)return
      e.preventDefault()
      const at=point(e);zoom(z*Math.exp(-e.deltaY*(e.deltaMode ? .035 : .0025)),at.x,at.y)
    },{passive:false})
    el.onpointerdown=e=>{
      if(e.button!==0||pointers.size>=2)return
      el.setPointerCapture(e.pointerId);pointers.set(e.pointerId,point(e))
    }
    el.onpointermove=e=>{
      if(!pointers.has(e.pointerId))return
      const a=gesture();pointers.set(e.pointerId,point(e));const b=gesture()
      x+=b.x-a.x;y+=b.y-a.y
      zoom(a.d>0?z*b.d/a.d:z,b.x,b.y)
    }
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>pointers.delete(e.pointerId)
    el.ondblclick=e=>{const a=point(e);zoom(z>1?1:2.5,a.x,a.y)}
  }
  document.addEventListener('keydown',e=>{
    if(e.target===select||e.metaKey||e.ctrlKey||e.altKey)return
    switch(e.key){
      case 'ArrowLeft':change(index-1);break
      case 'ArrowRight':change(index+1);break
      case '+':case '=':zoom(z*1.35);break
      case '-':zoom(z/1.35);break
      case '0':zoom(1);break
      default:return
    }
    e.preventDefault()
  })
  window.addEventListener('resize',paint)
  document.body.classList.add('ready')
  change(0)
})()
`
