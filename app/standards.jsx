'use client';
import {useState} from 'react';
import {Download,ArrowUpRight} from 'lucide-react';
import {standardsReview,selectSources} from '../domain/standards.js';
import {stages} from '../domain/stages.js';
import {nativeView} from './native.jsx';

export default function Standards({review,download,initial}){
  const [query,search]=useState(initial),[stage,select]=useState(''),[onlyOpen,toggle]=useState(false);
  const catalog=standardsReview(review);
  const {sources,findings,...meta}=catalog;
  const rows=selectSources(catalog,query,stage,onlyOpen);
  return nativeView('standards_view',{
    meta,rows,query,stage,onlyOpen,total:sources.length,stages:stages.map(s=>s.name)
  },{
    search,stage:select,open:(_,arg,input)=>toggle(input.checked),
    reset:()=>{search('');select('');toggle(false)},
    download:()=>download('standards.json',JSON.stringify(catalog,null,2))
  },{download:<Download/>,arrow:<ArrowUpRight/>});
}
