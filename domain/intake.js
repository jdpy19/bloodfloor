import {canonical,currentModel,withCoord} from './contract.js';
import {validateModel,modelTypes} from './model.js';
import {basis} from './project.js';
import {checkProject} from './review.js';

// A full building import is an explicit human operation. The input object
// cannot supply the parcel, register, conclusions or approval state.
export async function inspectBuilding(d,input,verify){
  const incoming=validateModel(structuredClone(input)),before=currentModel(d);
  const changes=[];
  for(const kind of Object.keys(modelTypes)){
    const prev=new Map(before[kind].map(o=>[o.id,o]));
    for(const o of incoming[kind]){
      const old=prev.get(o.id);
      if(!old)changes.push({kind,id:o.id,action:'add',properties:[]});
      else{
        const properties=Object.keys(old).filter(key=>old[key]!==o[key]).map(key=>({key,before:old[key],after:o[key]}));
        if(properties.length)changes.push({kind,id:o.id,action:'edit',properties});
      }
      prev.delete(o.id);
    }
    for(const id of prev.keys())changes.push({kind,id,action:'remove',properties:[]});
  }
  if(!changes.length&&JSON.stringify(canonical(before))===JSON.stringify(canonical(incoming)))throw Error('This geometry is already loaded.');
  const updated=withCoord(d,{model:incoming});
  const result=checkProject(updated,await basis(updated),verify);
  return {updated,changes,result};
}
