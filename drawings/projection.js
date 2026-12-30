import { blood } from '../domain/blood.js'
import { rooms, openings } from './sheets.js'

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
function dim(a,b,origin,y,label=ft(b-a),vert=false) {
  const l = (x,y,u,v,c=pen,t=.7) => vert ? line(y,x,v,u,c,t) : line(x,y,u,v,c,t)
  const side = Math.sign(y-origin)
  let s = l(a-4,y,b+4,y)
  for (const x of [a,b]) s += l(x,origin+side*3,x,y+side*5,fine,.6)+l(x-3,y+3,x+3,y-3,ink,1.25)
  return s + (vert ? txt(y-4,(a+b)/2,label,10,-90) : txt((a+b)/2,y-5,label))
}
function windowUnit(x,y,w,h,n=2) {
  x -= w/2
  let s=box(x-3,y-3,w+6,h+6,paper,1.1)+box(x,y,w,h,ink)
  for (let i=0;i<n;i++) {
    const a=x+i*w/n+2, b=w/n-4
    s+=box(a,y+2,b,h-4,'#e2ecf1',.55)
    s+=poly([[a,y+2],[a+b,y+2],[a,y+h*.74]],'#f7fafc',0)
    s+=line(a,y+h*.48,a+b,y+h*.48,ink,1.65)+line(a+b/2,y+2,a+b/2,y+h*.48,ink,1)
  }
  return s + box(x-5,y+h+2,w+10,3,paper,.8)
}
function roof(x,y,w,h,spacing=15) {
  let s = box(x,y,w,h,'#637586',1.65)
  for (let j=x+spacing;j<x+w;j+=spacing)
    s += line(j,y,j,y+h,ink,.85)+line(j+1.4,y,j+1.4,y+h,'#b6c5cf',.65)
  return s+box(x-1,y-2,w+2,3,'#42546a',.9)+box(x-1,y+h,w+2,6,paper,1.2)
}
function frame(p){
  const engine=blood(), eave=engine.roof(0,p.rise,p.pitch), h=engine.roof(p.depth,p.rise,p.pitch)
  const ground=(p.depth+h)/2
  return { ground, top:ground-h, knee:ground-eave, upper:ground-p.rise }
}
export function elevation(p) {
  const {width:w,depth:d,pitch,porch}=p
  const {ground:g,top:t,knee:k}=frame(p)
  const c=w/2, left=c-144, right=c+144, windows=openings(p).south
  const e=k+12*pitch/12
  let s=box(0,k,w,g-k,paper,1.7)
  for (let x=10;x<w-4;x+=14) s+=box(x,k,1.8,g-k,'#ebf0f4',.48,fine)
  for(const x of [0,w-6]) s+=box(x,k,6,g-k,paper,.9)
  s+=box(0,g-6,w,6,'#edf2f4',1.1)+box(0,g,w,15,'#d5dfe6',1.1)
  for(const [x,width] of windows) s+=windowUnit(x,g-89,width,68,3)
  s+=roof(-13,t,w+26,e-t)
  for(const x of [windows[0][0],c,windows[1][0]]) {
    const y=k-17
    s+=poly([[x-44,y],[x+44,y],[x+44,y-48],[x,y-80],[x-44,y-48]],paper,1.55)
    for(let j=-38;j<=38;j+=9) s+=line(x+j,y-79+Math.abs(j)*.72,x+j,y,fine,.75)
    s+=poly([[x-50,y-41],[x,y-77],[x+50,y-41],[x+50,y-47],[x,y-84],[x-50,y-47]],paper,1.25)
    s+=line(x-52,y-47,x,y-85,ink,2.5)+line(x,y-85,x+52,y-47,ink,2.5)
    s+=windowUnit(x,y-46,54,39)+box(x-45,y,90,3,'#b2c0ca',.8)
  }
  // Divided-light entry and a shallow timber-framed shed roof.
  s+=box(c-25,g-88,50,88,paper,1.25)+box(c-21,g-84,42,84,'#324555',1.5)
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)
    s+=box(c-16+i*11,g-79+j*13,10,12,'#e4edf3',.65)
  for(let i=0;i<2;i++)s+=box(c-16+i*17,g-36,15,29,'#435668',.85)
  s+=box(c+16,g-42,2,10,timber,.5)
  for(const x of [c-40,c+40]) s+=box(x-3,g-68,6,12,'#f5efde',1.35)+box(x-4,g-70,8,2,ink)
  let front=box(left,g,288,16,'#dce2e7')+box(left-2,g-2,292,5,paper)
  for(const x of [left+7,c-51,c+51,right-7]) {
    front+=box(x-4,g-93,8,91,timber,1.2)+box(x-6,g-16,12,14,paper)+box(x-6,g-91,12,5,paper)
    front+=line(x+2,g-84,x+2,g-18,pen,.55)
    for(const dir of [-1,1]) if(x+dir*24>left && x+dir*24<right)
      front+=line(x+dir*4,g-69,x+dir*24,g-90,ink,4.5)+line(x+dir*4,g-69,x+dir*24,g-90,timber,2.6)
  }
  front+=box(left,g-97,288,7,timber,1.2)+roof(left-8,g-103-porch/4,304,porch/4,12)
  for(let i=0;i<3;i++)front+=box(c-52-i*4,g+3+i*4,104+i*8,4,'#f2f5f7',.9)
  s+=click('porch',front)
  s+=line(-22,g+16,w+22,g+16,ink,1.6)
  for(let x=-18;x<w+18;x+=9)s+=line(x,g+17,x-5,g+22,fine,.6)
  s+=dim(0,w,g+16,g+62)+dim(left,right,g+16,g+40,'24′ 0″  PORCH')
  s+=dim(k,g,w,w+35,undefined,true)+dim(t,k,w,w+35,undefined,true)
  s+=dim(t,g,0,-31,undefined,true)
  return wrap(s)
}

export function section(p) {
  const {width:w,depth:d,rise,risers,tread,height:h,pitch,porch}=p
  const {ground:g,top:t,knee:k,upper:u}=frame(p)
  const a=(w-d+porch)/2, b=a+d, c=(a+b)/2, e=a-porch
  const engine=blood(), run=engine.stair(rise,risers,tread,1), dy=engine.stair(rise,risers,tread,0)
  const start=a+60, end=start+run
  const slab=(x,y,w,h)=>{
    let s=box(x,y,w,h,'#e3eaf0',1.35)
    for(let j=x+4;j<x+w;j+=6) s+=line(j,y,j-Math.min(h,j-x),y+Math.min(h,j-x),fine,.65)
    return s
  }
  let s=box(a,k,d,g-k,'#fbfcfd',0)
  s+=poly([[a,k],[c,t],[b,k]],'#fbfcfd',0)
  s+=line(e-18,g+16,b+20,g+16,ink,1.5)+slab(a,g,d,10)
  for(const x of [a,b-6]) {
    s+=slab(x,k,6,g-k)+slab(x-1,g+10,8,19)+slab(x-6,g+29,18,6)
  }
  const slope=pitch/12
  for(const sign of [-1,1]) {
    const x=c+sign*(d/2+14), y=k+14*slope
    s+=poly([[x,y],[c,t],[c,t+11],[x,y+11]],'#d4e0e8',1.35)
    s+=line(c,t+3,x,y+3,pen,.8)+line(c,t+8,x,y+8,pen,.8)
  }
  s+=box(c-2.5,t+3,5,16,ink,.6)
  s+=slab(a+6,u+0,43,rise-h)+slab(end,u,b-end-6,rise-h)
  s+=windowUnit(b-86,g-88,84,66,3)
  s+=line(a+7,u,b-7,u,fine,.7,'6 4')
  let deck=slab(e,g,porch,8)+box(e+5,g-93,7,93,timber,1.3)
  deck+=poly([[e-7,g-100],[a,g-100-porch/4],[a,g-92-porch/4],[e-7,g-92]],'#d3dee6',1.3)
  deck+=line(e+10,g-71,e+36,g-101,ink,4)
  s+=click('porch',deck)
  let stairs=''
  const outline=[[start,g]]
  for(let i=0;i<risers;i++){
    let x=start+i*tread,y=g-(i+1)*dy
    outline.push([x,y])
    if(i<risers-1) outline.push([x+tread,y])
    stairs+=line(x-1,y,x+tread,y,ink,1.45)
    if(i%2===0 || i===risers-1) stairs+=line(x+2,y,x+2,y-34,pen,1.1)
  }
  outline.push([end+8,u],[end+8,u+10],[start+17,g])
  stairs=poly(outline,'#e2eaf0',1.25)+stairs
  stairs+=line(start,g-dy-34,end+2,u-34,ink,2.5)
  stairs+=line(end+2,u-34,end+42,u-34,ink,2.25)+line(end+42,u,end+42,u-34,ink,2)
  for(let x=end+7;x<end+42;x+=5)stairs+=line(x,u,x,u-34,pen,.65)
  stairs+=dim(start,end,g+11,g+46,ft(run)+' RUN')
  const note=Math.min(end+18,b-244)
  stairs+=txt(note,g-48,risers+' RISERS  ×  '+ (+dy.toFixed(4))+'″',10,0,'start')
  stairs+=txt(note,g-33,(risers-1)+' TREADS  ×  '+tread+'″',10,0,'start')
  s+=click('stair',stairs)
  s+=dim(e,a,g+10,g+46)+dim(a,b,g+36,g+70)
  s+=dim(u,g,b,b+53,undefined,true)+dim(k,u,b,b+53,undefined,true)
  s+=dim(g-h,g,b,b+26,ft(h)+' CLEAR',true)
  s+=dim(t,k,b,b+53,undefined,true)
  s+=line(c,t,b+56,t,fine,.65,'4 3')
  const px=c+64, py=t+64*slope
  s+=line(px,py,px+48,py,ink,.85)+line(px+48,py,px+48,py+48*slope,ink,.85)
  s+=txt(px+24,py-5,'12',10)+txt(px+56,py+24*slope+3,pitch,10)
  s+=txt(a+7,g+63,'SOUTH',9,0,'start')+txt(b-7,g+63,'NORTH',9,0,'end')
  const fit = Math.min(1,(w+100)/(d+porch+76))
  return wrap(`<g transform="translate(${w/2} ${d/2}) scale(${fit}) translate(${-w/2-20} ${-d/2})">${s}</g>`)
}

// Parallel projection. Rotate the viewing direction and keep dimensions in inches.
export function axon(p) {
  const {width:w,depth:d,hall,height,split:s,porch,wall:t,risers,tread}=p
  const [sx,sy]=[[1,1],[-1,1],[-1,-1],[1,-1]][p.rotation||0]
  const c=w/2, L=c+hall/2, B=d-60
  const scale=Math.min((w+28)/(.866*(w+d)),(d+56)/(.46*(w+d)+height+15))
  const project=(x,y,z=0)=>[c+scale*.866*(sy*(x-c)-sx*(y-d/2)),
    d/2+scale*(.46*(sx*(x-c)+sy*(y-d/2))-z+height*.46)]
  const face=(x,y,z,X,Y,color,t=.7)=>poly([project(x,y,z),project(X,y,z),project(X,Y,z),project(x,Y,z)],color,t,pen)
  const queue=[]
  function solid(x,y,z,dx,dy,dz,id='',top=paper) {
    const X=x+dx,Y=y+dy,Z=z+dz
    const nearX=sx>0?X:x,nearY=sy>0?Y:y
    const side=(x1,y1,x2,y2,f)=>poly([project(x1,y1,z),project(x2,y2,z),project(x2,y2,Z),project(x1,y1,Z)],f,.8,ink)
    const glass=top==='#b9d6e5'
    let shapes=side(nearX,y,nearX,Y,glass?top:'#b9cbd8')+side(x,nearY,X,nearY,glass?top:'#e0e9ee')
    shapes+=face(x,y,Z,X,Y,top,.85)
    queue.push({a:Math.min(x*sx,X*sx),b:Math.max(x*sx,X*sx),c:Math.min(y*sy,Y*sy),d:Math.max(y*sy,Y*sy),z,Z,
      draw:id?click(id,shapes):shapes})
  }
  let out=''
  solid(0,0,-12,w,d,12,'','#f4f8fa')
  out+=queue.pop().draw
  solid(c-144,d,-10,288,porch,10,'porch',timber)
  out+=queue.pop().draw
  for(let i=7;i<porch;i+=7)out+=click('porch',line(...project(c-144,d+i),...project(c+144,d+i),fine,.55))
  for(const x of [-137,-51,51,137])solid(c+x-4,d+porch-12,0,8,8,92,'porch',timber)
  solid(c-144,d+porch-12,92,288,8,7,'porch',timber)

  const list=rooms(p), byId=Object.fromEntries(list.map(r=>[r.id,r]))
  const a=byId.bath.y-2,b=byId.study.y-2,m=byId.closet.x-2
  for(const {x,y,w:dx,h:dy,id} of list) {
    const ground=face(x,y,0,x+dx,y+dy,['bath','kitchen','foyer'].includes(id)?'#eaf1f6':'#fffdf8',.45)
    let planks=''
    for(let j=12;j<dy;j+=12)planks+=line(...project(x,y+j),...project(x+dx,y+j),'#d5dfe3',.38)
    out+=click(id,ground+planks)
    const table=(u,v,W,D,H=30)=>solid(u,v,0,W,D,H,id,timber)
    const cx=x+dx/2
    switch(id){
      case 'primary':
        solid(s-90,a/2-53,0,87,80,22,id)
        for(const k of [-49,-11])solid(s-27,a/2+k,22,21,34,4,id)
        break
      case 'bath': table(6,b-24,m-54,22,34); break
      case 'closet':
        for(const u of [m+2,s-20])table(u,a+2,18,b-a-4,42)
        break
      case 'kitchen':
        table(s+2,t,dx-5,25,35); table(s+2,t+25,25,101,35)
        table(s+66,72,dx-101,42,36)
        break
      case 'study':table(24,b+11,77,26);break
      case 'dining':
        solid(cx-49,61,28,98,42,3,id,timber)
        for(const i of [-1,1]) {
          for(const offset of [-30,0,30])solid(cx+offset-9,73+i*32,0,18,18,18,id)
          for(const j of [-1,1])table(cx+i*43-2,80+j*17,4,4,28)
        }
        break
      case 'great':
        solid(cx-71,y+40,0,34,94,24,id)
        for(const j of [18,122])solid(cx-24,y+j,0,66,34,24,id)
        table(cx-13,y+60,34,54,17)
        break
    }
  }

  // Full rear facades with individual window openings. Cut the front walls
  // at sill level to expose the ground floor from each viewing direction.
  const windows=openings(p)
  function wall(name,axis,length,alongX,back) {
    const holes=windows[name].slice()
    if(name==='south')holes.push([c,42,true])
    const from=alongX?0:t, to=alongX?length:length-t
    const piece=(u,v,z,h,f=paper)=>alongX?solid(u,axis,z,v-u,t,h,'',f):solid(axis,u,z,t,v-u,h,'',f)
    let start=from
    for(const [mid,size,entry] of holes.sort((a,b)=>a[0]-b[0])) {
      const lo=mid-size/2, hi=mid+size/2
      piece(start,lo,0,back?height:20)
      if(!entry)piece(lo,hi,0,back?21:17,'#b7cad6')
      if(back){
        if(entry)piece(lo,hi,0,84,ink)
        else{
          const n=Math.ceil(size/36)
          for(let j=0;j<n;j++) {
            const k=lo+j*size/n
            piece(k,k+size/n,21,68,'#b9d6e5')
            for(const h of [21,55,87])piece(k,k+size/n,h,2,ink)
          }
        }
        piece(lo,hi,entry?84:89,height-(entry?84:89))
      }
      start=hi
    }
    piece(start,to,0,back?height:20)
  }
  wall('north',0,w,true,sy>0);wall('south',d-t,w,true,sy<0)
  wall('west',0,d,false,sx>0);wall('east',w-t,d,false,sx<0)
  for(const [x,y,dx,dy] of [[s-2,t,4,a-46-t],[s-2,a-10,4,b+53-a],[s-2,b+79,4,d-t-b-79],
    [t,a-2,m-t-46,4],[m-14,a-2,28,4],[m+46,a-2,s-m-46,4],[m-2,a+2,4,b-a-4],[t,b-2,s-t,4]])
    solid(x,y,0,dx,dy,43,'','#869fb1')
  for(let i=1;i<risers;i++){
    const y=B-i*tread, z=blood().geom_step_height(p.rise,i,risers)
    solid(L,y,0,42,tread,z,'stair',timber)
    for(const x of [L-4,L+42])solid(x,y,0,4,tread,z+6,'stair')
  }
  // Compare only overlapping silhouettes. The three projected edge
  // directions give three separating axes for a rectangular prism.
  const separate=(u,v)=>u.b-u.c<=v.a-v.d+1e-6 || .92*u.b-u.z<=.92*v.a-v.Z+1e-6 || .92*u.d-u.z<=.92*v.c-v.Z+1e-6
  const done=new Set()
  function paint(u) {
    if(done.has(u))return
    done.add(u)
    for(const v of queue){
      if(done.has(v) || separate(u,v) || separate(v,u))continue
      if(v.b<=u.a || v.d<=u.c || v.Z<=u.z)paint(v)
    }
    out+=u.draw
  }
  queue.forEach(paint)
  return wrap(out)
}
