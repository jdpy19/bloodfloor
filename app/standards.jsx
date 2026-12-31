'use client';
import {useState} from 'react';
import {Download,ArrowUpRight} from 'lucide-react';
import {standardsReview,selectSources,selectRegulations,regulations as library} from '../domain/standards.js';
import {stages} from '../domain/stages.js';
import {nativeView} from './native.jsx';

export default function Standards({review,download,initial}){
  const [query,search]=useState(initial),[stage,select]=useState(''),[onlyOpen,toggle]=useState(false);
  const [all,showAll]=useState(false);
  const [codes,browse]=useState(false),[office,choose]=useState(''),[term,find]=useState('');
  const catalog=standardsReview(review);
  const {sources,findings,regulations,...meta}=catalog;
  const index=all?library:regulations;
  const rows=codes?selectRegulations(index,term,office,meta.asOf):selectSources(catalog,query,stage,onlyOpen);
  return nativeView('standards_view',{
    meta,rows,codes,office,all,offices:[...new Set(index.documents.map(s=>s.jurisdiction))],
    query:codes?term:query,stage,onlyOpen,total:sources.length,stages:stages.map(s=>s.name)
  },{
    search:codes?find:search,stage:select,open:(_,arg,input)=>toggle(input.checked),
    browse:()=>browse(!codes),office:choose,
    all:()=>{showAll(!all);choose('');find('')},
    reset:codes?()=>{find('');choose('')}:()=>{search('');select('');toggle(false)},
    catalog:()=>download('regulations.json',JSON.stringify(library,null,2)),
    download:()=>download('standards.json',JSON.stringify(catalog,null,2))
  },{download:<Download/>,arrow:<ArrowUpRight/>,external:<ArrowUpRight/>});
}
