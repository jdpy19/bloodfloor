'use client';
import {nativeView} from './native.jsx';
import {blood,frame} from '../domain/blood.js';
import {useState,useRef,useEffect,useMemo} from 'react';
import {Plus,Minus,Scan,Maximize,Minimize,Ruler,RotateCw,MousePointer2,X} from 'lucide-react';
import {drawings} from '../drawings/deliver.js';
export const sheetTags=['A101','C101','A201','A301','A901','A102'];
const project=(mode,sheet,view,...data)=>frame('studio_view',[mode,...sheet,...view,...data],10);
export default function Viewer({p,sheet,select,part,setPart,rev,dirty,rotate,setRotate}){
  const [max,setMax]=useState(false),[measuring,measure]=useState(false),[pts,setPts]=useState([]),[view,setView]=useState([1,0,0]);
  const ref=useRef(null),pointers=useRef(new Map()),drag=useRef(null);
  const sheets=useMemo(()=>drawings(p,rotate),[p,rotate]);
  const current=sheets[sheet];
  const [z,u,v]=view;
  const layout=project(0,current.view,view),box=layout.slice(3,7),size=layout[7];
  function zoom(s,x,y){
    const pt=ref.current?.getScreenCTM();
    if(x!=null&&pt){
      const a=new DOMPoint(x,y).matrixTransform(pt.inverse());
      setView(project(2,current.view,view,s,a.x,a.y).slice(0,3));
    }else setView(project(1,current.view,view,s).slice(0,3));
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
      scale:ref.current.getScreenCTM().a,pinch:a.size===2?Math.max(1,blood().measure_trace(...xy[0],...xy[1])):0};
  }
  function move(e){
    const a=pointers.current,m=drag.current;
    if(!a.has(e.pointerId)||!m)return;
    a.set(e.pointerId,[e.clientX,e.clientY]);
    const [first,second]=a.values(),initial=[m.z,m.u,m.v];
    const next=second&&m.pinch
      ?project(4,current.view,initial,second[0]-first[0],second[1]-first[1],m.pinch)
      :project(3,current.view,initial,e.clientX-m.x,e.clientY-m.y,m.scale,+m.moved);
    if(next[8]){m.moved=true;setView(next.slice(0,3))}
  }
  function up(e){
    pointers.current.delete(e.pointerId);const m=drag.current;drag.current=null;
    if(!m||m.moved||m.pinch||e.type==='pointercancel')return;
    if(measuring){
      const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(ref.current.getScreenCTM().inverse());
      setPts(t=>[...(t.length===1?t:[]),[pt.x,pt.y]]);
    }else setPart(m.part||'');
  }
  // BF-UI. Pointer capture and screen transforms require the live SVG.
  // Blood computes ruler geometry, calibration, zoom steps and visible tools.
  const svg=(
        <svg ref={ref} className={measuring?'measure':z>1?'zoomed':''} viewBox={box.join(' ')} role="img" aria-label={current.name+' schematic drawing'} onPointerDown={down} onPointerMove={move} onPointerCancel={up} onPointerUp={up} onDoubleClick={e=>{if(!measuring)zoom(z>1?1:2.25,e.clientX,e.clientY)}}>
          <g dangerouslySetInnerHTML={{__html:current.svg}}/>
          {part&&/^[a-zA-Z0-9]+$/.test(part)&&<style>{'[data-part="'+part+'"] > rect:first-child {fill:#bcebdc!important;fill-opacity:0.68!important} [data-part="'+part+'"] {filter:drop-shadow(0 0 2px #19a78b70)}'}</style>}
          {pts.length>0&&nativeView('viewer_marks',{points:pts,size})}
        </svg>
  );
  return nativeView('viewer_view',{
    sheet,max,measuring,rotate,dirty,zoom:z,percent:layout[9],points:pts,revision:rev?String(rev):''
  },{
    select,zoom,rotate:setRotate,expand:()=>setMax(!max),
    stop:()=>{measure(false);setPts([])},measure:()=>{measure(!measuring);setPts([])}
  },{
    svg,maximize:<Maximize/>,minimize:<Minimize/>,pointer:<MousePointer2/>,ruler:<Ruler/>,
    rotate:<RotateCw/>,minus:<Minus/>,plus:<Plus/>,fit:<Scan/>,close:<X/>
  });
}
