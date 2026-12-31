import {reviewOffice} from '../domain/site.js';
import {describe} from '../domain/blood.js';
import {observations,projectDay} from '../domain/project.js';
import {progress,stages} from '../domain/stages.js';

// BF-FIELD. The host normalizes HTTPS links with the browser URL parser.
// Keep credentials, storage URLs and the original files outside the report.
function source(value){
  if(typeof value!=='string'||!value.startsWith('https://'))return '';
  try{
    const url=new URL(value);
    return url.username||url.password?'':url.href;
  }catch{return ''}
}
export function handover(d,rev,report,hash){
  const {name,location,notes,records}=d;
  const jurisdiction=reviewOffice(d);
  const meta={name,location,jurisdiction,notes,rev:String(rev),date:projectDay(),policy:report.policy,hash};
  const checks=report.checks.map(({id,state,title,detail,ref,url})=>({id,state,title,detail,ref,url:source(url)}));
  return describe('turnover_report',[meta,progress(d,hash,report),stages,records,observations,checks]);
}
