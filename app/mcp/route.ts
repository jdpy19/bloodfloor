import {json,latest,list,owner,readJson,engine} from '../db';
import {designFields as fields,delta,propose,starter,basis,recordState,tasks} from '../../domain/project.js';
import {blood,describe,text,render} from '../../domain/blood.js';
import {reviewOffice} from '../../domain/site.js';
import {stages} from '../../domain/stages.js';
import {currentModel} from '../../domain/contract.js';
import {modelTypes} from '../../domain/model.js';
import {checkProject,publicReview} from '../../domain/review.js';
import {previewProposal} from '../../domain/proposals.js';

export const dynamic='force-dynamic';
export async function POST(req:Request){
  const body=await readJson(req,blood().service_limit(3));
  if(body instanceof Response)return body;
  // JSON would silently turn a non-finite number into a nullable field.
  // Preserve its invalidity for ID and proposal validation.
  const raw=JSON.stringify(body,(_,v)=>typeof v==='number'&&!Number.isFinite(v)?[]:v);
  const {id,op,args,sample}=JSON.parse(text(raw,(p,n)=>render((o,m)=>blood().agent_request(p,n,o,m))));
  const reply=(data:unknown=null,action=op)=>json(JSON.parse(describe('agent_reply',{id,op:action,data})));
  if(op==='catalog')return reply({fields,collections:Object.keys(modelTypes)});
  if(['discover','invalid','unknown_method'].includes(op))return reply();
  try{
    const user=await owner(req);
    if(!user)return reply(null,'denied');
    // BF-AGENT. These read and preview tools only accept house designs.
    if(!args)return op==='project_list'?reply((await list(user)).filter(row=>row.kind==='house')):reply();
    const {project,changes,objects}=args;
    const row=sample?{rev:0,data:starter()}:await latest(user,project);
    if(!row||row.data.kind==='development')return reply(null,'missing');
    const d=row.data,design=await basis(d),identity={project,base:row.rev,design};
    const review=(data:typeof d,hash:string)=>publicReview(checkProject(data,hash,engine));
    const custom=!!d.work?.model;
    if(op==='building_model')return reply({...identity,building:currentModel(d),custom,fields:modelTypes});
    if(op==='coordination_review')return reply({...identity,jurisdiction:reviewOffice(d),review:review(d,design)});
    if(op==='building_propose'){
      const result=await previewProposal(d,project,row.rev,{...identity,objects},engine);
      return reply({proposal:result.proposal,diff:result.changes,effects:result.effects,summary:result.result.summary,checks:result.result.checks});
    }
    const next=op==='design_propose'?propose(d,changes):d;
    const hash=await basis(next);
    const draft={...identity,revision:row.rev,model:d.p,custom,changes,diff:delta(d,next)};
    if(custom)return reply({...draft,verification:review(next,hash)});
    return reply({...draft,jurisdiction:reviewOffice(next),parameters:fields,
      evidence:tasks.map(id=>({id,state:recordState(next,id,hash)})),stages:stages.map(s=>[s.name,s.tasks.map(t=>t.id)]),
      before:engine(d,design).checks,verification:engine(next,hash)});
  }catch{
    return reply(null,'retry');
  }
}
