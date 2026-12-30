import { scene } from './geometry.js'
import { rooms } from './sheets.js'

const ink = '#172b42', pen = '#536c84', fine = '#91a4b6', paper = '#fff', timber = '#ebe4d8'
const pt = a => a.join(',')
const line = (x,y,u,v,c=ink,t=1,d='') =>
  `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${c}" stroke-width="${t}" stroke-dasharray="${d||'none'}"/>`
const box = (x,y,w,h,f=paper,t=1,c=ink) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" stroke="${c}" stroke-width="${t}"/>`
const poly = (points,f=paper,t=1,c=ink) =>
  `<polygon points="${points.map(pt).join(' ')}" fill="${f}" stroke="${c}" stroke-width="${t}"/>`
const txt = (x,y,s,size=10,ang=0,anchor='middle') =>
  `<text transform="translate(${x} ${y}) rotate(${ang})" font-family="'DM Sans',Arial,sans-serif" font-size="${size}" font-weight="500" fill="${ink}" text-anchor="${anchor}" stroke="none">${s}</text>`
const click = (id,s) => `<g data-part="${id}">${s}</g>`
const wrap = s => `<g stroke-linejoin="round" stroke-linecap="round">${s}</g>`.replace(/-?\d+\.\d{4,}/g,v => (+v).toFixed(3))
const ft = v => {
  const q = Math.round(v*8)
  return Math.floor(q/96)+'′ '+(Math.floor(q/8)%12)+['','⅛','¼','⅜','½','⅝','¾','⅞'][q%8]+'″'
}
const palette=[ink,pen,fine,paper,timber,
  '#e2ecf1','#f7fafc','#637586','#b6c5cf','#42546a','#ebf0f4','#edf2f4','#d5dfe6',
  '#b2c0ca','#324555','#e4edf3','#435668','#f5efde','#dce2e7','#f2f5f7','#e3eaf0',
  '#fbfcfd','#d4e0e8','#d3dee6','#e2eaf0']
const templateInputs=({width,depth,split,wall,hall,risers,tread,rise,height})=>
  [width,depth,split,wall,hall,risers,tread,rise,height]

function profile(p,cut){
  const [used,v]=scene('draw_profile',[...templateInputs(p),p.porch,p.pitch],cut)
  if(used<0)throw Error('Invalid profile parameters')
  const labels=[
    (x,y,d)=>txt(x,y,ft(d)),(x,y,d)=>txt(x,y,ft(d),10,-90),
    (x,y)=>txt(x,y,'24′ 0″  PORCH'),(x,y,d)=>txt(x,y,ft(d)+' RUN'),
    (x,y,d)=>txt(x,y,ft(d)+' CLEAR',10,-90),
    (x,y,d)=>txt(x,y,p.risers+' RISERS  ×  '+(+d.toFixed(4))+'″',10,0,'start'),
    (x,y,n)=>txt(x,y,n+' TREADS  ×  '+p.tread+'″',10,0,'start'),
    (x,y,d)=>txt(x,y,d),(x,y)=>txt(x,y,'SOUTH',9,0,'start'),(x,y)=>txt(x,y,'NORTH',9,0,'end')
  ]
  let s=''
  for(let i=0;i<used;){
    const tag=v[i++]
    if(tag===1){
      s+=line(...v.slice(i,i+4),palette[v[i+4]],v[i+5],['','6 4','4 3'][v[i+6]])
      i+=7
    }else if(tag===2){
      s+=box(...v.slice(i,i+4),palette[v[i+4]],v[i+5],palette[v[i+6]])
      i+=7
    }else if(tag===3){
      const count=v[i++],color=palette[v[i++]],width=v[i++],vertices=[]
      for(let j=0;j<count;j+=2)vertices.push(v.slice(i+j,i+j+2))
      s+=poly(vertices,color,width)
      i+=count
    }else if(tag===4){
      s+=labels[v[i+2]](v[i],v[i+1],v[i+3])
      i+=4
    }else if(tag===8){
      s+='<g transform="translate('+v[i]+' '+v[i+1]+') scale('+v[i+2]+') translate('+v[i+3]+' '+v[i+4]+')">'
      i+=5
    }else s+=['<g data-part="porch">','</g>','<g data-part="stair">'][tag-5]
  }
  return wrap(s)
}

export const elevation=p=>profile(p,false)
export const section=p=>profile(p,true)

// BF-DRAW. The engine orders projected solids by their visible silhouettes.
// Resolve hit targets and paint materials only after the projection is final.
export function axon(p) {
  const [used,v]=scene('draw_axon',[...templateInputs(p),p.porch],p.rotation||0)
  if(used<0)throw Error('Invalid cutaway parameters')
  const ids=[...rooms(p).map(r=>r.id),'porch','stair']
  const colors=[paper,timber,'#f4f8fa','#b7cad6','#b9d6e5',ink,'#869fb1']
  const face=(i,color,t,c)=>poly([0,2,4,6].map(j=>v.slice(i+j,i+j+2)),color,t,c)
  const solid=i=>{
    const id=ids[v[i]],material=v[i+1],top=colors[material],glass=material===4
    const shapes=face(i+2,glass?top:'#b9cbd8',.8,ink)+face(i+10,glass?top:'#e0e9ee',.8,ink)+face(i+18,top,.85,pen)
    return id?click(id,shapes):shapes
  }
  let out=solid(0)+solid(26),i=53
  for(;i<v[52];i+=4)out+=click('porch',line(...v.slice(i,i+4),fine,.55))
  for(const id of ids.slice(0,8)){
    const end=v[i++]
    let floor=face(i,['bath','kitchen','foyer'].includes(id)?'#eaf1f6':'#fffdf8',.45,pen)
    for(i+=8;i<end;i+=4)floor+=line(...v.slice(i,i+4),'#d5dfe3',.38)
    out+=click(id,floor)
  }
  for(;i<used;i+=26)out+=solid(i)
  return wrap(out)
}
