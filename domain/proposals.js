import {propose,delta,basis,fields} from './project.js';
import {canonical,currentModel,proposeObjects} from './contract.js';
import {checkProject} from './review.js';

export async function previewProposal(d,project,base,input,verify){
  const design=await basis(d);
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==4||input.project!==project||input.base!==base||input.design!==design||
      (Object.hasOwn(input,'changes')===Object.hasOwn(input,'objects')))throw Error('Use the current project, base revision and design digest with either changes or objects.');
  const custom=Object.hasOwn(input,'objects');
  const updated=custom?proposeObjects(d,input.objects):propose(d,input.changes);
  const changes=[];
  if(custom){
    const before=currentModel(d),after=currentModel(updated);
    for(const [kind,items] of Object.entries(before)){
      if(!Array.isArray(items))continue;
      for(const [i,item] of items.entries())for(const [key,value] of Object.entries(item)){
        const next=after[kind][i][key];
        if(next!==value)changes.push({key:kind+'.'+item.id+'.'+key,before:value,after:next,unit:''});
      }
    }
  }else for(const t of delta(d,updated))changes.push({...t,key:fields[t.key][0],unit:fields[t.key][1]});
  if(!changes.length)throw Error('The proposal has no changes.');
  const result=checkProject(updated,await basis(updated),verify);
  const previous=checkProject(d,design,verify);
  const states=new Map(previous.checks.map(c=>[c.id,c.state]));
  const effects=result.checks.filter(c=>states.get(c.id)!==c.state).map(c=>({id:c.id,before:states.get(c.id)||'new',after:c.state}));
  for(const c of previous.checks)if(!result.checks.some(n=>n.id===c.id))effects.push({id:c.id,before:c.state,after:'removed'});
  return {updated,changes,result,effects,proposal:canonical(input)};
}
