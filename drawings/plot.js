import {blood,vector,outVector} from '../domain/blood.js'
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
  })
  const e=blood()
  const coords=value.flatMap(([x,y])=>[x,y])
  return vector([...coords,0,0],(ptr,length)=>{
    const count=e.plot_parcel(ptr,length,geo)
    if(count<-4)throw new Error('Point '+(-4-count)+' falls outside longitude ±180° and latitude ±90°. Check the coordinate order.')
    if(count===-4)throw new Error(tooMany)
    if(count===-3)throw new Error('A boundary needs at least three distinct corners.')
    if(count===-2)throw new Error('Remove duplicate vertices. Only the final point may repeat the first.')
    if(count<0)throw new Error('The boundary must have a positive, finite width and depth.')
    const data=new Float64Array(e.memory.buffer,ptr,length)
    return {points:Array.from({length:count},(_,i)=>[data[2*i],data[2*i+1]]),lotW:data[count*2],lotD:data[count*2+1]}
  })
}

// BF-DRAW. Blood emits the view and all primitives. Only fixed palette and
// label entries, plus binary64 values, are accepted by this SVG serializer.
const palette=['none','#172b42','#506a82','#8b9fae','#5b806e','white','#e5eee7','#789684','#9eb5a3',
  '#f9fbfa','#fafbfa','#e5e8ea','#ecf0f3','#d4dfe5','#aabfcd','#8197a9','#f2f6f7','#d8bd91']
const groups=['</g><g data-part="house">','<g pointer-events="none">','</g></g><g data-part="porch">']
const anchors=['middle','start','end']

export function plot(p) {
  const {lotW,lotD,x,y,width,depth,porch,front,rear,side,points=[]}=p
  if(!Array.isArray(points)||points.length>500||!points.every(pt=>Array.isArray(pt)&&pt.length===2))
    throw Error('Invalid parcel drawing data')
  const input=[lotW,lotD,x,y,width,depth,porch,front,rear,side].map(n=>Number.isFinite(n)?n:NaN)
  const stream=vector(input,(a,b)=>vector(points.flat(),(q,m)=>outVector(4096,(out,n)=>{
    if(blood().plot_plan(a,b,q,m,out,n))throw Error('Invalid parcel drawing data')
  })))
  const labels=['@′','X @′','Y @′','ΔX  @′','ΔY  @′','SOUTH  /  ROAD','N','0','@ ft',
    'HOUSE   '+stream[5]+'′ × '+stream[6]+'′     /     X '+stream[7]+'′    Y '+stream[8]+'′',
    'LOCAL FT    ·    NW ORIGIN    ·    Y SOUTH','Setback','Concept only   /   Dashed bounding box',
    'Concept only   /   Illustrative landscaping']
  let svg='<g stroke-linejoin="round" stroke-linecap="round" fill="none" font-family="Arial,sans-serif"><g pointer-events="none">'
  let pos=9
  const next=()=>stream[pos++]
  const color=()=>palette[next()]
  while(pos<stream[0]){
    switch(next()){
      case 1:{
        const x=next(),y=next(),x2=next(),y2=next(),stroke=color(),weight=next(),a=next(),b=next()
        svg+='<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="'+stroke+'" stroke-width="'+weight+'" stroke-dasharray="'+(a?a+' '+b:'none')+'"/>'
        break
      }
      case 2:
        svg+='<rect x="'+next()+'" y="'+next()+'" width="'+next()+'" height="'+next()+'" fill="'+color()+'" stroke="'+color()+'" stroke-width="'+next()+'"/>'
        break
      case 3:{
        const count=next(),fill=color(),stroke=color(),weight=next(),coords=[]
        for(let i=0;i<count;i+=2)coords.push(next()+','+next())
        svg+='<polygon points="'+coords.join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+weight+'"/>'
        break
      }
      case 4:{
        const x=next(),y=next(),label=labels[next()].replace('@',next()),size=next(),anchor=anchors[next()],angle=next(),fill=color(),weight=next(),halo=next()
        svg+='<text transform="translate('+x+' '+y+') rotate('+angle+')" fill="'+fill+'" '+(halo?'paint-order="stroke" stroke="#fff" stroke-width="'+halo+'"':'')+' font-size="'+size+'" text-anchor="'+anchor+'" font-weight="'+weight+'">'+label+'</text>'
        break
      }
      case 5:{
        const x=next(),y=next(),r=next(),weight=next(),fill=color(),stroke=color()
        svg+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" stroke-width="'+weight+'" stroke="'+stroke+'" fill="'+fill+'"/>'
        break
      }
      case 6:
        svg+='<rect width="'+next()+'" height="'+next()+'" stroke="#8b9fae" stroke-width="'+next()+'" stroke-dasharray="'+next()+' '+next()+'"/>'
        break
      case 7:
        svg+='<rect x="'+next()+'" y="'+next()+'" width="'+next()+'" height="'+next()+'" stroke="#5b806e" stroke-width="'+next()+'" stroke-dasharray="'+next()+' '+next()+'"/>'
        break
      case 8:
        svg+='<path d="M'+next()+' '+next()+'v8H'+next()+'" fill="none" stroke="#c4cfd5" stroke-width="3.6"/>'
        break
      case 9:svg+=groups[next()];break
    }
  }
  return {svg:svg+'</g></g>',view:stream.slice(1,5)}
}
