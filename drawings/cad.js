// Ground-floor exchange. Input is the known SVG vocabulary emitted by floor(),
// never arbitrary SVG or an uploaded string. Geometry uses inches throughout.
import { writeGroups } from './r12.js'
import { floor } from './sheets.js'

const layers={
  '0':7, 'A-WALL':7, 'A-DOOR':30, 'A-GLAZ':4, 'A-STAIR':3, 'A-PORCH':33,
  'A-FURN':9, 'A-FIXT':151, 'A-TEXT':7, 'A-DIMS':2, 'A-TITLE':1
}
const number=/[-+]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?/g
const degrees=180/Math.PI
const angle=(x,y)=>(Math.atan2(y,x)*degrees+360)%360
const fail=what=>{ throw Error('Unsupported floor drawing '+what) }
const point=([a,b,c,d,e,f],x,y)=>[a*x+c*y+e,b*x+d*y+f]
const orientation=([a,b,c,d])=>Math.sign(a*d-b*c)
function compose([a,b,c,d,e,f],[u,v,w,z,x,y]){
  return [a*u+c*v,b*u+d*v,a*w+c*z,b*w+d*z,a*x+c*y+e,b*x+d*y+f]
}
// R12 arc radii and line lengths must survive each SVG transform.
// Reject partial parses and non-rigid transforms instead of distorting them.
export function cadTransform(value='',initial=[1,0,0,1,0,0]) {
  let matrix=initial,at=0
  for(const entry of value.matchAll(/([a-zA-Z]+)\(([^)]*)\)/g)){
    if(value.slice(at,entry.index).trim())fail('transform syntax')
    const args=entry[2].trim().split(/(?:\s*,\s*|\s+)/)
    if(args.length>2||args.some(v=>v.match(number)?.[0]!==v||!Number.isFinite(Number(v))))fail('transform arguments')
    const [x,y]=args.map(Number)
    const cos=Math.cos(x/degrees),sin=Math.sin(x/degrees)
    if(entry[1]==='translate')matrix=compose(matrix,[1,0,0,1,x,y??0])
    else if(entry[1]==='rotate'&&args.length===1)matrix=compose(matrix,[cos,sin,-sin,cos,0,0])
    else if(entry[1]==='scale'&&Math.abs(x)===1&&Math.abs(y??x)===1)matrix=compose(matrix,[x,0,0,y??x,0,0])
    else fail('transform')
    at=entry.index+entry[0].length
  }
  if(value.slice(at).trim()||!matrix.every(Number.isFinite))fail('transform')
  return matrix
}
function ascii(s) {
  const f={'⅛':'1/8','¼':'1/4','⅜':'3/8','½':'1/2','⅝':'5/8','¾':'3/4','⅞':'7/8'}
  return s.replace(/[⅛¼⅜½⅝¾⅞]/g,v=>' '+f[v]).replace(/′/g,"'").replace(/″/g,'"')
    .replace(/×/g,'x').replace(/[^ -~]/g,' ')
}

function writer(output){
  const write=(...pairs)=>writeGroups(output,...pairs)
  const coords=([x,y],id=10)=>write(id,x,id+10,y,id+20,0)
  const entity=(type,layer)=>write(0,type,8,layer)
  function label(layer,pos,s,size,rotation=0) {
    entity('TEXT',layer); coords(pos)
    write(40,size,1,ascii(s),50,rotation,7,'STANDARD',72,1)
    coords(pos,11)
    write(73,0)
  }
  return {write,coords,entity,label}
}

// R12 has no lightweight polylines or associative SVG dimensions. Keep the
// dimension strokes and separate editable TEXT at their measured positions.
export function dxf(p) {
  const inputs={}
  for(const key of ['width','depth','wall','split','porch','hall','tread','risers']){
    const v=p[key]
    if(!Number.isFinite(v)||v<=0||v>4096)throw Error('Invalid plan input: '+key)
    inputs[key]=v
  }
  if(!Number.isInteger(inputs.risers)||inputs.risers>100)throw Error('Invalid riser count')
  const svg=floor(inputs)
  const w=inputs.width, bottom=-inputs.depth-inputs.porch
  const min=[-76,bottom-112], max=[w+52,78]
  const output=[]
  const {write,coords,label}=writer(output)
  // Architectural display units in R12. The geometry and sheet note also
  // specify inches for readers that ignore the display-unit setting.
  write(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1009',9,'$LUNITS',70,4,9,'$LUPREC',70,3)
  write(9,'$INSBASE');coords([0,0])
  write(9,'$EXTMIN');coords(min);write(9,'$EXTMAX');coords(max)
  write(0,'ENDSEC',0,'SECTION',2,'TABLES')
  const table=(name,n)=>write(0,'TABLE',2,name,70,n)
  table('VPORT',1)
  write(0,'VPORT',2,'*ACTIVE',70,0,10,0,20,0,11,1,21,1,12,(min[0]+max[0])/2,22,(min[1]+max[1])/2)
  write(16,0,26,0,36,1,17,0,27,0,37,0,40,max[1]-min[1],41,(max[0]-min[0])/(max[1]-min[1]),0,'ENDTAB')
  table('LTYPE',1)
  write(0,'LTYPE',2,'CONTINUOUS',70,0,3,'Solid line',72,65,73,0,40,0,0,'ENDTAB')
  table('LAYER',Object.keys(layers).length)
  for(const [name,color] of Object.entries(layers))write(0,'LAYER',2,name,70,0,62,color,6,'CONTINUOUS')
  write(0,'ENDTAB')
  table('STYLE',1)
  write(0,'STYLE',2,'STANDARD',70,0,40,0,41,1,50,0,71,0,42,2.5,3,'txt',4,'',0,'ENDTAB')
  write(0,'ENDSEC',0,'SECTION',2,'BLOCKS',0,'ENDSEC',0,'SECTION',2,'ENTITIES')

  writeFloorGeometry(output,svg)
  label('A-TITLE',[w/2,bottom-65],'A101   GROUND FLOOR   /   CONCEPT ONLY - NOT FOR CONSTRUCTION',10.5)
  label('A-TITLE',[w/2,bottom-84],'1 UNIT = 1 INCH   |   NORTH +Y   |   FIXTURES SYMBOLIC   |   DIMENSIONS ARE STATIC TEXT',7)
  write(0,'ENDSEC',0,'EOF')
  return output.join('\r\n')+'\r\n'
}

// Append just the entity records so the geometry can be checked separately
// from the sheet title and tables. Only use the vector vocabulary of floor().
export function writeFloorGeometry(output,svg){
  const {write,coords,entity,label}=writer(output)
  function segment(layer,a,b){
    if(a[0]===b[0]&&a[1]===b[1])return
    entity('LINE',layer); coords(a); coords(b,11)
  }
  function vertex(layer,p,flag=0,bulge=0){
    entity('VERTEX',layer); coords(p);write(70,flag)
    if(bulge)write(42,bulge)
  }
  function polyline(layer,flags){
    entity('POLYLINE',layer);write(66,1);coords([0,0]);write(70,flags)
  }
  function rectangle(layer,m,r){
    const x=+r.x,y=+r.y,W=+r.width,H=+r.height,X=x+W,Y=y+H
    if(!Number.isFinite(W)||!Number.isFinite(H)||W<0||H<0)fail('rectangle size')
    if(!W||!H)return
    const radius=Math.min(W/2,H/2,+r.rx||0)
    const k=orientation(m)*Math.tan(Math.PI/8)
    const q=radius, points=q?[
      [x+q,y],[X-q,y,k],[X,y+q],[X,Y-q,k],
      [X-q,Y],[x+q,Y,k],[x,Y-q],[x,y+q,k]
    ]:[[x,y],[X,y],[X,Y],[x,Y]]
    polyline(layer,1)
    for(let i=0;i<points.length;i++){
      const [u,v,b]=points[i],next=points[(i+1)%points.length]
      if(u!==next[0]||v!==next[1])vertex(layer,point(m,u,v),0,b)
    }
    entity('SEQEND',layer)
  }
  function circular(layer,m,a,b,r,large,sweep){
    const dx=b[0]-a[0],dy=b[1]-a[1]
    const chord=Math.hypot(dx,dy)
    if(!chord)return
    // SVG expands an undersized radius to span its endpoints.
    r=Math.max(r,chord/2)
    const s=(large===sweep?-1:1)*Math.sqrt(Math.max(0,(r/chord)**2-.25))
    const center=point(m,(a[0]+b[0])/2-dy*s,(a[1]+b[1])/2+dx*s)
    const bearing=pt=>{
      const [x,y]=point(m,...pt)
      return angle(x-center[0],y-center[1])
    }
    const ccw=Boolean(sweep)===(orientation(m)>0)
    entity('ARC',layer);coords(center)
    write(40,r,50,bearing(ccw?a:b),51,bearing(ccw?b:a))
  }
  function quadratic(layer,a,b,c){
    // R12 quadratic B-spline: display vertices first, control frame last.
    // These curves occur only in the planting and chair symbols.
    polyline(layer,4);write(75,5)
    for(let i=0;i<=16;i++){
      const t=i/16,u=1-t
      vertex(layer,[0,1].map(k=>u*u*a[k]+2*t*u*b[k]+t*t*c[k]),8)
    }
    for(const pt of [a,b,c])vertex(layer,pt,16)
    entity('SEQEND',layer)
  }
  function path(layer,m,data){
    if(typeof data!=='string'||/[^a-zA-Z0-9,\s+.-]/.test(data))fail('path syntax')
    const tokens=data.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?/g)
    if(!tokens||!/^m$/i.test(tokens[0]))fail('path start')
    let at=0,prev=[0,0],cmd=''
    const num=()=>{
      const v=Number(tokens[at++])
      if(!Number.isFinite(v))fail('path coordinate')
      return v
    }
    while(at<tokens.length){
      if(/^[a-z]$/i.test(tokens[at]))cmd=tokens[at++]
      const op=cmd.toUpperCase(),relative=cmd!==op
      const x=()=>num()+(relative?prev[0]:0), y=()=>num()+(relative?prev[1]:0)
      const pair=()=>[x(),y()]
      let next
      if(op==='M'){prev=pair();cmd=relative?'l':'L';continue}
      else if(op==='L')next=pair()
      else if(op==='H')next=[x(),prev[1]]
      else if(op==='V')next=[prev[0],y()]
      else if(op==='Q'){
        const control=pair();next=pair()
        quadratic(layer,point(m,...prev),point(m,...control),point(m,...next))
        prev=next;continue
      } else if(op==='A'){
        const rx=num(),ry=num()
        num() // Axis rotation has no effect on a circle.
        const large=num(),sweep=num()
        if(rx!==ry||rx<=0||![0,1].includes(large)||![0,1].includes(sweep))fail('arc')
        next=pair();circular(layer,m,prev,next,rx,large,sweep)
        prev=next;continue
      } else fail('path command '+cmd)
      segment(layer,point(m,...prev),point(m,...next))
      prev=next
    }
  }

  // Group transforms are applied right to left. Mirror once at the root to
  // convert SVG's south-positive Y to the CAD north-positive model space.
  const stack=[{m:[1,0,0,-1,0,0],layer:'A-GLAZ'}]
  let exteriorDone=false
  for(const tag of svg.matchAll(/<(\/?)([a-zA-Z]+)\b([^>]*?)>([^<]*)/g)){
    const [,closing,type,source,content]=tag
    if(!['g','rect','circle','path','text'].includes(type))fail('element '+type)
    if(closing){
      if(type==='g'){
        if(stack.length===1)fail('group structure')
        stack.pop()
      }
      continue
    }
    const r=Object.fromEntries(Array.from(source.matchAll(/([\w-]+)="([^"]*)"/g),a=>[a[1],a[2]]))
    const state=stack.at(-1),m=cadTransform(r.transform,state.m)
    let layer=state.layer
    if(type==='g'){
      const part=r['data-part']
      if(part){
        layer=part==='porch'?'A-PORCH':part==='stair'?'A-STAIR':
          part==='bath'||part==='kitchen'?'A-FIXT':'A-FURN'
        if(part==='porch')exteriorDone=true
      }else if(stack.length===2&&exteriorDone)layer='A-DIMS'
      stack.push({m,layer});continue
    }
    if(type==='text'){
      const style=layer==='A-DIMS'||content.includes('′')?'A-DIMS':'A-TEXT'
      label(style,point(m,+r.x,+r.y),content,+r['font-size']*.72,angle(m[0],m[1]))
      continue
    }
    if(r.stroke==='none'||r.fill==='transparent')continue
    if(type==='rect'){
      if(layer==='A-GLAZ'&&r.fill===r.stroke&&+r['stroke-width']===.45)layer='A-WALL'
      rectangle(layer,m,r)
    } else if(type==='circle'){
      entity('CIRCLE',layer);coords(point(m,+r.cx,+r.cy));write(40,+r.r)
    } else if(type==='path'){
      if(layer==='A-GLAZ'&&/[Aa]/.test(r.d))layer=state.layer='A-DOOR'
      path(layer,m,r.d)
    }
  }
  if(stack.length!==1)fail('group structure')
}
