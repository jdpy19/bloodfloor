// Parcel import. Local arrays use east-positive X and south-positive Y in feet.
// GeoJSON uses longitude, latitude in decimal degrees. Altitude is ignored.
export function readParcel(input) {
  let value
  try { value=JSON.parse(input) }
  catch { throw new Error('Use valid JSON. Paste [[x,y], …] in feet or a GeoJSON polygon.') }
  const geo=!Array.isArray(value)
  if(geo) {
    if(value?.type==='FeatureCollection') {
      if(!Array.isArray(value.features)||value.features.length!==1||value.features[0]?.type!=='Feature')
        throw new Error('Select one polygon feature before importing the collection.')
      value=value.features[0]
    }
    if(value?.type==='Feature') value=value.geometry
    if(value?.type!=='Polygon') throw new Error('Expected one GeoJSON Polygon or an array of local [x,y] points in feet.')
    if(!Array.isArray(value.coordinates)||!Array.isArray(value.coordinates[0]))
      throw new Error('The GeoJSON polygon needs one outer ring of coordinates.')
    if(value.coordinates.length!==1) throw new Error('Parcel holes are unsupported. Import only the outside boundary.')
    value=value.coordinates[0]
  }
  const tooMany='Use at most 500 vertices, excluding the optional closing point.'
  if(value.length>501) throw new Error(tooMany)
  value.forEach((pair,i)=>{
    if(!Array.isArray(pair)||(pair.length!==2&&!(geo&&pair.length===3))||!pair.every(Number.isFinite))
      throw new Error('Point '+(i+1)+' needs '+(geo?'numeric longitude and latitude.':'two finite numbers in feet.'))
    if(geo&&(Math.abs(pair[0])>180||Math.abs(pair[1])>90))
      throw new Error('Point '+(i+1)+' falls outside longitude ±180° and latitude ±90°. Check the coordinate order.')
  })
  if(value.length>1&&value[0][0]===value.at(-1)[0]&&value[0][1]===value.at(-1)[1]) value.pop()
  if(value.length>500) throw new Error(tooMany)
  if(value.length<3) throw new Error('A boundary needs at least three distinct corners.')
  let raw=value
  if(geo) {
    // First-order WGS84 tangent plane at the mid-latitude, for concept sketches.
    // Wrap across the antimeridian before subtracting the bounding minima.
    const rad=Math.PI/180, a=6378137, f=1/298.257223563, e2=f*(2-f)
    const latitudes=value.map(pt=>pt[1])
    const mid=(Math.min(...latitudes)+Math.max(...latitudes))/2
    const phi=mid*rad, q=1-e2*Math.sin(phi)**2
    const sx=a*Math.cos(phi)*rad/Math.sqrt(q)/.3048
    const sy=a*(1-e2)*rad/Math.pow(q,1.5)/.3048
    raw=value.map(([lon,lat])=>{
      const diff=lon-value[0][0]
      return [(diff-360*Math.round(diff/360))*sx,(mid-lat)*sy]
    })
  }
  const xs=raw.map(pt=>pt[0]), ys=raw.map(pt=>pt[1])
  const loX=Math.min(...xs),loY=Math.min(...ys)
  const lotW=Math.max(...xs)-loX,lotD=Math.max(...ys)-loY
  if(!Number.isFinite(lotW)||!Number.isFinite(lotD)||lotW<=0||lotD<=0)
    throw new Error('The boundary must have a positive, finite width and depth.')
  const points=raw.map(([x,y])=>[x-loX,y-loY])
  if(new Set(points.map(pt=>pt.join(','))).size!==points.length)
    throw new Error('Remove duplicate vertices. Only the final point may repeat the first.')
  return {points,lotW,lotD}
}

const ink='#172b42', pen='#506a82', fine='#8b9fae', green='#5b806e'
const ft=n=>(Math.round(n*100)/100)+'′'
const coords=pts=>pts.map(pt=>pt.join(',')).join(' ')
function scaleStep(n) {
  const power=10**Math.floor(Math.log10(n))
  return [1,2,5,10].reduce((v,k)=>Math.abs(k*power-n)<Math.abs(v-n)?k*power:v,power)
}

export function plot(p) {
  const {x,y,lotW:w,lotD:d,front,side,rear,points=[]}=p
  const W=p.width/12,D=p.depth/12,P=p.porch/12,c=x+W/2,z=y+D/2,base=y+D,end=base+P
  const poly=points.length>0
  const west=Math.min(0,x), east=Math.max(w,x+W), north=Math.min(0,y), south=Math.max(d,end)
  const u=Math.max((east-west)/470,(south-north)/400)
  const extent=Math.max(296*u,east-west)
  const left=(east+west-extent)/2,right=left+extent
  const view=[left-43*u,north-42*u,extent+90*u,south-north+132*u]
  const hasEnvelope=!poly&&[front,rear,side].every(v=>Number.isFinite(v)&&v>=0)&&
    w>2*side&&d>rear+front
  let svg='<g stroke-linejoin="round" stroke-linecap="round" fill="none" font-family="Arial,sans-serif">'
  const line=(a,b,i,j,col=pen,weight=.83,dash='')=>{
    svg+='<line x1="'+a+'" y1="'+b+'" x2="'+i+'" y2="'+j+'" stroke="'+col+'" stroke-width="'+(weight*u)+'" stroke-dasharray="'+(dash||'none')+'"/>'
  }
  const box=(a,b,width,height,fill='none',stroke=ink,weight=1)=>{
    svg+='<rect x="'+a+'" y="'+b+'" width="'+width+'" height="'+height+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+(weight*u)+'"/>'
  }
  const area=(pts,col,border=ink,weight=1)=>{
    svg+='<polygon points="'+coords(pts)+'" fill="'+col+'" stroke="'+border+'" stroke-width="'+(weight*u)+'"/>'
  }
  const label=(a,b,value,size=9.7,anchor='middle',rot=0,col=ink,heavy=500,halo=false)=>{
    svg+='<text transform="translate('+a+' '+b+') rotate('+rot+')" fill="'+col+'" '+(halo?'paint-order="stroke" stroke="#fff" stroke-width="'+(3*u)+'"':'')+' font-size="'+(size*u)+'" text-anchor="'+anchor+'" font-weight="'+heavy+'">'+value+'</text>'
  }
  const dot=(a,b,r,col=ink,outline='none')=>{
    svg+='<circle cx="'+a+'" cy="'+b+'" r="'+r+'" stroke-width="'+(.8*u)+'" stroke="'+outline+'" fill="'+col+'"/>'
  }
  const mark=(a,b)=>line(a-2.9*u,b+2.9*u,a+2.9*u,b-2.9*u,ink,1.45)
  // Only dimension to the bounding datum for irregular parcels.
  const dimension=(start,finish,base,axis,vertical,description)=>{
    const edge=(a,b,i,j,col,sw)=>vertical?line(b,a,j,i,col,sw):line(a,b,i,j,col,sw)
    const dir=Math.sign(axis-base)
    edge(start-4*u,axis,finish+4*u,axis,pen,.85)
    for(const at of [start,finish]) {
      if(dir) edge(at,base+dir*2*u,at,axis+dir*4*u,fine,.72)
      if(vertical) mark(axis,at)
      else mark(at,axis)
    }
    const mid=(start+finish)/2
    if(vertical) label(axis-4*u,mid,description,10,'middle',-90,ink,500,true)
    else label(mid,axis-4*u,description,10,'middle',0,ink,500,true)
  }
  const tree=(a,b,r,seed)=>{
    const pt=(angle,len)=>[a+Math.cos(angle)*len,b+Math.sin(angle)*len]
    const crown=[]
    for(let i=0;i<40;i++) {
      const theta=i*Math.PI/20+seed
      crown.push(pt(theta,r*(.88+.052*Math.sin(3*theta)+.056*Math.cos(7*theta)+.07*Math.sin(13*theta))))
    }
    area(crown,'#e5eee7','#789684',.8)
    for(let i=0;i<7;i++) {
      const theta=i*Math.PI*2/7+seed
      line(a,b,...pt(theta,.68*r),'#9eb5a3',.62)
      line(...pt(theta,.41*r),...pt(theta+.31,.72*r),'#9eb5a3',.62)
    }
    dot(a,b,.95*u,green)
  }

  svg+='<g pointer-events="none">'
  if(poly) {
    svg+='<rect width="'+w+'" height="'+d+'" stroke="'+fine+'" stroke-width="'+(.68*u)+'" stroke-dasharray="'+(3*u)+' '+(4*u)+'"/>'
    area(points,'#f9fbfa',ink,1.7)
    const dash=(3*u)+' '+(3*u)
    if(x>40*u&&z>0&&z<d) {
      line(0,z,x,z,pen,.82,dash)
      mark(0,z)
      label(x/2,z-4*u,'X '+ft(x),9.5,'middle',0,ink,500,true)
    }
    if(y>40*u&&c>0&&c<w) {
      line(c,0,c,y,pen,.82,dash)
      mark(c,0)
      label(c-4*u,y/2,'Y '+ft(y),9.5,'middle',-90,ink,500,true)
    }
  } else {
    box(0,0,w,d,'#fafbfa',ink,1.6)
    if(hasEnvelope) {
      svg+='<rect x="'+side+'" y="'+rear+'" width="'+(w-2*side)+'" height="'+(d-rear-front)+'" stroke="'+green+'" stroke-width="'+(1.2*u)+'" stroke-dasharray="'+(5*u)+' '+(3*u)+'"/>'
    }
    // Illustrative planting and drive only on a rectangular concept lot.
    const inside=x>=0&&y>=0&&x+W<=w&&end<=d
    const dir=w-x-W>x?1:-1
    const drive=inside&&Math.max(x,w-x-W)>24&&d-end>20&&12/u>3.5
    const dx=c+dir*(W/2+13)
    const grove=[[.13,.14,11],[.22,.092,13],[.32,.16,9],[.84,.11,12],[.92,.18,8],
      [.12,.57,13],[.19,.62,9],[.88,.75,13],[.82,.81,10],[.16,.87,11],[.23,.82,8]]
    grove.forEach(([px,py,rr],i)=>{
      const a=w*px,b=d*py,r=Math.min(w*.051,d*.055,rr*u)
      if(r<5*u||Math.abs(a-c)<r+11*u||Math.abs(b-z)<r+10*u)return
      if(a+r>x-5*u&&a-r<x+W+5*u&&b+r>y-5*u&&b-r<end+5*u)return
      if(drive&&b+r>z-10&&(Math.abs(a-dx)<r+9||b-r<end+12&&a+r>Math.min(c,dx)&&a-r<Math.max(c,dx)))return
      if(hasEnvelope&&[Math.abs(a-side),Math.abs(a-w+side),Math.abs(b-rear),Math.abs(b-d+front)].some(v=>v<r))return
      tree(a,b,r,i*.97)
    })
    if(drive) {
      box(dx-6,z-5,12,d-z+5,'#e5e8ea',fine,.73)
      svg+='<path d="M'+c+' '+end+'v8H'+(dx-dir*6)+'" fill="none" stroke="#c4cfd5" stroke-width="3.6"/>'
      line(dx-4,z-3,dx+4,z-3,fine,.75)
    }
    if(w>107*u) {
      box(0,d+2*u,w,17*u,'#ecf0f3','none',0)
      line(0,d+10.5*u,w/2-47*u,d+10.5*u,fine,.85,(6*u)+' '+(5*u))
      line(w/2+47*u,d+10.5*u,w,d+10.5*u,fine,.85,(6*u)+' '+(5*u))
      label(w/2,d+13.5*u,'SOUTH  /  ROAD',9)
    }
    if(inside) {
      if(x>45*u&&(!drive||dir>0)) dimension(0,x,z,z,false,ft(x))
      if(y>46*u) dimension(0,y,c,c,true,ft(y))
      if(d-end>54*u) dimension(end,d,c,c,true,ft(d-end))
      if(w-x-W>47*u&&(!drive||dir<0)) dimension(x+W,w,z,z,false,ft(w-x-W))
    }
  }
  dimension(0,w,0,north-18*u,false,(poly?'ΔX  ':'')+ft(w))
  dimension(0,d,0,west-18*u,true,(poly?'ΔY  ':'')+ft(d))
  if(poly&&points.length<60) for(const [a,b] of points) dot(a,b,1.7*u,'white',ink)
  dot(0,0,2.3*u,'white',ink)
  line(-5*u,0,5*u,0,ink)
  line(0,-5*u,0,5*u,ink)
  // Graphic north and scale bar remain legible independently of acreage.
  const nx=right+20*u,ny=north+13*u
  label(nx,ny-4*u,'N',11,'middle',0,ink,600)
  area([[nx,ny],[nx-7*u,ny+26*u],[nx,ny+21*u],[nx+7*u,ny+26*u]],'white',ink,1.06)
  area([[nx,ny],[nx-7*u,ny+26*u],[nx,ny+21*u]],ink)
  line(nx,ny+21*u,nx,ny+30*u,ink,.94)
  const scale=scaleStep(55*u), sy=south+49*u,sx=left
  for(let i=0;i<4;i++) box(sx+i*scale/4,sy,scale/4,4*u,i%2?'white':ink,ink,.8)
  label(sx,sy-4*u,'0',9,'start')
  label(sx+scale,sy-4*u,Number(scale.toPrecision(3))+' ft',9,'end')
  label(right,sy-5*u,'HOUSE   '+ft(W)+' × '+ft(D)+'     /     X '+ft(x)+'    Y '+ft(y),9.5,'end')
  label(right,sy+9*u,'LOCAL FT    ·    NW ORIGIN    ·    Y SOUTH',8.4,'end',0,pen)
  if(hasEnvelope) {
    line(sx,sy+20*u,sx+20*u,sy+20*u,green,1.3,(5*u)+' '+(3*u))
    label(sx+24*u,sy+23*u,'Setback',8.9,'start',0,green)
  }
  label(right,sy+23*u,poly?'Concept only   /   Dashed bounding box':'Concept only   /   Illustrative landscaping',8.9,'end',0,pen)
  svg+='</g>'

  svg+='<g data-part="house">'
  box(x,y,W,D,'#d4dfe5',ink,1.53)
  svg+='<g pointer-events="none">'
  box(x,z,W,D/2,'#aabfcd','none',0)
  if(W/u>36) {
    for(let i=1;i<15;i++) line(x+W*i/15,y,x+W*i/15,base,'#8197a9',.57)
    line(x,z,x+W,z,ink,1.1)
    for(const offset of [-.34,0,.34]) {
      const a=c+offset*W
      area([[a-4,base],[a-4,base-5],[a,base-10],[a+4,base-5],[a+4,base]],'#f2f6f7',pen,.77)
      line(a,base-10,a,base,pen,.72)
    }
  }
  box(x,y,W,D,'none',ink,1.53)
  svg+='</g></g><g data-part="porch">'
  box(c-12,base,24,P,'#d8bd91',ink,1.05)
  if(P/u>4) for(const i of [-11,-4,4,11]) box(c+i-.55,end-1.28,1.1,1.1,ink,ink,.4)
  svg+='</g></g>'
  return {svg,view}
}
