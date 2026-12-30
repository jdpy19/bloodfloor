'use client';
import {useRef,useState} from 'react';
import {Download} from 'lucide-react';
import {nativeView} from './native';
import {permitArchive,permitPreview} from '../domain/permit.js';

export default function PermitExport({d,hash,download,locked,lock}){
  const [status,progress]=useState(''),[error,warn]=useState(''),running=useRef(false);
  const {authority,files,rows}=permitPreview(d,hash);
  const save=async()=>{
    if(running.current)return;
    running.current=true;lock(true);warn('');progress('Preparing index…');
    try{
      const zip=await permitArchive(d,hash,{onProgress:(n,total)=>progress('Verifying '+n+' of '+total)});
      download('preliminary-permit.zip',zip,'application/zip');
    }catch(e){warn(e.message||'Unable to prepare this packet. Check your connection and try again.')}
    finally{lock(false);running.current=false;progress('')}
  };
  return nativeView('packet_view',{files,rows,authority,locked,design:!!hash,status,error},
    {save},{download:<Download/>});
}
