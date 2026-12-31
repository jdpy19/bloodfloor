import {describe} from './blood.js';
import {officeFor,documentReview} from './review.js';
import {reviewOffice} from './site.js';
import {basis} from './project.js';
import {fieldArchivePath,fieldDay,validateField} from './field.js';
import {verifiedArchive} from './fieldArchive.js';

// Build the list from authority categories, not every document in the model.
// Never include a superseded plan, a broken page link or a stale fingerprint.
export function permitPreview(d,hash){
  const office=officeFor(reviewOffice(d));
  if(!office)return {files:[],rows:[]};
  validateField({plans:d.work?.field?.plans||[],events:[]});
  const files=[];
  const rows=documentReview(d,office,hash).map(({category,conditional,file,include,sheet})=>{
    const status=['Missing link','Missing sheet','Superseded','Stale design','Included'][file];
    if(include)files.push(sheet.plan.file);
    if(!sheet)return {category,conditional,status};
    return {category,conditional,status,path:fieldArchivePath(sheet.plan.file),page:sheet.page.page,code:sheet.page.code};
  });
  return {authority:d.jurisdiction,link:office.link,rows,files};
}
function transmittal({authority,link,rows,files},hash){
  const entries=files.map(f=>[fieldArchivePath(f),f.size,f.digest]);
  return describe('permit_transmittal',[authority,link,fieldDay(),hash,rows,entries]);
}
export async function permitArchive(d,hash,options){
  const snapshot=structuredClone(d),preview=permitPreview(snapshot,hash);
  if(!preview.files.length)throw Error('Link at least one current PDF to the selected office.');
  if(await basis(snapshot)!==hash)throw Error('The design changed. Wait for the review to update and check the sheet links.');
  return verifiedArchive(preview.files,hash,transmittal(preview,hash),options);
}
