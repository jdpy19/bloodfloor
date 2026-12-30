// BF-CHANGE. This validates traceability links, not the truth of a claim.
import assert from 'node:assert/strict';
const isText=v=>typeof v==='string'&&v.trim().length>0;
const list=v=>Array.isArray(v)&&v.length>0&&v.every(isText);
const isTest=path=>/^(?:test\/.*\.test\.mjs|.*\.test\.mjs|test-api\.mjs|regression\.mjs|test\/qa\/.*\.(?:py|mjs))$/.test(path);
const needsDecision=path=>!isTest(path)&&(
  /^(?:app|server|domain|drawings|engine|drizzle|scripts|public|deploy|assurance|\.github\/workflows)\//.test(path)||
  /\.(?:mjs|js|jsx|ts|tsx|css|wasm|blood|sh|sql|py|html)$/.test(path)||
  ['package.json','package-lock.json','.gitignore','.github/dependabot.yml'].includes(path)
)&&!/^assurance\/changes\/.*\.json$/.test(path)&&
  !['test/managed-fixture.mjs','test/scanner.mjs','tests-runtime.mjs','test/dom.mjs','public/dm-sans-LICENSE.txt'].includes(path);

// Preserve the evidence available at the last release. A later correction
// needs a dated entry of its own. Changing an old reason must never unlock edits.
export function recordPaths(changed,prior){
  const result=[];
  for(const path of changed){
    if(!path.startsWith('assurance/changes/'))continue;
    assert(!prior.has(path),'Historical change records are immutable. Append a new record for '+path);
    assert(/^assurance\/changes\/\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.json$/.test(path),'Use a dated change record for '+path);
    result.push(path);
  }
  return result;
}

export function checkTrace({decisions,standards,sources,paths,changed=[],records=[]}){
  const refs=new Map(Object.entries(sources)), links=new Map(), ids=new Set();
  const evidence=(name,tests)=>{
    assert(list(tests),'Missing tests for '+name);
    for(const test of tests)assert(paths.has(test)&&isTest(test),'Invalid verification path for '+name+' '+test);
  };
  for(const s of standards){
    assert(isText(s.id)&&!refs.has(s.id),'Duplicate or missing source ID');
    for(const field of ['authority','edition','reference','scope','limitations','evidence'])assert(isText(s[field]),'Missing '+s.id+' '+field);
    assert(list(s.stages)&&list(s.implementation),'Incomplete source links for '+s.id);
    for(const path of s.implementation)assert(paths.has(path),'Missing product implementation '+path);
    evidence(s.id,s.tests);
    refs.set(s.id,[s.edition,s.url]);
  }
  for(const [id,[edition,url]] of refs)assert(isText(edition)&&new URL(url).protocol==='https:','Invalid reference '+id);
  for(const d of decisions){
    assert(/^BF-[A-Z]+$/.test(d.id)&&!ids.has(d.id),'Duplicate or invalid decision '+d.id);
    ids.add(d.id);
    assert([d.concern,d.choice,d.residual].every(isText)&&list(d.files),'Incomplete decision '+d.id);
    assert(Object.keys(d.basis).length>0,'Missing standards for '+d.id);
    for(const [id,note] of Object.entries(d.basis))assert(refs.has(id)&&isText(note),'Unknown or unexplained reference '+id);
    evidence(d.id,d.tests);
    for(const path of d.files){
      assert(paths.has(path),'Missing decision file '+path);
      if(!links.has(path))links.set(path,[]);
      links.get(path).push(d.id);
    }
  }
  for(const path of paths)if(needsDecision(path))assert(links.has(path),'Unmapped implementation '+path);
  const edits=new Set();
  for(const row of records){
    const decision=decisions.find(d=>d.id===row.decision);
    assert(decision&&list(row.files)&&isText(row.reason)&&row.reason.trim().length>=24,'Incomplete change rationale');
    assert(list(row.tests)&&row.tests.every(test=>decision.tests.includes(test)),'Change needs evidence from '+decision.id);
    for(const file of row.files){
      assert(decision.files.includes(file),'Change record does not match decision for '+file);
      edits.add(file);
    }
  }
  for(const path of changed)if(needsDecision(path)&&paths.has(path)){
    assert(edits.has(path),'New assurance/changes record required for '+path);
  }
  return {refs,links};
}
