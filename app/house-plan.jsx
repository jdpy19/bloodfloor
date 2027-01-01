'use client';
import {indexModel,lineBox,stairBox} from '../domain/model.js';

// BF-DEVELOPMENT. Draw in model inches. Round labels only. The schedules
// and object editor retain source values and host-relative locations.
const measure=new Intl.NumberFormat('en-US',{maximumFractionDigits:3});
export const inches=value=>measure.format(value)+'″';
export const area=value=>measure.format(Math.round(value*10)/10)+' ft²';
export const feet=v=>{
  const rounded=Math.round(v*1000);
  return Math.floor(rounded/12000)+'′ '+inches(rounded%12000/1000);
};
const edges=(plates,axis,length)=>[...new Set(plates.flatMap(p=>[p[axis],p[axis]+p[length]]))].sort((a,b)=>a-b);

function Dimension({start,end,y,size}){
  return <g fill="#415855" fontSize={size} fontWeight="600">
    <path d={'M'+start+' '+y+'H'+end+'M'+start+' '+(y-6)+'v12m-4 -2l8 -8M'+end+' '+(y-6)+'v12m-4 -2l8 -8'} fill="none" stroke="#78918b" strokeWidth="1"/>
    <text textAnchor="middle" x={(start+end)/2} y={y-6}>{feet(end-start)}</text>
  </g>;
}
// Group tight returns so the displayed runs add up to the total.
// A witness line starts at the plate edge supplying each station.
function Chain({floors,vertical,stations,edge}){
  const first=stations[0],last=stations.at(-1),marks=[first];
  for(const s of stations.slice(1,-1)){
    if(s-marks.at(-1)>=56&&last-s>=56)marks.push(s);
  }
  marks.push(last);
  return <g transform={vertical?'rotate(-90)':undefined} data-chain={vertical?'depth':'width'}>
    {marks.map((s,i)=>{
      const faces=floors.filter(f=>vertical?f.y===s||f.y+f.d===s:f.x===s||f.x+f.w===s);
      const near=Math.min(...faces.map(f=>vertical?f.x:f.y));
      const at=vertical?-s:s;
      return <path key={s} d={'M'+at+' '+(near-3)+'V'+(edge-(i===0||s===last?55:22))} stroke="#91a6a0" strokeWidth=".85"/>;
    })}
    <Dimension start={vertical?-last:first} end={vertical?-first:last} y={edge-50} size={15}/>
    {marks.length>2&&marks.slice(1).map((v,i)=>
      <Dimension key={v} start={vertical?-v:marks[i]} end={vertical?-marks[i]:v} y={edge-17} size={11}/>)}
  </g>;
}
function Stair({row,down}){
  const {x,y,w,d}=stairBox(row);
  const vertical=row.dir==='North'||row.dir==='South';
  const n=row.risers-1;
  const arrow=({North:0,South:180,West:270,East:90})[row.dir];
  const direction=down?'DN':'UP';
  return <g stroke="#63827a" fill="white">
    <title>{row.id} · {direction} · {row.risers} risers · {inches(row.tread)} tread</title>
    <rect x={x} y={y} width={w} height={d}/>
    {Array.from({length:n-1},(_,i)=>{
      const offset=row.tread*(i+1);
      return <path key={i} d={vertical?'M'+x+' '+(y+offset)+'h'+w:'M'+(x+offset)+' '+y+'v'+d}/>;
    })}
    <g transform={'translate('+(x+w/2)+' '+(y+d/2)+') rotate('+(down?(arrow+180)%360:arrow)+')'}>
      <path d="M0 18V-18M-5 -11L0 -18L5 -11" fill="none" stroke="#133c35" strokeWidth="2"/>
    </g>
    <text x={x+w/2} y={y+d/2+4} fontSize="12" textAnchor="middle" fontWeight="700" fill="#173e38" stroke="white" strokeWidth="4" paintOrder="stroke">{direction}</text>
  </g>;
}

export default function HousePlan({model,rooms,level,selected,select}){
  const index=indexModel(model);
  const floors=index.on('floors',level),walls=index.on('walls',level);
  if(!floors.length)return <p className="planEmpty">No floor plates on this level. Check the model before using this view.</p>;
  const room=rooms.find(r=>r.id===selected);
  const marked=new Set(room?[...room.windows,...room.doors]:[]);
  const xs=edges(floors,'x','w'),ys=edges(floors,'y','d');
  const x=xs[0],y=ys[0],w=xs.at(-1)-x,d=ys.at(-1)-y;
  return <svg className="housePlan" viewBox={[x-80,y-80,w+135,d+126].join(' ')} role="img" aria-label="Floor plan with plate dimensions. Use the room list to inspect individual spaces.">
    <Chain floors={floors} vertical={false} stations={xs} edge={y}/>
    <Chain floors={floors} vertical={true} stations={ys} edge={x}/>
    <g transform={'translate('+(x+w+30)+' '+(y-20)+')'} fill="#25483e"><text textAnchor="middle" fontSize="13" y="-6">N</text><title>Model north · Verify site orientation</title><path d="M0 0L-7 21L0 17L7 21Z"/></g>
    {floors.map(f=><g key={f.id}>
      <rect x={f.x} y={f.y} width={f.w} height={f.d} fill={f.use==='Porch'?'#e3e8df':'#fbf9f3'} stroke="#738984"/>
      {f.use==='Porch'&&<text x={f.x+f.w/2} y={f.y+f.d/2+3} textAnchor="middle" fontSize="11" fill="#314d43">Porch</text>}
    </g>)}
    {rooms.map(r=>{
      const size=Math.min(15,r.d*.25,r.w/(.62*Math.max(12,r.name.length)));
      return <g key={r.id} data-room={r.id} onClick={()=>select(r.id)} fill="#193831" textAnchor="middle">
        <title>{r.name} · {inches(r.w)} × {inches(r.d)} · {area(r.areaSqFt)}</title>
        <rect x={r.x} y={r.y} width={r.w} height={r.d} fill={r.id===selected?'#c6e0ce':'#f7f5ec'}/>
        <text x={r.x+r.w/2} y={r.y+r.d/2-size*.12} fontSize={size} fontWeight="650">{r.name}</text>
        <text x={r.x+r.w/2} y={r.y+r.d/2+size} fontSize={size*.81}>{feet(r.w)} × {feet(r.d)}</text>
      </g>;
    })}
    {walls.map(wall=>{
      const b=index.wallDepth(wall);
      return <g key={wall.id}>
        <rect x={b.x} y={b.y} width={b.w} height={b.d} fill="#213f3d"><title>{wall.id} · {inches(wall.length)}</title></rect>
        {index.hosted(wall.id).map(o=>{
          const hole=lineBox(wall,index.thickness(wall),o.offset,o.w);
          const glass=['Window','Dormer','Slider'].includes(o.type);
          const rotation=wall.axis==='X'?0:-90;
          return <g key={o.id} data-opening={o.id}><title>{o.id} · {o.type} · {inches(o.w)} × {inches(o.h)}</title>
            <rect x={hole.x} y={hole.y} width={hole.w} height={hole.d} fill="white"/>
            {glass&&<rect x={hole.x} y={hole.y} width={hole.w} height={hole.d} fill="#bce1e4" stroke="#307373" strokeWidth="1.3"/>}
            <g transform={'translate('+(hole.x+hole.w/2)+' '+(hole.y+hole.d/2)+') rotate('+rotation+')'}>
              {o.type!=='Passage'&&<path d={'M'+(-o.w/2)+' 0h'+o.w} stroke={glass?'#307373':'#825536'} strokeDasharray={glass?'none':'4 3'} strokeWidth="1.4"/>}
              {marked.has(o.id)&&<text textAnchor="middle" fontSize={Math.min(11,1.45*o.w/o.id.length)} y="0" dy=".35em" fill="#133c35" stroke="white" strokeWidth="4" paintOrder="stroke" fontWeight="700">{o.id}</text>}
            </g>
          </g>;
        })}
      </g>;
    })}
    {model.stairs.filter(s=>s.level===level||s.to===level).map(s=><Stair key={s.id} row={s} down={s.to===level}/>)}
  </svg>;
}
