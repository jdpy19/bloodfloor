'use client';
import {useState} from 'react';
import {Download,ArrowUpRight} from 'lucide-react';
import {standardsReview,selectSources,selectRegulations} from '../domain/standards.js';
import {stages} from '../domain/stages.js';
import {nativeView} from './native.jsx';

export default function Standards({review,download,initial}){
  const [query,search]=useState(initial),[stage,select]=useState(''),[onlyOpen,toggle]=useState(false);
  const [codes,browse]=useState(false),[office,choose]=useState(''),[term,find]=useState('');
  const catalog=standardsReview(review);
  const {sources,findings,regulations,...meta}=catalog;
  const rows=codes?selectRegulations(regulations,term,office,meta.asOf):selectSources(catalog,query,stage,onlyOpen);
  return nativeView('standards_view',{
    meta,rows,codes,office,offices:[...new Set(regulations.documents.map(s=>s.jurisdiction))],
    query:codes?term:query,stage,onlyOpen,total:sources.length,stages:stages.map(s=>s.name)
  },{
    search:codes?find:search,stage:select,open:(_,arg,input)=>toggle(input.checked),
    browse:()=>browse(!codes),office:choose,
    reset:codes?()=>{find('');choose('')}:()=>{search('');select('');toggle(false)},
    catalog:()=>download('regulations.json',JSON.stringify(regulations,null,2)),
    download:()=>download('standards.json',JSON.stringify(catalog,null,2))
  },{download:<Download/>,arrow:<ArrowUpRight/>,external:<ArrowUpRight/>});
}
