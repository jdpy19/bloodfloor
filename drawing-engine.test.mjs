import {axon,elevation,section} from './drawings/projection.js'
import {floor,upper} from './drawings/sheets.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults} from './domain/project.js'
import {seedModel} from './domain/model.js'
import {cadTransform,dxf,writeFloorGeometry} from './drawings/cad.js'
import {modelDxf,planWriter} from './drawings/model-cad.js'
import {modelSheets} from './drawings/documents.js'

test('BF-CAD typed inputs reject coercion and preserve composed rigid transforms',()=>{
  assert.throws(()=>dxf({...defaults,width:'720'}),/Invalid plan input: width/)
  const writer=planWriter()
  for(const [w,d] of [['1',2],[1,null]])assert.throws(()=>writer.rect('A-WALL',{x:0,y:0,w,d}),/Invalid CAD rectangle/)
  const [a,b,c,d,x,y]=cadTransform('translate(15 -4) rotate(145) scale(-1 1)')
  const angle=145/(180/Math.PI)
  assert.deepEqual([a,b,c,d,x,y],[-Math.cos(angle),-Math.sin(angle),-Math.sin(angle),Math.cos(angle),15,-4])
  const out=[]
  writeFloorGeometry(out,'<path d="m1 2 3 4 v-1 h2 q10 5 20 0 5 -5 20 0"/>')
  assert.equal(out.filter(v=>v==='LINE').length,3)
  assert.equal(out.filter(v=>v==='VERTEX').length,40)
})

test('BF-DRAW conflicting openings, overlapping voids and pending vertical framing retain labels',()=>{
  const m=seedModel(defaults)
  m.members.push({id:'M9',level:'L1',axis:'Y',x:4,y:8,z:20,length:64,count:2,spacing:16,width:null,depth:null,type:'Joist',spec:'Pending'})
  m.openings.push({...m.openings[0],id:'O99'})
  m.stairs.push({...m.stairs[0],id:'ST2',y:m.stairs[0].y+10})
  const pages=modelSheets(m,{name:'Test',revision:17,hash:'a'.repeat(64)})
  assert.ok(pages.every(p=>p.svg.includes('Rev 17  /  aaaaaaaaaaaa')))
  assert.ok(pages.some(p=>p.svg.includes('M9 × 2')))
  assert.match(modelDxf(m),/M9 TBD/)
})

test('BF-DRAW malformed cutaway and profiles fail before a partial vector can be displayed',()=>{
  assert.throws(()=>axon({...defaults,risers:Infinity}),/Invalid cutaway/)
  assert.throws(()=>section({...defaults,pitch:NaN}),/Invalid profile/)
  assert.throws(()=>elevation({...defaults,depth:Infinity}),/Invalid profile/)
})

test('BF-DRAW template geometry refuses non-integral counts and nonpositive lengths',()=>{
  for(const view of [floor,upper,section,elevation,axon]){
    for(const edits of [{risers:14.5},{width:null},{porch:'72'},{porch:-1e9}])
      assert.throws(()=>view({...defaults,...edits}),/Invalid/)
  }
})

test('BF-CAD full-range quadrant reduction preserves binary64 rigid matrices',()=>{
  for(const degree of [11922,12105,12510,-14986.038282513618,1e6,-1.796815515866193e275,-1e20,5.975039280019701e299,Number.MAX_VALUE,-Number.MAX_VALUE]){
    const radians=degree/(180/Math.PI),s=Math.sin(radians),c=Math.cos(radians)
    assert.deepEqual(cadTransform('translate(9 4) rotate('+degree+') scale(-1 1)'),[-c,-s,-s,c,9,4])
  }
})
