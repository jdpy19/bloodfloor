import {blood,render,text,vector} from '../domain/blood.js'
import {tape} from './geometry.js'

const keys=['width','depth','wall','split','porch','hall','tread','risers']
const number=v=>Number.isFinite(v)?v:NaN
const fail=what=>{throw Error('Unsupported floor drawing '+what)}

export function cadTransform(value='',initial=[1,0,0,1,0,0]) {
  const [status,matrix]=text(value,(p,n)=>tape('cad_matrix',6,Array.from(initial,number),p,n))
  if(status<0)fail('transform')
  return matrix
}

// BF-CAD. The same Blood writer serves full sheets and the public
// primitive-only API. No exchange records escape a failed conversion.
function exchange(inputs,svg){
  return vector(inputs,(a,b)=>text(svg,(p,n)=>render((q,m)=>{
    const count=blood().dxf_exchange(a,b,p,n,q,m)
    if(count<=-10)fail(['geometry','element syntax','group structure','transform','capacity','path','rectangle size','coordinate','label'][-count-10])
    if(count===-9)throw Error('Invalid riser count')
    if(count<0)throw Error('Invalid plan input: '+keys[-count-1])
    return count
  },262144)))
}
export const dxf=p=>exchange(keys.map(key=>number(p[key])),'')
export function writeFloorGeometry(output,svg){
  const groups=exchange([],svg).split('\r\n')
  groups.pop()
  for(const value of groups)output.push(value)
}
