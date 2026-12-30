import {officeFor,documentReview} from './review.js';
import {basis} from './project.js';
import {fieldArchivePath,fieldDay,validateField} from './field.js';
import {verifiedArchive} from './fieldArchive.js';

// Build the list from authority categories, not every document in the model.
// Never include a superseded plan, a broken page link or a stale fingerprint.
export function permitPreview(d,hash){
  const office=officeFor(d.jurisdiction);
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
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
function transmittal({authority,link,rows,files},hash){
  const numbers=new Map(files.map((file,i)=>[fieldArchivePath(file),i+1]));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
  <title>Preliminary permit index</title><style>
  body{max-width:56rem;margin:3rem auto;padding:0 1rem;color:#163933;font:16px/1.5 system-ui;overflow-wrap:anywhere}
  h1,h2{font-family:Georgia;break-after:avoid}b{color:#944523}a{color:#186754}table{width:100%;border-collapse:collapse;text-align:left}
  td,th{border-bottom:1px solid #c9d9d4;padding:.35rem 0}td:first-child{width:55%}tr,p{break-inside:avoid}
  @media print{body{font-size:10pt;margin:0;padding:0}@page{margin:.62in}}</style></head>
  <body><b>Private · Preliminary · No submission or approval</b><h1>Permit packet index</h1>
  <p>${escape(authority)} · ${fieldDay()}<br>Design · <code>${hash}</code></p>
  <p>Check the current residential requirements, scope, signatures and editions with the office. A link records one selected sheet. Each enclosed PDF contains every page and may contain sensitive information. Review all pages before sharing.</p>
  <p>Office checklist · <a rel="noreferrer" href="${escape(link)}">${escape(link)}</a></p>
  <table><thead><tr><th>Document</th><th>Selected sheet or omission</th></tr></thead><tbody>
  ${rows.map(row=>`<tr><td>${escape(row.category)}${row.conditional?' · If applicable':''}</td><td>${row.path?`<a href="${row.path}#page=${row.page}">PDF ${numbers.get(row.path)} · ${escape(row.code)} · p. ${row.page}</a>`:`<b>${row.status}</b>`}</td></tr>`).join('')}
  </tbody></table><h2>Original PDF files</h2>
  ${files.map((file,i)=>`<p><a href="${fieldArchivePath(file)}">PDF ${i+1} · ${fieldArchivePath(file)}</a> · ${file.size} bytes<br>SHA-256 · <code>${file.digest}</code></p>`).join('')}
  <p>File checks compare the enclosed bytes to the recorded digests. Verify authenticity and completeness separately.</p></body></html>`;
}
export async function permitArchive(d,hash,options){
  const snapshot=structuredClone(d),preview=permitPreview(snapshot,hash);
  if(!preview.files.length)throw Error('Link at least one current PDF to the selected office.');
  if(await basis(snapshot)!==hash)throw Error('The design changed. Wait for the review to update and check the sheet links.');
  return verifiedArchive(preview.files,hash,transmittal(preview,hash),options);
}
