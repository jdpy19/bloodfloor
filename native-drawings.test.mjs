import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults} from './domain/project.js'
import {indexModel,lineBox,seedModel,template} from './domain/model.js'
import {planWriter} from './drawings/model-cad.js'
import {modelSheets} from './drawings/documents.js'
import {drawings,svgFile} from './drawings/deliver.js'
import {floor,upper,upperRooms} from './drawings/sheets.js'
import {elevation,section,axon} from './drawings/projection.js'
import {plot} from './drawings/plot.js'
import {escapeMarkup} from './drawings/markup.js'
import {gallery,galleryGeometry} from './drawings/gallery.js'

test('BF-CAD invalid coordinates and attempted record injection never change extents',()=>{
  const writer=planWriter()
  writer.line('A-WALL',0,1,2,3)
  const before=[...writer.body]
  for(const x of [NaN,Infinity,'1',null])assert.throws(()=>writer.line('A-WALL',x,0,2,2),/Invalid CAD coordinate/)
  assert.throws(()=>writer.text('A-TEXT\r\n0\r\nENDSEC',0,0,'X'),/Invalid CAD coordinate/)
  assert.deepEqual(writer.body,before)
  assert.deepEqual(writer.bounds(),{left:0,top:1,right:2,bottom:3})
})

test('BF-DRAW paginated schedule retains authoring order, units and escaped identity',()=>{
  const m=seedModel(defaults)
  m.openings=Array.from({length:19},(_,i)=>({...m.openings[0],id:'DO'+i,offset:180-i,w:1.0625,detail:'<corner> & 𐐀'}))
  const sheets=modelSheets(m,{name:'A & <B> 🌲'+'x'.repeat(64),revision:7,hash:'f'.repeat(64)})
  const pages=sheets.filter(s=>s.title==='Door and window schedule')
  assert.equal(pages.length,2)
  assert.match(pages[0].svg,/Page 1 of 2/)
  assert.match(pages[0].svg,/data-entity="DO0".*data-entity="DO17"/)
  assert.doesNotMatch(pages[0].svg,/data-entity="DO18"/)
  assert.match(pages[1].svg,/data-entity="DO18"/)
  assert.match(pages[1].svg,/1\.063″ ×/)
  assert.match(pages[1].svg,/&lt;corner&gt; &amp; 𐐀/)
  assert.ok(sheets.every(s=>s.svg.includes('A &amp; &lt;B&gt; 🌲'+'x'.repeat(30)+'  /  Rev 7  /  ffffffffffff')))
})

test('BF-DRAW public wall and opening coordinates use the same centerline',()=>{
  const m=seedModel(defaults),index=indexModel(m)
  const wall=m.walls.find(w=>w.axis==='X')
  const t=index.thickness(wall)
  assert.deepEqual(index.wallDepth(wall),{x:wall.x,y:wall.y-t/2,w:wall.length,d:t})
  assert.deepEqual(lineBox(wall),{x:wall.x,y:wall.y,w:wall.length,d:0})
  assert.deepEqual(lineBox(wall,t,18,36),{x:wall.x+18,y:wall.y-t/2,w:36,d:t})
})

test('BF-DRAW template views are reused exactly by the calibrated sheets',()=>{
  const views=drawings(defaults,-1)
  assert.equal(upperRooms(defaults).length,8)
  const expected=[floor(defaults),plot(defaults).svg,elevation(defaults),section(defaults),axon({...defaults,rotation:3}),upper(defaults)]
  for(const [i,sheet] of views.entries()){
    assert.equal(sheet.svg,expected[i])
    assert.ok(svgFile({p:defaults,name:'Farm'},12,i,-1).includes(sheet.svg))
  }
})

test('BF-DRAW leading Unicode text survives the UTF-8 result boundary before escaping',()=>{
  assert.equal(escapeMarkup('\uFEFF'),'\uFEFF')
  assert.equal(escapeMarkup('\uFEFF〈🌲〉<A&B>'),'\uFEFF〈🌲〉&lt;A&amp;B&gt;')
  assert.equal(escapeMarkup('\uFEFF\u0000\uD800\u202E'),'\uFEFF   ')
})

test('BF-MODEL native template rows agree with the verified starter and sorted host offsets',()=>{
  const p={...defaults,tread:10.25},plan=template(p),model=seedModel(p)
  const zones=[...plan.rooms,...plan.upperRooms]
  assert.equal(zones.length,model.spaces.length)
  for(const [i,{x,y,w,h,name}] of zones.entries()){
    const s=model.spaces[i]
    assert.deepEqual([x,y,w,h,name],[s.x,s.y,s.w,s.d,s.name])
  }
  const {hosted}=indexModel(model)
  const openings=hosted(model.openings[0].host)
  assert.ok(openings.length>1)
  assert.deepEqual(openings,[...openings].sort((a,b)=>a.offset-b.offset))
  assert.equal(plan.hosts.length,model.openings.length)
  assert.equal(plan.axes.length,model.walls.length)
  assert.equal(plan.upperGrid.T,model.stairs[0].y)
  assert.equal(plan.floorZone,p.rise-p.height)
  assert.deepEqual(plan.allowances,[96,4,6,10,8,288,52,42])
  assert.throws(()=>template({...p,width:'720'}))
})

test('BF-DRAW gallery projections read only permitted primitives and reject coercion',()=>{
  const level={z:-0,height:108,get owner(){throw Error('Private property accessed')}}
  assert.deepEqual(galleryGeometry('levels',level),{z:-0,height:108})
  let invoked=false
  const forged={toJSON(){invoked=true;return 108}}
  for(const height of [forged,'108',null,NaN,Infinity])assert.throws(()=>galleryGeometry('levels',{z:0,height}),/Unexpected building data/)
  assert.equal(invoked,false)
  const wall=seedModel(defaults).walls[0]
  const {axis,x,y,length,side,support}=wall
  assert.deepEqual(galleryGeometry('walls',wall),{axis,x,y,length,side,support})
  assert.throws(()=>galleryGeometry('walls',{...wall,side:'Owner'}),/Unexpected building data/)
})

test('BF-DRAW only applicable reference columns cross the gallery projection boundary',()=>{
  const model=seedModel(defaults),baseline=gallery(model)
  for(const key of ['assembly','level','host','to'])Object.defineProperty(model.levels[0],key,{
    get(){throw Error('Inapplicable reference read')}
  })
  assert.equal(gallery(model),baseline)
  for(const key of ['members','footings','constructor','__proto__'])assert.throws(()=>galleryGeometry(key,{}),/Unexpected building data/)
})
