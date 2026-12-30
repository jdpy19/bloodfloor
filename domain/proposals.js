import {blood,text,revisionDiff} from './blood.js';
import {propose,delta,basis,fields} from './project.js';
import {canonical,currentModel,proposeObjects} from './contract.js';
import {checkProject} from './review.js';

export function matchesRevision(input,id){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==4)return false;
  // Keep nested edits outside the identity comparison. The model and
  // parameter validators check their shape before applying a preview.
  const packet={project:input.project,base:input.base,design:input.design};
  if(Object.hasOwn(input,'changes'))packet.changes=true;
  if(Object.hasOwn(input,'objects'))packet.objects=true;
  return text(JSON.stringify([id,packet]),blood().revision_envelope);
}

export async function previewProposal(d,project,base,input,verify){
  const design=await basis(d);
  if(!matchesRevision(input,{project,base,design}))throw Error('Use the current project, base revision and design digest with either changes or objects.');
  const custom=Object.hasOwn(input,'objects');
  const updated=custom?proposeObjects(d,input.objects):propose(d,input.changes);
  const changes=custom?revisionDiff(1,currentModel(d),currentModel(updated)):
    delta(d,updated).map(t=>({...t,key:fields[t.key][0],unit:fields[t.key][1]}));
  if(!changes.length)throw Error('The proposal has no changes.');
  const result=checkProject(updated,await basis(updated),verify);
  const previous=checkProject(d,design,verify);
  const states=report=>report.checks.map(({id,state})=>({id,state}));
  const effects=revisionDiff(3,states(previous),states(result));
  return {updated,changes,result,effects,proposal:canonical(input)};
}
