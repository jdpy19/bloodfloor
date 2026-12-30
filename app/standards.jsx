'use client';
import {useState} from 'react';
import {Download,ArrowUpRight} from 'lucide-react';
import {standardsReview} from '../domain/standards.js';
import {stages} from '../domain/stages.js';

export default function Standards({review,download,initial}){
  const [query,search]=useState(initial),[stage,select]=useState(''),[onlyOpen,toggle]=useState(false);
  const catalog=standardsReview(review);
  const text=query.trim().toLowerCase();
  const rows=catalog.sources.map(source=>{
    const findings=catalog.findings.filter(f=>f.sources.includes(source.id));
    const pending=findings.filter(f=>f.state!=='pass').length;
    const haystack=[source.id,source.title,source.authority,source.edition,source.reference,...findings.map(f=>f.id)].join(' ').toLowerCase();
    return {source,findings,pending,haystack};
  }).filter(({source,haystack,pending})=>
    (!stage||source.stages.includes(stage))&&(!onlyOpen||pending>0)&&haystack.includes(text));
  return <section className="bfSources" aria-label="Standards register">
    <div className="bfContext">
      <strong>{catalog.jurisdiction} · {catalog.asOf||'No governing date'}</strong>
      <p>{catalog.profileInScope?'Selected profile is within the review window. Verify adoption with the authority.':'Code profile unconfirmed or outside the review window. Treat results as illustrative.'}</p>
      <small>{catalog.policy} · Source review {catalog.reviewedOn}</small>
    </div>
    <p>{catalog.notice} No result authorizes construction.</p>
    {!!catalog.unmapped.length&&<p role="alert">Unmapped findings require manual review · {catalog.unmapped.join(', ')}</p>}
    <div className="bfFilters">
      <label>Find a source or check
        <input className="control" type="search" aria-label="Find a source or check" placeholder="IN-16, R311, ISO, survey…" value={query} onChange={e=>search(e.target.value)}/>
      </label>
      <label>Project stage
        <select className="control" aria-label="Project stage" value={stage} onChange={e=>select(e.target.value)}>
          <option value="">All stages</option>
          {stages.map(s=><option key={s.name}>{s.name}</option>)}
        </select>
      </label>
    </div>
    <div className="bfOptions">
      <label><input type="checkbox" checked={onlyOpen} onChange={e=>toggle(e.target.checked)}/>Linked to open findings</label>
      <button className="textlink" onClick={()=>{search('');select('');toggle(false)}}>Reset filters</button>
    </div>
    <div className="bfOptions">
      <strong role="status">{rows.length} of {catalog.sources.length} references</strong>
      <button className="outline" onClick={()=>download('standards.json',JSON.stringify(catalog,null,2))}><Download/>Full register</button>
    </div>
    {rows.map(({source:s,findings,pending})=><details key={s.id}>
      <summary>
        <span><strong>{s.title}</strong><small>{s.id} · {s.kind} · {pending} open</small></span>
      </summary>
      <dl>
        <dt>Source</dt><dd>{s.authority} · {s.edition}<br/><a className="textlink" href={s.url} target="_blank" rel="noopener noreferrer">{s.reference}<ArrowUpRight/></a></dd>
        <dt>Use</dt><dd>{s.scope}</dd>
        <dt>Limits</dt><dd>{s.limitations}</dd>
        <dt>Evidence to obtain</dt><dd>{s.evidence}</dd>
        <dt>Stages</dt><dd>{s.stages.join(' · ')}</dd>
        <dt>Linked checks</dt><dd>{findings.length?findings.map(f=><span className="bfCheck" key={f.id}>{f.id} · {f.state}</span>):'No linked check in this design. Review the evidence independently.'}</dd>
      </dl>
    </details>)}
  </section>;
}
