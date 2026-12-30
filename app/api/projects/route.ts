import {env} from 'cloudflare:workers';
import {append,history,json,latest,list,owner,readJson,unavailable,validId,writeOK} from '../../db';
import {validate} from '../../../domain/project.js';
import {coord,canonical} from '../../../domain/contract.js';
import {fieldFiles} from '../../../domain/field.js';
import {load} from '../../../domain/verify.js';
import wasm from '../../../engine/fieldwork.wasm?module';

export const dynamic='force-dynamic';

export async function GET(req:Request) {
  try{
    const user=await owner(req);
    if(!user)return json({error:'Sign in to open projects.'},401);
    const query=new URL(req.url).searchParams;
    if(!query.size)return json(await list(user));
    const id=query.get('id');
    const raw=query.get('rev');
    const rev=Number(raw);
    if(!validId(id)||query.getAll('id').length!==1||
      [...query.keys()].some(k=>!['id','rev','history'].includes(k)||query.getAll(k).length>1)||
      (raw!==null&&(query.has('history')||!/^[1-9][0-9]*$/.test(raw)||!Number.isSafeInteger(rev))))
      return json({error:'Invalid project or revision.'},400);
    if(query.has('history'))return json(await history(user,id));
    const row=await latest(user,id,rev);
    return row?json(row):json({error:'Project revision unavailable.'},404);
  }catch(error){
    return unavailable(error);
  }
}

type Evidence={id:string,digest:string,type:string,size:number,name:string};
async function stored(user:string,ref:Evidence){
  if(/[\ud800-\udfff]/u.test(ref.name))return false;
  const file=await env.BUCKET!.head(user+'/'+ref.id);
  return file?.customMetadata?.digest===ref.digest && file.customMetadata.name===encodeURIComponent(ref.name)
    && file.size===ref.size && file.httpMetadata?.contentType===ref.type;
}

export async function POST(req:Request) {
  try{
    const user=await owner(req);
    if(!user||!writeOK(req))return json({error:'Sign in to save changes.'},403);
    const payload=await readJson(req,1500000);
    if(payload instanceof Response)return payload;
    const {id,base,reason}=payload;
    if(Object.keys(payload).length!==4||!Object.hasOwn(payload,'data')||!validId(id)||
        typeof base!=='number'||!Number.isSafeInteger(base)||base<0||base>=Number.MAX_SAFE_INTEGER||
        typeof reason!=='string'||reason.length>160||!reason.trim()||/[\u0000-\u001f\u007f]/.test(reason))
      return json({error:'Check project ID, revision and change summary.'},400);
    let data;
    try{
      data=validate(payload.data);
    }catch{
      return json({error:'Invalid project. Check the draft format, measurements and evidence.'},422);
    }
    const next=coord(data).field;
    if(base>0){
      const previous=await latest(user,id);
      if(!previous||previous.rev!==base)return json({error:'Save conflict. Open the latest revision.'},409);
      const old=coord(previous.data).field;
      for(const key of ['events','plans'] as const){
        if(JSON.stringify(canonical(old[key]))!==JSON.stringify(canonical(next[key].slice(0,old[key].length))))
          return json({error:'Preserve previously saved records. Append a new entry or superseding edition.'},422);
      }
    }
    const engine=await load(wasm);
    const review=engine(data);
    if(!review.lot.valid)return json({error:'Resolve crossing or repeated parcel edges before saving.'},422);
    const records:Record<string,{file:Evidence|null}>=data.records;
    const attachments=[...Object.entries(records),...fieldFiles(next).map(file=>['plan or log',{file}] as const)];
    for(const [milestone,r] of attachments){
      if(r.file&&!await stored(user,r.file))
        return json({error:'Missing or mismatched attachment for '+milestone+'. Replace or detach it from this draft.'},422);
    }
    const row=await append(user,id,base,data.name,reason,JSON.stringify(data));
    return row?json(row,201):json({error:'This project changed in another tab. Export your draft, then reopen the latest saved revision.'},409);
  }catch(error){
    return unavailable(error);
  }
}
