import {escapeMarkup as esc} from './markup.js';
import {appendField} from '../domain/field.js';
export function reviewRequest(project,base,r){
  const id={format:'fieldwork-comment/1',project,base,design:r.design};
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"><title>Fieldwork · Request for review</title>
<style>body{max-width:840px;margin:auto;padding:28px;color:#183630;font:16px/1.45 system-ui;overflow-wrap:anywhere}label{display:block;font-weight:bold}input,textarea,button{display:block;width:100%;box-sizing:border-box;margin:6px 0 14px;border:1px solid #66877a;border-radius:5px;padding:10px;font:inherit}button{background:#155343;color:white;cursor:pointer}article{padding:.8em 0;border-top:1px solid #ccc}p{margin:.4em 0 1em}small{color:#526261}@media print{form{display:none}article{break-inside:avoid}}</style>
<h1>Design review · Rev. ${esc(base)}</h1><p>Preliminary findings, no release or approval. Review with the matching drawings. Return the downloaded comment file to the project owner. The sender’s identity is unverified.</p>
<small>Project ${esc(project)} · Design ${esc(r.design)}</small>
<form data-context="${esc(JSON.stringify(id))}"><h2>Return a comment</h2><label>Reviewer<input required name="author" maxlength="120" pattern=".*\\S.*"></label><label>Sheet or finding<input required name="title" maxlength="130"></label><label>Issue or recommendation<textarea rows="4" required name="note" minlength="3" maxlength="2000"></textarea></label><button>Download comment</button></form>
<h2>Checks requiring attention</h2>${r.checks.filter(c=>c.state!=='pass').map(c=>`<article><small>${esc(c.group)} · ${esc(c.id)} · ${esc(c.state)}</small><br><b>${esc(c.title)}</b><p>${esc(c.detail)}</p>${esc(c.ref)}</article>`).join('')}
<script>document.querySelector('form').onsubmit=function(e){e.preventDefault();const a=document.createElement('a');const comment=Object.assign(JSON.parse(this.dataset.context),Object.fromEntries(new FormData(this)));a.href=URL.createObjectURL(new Blob([JSON.stringify(comment)],{type:'application/json'}));a.download='review-comment.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}</script></html>`;
}
export function receiveComment(project,base,hash,field,input){
  if(!input||Object.keys(input).sort().join(',')!=='author,base,design,format,note,project,title'||input.format!=='fieldwork-comment/1'||input.project!==project||input.base!==base||input.design!==hash)throw Error('Use a review response for this saved project revision and design.');
  return appendField(field,hash,{kind:'review',title:input.title,owner:input.author,note:input.note,status:'open',reference:'Imported comment · Unverified author · Rev '+base});
}
