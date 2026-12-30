import {escapeMarkup as esc} from './markup.js';
// Portable drawing set. Do not embed the project, its records or attachments.
import { checkInputs } from '../domain/project.js'
import { floor, upper } from './sheets.js'
import { elevation, section, axon } from './projection.js'
import { plot } from './plot.js'

export function drawings(p,rotation=0) {
  checkInputs(p)
  const {width:w,depth:h,porch}=p
  const view=[-60,-60,w+120,h+120]
  return [
    {id:'A101', name:'Floor plan', svg:floor(p),view:[-74,-74,w+148,h+porch+132]},
    {id:'C101', name:'Site plan', ...plot(p)},
    {id:'A201', name:'Front elevation', svg:elevation(p),view:[...view]},
    {id:'A301', name:'Stair section', svg:section(p),view:[...view]},
    {id:'A901', name:'Cutaway', svg:axon({...p,rotation:Number.isInteger(rotation)?((rotation%4)+4)%4:0}),view:[...view]},
    {id:'A102', name:'Upper floor', svg:upper(p),view:[-74,-74,w+148,h+140]}
  ]
}

const ns='http://www.w3.org/2000/svg'
const warning='CONCEPT · NOT FOR CONSTRUCTION'
function header(d,rev) {
  if(d.work?.model)throw Error('Template sheets are frozen. Export current building sheets instead.')
  const name=typeof d.name==='string'?d.name.slice(0,90).trim():''
  const revision=/^\d{1,16}$/.test(String(rev))?'Rev. '+esc(rev):'Draft'
  const date=new Intl.DateTimeFormat('en-CA',{
    timeZone:'America/Indiana/Indianapolis',year:'numeric',month:'2-digit',day:'2-digit'
  }).format(new Date())
  return {title:esc(name||'Untitled'),length:Array.from(name).length,revision,date}
}

// All page coordinates are 48 units per printed inch on 36 × 24 in stock.
// An inch of model geometry therefore occupies exactly 1/48 inch on paper.
function layout(sheet,p) {
  const [, ,w,h]=sheet.view
  const fit=Math.min(1620/w,910/h)
  const diagram=sheet.id==='C101'||sheet.id==='A901'
  // The unfolded section has an internal fit transform in projection.js.
  const sectionFit=Math.min(1,(p.width+100)/(p.depth+p.porch+76))
  const unit=sheet.id==='A301'?1/Number(sectionFit.toFixed(3)):1
  const scaled=!diagram && unit<=fit
  const k=scaled?unit:fit
  return {x:(1728-w*k)/2,y:560-h*k/2,w:w*k,h:h*k,scaled}
}
const subjects={
  A101:'Ground floor · Exterior dimensions include wall thickness',
  A102:'Upper floor · Nominal height guides exclude finishes and dormers',
  C101:'Local feet · Concept boundary only · Not a survey',
  A201:'South face · Illustrative materials and openings',
  A301:'Unfolded stair profile · Verify clearances and structure',
  A901:'Axonometric view · Roof and upper floor omitted'
}

function frame(meta,sheet,layout) {
  const {title,length,date,revision}=meta
  const scale=layout.scaled?'¼″ = 1′ 0″   /   1:48':'FIT TO SHEET   /   NOT TO SCALE'
  const line=(x,y,x2,y2,w=1)=>`<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="#172b42" stroke-width="${w}"/>`
  const text=(x,y,t,size=14,weight=400,extra='')=>`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" ${extra}>${t}</text>`
  let bar=''
  for(let i=0;i<4;i++)bar+=`<rect x="${1456+i*48}" y="1070" width="48" height="10" stroke="#172b42" fill="${i%2?'white':'#172b42'}"/>`
  return `<g fill="#172b42" font-family="Arial,sans-serif">
    <rect x="24" y="24" width="1680" height="1104" fill="none" stroke="#172b42" stroke-width="1.6"/>
    ${line(24,89,1704,89)}${line(24,1035,1704,1035)}
    ${text(50,64,title,24,600,length>58?'textLength="950" lengthAdjust="spacingAndGlyphs"':'')}
    ${text(1680,64,warning,21,700,'text-anchor="end" fill="#9d4029"')}
    ${line(193,1035,193,1128)}${text(49,1095,sheet.id,36,700)}
    ${text(220,1075,sheet.name,24,700)}${text(220,1103,subjects[sheet.id])}
    ${line(730,1035,730,1128)}${text(754,1074,revision,17,600)}${text(754,1102,'Exported '+date,14)}
    ${line(970,1035,970,1128)}${text(994,1074,scale,17,600)}
    ${text(994,1102,'Print at 100% on 36 × 24 in paper. Check the bar.')}
    ${line(1400,1035,1400,1128)}${text(1456,1059,'PRINT CHECK',12,600)}
    ${bar}${line(1456,1065,1456,1086)}${line(1648,1065,1648,1086)}
    ${text(1456,1104,'0')}${text(1648,1104,'4 in','14',500,'text-anchor="end"')}
  </g>`
}

export function svgFile(d,rev,i,rotation=0) {
  if(!Number.isInteger(i)||i<0||i>=6)throw new RangeError('Select a sheet from 0 to 5')
  const sheet=drawings(d.p,rotation)[i], meta=header(d,rev), size=layout(sheet,d.p)
  const {x,y,w,h}=size
  return `<svg xmlns="${ns}" width="36in" height="24in" viewBox="0 0 1728 1152" role="img">
    <title>${meta.title} · ${sheet.id} · ${sheet.name} · ${meta.revision} · ${warning}</title>
    <rect width="1728" height="1152" fill="white"/>
    <svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${sheet.view.join(' ')}">${sheet.svg}</svg>
    ${frame(meta,sheet,size)}
  </svg>`
}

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

export function showcase(d,rev) {
  const all=drawings(d.p),sheets=[0,5,1,2,3,4].map(i=>all[i]),meta=header(d,rev)
  const options=sheets.map(s=>`<option>${s.id} · ${s.name}</option>`).join('')
  const pages=sheets.map(s=>{
    const size=layout(s,d.p)
    const geom=['x','y','w','h'].map(k=>'--'+k+':'+(size[k]/48)+'in').join(';')
    return `<article aria-label="${s.id} · ${s.name}" tabindex="0" style="${geom}">
      <svg class="figure" xmlns="${ns}" role="img" viewBox="${s.view.join(' ')}"><title>${s.name}</title>${s.svg}</svg>
      <svg class="paper" xmlns="${ns}" viewBox="0 0 1728 1152">${frame(meta,s,size)}</svg>
    </article>`
  }).join('')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <title>${meta.title} · ${meta.revision} · Concept drawings</title>
    <style>${css}</style></head><body>
    <header><div><h1>${meta.title}</h1><small>${meta.revision} · ${meta.date}</small><div class="warning">${warning}</div></div>
    <button id="print" title="Print all six sheets on 36 × 24 inch paper at 100%">Print set</button></header>
    <nav aria-label="Drawing controls">
      <div class="actions"><button id="prev" aria-label="Previous sheet">Prev</button>
        <select id="view" aria-label="Drawing">${options}</select>
        <button id="next" aria-label="Next sheet">Next</button></div>
      <div class="tools"><button id="out" aria-label="Zoom out">−</button><output id="amount">100%</output>
        <button id="in" aria-label="Zoom in">+</button><button id="fit">Fit</button></div>
    </nav>
    <noscript>Enable JavaScript for zoom and navigation. All six sheets are shown below.</noscript>
    <main>${pages}</main><footer><span id="count" aria-live="polite"></span><span>Pinch or scroll to zoom. Drag to pan.</span>
      <span>Print 36 × 24 in at 100%. Check the 4 in bar.</span></footer>
    <script>${controls}</script></body></html>`
}
