import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {starter,basis,defaults,tasks} from './domain/project.js'
import {seedModel} from './domain/model.js'
import {seedField} from './domain/field.js'
import {readParcel,plot} from './drawings/plot.js'
import {decimal,writeGroups} from './drawings/r12.js'
import {cadTransform,dxf,writeFloorGeometry} from './drawings/cad.js'
import {ifc} from './drawings/bim.js'
import {svgFile,showcase,drawings} from './drawings/deliver.js'
import {modelSheets,documentSet} from './drawings/documents.js'
import {galleryGeometry} from './drawings/gallery.js'
import {modelDxf,planWriter} from './drawings/model-cad.js'
import {reviewRequest,receiveComment} from './drawings/review.js'
import {handover} from './drawings/handover.js'
import {escapeMarkup} from './drawings/markup.js'

const polygon=ring=>({type:'Polygon',coordinates:[ring]})
const collection=features=>({type:'FeatureCollection',features})
const read=value=>readParcel(JSON.stringify(value))
const circle=n=>Array.from({length:n},(_,i)=>[120*Math.cos(i*2*Math.PI/n),180*Math.sin(i*2*Math.PI/n)])

test('Local plot datum and wrapped GeoJSON preserve east and south axes',()=>{
  const local=[[-12,27],[1,27],[0,52]]
  const expected={lotW:13,lotD:25,points:[[0,0],[13,0],[12,25]]}
  assert.deepEqual(read(local),expected)
  assert.deepEqual(read([...local,local[0]]),expected)
  const geometry=polygon([[179.999,40,7],[-179.999,40],[-179.999,39.999],[179.999,40]])
  const feature={type:'Feature',geometry}
  const parcel=read(collection([feature]))
  assert.deepEqual(parcel,read(feature))
  assert.deepEqual(parcel,read(geometry))
  assert.ok(Math.abs(parcel.lotW-560.35)<.1 && Math.abs(parcel.lotD-364.29)<.1)
  assert.deepEqual(parcel.points,[[0,0],[parcel.lotW,0],[parcel.lotW,parcel.lotD]])
  const dense=circle(500)
  assert.equal(read([...dense,dense[0]]).points.length,500)
})

test('Parcel readers refuse ambiguous geometry, malformed corners and overflow',()=>{
  assert.throws(()=>readParcel('{'),/valid JSON/)
  for(const features of [null,[],[null],[{},{}]])assert.throws(()=>read(collection(features)),/one polygon feature/)
  for(const input of [null,{}, {type:'MultiPolygon'}])assert.throws(()=>read(input),/one GeoJSON Polygon/)
  for(const coordinates of [null,[],[null]])assert.throws(()=>read({type:'Polygon',coordinates}),/outer ring/)
  assert.throws(()=>read({type:'Polygon',coordinates:[[],[]]}),/holes/)
  for(const corner of [[181,1],[-1,91]])assert.throws(()=>read(polygon([corner])),/outside longitude/)
  for(const corner of [null,[2],['1',1],[1,2,3,4]])assert.throws(()=>read(polygon([corner])),/longitude and latitude/)
  assert.throws(()=>read([[1,2,3]]),/finite numbers/)
  for(const n of [501,502])assert.throws(()=>read(circle(n)),/500 vertices/)
  for(const input of [[],[[1,2]],[[1,2],[3,4]]])assert.throws(()=>read(input),/three distinct/)
  assert.throws(()=>read([[0,0],[0,1],[0,1],[20,0]]),/duplicate/)
  for(const input of [[[0,0],[0,1],[0,2]],[[0,1],[2,1],[3,1]],[[-1e308,0],[1e308,1],[0,2]]])
    assert.throws(()=>read(input),/positive, finite/)
})

test('Parcel dimensions reference the bounding datum without implying surveyed setbacks',()=>{
  const p={...defaults,front:20,side:10,rear:30,...read([[0,0],[240,0],[230,360],[0,360]])}
  const {svg}=plot(p)
  for(const t of ['ΔX  240′','ΔY  360′','>X 84′','>Y 90′','Dashed bounding box'])assert.ok(svg.includes(t))
  assert.doesNotMatch(svg,/Setback|ROAD|Illustrative landscaping/)
  assert.doesNotMatch(plot({...p,x:0,y:0}).svg,/>[XY] /)
  assert.equal(plot({...p,...read(circle(60))}).svg.match(/<circle /g).length,1)
})

test('Rectangular concept lot clips neither extreme placements nor setback labels',()=>{
  const p={...defaults,front:20,side:10,rear:30,points:undefined}
  assert.match(plot(p).svg,/x="10" y="30" width="220" height="310".*Setback/)
  const onDrive=plot({...p,x:0,y:0}).svg
  assert.match(onDrive,/<rect x="67" y="15" width="12"/)
  assert.doesNotMatch(onDrive,/circle cx="76.8" cy="57.6"/)
  for(const invalid of [{side:120},{front:330},{rear:-1},{front:null}])
    assert.doesNotMatch(plot({...p,...invalid}).svg,/Setback/)
  for(const placement of [{x:5,y:16},{x:55,y:29},{x:130,y:311},{x:150,y:197},{x:80,y:278},
    {x:-2,y:-8},{x:84,y:350},{x:18,y:25,lotW:99},{lotD:5000},{lotW:6000}]) {
    const input={...p,...placement}
    const {svg,view:[x,y,w,d]}=plot(input)
    assert.doesNotMatch(svg,/undefined|NaN|Infinity/)
    assert.ok(x<input.x && y<input.y && x+w>input.x+input.width/12 && y+d>input.y+(input.depth+input.porch)/12)
  }
})

test('Both DXF writers use printable, paired R12 records with finite decimal coordinates',()=>{
  const out=[]
  writeGroups(out,0,'TEXT',8,'A-ROOM',10,25.125,20,-0.0000000001,1,'Level 1')
  assert.deepEqual(out,['  0','TEXT','  8','A-ROOM',' 10','25.125',' 20','0','  1','Level 1'])
  assert.equal(decimal(100), '100')
  for(const code of [-1,1.2,1072,'8'])assert.throws(()=>writeGroups([],code,0),/group code/)
  for(const value of ['name\r\n8','x'.repeat(251),'ℓ',null])assert.throws(()=>writeGroups([],1,value),/R12 data/)
  assert.throws(()=>writeGroups([],10),/R12 data/)
  assert.throws(()=>writeGroups([],10,Infinity),/coordinate/)
})

test('CAD preserves rigid transforms, reflected arcs and fractional inch dimensions',()=>{
  assert.deepEqual(cadTransform(),[1,0,0,1,0,0])
  assert.deepEqual(cadTransform('translate(8) scale(-1)').map(v=>v||0),[-1,0,0,-1,8,0])
  assert.deepEqual(cadTransform('translate(2, 4) rotate(90) scale(1 -1)').map(v=>Math.round(v)||0),[0,1,1,0,2,4])
  for(const bad of ['scale(2)','scale(1 2)','rotate(1 2)','matrix(1)','rotate(1) skipped','! translate(1)',
    'translate()','translate(3,4,5)','translate(1e999)','translate(1e308) translate(1e308)'])
    assert.throws(()=>cadTransform(bad),/Unsupported floor drawing/)
  for(const bad of [{width:0},{wall:Infinity},{risers:16.2},{risers:101}])assert.throws(()=>dxf({...defaults,...bad}),/Invalid/)
  for(const bad of [{depth:12},{width:280},{rise:NaN}])assert.throws(()=>ifc({...defaults,...bad}),/Invalid massing/)
  const result=dxf({...defaults,split:241.75,tread:10.25,width:719.25})
  assert.match(result,/59' 11 1\/4"/)
  assert.match(result,/20' 1 3\/4"/)
  assert.doesNotMatch(result,/[^\x00-\x7f]/)
})

test('CAD primitive conversion preserves arc direction and rejects unsupported geometry',()=>{
  const path=d=>'<path d="'+d+'"/>'
  const arc='M0 0A1 1 0 0 1 8 0'
  const out=[]
  writeFloorGeometry(out,path(arc))
  const groups=Object.fromEntries(Array.from({length:out.length/2},(_,i)=>[Number(out[i*2]),out[i*2+1]]))
  assert.deepEqual(groups,{0:'ARC',8:'A-DOOR',10:'4',20:'0',30:'0',40:'4',50:'0',51:'180'})
  const empty=[]
  writeFloorGeometry(empty,path('M2 2 L2 2 A1 1 0 1 0 2 2')+'<rect x="1" y="1" width="0" height="5"/>')
  assert.deepEqual(empty,[])
  for(const bad of ['<g>','</g>','<ellipse/>','<rect width="-2" height="3"/>','<path/>',
    ...['M0/0','', 'L0 0','M0 0V','M0 0C1 2 3 4 5 6','M0 0A1 2 0 0 1 8 0',
      'M0 0A0 0 0 0 1 8 0','M0 0A2 2 0 2 1 8 0','M0 0A2 2 0 1 2 8 0'].map(path)])
    assert.throws(()=>writeFloorGeometry([],bad),/Unsupported floor drawing/,bad)
})

test('Plan viewport bounds follow printed entities and ignore empty markers',()=>{
  const p=planWriter()
  p.line('A-WALL',0,0,1e-11,0)
  p.rect('A-WALL',{x:0,y:0,w:8,d:0})
  p.rect('A-WALL',{x:0,y:0,w:0,d:8})
  p.text('A-TEXT',0,0,'🌲')
  assert.deepEqual(p.body,[])
  for(const bad of [{w:0,d:NaN},{w:NaN,d:0},{w:-1,d:1},{w:1,d:-1}])
    assert.throws(()=>p.rect('A-WALL',bad),/CAD rectangle/)
  p.rect('A-WALL',{x:8,y:4,w:8,d:6})
  assert.deepEqual(p.bounds(),{left:8,top:4,right:16,bottom:10})
  p.line('A-WALL',4,-3,22,10)
  assert.deepEqual(p.bounds(),{left:4,top:-3,right:22,bottom:10})
  p.text('A-TEXT',14,18,'A1')
  assert.equal(p.bounds().bottom,23)
})

test('Public gallery geometry omits future private fields regardless of their type',()=>{
  const m=seedModel(defaults)
  const row={...m.levels[0],siteLatitude:42.12,valuation:23000,notes:'Private',surveyClass:'A'}
  assert.deepEqual(galleryGeometry('levels',row),{z:0,height:108})
  assert.throws(()=>galleryGeometry('levels',{...row,z:'private'}),/Unexpected building data/)
  assert.throws(()=>galleryGeometry('roofs',{...m.roofs[0],shape:'private'}),/Unexpected building data/)
})

test('Template exports fail closed once the design has moved to model sheets',()=>{
  const d=starter('A'.repeat(80))
  assert.match(svgFile(d,'draft',0),/textLength="950"/)
  assert.match(showcase({...d,name:null},null),/Untitled/)
  for(const sheet of [-1,.5,6])assert.throws(()=>svgFile(d,1,sheet),RangeError)
  const views=[0,1,2,3,-1,1.2].map(rotation=>drawings(d.p,rotation)[4].svg)
  assert.equal(new Set(views).size,4)
  assert.equal(views[4],views[3])
  assert.equal(views[5],views[0])
  d.work={model:seedModel(defaults)}
  assert.throws(()=>svgFile(d,2,0),/frozen/)
  assert.throws(()=>showcase(d,2),/frozen/)
})

test('Export encoding removes invalid XML and directional controls without corrupting Unicode',()=>{
  assert.equal(escapeMarkup(null),'')
  assert.equal(escapeMarkup('<&>"\''),'&lt;&amp;&gt;&quot;&#39;')
  assert.equal(escapeMarkup('\u0000\ud800\ufffe\u202e🌲'),'    🌲')
  const d=starter('Barn <&> 🌲')
  d.notes='Private owner notes'
  const svg=svgFile(d,1,2)
  assert.match(svg,/Barn &lt;&amp;&gt; 🌲/)
  assert.doesNotMatch(svg,/Private owner notes/)
})

test('Private handover preserves evidence, flags stale records and limits links and statuses',async()=>{
  const d=starter(),hash=await basis(d)
  d.records=Object.fromEntries(tasks.map(id=>[id,{basis:hash,by:'<Smith>',date:'2025-01-01',note:'A & B'}]))
  d.records.boundary.values={distance:120,error:null}
  d.records.final.readings={risers:[8,8],treads:[10]}
  d.records.permit.file={name:'private<doc>.pdf',digest:'d'.repeat(64)}
  const urls=['data:text/plain,unsafe','https://example.invalid/?a=1&b=2','https://user@example.invalid/','https://',null]
  const report={policy:'test',checks:urls.map(url=>({state:'" malformed',url,title:'<test>',detail:'A & B'}))}
  const html=handover(d,7,report,hash)
  for(const t of ['0 outstanding records','Reported risers in inches · 8, 8','Unknown','private&lt;doc&gt;.pdf',
    '&lt;Smith&gt;','A &amp; B','class="unknown"','rel="noreferrer" href="https://example.invalid/?a=1&amp;b=2"'])assert.ok(html.includes(t),t)
  assert.equal(html.match(/<a /g).length,1)
  assert.doesNotMatch(html,/Next record|malformed|<Smith>|<test>|DIFFERENT DESIGN/)
  d.records.boundary.basis='a'.repeat(64)
  assert.match(handover(d,7,report,hash),/DIFFERENT DESIGN/)
})

test('Offline review form round trips context as data and binds comments to the saved revision',async()=>{
  const project='Farm </script> "🌲" & guest',design='c'.repeat(64)
  const html=reviewRequest(project,7,{design,checks:[{state:'pass',title:'Omit me'},{state:'review',title:'<New>'}]})
  assert.doesNotMatch(html,/Omit me|<New>/)
  const script=html.match(/<script>(.*?)<\/script>/s)[1]
  assert.doesNotMatch(script,/Farm|guest/)
  const context=html.match(/data-context="([^"]+)"/)[1].replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')
  const form={dataset:{context}},link={click(){this.clicked=true}}
  let blob,revoked
  runInNewContext(script,{
    document:{querySelector:()=>form,createElement:()=>link},Blob,
    FormData:function(){return Object.entries({author:'Expert',title:'A101',note:'Check stairs'})},
    URL:{createObjectURL(value){blob=value;return 'blob:test'},revokeObjectURL(value){revoked=value}},
    setTimeout:fn=>fn()
  })
  form.onsubmit({preventDefault(){}})
  assert.equal(link.download,'review-comment.json')
  assert.ok(link.clicked)
  assert.equal(revoked,'blob:test')
  const payload=JSON.parse(await blob.text())
  const field=receiveComment(project,7,design,seedField(),payload)
  assert.equal(field.events[0].status,'open')
  assert.equal(field.events[0].note,'Check stairs')
  assert.throws(()=>receiveComment(project,8,design,seedField(),payload),/revision/)
})

test('Incomplete assemblies show a typical cut and preserve sheet identity',()=>{
  const m=seedModel(defaults)
  m.stairs=[];m.roofs=[];m.footings=[]
  m.levels.push({id:'L3',z:260,height:96,name:'Empty'})
  const pages=modelSheets(m,{})
  assert.ok(pages.every(p=>p.svg.includes('Building  /  Draft  /  Unlinked')))
  assert.match(pages.find(p=>p.title==='Building section').svg,/Typical cut/)
  assert.doesNotMatch(modelDxf(m),/NaN|Infinity/)
  const title='J'.repeat(38)+'🌲'
  assert.ok(documentSet(m,{name:title+' longer title'}).includes(title))
})

test('Section and CAD output retain flight directions and fit large framing banks',()=>{
  const m=seedModel(defaults)
  m.roofs[0].shape='Gable Y'
  m.walls[0].support='Bearing'
  m.stairs[0].dir='East'
  m.stairs.push({...m.stairs[0],id:'ST2',dir:'South',x:150,y:60})
  m.members.push({id:'M1',level:'L1',axis:'X',x:0,y:0,z:20,length:64,count:125,spacing:600,width:16,depth:10,type:'Joist',spec:'Train'})
  const pages=modelSheets(m)
  assert.equal(pages.filter(p=>p.title.startsWith('Stair profile')).length,2)
  assert.ok(pages.some(p=>p.svg.includes('1:6144')))
  const cad=modelDxf(m)
  for(const t of ['UP EAST','DN WEST','UP SOUTH','DN NORTH'])assert.ok(cad.includes(t),t)
  m.roofs[0].x=-1000
  assert.ok(modelSheets(m).every(p=>!/(NaN|Infinity|undefined)/.test(p.svg)))
})
