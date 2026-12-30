import {escapeMarkup as esc} from './markup.js';
import {observations} from '../domain/project.js';
import {progress,stages} from '../domain/stages.js';
import {projectDay} from '../domain/project.js';
const label={open:'Missing',recorded:'On file',outdated:'Recheck',blocked:'Open issue',pass:'Passed',fail:'Failed',unknown:'Missing input',review:'Review',unimplemented:'Manual check'};
export function handover(d,rev,report,hash){
  const log=progress(d,hash,report);
  const status=s=>{
    const state=Object.hasOwn(label,s)?s:'unknown';
    return '<b class="'+state+'">'+label[state]+'</b>';
  };
  function source(value){
    if(typeof value!=='string'||!value.startsWith('https://'))return '';
    try{
      const url=new URL(value);
      if(url.username||url.password)return '';
      return ' · <a rel="noreferrer" href="'+esc(url.href)+'">Source</a>';
    }catch{return ''}
  }
  const row=({id,title,role,state})=>{
    const r=d.records[id];
    const task=stages.flatMap(s=>s.tasks).find(t=>t.id===id);
    return '<section><h3>'+status(state)+esc(title)+'</h3><small>'+esc(role)+(r?' · '+esc(r.by)+' · '+esc(r.date)+(r.basis!==hash?' · DIFFERENT DESIGN':''):'')+'</small><p>'+esc(r?.note||task.detail)+'</p>'+
      (r?.values?'<p>'+Object.entries(r.values).map(([k,v])=>esc(observations[id].values[k][0])+' · '+esc(v??'Unknown')).join('<br>')+'</p>':'')+
      (r?.readings?'<p>Reported risers in inches · '+r.readings.risers.map(esc).join(', ')+'<br>Reported treads in inches · '+r.readings.treads.map(esc).join(', ')+'</p>':'')+
      (r?.file?'<small>Attachment · '+esc(r.file.name)+' · SHA-256 '+esc(r.file.digest)+'</small>':'')+'</section>';
  };
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;"><title>'+esc(d.name)+' | Private project report</title><style>body{max-width:52rem;margin:auto;padding:2rem;font:16px/1.45 system-ui;color:#183332;overflow-wrap:anywhere}h1,h2{font-family:Georgia}h2{margin-top:2rem;color:#075747;break-after:avoid}h3,p{margin:.3rem 0}p{white-space:pre-wrap}small{color:#536664}section{padding:.8rem 0;border-top:1px solid #cdddde;break-inside:avoid}b{margin-right:.8rem;font:600 .9rem system-ui;color:#79501d}.blocked,.fail,.outdated,strong{color:#97311f}.recorded,.pass{color:#186250}@media print{body{padding:0;font-size:10pt}h2{margin-top:1rem}@page{margin:.65in}}</style><body><strong>Private record · Concept only · No approval for construction or occupancy</strong><h1>'+esc(d.name)+'</h1><p>'+esc(d.location)+' · '+esc(d.jurisdiction)+'</p><small>Revision '+esc(rev)+' · '+projectDay()+' · '+esc(report.policy)+'<br>Design SHA-256 '+esc(hash)+'</small><p>'+esc(d.notes)+'</p><h2>Outstanding work</h2><p>'+log.outstanding+' outstanding records including '+log.blocked.length+' open issues and '+log.stale.length+' to recheck. '+log.failed.length+' failed checks. '+log.pending.length+' checks need input or professional review.</p>'+
    (log.next?'<p>Next record · '+esc(log.next.title)+' · '+esc(log.next.role)+'</p>':'')+
    '<p>Records are supplied by the user. Confirm signatures, dates, superseded drawings and outstanding conditions against originals. File contents are kept separately.</p>'+
    log.states.map(s=>'<h2>'+esc(s.name)+' · '+s.recorded+' of '+s.entries.length+' on file</h2>'+s.entries.map(row).join('')).join('')+
    '<h2>Limited verification</h2>'+report.checks.map(c=>'<section><h3>'+status(c.state)+esc(c.title)+'</h3><p>'+esc(c.detail)+'</p><small>'+esc(c.id)+' · '+esc(c.ref)+source(c.url)+'</small></section>').join('')+'</body></html>';
}
