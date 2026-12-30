// Ground-floor exchange. Input is the known SVG vocabulary emitted by floor(),
// never arbitrary SVG or an uploaded string. Geometry uses inches throughout.
import { writeGroups } from './r12.js'
import { vector } from '../domain/blood.js'
import { tape } from './geometry.js'
import { floor } from './sheets.js'

const layers={
  '0':7, 'A-WALL':7, 'A-DOOR':30, 'A-GLAZ':4, 'A-STAIR':3, 'A-PORCH':33,
  'A-FURN':9, 'A-FIXT':151, 'A-TEXT':7, 'A-DIMS':2, 'A-TITLE':1
}
const number=/[-+]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?/g
const fail=what=>{ throw Error('Unsupported floor drawing '+what) }
// R12 arc radii and line lengths must survive each SVG transform.
// Reject partial parses and non-rigid transforms instead of distorting them.
export function cadTransform(value='',initial=[1,0,0,1,0,0]) {
  let matrix=initial,at=0
  for(const entry of value.matchAll(/([a-zA-Z]+)\(([^)]*)\)/g)){
    if(value.slice(at,entry.index).trim())fail('transform syntax')
    const args=entry[2].trim().split(/(?:\s*,\s*|\s+)/)
    if(args.length>2||args.some(v=>v.match(number)?.[0]!==v||!Number.isFinite(Number(v))))fail('transform arguments')
    const [x,y=0]=args.map(Number)
    const [status,next]=tape('draw_transform',6,matrix,['translate','rotate','scale'].indexOf(entry[1]),x,y,args.length===2)
    if(status<0)fail('transform')
    matrix=next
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
  const keys=['width','depth','wall','split','porch','hall','tread','risers']
  const inputs=Object.fromEntries(keys.map(k=>[k,p[k]]))
  const [status,view]=tape('draw_template',11,keys.map(k=>typeof inputs[k]==='number'?inputs[k]:NaN))
  if(status===-9)throw Error('Invalid riser count')
  if(status<0)throw Error('Invalid plan input: '+keys[-status-1])
  const svg=floor(inputs),min=view.slice(0,2),max=view.slice(2,4)
  const [,,,,cx,cy,height,ratio,titleX,titleY,noteY]=view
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
  write(0,'VPORT',2,'*ACTIVE',70,0,10,0,20,0,11,1,21,1,12,cx,22,cy)
  write(16,0,26,0,36,1,17,0,27,0,37,0,40,height,41,ratio,0,'ENDTAB')
  table('LTYPE',1)
  write(0,'LTYPE',2,'CONTINUOUS',70,0,3,'Solid line',72,65,73,0,40,0,0,'ENDTAB')
  table('LAYER',Object.keys(layers).length)
  for(const [name,color] of Object.entries(layers))write(0,'LAYER',2,name,70,0,62,color,6,'CONTINUOUS')
  write(0,'ENDTAB')
  table('STYLE',1)
  write(0,'STYLE',2,'STANDARD',70,0,40,0,41,1,50,0,71,0,42,2.5,3,'txt',4,'',0,'ENDTAB')
  write(0,'ENDSEC',0,'SECTION',2,'BLOCKS',0,'ENDSEC',0,'SECTION',2,'ENTITIES')

  writeFloorGeometry(output,svg)
  label('A-TITLE',[titleX,titleY],'A101   GROUND FLOOR   /   CONCEPT ONLY - NOT FOR CONSTRUCTION',10.5)
  label('A-TITLE',[titleX,noteY],'1 UNIT = 1 INCH   |   NORTH +Y   |   FIXTURES SYMBOLIC   |   DIMENSIONS ARE STATIC TEXT',7)
  write(0,'ENDSEC',0,'EOF')
  return output.join('\r\n')+'\r\n'
}

// Append just the entity records so the geometry can be checked separately
// from the sheet title and tables. Only use the vector vocabulary of floor().
export function writeFloorGeometry(output,svg){
  const {write,coords,entity,label}=writer(output)
  function vertex(layer,p,flag=0,bulge=0){
    entity('VERTEX',layer); coords(p);write(70,flag)
    if(bulge)write(42,bulge)
  }
  function polyline(layer,flags){
    entity('POLYLINE',layer);write(66,1);coords([0,0]);write(70,flags)
  }
  function rectangle(layer,m,r){
    const [used,v]=tape('draw_rectangle',24,m,+r.x,+r.y,+r.width,+r.height,+r.rx||0)
    if(used<0)fail('rectangle size')
    if(!used)return
    polyline(layer,1)
    for(let i=0;i<used;i+=3)vertex(layer,v.slice(i,i+2),0,v[i+2])
    entity('SEQEND',layer)
  }
  function path(layer,m,data){
    if(typeof data!=='string'||/[^a-zA-Z0-9,\s+.-]/.test(data))fail('path syntax')
    const tokens=data.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?/g)
    const words=(tokens??[]).flatMap(t=>/^[a-z]$/i.test(t)?[t.charCodeAt(0),0]:[0,Number(t)])
    const [used,v]=vector(words,(p,n)=>tape('draw_path',n/2*11,m,p,n))
    if(used===-2)fail('path command '+tokens[v[0]])
    if(used<0)fail(['','path start','','path coordinate','arc'][-used])
    for(let i=0;i<used;){
      const kind=v[i++]
      if(kind===1){
        entity('LINE',layer);coords(v.slice(i,i+2));coords(v.slice(i+2,i+4),11);i+=4
      }else if(kind===2){
        entity('ARC',layer);coords(v.slice(i,i+2));write(40,v[i+2],50,v[i+3],51,v[i+4]);i+=5
      }else{
        polyline(layer,4);write(75,5)
        for(let j=0;j<20;j++,i+=2)vertex(layer,v.slice(i,i+2),j<17?8:16)
        entity('SEQEND',layer)
      }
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
      const [,[x,y,h,angle]]=tape('draw_anchor',4,m,+r.x,+r.y,+r['font-size'])
      label(style,[x,y],content,h,angle)
      continue
    }
    if(r.stroke==='none'||r.fill==='transparent')continue
    if(type==='rect'){
      if(layer==='A-GLAZ'&&r.fill===r.stroke&&+r['stroke-width']===.45)layer='A-WALL'
      rectangle(layer,m,r)
    } else if(type==='circle'){
      entity('CIRCLE',layer);coords(tape('draw_anchor',4,m,+r.cx,+r.cy,0)[1]);write(40,+r.r)
    } else if(type==='path'){
      if(layer==='A-GLAZ'&&/[Aa]/.test(r.d))layer=state.layer='A-DOOR'
      path(layer,m,r.d)
    }
  }
  if(stack.length!==1)fail('group structure')
}
