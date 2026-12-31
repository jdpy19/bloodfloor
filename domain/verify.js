// BF-ENGINE. Marshal validated records into the Blood ABI and format its verdicts.
import {blood,install,text,vectors,render} from './blood.js';
import {validate,policy} from './project.js';
import {reviewOffice} from './site.js';
import labels from './checks.json' with {type:'json'};
import {sourceURL,residentialSource,citySource,countySource} from './standards.js';
export const sources={
  IN:sourceURL('IN-IRC'),
  stairs:sourceURL('IN-STAIRS'),
  survey:sourceURL('IN-SURVEY'),
  drainage:sourceURL('IN-GRADE'),
  escape:residentialSource,
  city:citySource,
  county:countySource
};
// Order matches the rule ABI in engine/verification.blood.
export const verdicts=Object.freeze(['fail','pass','review','unknown','unimplemented']);
export const reserved=(e,id)=>text(id,(ptr,n)=>verdicts[e.rule_reserved(ptr,n)],e);
export async function load(bytes) {
  const mod=await WebAssembly.instantiate(bytes);
  const e=(mod.instance??mod).exports;
  e.__wasm_call_ctors?.();
  install(e);
  return verifier();
}
export function verifier(){
  const e=blood();
  return Object.assign((d,currentHash)=>verify(e,d,currentHash),{blood:e});
}
export function verify(e,d,currentHash) {
  validate(d);
  const {p,records}=d,sv=records.boundary?.values,grade=records.civil?.values,w=records.access?.values;
  const field=records.final?.readings;
  const params=[p.width,p.depth,p.split,p.wall,p.hall,p.risers,p.tread,p.rise,p.height,p.porch,p.pitch,
    p.lotW,p.lotD,p.x,p.y,p.front,p.rear,p.side,p.accuracy,p.startZ,p.endZ,p.run].map(n=>n??NaN);
  const obs=[sv?.distance,sv?.error,grade?.wall,grade?.out,w?.w2,w?.h2,w?.s2,w?.w3,w?.h3,w?.s3].map(n=>n??NaN);
  // Keep private notes, people and file references off the review wire.
  const links={};
  for(const k of ['final','access','boundary','civil']){
    if(!records[k])continue;
    const {basis,blocked,date}=records[k];
    links[k]={basis,blocked,date};
  }
  const packet=JSON.stringify({policy,labels,sources,jurisdiction:reviewOffice(d),records:links,hash:currentHash});
  const rows=[p.points.flat(),params,obs,field?.risers??[],field?.treads??[]];
  return vectors(rows,(...args)=>text(packet,(a,b)=>JSON.parse(render((dst,n)=>{
    const size=e.template_review(...args,a,b,dst,n);
    if(size<1)throw Error('Invalid evidence data.');
    return size;
  },16384,e)),e),e);
}
