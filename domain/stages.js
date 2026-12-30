import {blood,vector,outVector} from './blood.js';
import {recordState,recordStates} from './project.js';
import stages from './stages.json' with {type:'json'};
export {stages};

// BF-HISTORY. Blood returns ordered positions into the stage and review
// lists so references and user-entered text can stay with the caller.
export function progress(data, hash, {checks}) {
  const states=stages.map(({name,tasks},stage)=>({stage,name,
    entries:tasks.map(({id,title,role})=>({id,title,role,state:recordState(data,id,hash)}))}));
  const all=states.flatMap(s=>s.entries.map(t=>({...t,stage:s.stage})));
  const start=6+states.length,results=start+2*all.length;
  const out=vector(all.map(t=>recordStates.indexOf(t.state)),(a,n)=>
    vector(states.map(s=>s.entries.length),(b,m)=>
      vector(checks.map(c=>['pass','fail'].indexOf(c.state)),(c,k)=>
        outVector(results+2*k,(o,z)=>{
          if(!blood().history_progress(a,n,b,m,c,k,o,z))throw Error('Invalid stage register.');
        }))));
  const [next,outstanding,holds,old,fail,other]=out;
  states.forEach((s,i)=>s.recorded=out[6+i]);
  const entries=(first,n)=>out.slice(first,first+n).map(i=>all[i]);
  const ids=(first,n)=>out.slice(first,first+n).map(i=>checks[i].id);
  return {approval:!!blood().rule_release(),states,blocked:entries(start,holds),stale:entries(start+all.length,old),
    outstanding,next:all[next]??null,failed:ids(results,fail),pending:ids(results+checks.length,other)};
}
