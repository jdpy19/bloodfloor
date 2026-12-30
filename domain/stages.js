import {blood,text,render} from './blood.js';
import stages from './stages.json' with {type:'json'};
export {stages};

// BF-HISTORY. Keep attachments and user notes outside the register wire.
export function progress(data,hash,{checks}){
  const records=Object.fromEntries(Object.entries(data.records).map(([id,r])=>[id,[+!!r.blocked,+(r.basis===hash)]]));
  const packet=JSON.stringify([stages,records,checks.map(c=>[c.id,c.state])]);
  return JSON.parse(text(packet,(p,n)=>render((q,m)=>{
    const size=blood().history_progress(p,n,q,m);
    if(size<=0)throw Error('Invalid stage register.');
    return size;
  })));
}
