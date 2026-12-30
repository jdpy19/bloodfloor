import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults} from './domain/project.js'
import {plot} from './drawings/plot.js'
import {svgFile,showcase} from './drawings/deliver.js'

test('Parcel drawing adapter bounds its inputs and rejects non-finite geometry',()=>{
  for(const points of [null,[[0,0,1]],[[0,Infinity]],Array(501).fill([1,2])]){
    assert.throws(()=>plot({...defaults,points}),/Invalid parcel drawing data/)
  }
  assert.throws(()=>plot({...defaults,x:NaN}),/Invalid parcel drawing data/)
  const points=Array.from({length:500},(_,i)=>[i,Math.abs(250-i)])
  const {svg}=plot({...defaults,points})
  assert.match(svg,/499,249"/)
  assert.doesNotMatch(svg,/undefined|NaN|Infinity|Setback|ROAD/)
})

test('Print and offline exports retain the same calibration and concept restrictions',()=>{
  const d={name:'Calibration',p:{...defaults}}
  const plan=svgFile(d,1,0)
  assert.equal(svgFile(d,1,4,NaN),svgFile(d,1,4,0))
  assert.match(plan,/<svg x="430" y="218" width="868" height="684"/)
  assert.match(plan,/1:48/)
  for(const sheet of [1,4])assert.match(svgFile(d,1,sheet),/FIT TO SHEET   \/   NOT TO SCALE/)
  const pages=showcase(d,1)
  assert.ok(pages.includes('--x:'+430/48+'in;--y:'+218/48+'in;--w:'+868/48+'in;--h:'+684/48+'in'))
  assert.match(pages,/CONCEPT · NOT FOR CONSTRUCTION/)
})
