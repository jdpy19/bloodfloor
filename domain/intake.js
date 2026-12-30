import {canonical,currentModel,withCoord} from './contract.js';
import {validateModel,modelTypes} from './model.js';
import {revisionDiff} from './blood.js';
import {basis} from './project.js';
import {checkProject} from './review.js';

// A full building import is an explicit human operation. The input object
// cannot supply the parcel, register, conclusions or approval state.
export async function inspectBuilding(d,input,verify){
  const incoming=validateModel(structuredClone(input)),before=currentModel(d);
  const ordered=Object.fromEntries(Object.keys(modelTypes).map(k=>[k,before[k]]));
  const changes=revisionDiff(2,ordered,incoming);
  if(!changes.length&&JSON.stringify(canonical(before))===JSON.stringify(canonical(incoming)))throw Error('This geometry is already loaded.');
  const updated=withCoord(d,{model:incoming});
  const result=checkProject(updated,await basis(updated),verify);
  return {updated,changes,result};
}
