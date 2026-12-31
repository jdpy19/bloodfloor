// BF-TRACE. Only Blood may select a source. The offline register supplies
// the human-readable title, edition, URL, scope and required evidence.
import registry from './standards.json' with {type:'json'};
import regulations from './regulations.json' with {type:'json'};
export {regulations};
import {blood,text,outText,describe} from './blood.js';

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
export function siteIndex(location){
  return {version:regulations.version,catalogRevision:regulations.revision,
    documents:regulations.documents.filter(row=>location.sources.includes(row.id))};
}

export function standardsReview({checks,code,design,policy}){
  const b=blood(),release=!!b.rule_release();
  const rows=checks.map(c=>[c.id,c.state,c.key,packet(c.url)]);
  const register=JSON.parse(describe('register_review',[code.jurisdiction,packet(code.office),rows]));
  return {
    version:standardsVersion,reviewedOn,design,policy,approval:release,allowedToBuild:release,
    jurisdiction:code.jurisdiction,asOf:code.asOf,profileInScope:code.scope,
    notice:'References explain the comparison or the required review. Confirm every applicable edition, exception and approval independently.',
    sources:standards,...register,
    ...(code.location?{
      location:code.location,permits:code.permits,
      regulations:siteIndex(code.location)
    }:{regulations})
  };
}

export function selectSources({sources,findings},query,stage,onlyOpen){
  const registry=sources.map(s=>[s.id,[s.id,s.title,s.authority,s.edition,s.reference].join(' ').toLowerCase(),s.stages]);
  const refs=findings.map(f=>[f.id.toLowerCase(),f.state,f.sources]);
  const rows=JSON.parse(describe('source_select',[query.trim().toLowerCase(),stage,onlyOpen,registry,refs]));
  return rows.map(([i,pending,ids])=>({source:sources[i],pending,findings:ids.map(j=>findings[j])}));
}

// BF-CATALOG. The office filter only narrows discovery. It has no effect on
// jurisdiction selection, the active calculation profile or approval gates.
export function selectRegulations({documents,catalogRevision},query,jurisdiction,asOf){
  if(catalogRevision===regulations.revision&&documents.length===0)return [];
  const rows=JSON.parse(describe('regulation_select',{documents,query:query.trim(),jurisdiction,asOf}));
  return rows.map(([i,period])=>({source:documents[i],period}));
}
