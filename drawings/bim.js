import {blood,outVector} from '../domain/blood.js'
// IFC4 concept model. The origin is the SW wall corner at ground-floor level.
// +X east, +Y north, +Z up. The local survey and all personal records stay out.
export function ifc(p) {
  // BF-CAD. Blood supplies all massing dimensions in IFC metres.
  const dimensions=[p.width,p.depth,p.wall,p.rise,p.pitch,p.porch]
  const [w,d,t,rise,knee,innerKnee,mid,ridge,eastWall,northWall,span,left,right,south]=outVector(14,(ptr,n)=>{
    if(!dimensions.every(Number.isFinite)||!blood().geom_massing(...dimensions,ptr,n))
      throw new RangeError('Invalid massing dimensions')
  })

  const rows = []
  function entity(type, values) {
    const id = '#' + (rows.length+1)
    rows.push(id + '=IFC' + type + '(' + values + ');')
    return id
  }
  // Encode a new 128-bit UUID using IFC's 22-character alphabet.
  function guid() {
    const digits = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$'
    let n=BigInt('0x'+crypto.randomUUID().replaceAll('-','')), id=''
    for (let i=0;i<22;i++) {
      id=digits[Number(n & 63n)] + id
      n >>= 6n
    }
    return "'" + id + "'"
  }
  const size = metres=>metres.toFixed(10)
  const vector = xyz=>'('+xyz.map(size).join(',')+')'
  const point = xyz=>entity('CARTESIANPOINT',vector(xyz))
  const up = entity('DIRECTION','(0.,0.,1.)')
  const east = entity('DIRECTION','(1.,0.,0.)')
  const north = entity('DIRECTION','(0.,1.,0.)')
  const axis=(xyz,z=up,x=east)=>entity('AXIS2PLACEMENT3D',point(xyz)+','+z+','+x)
  const origin=axis([0,0,0])
  const place=(parent='$',z=0)=>entity('LOCALPLACEMENT',parent+','+(z?axis([0,0,z]):origin))
  const context=entity('GEOMETRICREPRESENTATIONCONTEXT',"$,'Model',3,1.E-8,"+origin+','+entity('DIRECTION','(0.,1.)'))
  const units=entity('UNITASSIGNMENT','('+[
    entity('SIUNIT','*,.LENGTHUNIT.,$,.METRE.'),
    entity('SIUNIT','*,.AREAUNIT.,$,.SQUARE_METRE.'),
    entity('SIUNIT','*,.VOLUMEUNIT.,$,.CUBIC_METRE.'),
    entity('SIUNIT','*,.PLANEANGLEUNIT.,$,.RADIAN.')
  ].join(',')+')')
  const limits = 'Concept mass study only. Solid walls omit openings. No interior, dormers, framing, structural design, quantity takeoff or construction use.'
  const root=(name,description)=>guid()+",$,'"+name+"','"+description+"'"
  const project=entity('PROJECT',root('Fieldwork mass study',limits)+",$,$,'Concept',("+context+'),'+units)
  const sitePos=place(), buildingPos=place(sitePos)
  const site=entity('SITE',root('Local coordinates','Origin at southwest building corner. X east, Y north, Z up in metres. No georeferencing.')+',$,'+sitePos+',$,$,.ELEMENT.,$,$,$,$,$')
  const building=entity('BUILDING',root('Envelope only',limits)+',$,'+buildingPos+',$,$,.ELEMENT.,$,$,$')
  const group=(parent,children)=>entity('RELAGGREGATES',guid()+',$,$,$,'+parent+',('+children.join(',')+')')
  group(project,[site])
  group(site,[building])
  function level(name,z) {
    const pos=place(buildingPos,z)
    const id=entity('BUILDINGSTOREY',root(name,'Reference elevation above ground floor')+',$,'+pos+',$,$,.ELEMENT.,'+size(z))
    return {id,pos,items:[]}
  }
  const ground=level('Ground floor',0), upper=level('Upper floor',rise)
  group(building,[ground.id,upper.id])

  function part(storey,type,name,description,kind,geometry,predefined,objectType='$') {
    const body=entity('SHAPEREPRESENTATION',context+",'Body','"+kind+"',("+geometry+')')
    const shape=entity('PRODUCTDEFINITIONSHAPE','$,$,('+body+')')
    storey.items.push(entity(type,root(name,description)+','+objectType+','+place(storey.pos)+','+shape+',$,'+predefined))
  }
  // Profiles are drawn in a north/up plane and swept east. The paired end
  // walls own the corners, so the long wall masses never overlap them.
  function wall(level,side,x,span,profile) {
    const vertices=profile.map(point)
    const line=entity('POLYLINE','('+[...vertices,vertices[0]].join(',')+')')
    const area=entity('ARBITRARYCLOSEDPROFILEDEF','.AREA.,$,'+line)
    const solid=entity('EXTRUDEDAREASOLID',[area,axis([x,0,0],east,north),up,size(span)].join(','))
    part(level,'WALL',side+' wall mass','Solid envelope without openings. No framing or quantities.',
      'SweptSolid',solid,'.NOTDEFINED.')
  }
  for(const level of [ground,upper]) {
    const low=level===ground?rise:knee
    const high=level===ground?rise:innerKnee
    const end=[[0,0],[d,0],[d,low]]
    if(level===upper)end.push([mid,ridge])
    end.push([0,low])
    wall(level,'West',0,t,end)
    wall(level,'East',eastWall,t,end)
    wall(level,'South',t,span,[[0,0],[t,0],[t,high],[0,low]])
    wall(level,'North',t,span,[[northWall,0],[d,0],[d,low],[northWall,high]])
  }
  // Open surface representations avoid suggesting a structural thickness.
  function surface(points,indices) {
    const coords=entity('CARTESIANPOINTLIST3D','('+points.map(vector).join(',')+')')
    return entity('TRIANGULATEDFACESET',coords+',$,.F.,('+indices+'),$')
  }
  function plane(level,name,x,y,X,Y) {
    const mesh=surface([[x,y,0],[X,y,0],[X,Y,0],[x,Y,0]],'(1,2,3),(1,3,4)')
    part(level,'BUILDINGELEMENTPROXY',name,'Reference surface only. No floor assembly or framing.',
      'Tessellation',mesh,'.USERDEFINED.',"'Reference plane'")
  }
  plane(ground,'Ground floor reference',t,t,eastWall,northWall)
  plane(upper,'Upper floor reference',t,t,eastWall,northWall)
  plane(ground,'South porch reference',left,south,right,0)
  const roof=surface([[0,0,knee],[w,0,knee],[w,mid,ridge],[0,mid,ridge],[w,d,knee],[0,d,knee]],
    '(1,2,3),(1,3,4),(4,3,5),(4,5,6)')
  part(upper,'ROOF','Gable roof planes','Two zero-thickness surfaces to wall lines. Overhangs and dormers omitted.',
    'Tessellation',roof,'.GABLE_ROOF.')
  for(const level of [ground,upper])
    entity('RELCONTAINEDINSPATIALSTRUCTURE',guid()+',$,$,$,('+level.items.join(',')+'),'+level.id)

  return [
    'ISO-10303-21;','HEADER;',
    "FILE_DESCRIPTION(('Concept mass study only. No construction or quantity takeoff.'),'2;1');",
    "FILE_NAME('fieldwork.ifc','"+new Date().toISOString().slice(0,19)+"Z',('Fieldwork'),('Fieldwork'),'Fieldwork','Fieldwork','');",
    "FILE_SCHEMA(('IFC4'));",'ENDSEC;','DATA;',...rows,'ENDSEC;','END-ISO-10303-21;',''
  ].join('\r\n')
}
