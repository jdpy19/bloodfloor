import {validateInputs} from './inputLog.js';
import {validate} from './project.js';
import {validateDevelopment} from './development.js';

// BF-DEVELOPMENT. A parent holds a plan and its links. A house may
// still contain a legacy sketch. Never infer its type from the sketch.
export function developmentProject(development){
  return {kind:'development',name:development.name,development};
}

export function validateStoredProject(data){
  if(data?.kind!=='development')return validate(data);
  validateInputs(data);
  const keys=['kind','name','development',...(data.inputs?['inputs']:[])];
  if(![null,Object.prototype].includes(Object.getPrototypeOf(data))||
    Object.keys(data).length!==keys.length||!keys.every(key=>Object.hasOwn(data,key))||
    data.name!==validateDevelopment(data.development).name)
    throw Error('Expected a development and its matching name.');
  return data;
}

export function linkedHouses(parent){
  return parent.development.features
    .filter(feature=>feature.kind==='lot'&&feature.project!==null)
    .map(lot=>lot.project);
}
