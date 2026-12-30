import test from 'node:test'
import assert from 'node:assert/strict'
import {cadTransform,writeFloorGeometry} from './drawings/cad.js'

test('BF-CAD decimal grammar handles signs, exponents, adjacency and implicit path commands',()=>{
  assert.deepEqual(cadTransform(' translate(+.5, -3.E+1)scale(-1 1)\t'),[-1,0,0,1,.5,-30])
  const out=[]
  writeFloorGeometry(out,'<path d="M1e1-2.5 3.5.75h.25 v+1e1"></path>')
  const lines=out.join(' ').split('LINE').slice(1)
  assert.equal(lines.length,3)
  assert.match(lines[0],/10 10 +20 2.5 +30 0 +11 3.5 +21 -0.75/)
  assert.match(lines[2],/11 3.75 +21 -10.75/)
})

test('BF-CAD transforms, shared group layers and Unicode text spans survive nested parsing',()=>{
  const output=[]
  writeFloorGeometry(output,
    '<g transform="translate(12 8)"><g data-part="stair"><circle cx="2" cy="3" r="4"/></g>'+
    '<path d="m1 1 a2 2 0 0 1 2 2"/><path d="M1 1H3"/>'+
    '<text x="0" y="0" font-size="12">NØ 1′ ⅝″</text></g>')
  const data=output.join(' ')
  assert.match(data,/CIRCLE +8 A-STAIR +10 14 +20 -11/)
  assert.match(data,/ARC +8 A-DOOR/)
  assert.match(data,/LINE +8 A-DOOR/)
  assert.match(data,/TEXT +8 A-DIMS .*N  1'  5\/8"/)
})

test('BF-CAD rejects partial tokens and unbalanced records before appending entities',()=>{
  assert.throws(()=>cadTransform('',[1,0,0,'1',0,0]),/Unsupported floor drawing/)
  for(const transform of ['translate(2-4)','translate(1,,2)','rotate(1e)','rotate(.e1)','scale(1,)','rotate(1) x']){
    assert.throws(()=>cadTransform(transform),/Unsupported floor drawing/)
  }
  const good='<circle cx="0" cy="0" r="8"/>'
  for(const input of ['<','<g','</text>','<text>bad</g>','<g transform="rotate(1) junk"></g>',
    '<path d="M0 0L3 4" d="M1 1"/>','<path d="M0 0L2 3"','<path d="M0 0L2 3"></rect>',
    '<circle cx="1" cy="0" r="1e999"/>','<rect x="0" y="0" width="1" height="2" rx="-1"/>',
    ...['M,1 2','M0 0. L1,','M1e+ 0','M1 2H3--4','M0 0A1 1 0 2 1 4 3','M1 2L6.3+'].map(d=>'<path d="'+d+'"/>')]){
    const out=['existing']
    assert.throws(()=>writeFloorGeometry(out,good+input),/Unsupported floor drawing/,input)
    assert.deepEqual(out,['existing'])
  }
})
