// BF-TRACE. Only Blood may select a source. The offline register supplies
// the human-readable title, edition, URL, scope and required evidence.
import registry from './standards.json' with {type:'json'};
import {blood,text,outText} from './blood.js';

export const {sources:standards,reviewedOn,version:standardsVersion}=registry;
export const sourceURL=id=>standards.find(s=>s.id===id).url;
export const residentialSource=sourceURL('IRC-2018');
export const citySource=sourceURL('NOB-PERMIT');
export const countySource=sourceURL('HAM-PERMIT');
const packet=url=>[citySource,countySource].indexOf(url)+1;

function route({id,key,url},office){
  const b=blood();
  const [,refs]=text(id,(a,n)=>text(typeof key==='string'?key:'',(k,m)=>
    outText(96,(p,r)=>b.standard_refs(a,n,k,m,packet(url),office,p,r),b),b),b);
  return refs.split(' ').filter(Boolean);
}
export function standardsFor(check){return route(check,-1)}

// Keep record contents, plan data and practitioner notes out of this projection.
export function standardsReview({checks,code,design,policy}){
  const b=blood(),release=!!b.rule_release();
  const office=text(code.jurisdiction,(p,n)=>b.standard_office(p,n,packet(code.office)),b);
  const findings=checks.map(c=>({id:c.id,state:c.state,sources:route(c,office)}));
  return {
    version:standardsVersion,reviewedOn,design,policy,approval:release,allowedToBuild:release,
    jurisdiction:code.jurisdiction,asOf:code.asOf,profileInScope:code.scope,
    notice:'References explain the comparison or the required review. Confirm every applicable edition, exception and approval independently.',
    sources:standards,findings,
    unmapped:findings.filter(f=>!f.sources.length).map(f=>f.id)
  };
}
