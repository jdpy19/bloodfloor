'use client';
import React,{useRef,useState} from 'react';
import {Download} from 'lucide-react';
import {permitArchive,permitPreview} from '../domain/permit.js';

export default function PermitExport({d,hash,download,locked,lock}){
  const [status,progress]=useState(''),[error,warn]=useState(''),running=useRef(false);
  const {authority,files,rows}=permitPreview(d,hash);
  const omitted=rows.filter(r=>!r.path);
  const disabled=locked||!files.length||!hash||!!status;
  const save=async()=>{
    if(disabled||running.current)return;
    running.current=true;lock(true);warn('');progress('Preparing index…');
    try{
      const zip=await permitArchive(d,hash,{onProgress:(n,total)=>progress('Verifying '+n+' of '+total)});
      download('preliminary-permit.zip',zip,'application/zip');
    }catch(e){warn(e.message||'Unable to prepare this packet. Check your connection and try again.')}
    finally{lock(false);running.current=false;progress('')}
  };
  return <section className="wsBox" style={{overflowWrap:'anywhere'}}>
    <h3>Private permit packet</h3>
    <p>Download an unencrypted ZIP with a printable preliminary index and file hashes. Nothing is sent to the office.</p>
    {files.length?<><p><strong>Whole PDFs are included.</strong> Files are unchanged. Check every page for owner contacts, unrelated sheets and notes before sharing.</p>
      <ol>{files.map(f=><li key={f.id}>{disabled?f.name:<a className="textlink" href={'/api/files?id='+encodeURIComponent(f.id)+'&inline=1'} target="_blank" rel="noreferrer">{f.name}</a>} · {(f.size/1048576).toFixed(2)} MB · {f.digest.slice(0,10)}</li>)}</ol>
    </>:<p>{authority?'Link a sheet from a current PDF above.':'Select a supported office and link a current PDF.'}</p>}
    {!!omitted.length&&<p>Omitted from the enclosed files · {omitted.map(r=>r.category+(r.conditional?' (if applicable)':'')+' — '+r.status).join(' · ')}</p>}
    <button type="button" className="outline" disabled={disabled} onClick={save}><Download/><span aria-live="polite">{status||'Download permit ZIP'}</span></button>
    {error&&<p className="error" role="alert">{error}</p>}
  </section>
}
