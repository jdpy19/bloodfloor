'use client';
import {useState} from 'react';
import {nativeView} from './native';
import {coord,withCoord,currentModel} from '../domain/contract.js';

function Entry({previous,save,remove}){
  const [type,choose]=useState(previous?.type||'flat');
  const [reference,source]=useState(previous?.reference||'');
  const [readings,set]=useState(previous?.window||['','','']);
  return nativeView('zone_entry',{type,reference,readings,previous:!!previous},{
    type:choose,reference:source,remove,
    measure:(v,i)=>set(readings.map((n,j)=>j===i?v:n)),
    submit:e=>{
      e.preventDefault();
      save({type,reference:reference.trim(),window:type==='bedroom'?readings.map(v=>v===''||v===null?null:Number(v)):null});
    }
  });
}

export default function Zones({d,edit,r,hash}){
  const [selected,pick]=useState('');
  const zones=currentModel(d).spaces,w=coord(d),rooms=w.code.rooms||{};
  const zone=zones.find(z=>z.id===selected)||zones[0];
  if(!zone)return null;
  const previous=rooms[zone.id];
  function change(data){
    const next={...rooms};
    if(!data)delete next[zone.id];
    else next[zone.id]={...data,basis:hash};
    edit(withCoord(d,{code:{...w.code,rooms:next}}));
  }
  return nativeView('zone_view',{zones,checks:r.code.checks,selected:zone.id},{pick},{
    entry:<Entry key={zone.id+JSON.stringify(previous)} previous={previous} save={change} remove={()=>change(null)}/>
  });
}
