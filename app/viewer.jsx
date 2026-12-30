'use client';
import {blood} from '../domain/blood.js';
import {useState,useRef,useEffect,useMemo} from 'react';
import {Plus, Minus, Scan, Maximize, Minimize, Ruler, RotateCw, ChevronDown, Layers3,MousePointer2,ArrowUpRight, X} from 'lucide-react';
import {drawings} from '../drawings/deliver.js';
const names=['Ground floor','Site plan','Elevation','Section','3D view','Upper floor'];
export const sheetTags=['A101','C101','A201','A301','A901','A102'];
const limit=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function niceDist(x,site){
  if(site)return Number(x.toFixed(2))+' ft';
  return Math.floor(x/12)+'′ '+Number((x%12).toFixed(2))+'″';
}
export default function Viewer({p,sheet,select,part,setPart,review,rev,dirty,openChecks,rotate,setRotate}){
  const [max,setMax]=useState(false),[measuring,measure]=useState(false),[pts,setPts]=useState([]),[view,setView]=useState([1,0,0]);
  const ref=useRef(null),cursor=useRef(null),pointers=useRef(new Map()),drag=useRef(null);
  const current=useMemo(()=>drawings(p,rotate)[sheet],[p,rotate,sheet]);
  const [vx,vy,vw,vh]=current.view;
  const [z,u,v]=view;
  const hasRuler=sheet<2||sheet===5;
  const box=[vx+(vw-vw/z)/2+u,vy+(vh-vh/z)/2+v,vw/z,vh/z];
  function setViewport(s,x,y){
    const q=limit(s,1,12),mx=(1-1/q)*vw*.64,my=(1-1/q)*vh*.64;
    setView([q,limit(x,-mx,mx),limit(y,-my,my)]);
  }
  function zoom(s,x,y){
    const q=limit(s,1,12),pt=ref.current?.getScreenCTM();
    if(x!=null&&pt){
      const a=new DOMPoint(x,y).matrixTransform(pt.inverse());
      setViewport(q,u+(a.x-vx-vw/2-u)*(1-z/q),v+(a.y-vy-vh/2-v)*(1-z/q));
    }else setViewport(q,u,v);
  }
  useEffect(()=>{const el=ref.current;
    function wheel(ev){ev.preventDefault();zoom(z*Math.exp(-ev.deltaY*.002),ev.clientX,ev.clientY)}
    el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel)
  });
  useEffect(()=>{ref.current?.closest(".drawing")?.querySelector(".sheets .active")?.scrollIntoView({inline:"nearest",block:"nearest"});setView([1,0,0]);measure(false);setPts([]);setRotate(0)},[sheet]);
  useEffect(()=>{setPts([])},[p]);
  useEffect(()=>{const esc=e=>{if(e.key==='Escape'){setMax(false);measure(false);setPts([])}};window.addEventListener('keydown',esc);return()=>window.removeEventListener('keydown',esc)},[]);
  function down(e){
    if(e.button!==0)return;
    const a=pointers.current;
    a.set(e.pointerId,[e.clientX,e.clientY]);
    const node=e.target.closest('[data-part]');
    e.currentTarget.setPointerCapture(e.pointerId);
    const xy=[...a.values()];
    drag.current={z,u,v,x:e.clientX,y:e.clientY,part:node?.getAttribute('data-part'),moved:false,
      scale:ref.current.getScreenCTM().a,pinch:a.size===2?Math.max(1,Math.hypot(xy[1][0]-xy[0][0],xy[1][1]-xy[0][1])):0};
  }
  function move(e){
    const a=pointers.current,m=drag.current;
    if(!a.has(e.pointerId)||!m)return;
    a.set(e.pointerId,[e.clientX,e.clientY]);
    if(a.size>=2&&m.pinch){
      m.moved=true;const xy=[...a.values()];
      setViewport(m.z*Math.hypot(xy[1][0]-xy[0][0],xy[1][1]-xy[0][1])/m.pinch,m.u,m.v);return;
    }
    const dx=e.clientX-m.x,dy=e.clientY-m.y;
    if(Math.hypot(dx,dy)>4)m.moved=true;
    if(m.moved)setViewport(m.z,m.u-dx/m.scale,m.v-dy/m.scale);
  }
  function up(e){
    pointers.current.delete(e.pointerId);const m=drag.current;drag.current=null;
    if(!m||m.moved||m.pinch||e.type==='pointercancel')return;
    if(measuring){
      const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(ref.current.getScreenCTM().inverse());
      setPts(t=>[...(t.length===1?t:[]),[pt.x,pt.y]]);
    }else setPart(m.part||'');
  }
  const issue=review.checks.filter(c=>c.state==='fail'),size=vw/(z*100);
  const distance=pts.length===2?niceDist(blood().measure_trace(...pts[0],...pts[1]),sheet===1):'';
  return <section className={'drawing '+(max?'expanded':'')}>
    <nav className="sheets" aria-label="Drawing views">
      {[0,5,1,2,3,4].map(i=><button key={i} className={i===sheet?'active':''} onClick={()=>select(i)}>{names[i]}</button>)}
    </nav>
    <div className="paper">
      <div className="paperhead"><div className="tag"><b>{current.id}</b><span>{current.name}</span></div>
        <button className="icon surface" onClick={()=>setMax(!max)} aria-label={max?'Exit full screen':'Full screen'} title="Full screen">{max?<Minimize/>:<Maximize/>}</button></div>
      <div className="cad">
        <svg ref={ref} className={measuring?'measure':z>1?'zoomed':''} viewBox={box.join(' ')} role="img" aria-label={current.name+' schematic drawing'} onPointerDown={down} onPointerMove={move} onPointerCancel={up} onPointerUp={up} onDoubleClick={e=>{if(!measuring)zoom(z>1?1:2.25,e.clientX,e.clientY)}}>
          <g dangerouslySetInnerHTML={{__html:current.svg}}/>
          {part&&/^[a-zA-Z0-9]+$/.test(part)&&<style>{'[data-part="'+part+'"] > rect:first-child {fill:#bcebdc!important;fill-opacity:0.68!important} [data-part="'+part+'"] {filter:drop-shadow(0 0 2px #19a78b70)}'}</style>}
          {pts.length===2&&<path d={'M'+pts[0].join(' ')+' L'+pts[1].join(' ')} stroke="#cb4b25" strokeWidth={size*.45} strokeDasharray={size+' '+size*.4}/>}
          {pts.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={size*.75} fill="#cb4b25" stroke="white" strokeWidth={size*.25}/>)}
        </svg>
      </div>
      {measuring&&<div className="measuretip">{distance?'Approx. '+distance+' · Select again to reset':pts.length?'Select the end point':'Select the start point'} <button className="icon" onClick={()=>{measure(false);setPts([])}}><X/></button></div>}
      <div className="tools surface">
        <button title="Select" aria-label="Select" className={'icon '+(!measuring?'picked':'')} onClick={()=>{measure(false);setPts([])}}><MousePointer2/></button>
        {hasRuler&&<button title="Measure two points" aria-label="Measure" className={'icon '+(measuring?'picked':'')} onClick={()=>{measure(!measuring);setPts([])}}><Ruler/></button>}
        {sheet===4&&<button className="icon" aria-label="Rotate cutaway" onClick={()=>setRotate((rotate+1)%4)}><RotateCw/></button>}
        <i/><button className="icon" aria-label="Zoom out" disabled={z<=1} onClick={()=>zoom(z/1.3)}><Minus/></button><button className="pct" onClick={()=>zoom(1)}>{Math.round(z*100)}%</button>
        <button className="icon" aria-label="Zoom in" disabled={z>=12} onClick={()=>zoom(z*1.3)}><Plus/></button><i/><button title="Fit to view" aria-label="Fit to view" className="icon" onClick={()=>zoom(1)}><Scan/></button>
      </div>
    </div>
    <footer className="sheetfoot"><span>{dirty?'Working draft':rev?'Rev. '+rev:'Sample design'}</span><span>Concept only · Not for construction</span></footer>
  </section>
}
