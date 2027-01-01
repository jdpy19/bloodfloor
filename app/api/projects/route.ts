import {env} from 'cloudflare:workers';
import {append,problem,engine,history,units,json,latest,list,owner,ownsHouses,readJson,unavailable,validId,writeOK} from '../../db';
import {linkedHouses,validateStoredProject} from '../../../domain/developmentProject.js';
import {coord,canonical} from '../../../domain/contract.js';
import {blood,text,vector} from '../../../domain/blood.js';
import {fieldFiles} from '../../../domain/field.js';

export const dynamic='force-dynamic';

export async function GET(req:Request) {
  try{
    const user=await owner(req);
    if(!user)return problem('open');
    const query=new URL(req.url).searchParams;
    const id=query.get('id');
    const rev=text(query.get('rev')??'',(p,n)=>blood().service_query(query.size,validId(id),query.getAll('id').length,
      query.getAll('history').length,query.getAll('rev').length,p,n));
    if(rev===-3)return json(await list(user));
    if(rev===-1)return problem('query');
    if(rev===-2)return json(await history(user,id!));
    const row=await latest(user,id!,rev);
    return row?json(row):problem('revision');
  }catch(error){
    return unavailable(error);
  }
}

const numeric=(value:unknown)=>typeof value==='number'?value:NaN;
type Evidence={id:string,digest:string,type:string,size:number,name:string};
async function stored(user:string,ref:Evidence){
  if(/[\ud800-\udfff]/u.test(ref.name))return false;
  const file=await env.BUCKET!.head(user+'/'+ref.id);
  return !!blood().store_evidence(ref.size,numeric(file?.size),file?.customMetadata?.digest===ref.digest,
    file?.customMetadata?.name===encodeURIComponent(ref.name),file?.httpMetadata?.contentType===ref.type);
}

export async function POST(req:Request) {
  try{
    const user=await owner(req);
    if(!user||!writeOK(req))return problem('save');
    const payload=await readJson(req,blood().service_limit(2));
    if(payload instanceof Response)return payload;
    const {id,base,reason}=payload as {id:string,base:number,reason:string};
    const ok=typeof reason==='string'&&vector(units(reason.slice(0,161)),(p,n)=>blood().service_change(Object.keys(payload).length,
      Object.hasOwn(payload,'data'),validId(id),numeric(base),p,n));
    if(!ok)return problem('change');
    let data;
    try{
      data=validateStoredProject(payload.data);
    }catch{
      return problem('draft');
    }
    const previous=base>0?await latest(user,id):null;
    if(base>0&&!blood().service_revision(base,numeric(previous?.rev)))return problem('conflict');
    // BF-HISTORY. A type change could discard evidence or turn a linked
    // house into a nested development. Start a new project instead.
    if(previous&&previous.data.kind!==data.kind)return problem('history');
    // BF-INPUT. Revisions can supersede a reviewed value but cannot
    // rewrite its original reference or borrow a different owner's file.
    const prior=previous?.data.inputs??[],inputs=data.inputs??[];
    if(JSON.stringify(canonical(inputs.slice(0,prior.length)))!==JSON.stringify(canonical(prior)))return problem('history');
    for(const input of inputs.slice(prior.length)){
      if(input.file&&!await stored(user,input.file))return problem('attachment','source document');
    }
    if(data.kind==='development'){
      if(!await ownsHouses(user,linkedHouses(data)))return problem('draft');
    }else{
      const next=coord(data).field;
      if(previous){
        const old=coord(previous.data).field;
        if(!text(JSON.stringify(canonical([old,next])),blood().revision_history))
          return problem('history');
      }
      const review=engine(data);
      if(!review.lot.valid)return problem('boundary');
      const records:Record<string,{file:Evidence|null}>=data.records;
      const attachments=[...Object.entries(records),...fieldFiles(next).map(file=>['plan or log',{file}] as const)];
      for(const [milestone,r] of attachments){
        if(r.file&&!await stored(user,r.file))
          return problem('attachment',milestone);
      }
    }
    const row=await append(user,id,base,data.name,reason,JSON.stringify(data));
    return row?json(row,201):problem('race');
  }catch(error){
    return unavailable(error);
  }
}
