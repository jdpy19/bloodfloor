'use client';
import {nativeView} from './native.jsx';
import {useMemo,useRef,useState} from 'react';
import {modelEdit} from '../domain/model.js';
import {modelDxf} from '../drawings/model-cad.js';
import {modelSheets,documentSet} from '../drawings/documents.js';

export default function ModelEditor({model,onChange,report,download,identity,importModel,focus,initialSheet='A101'}){
  const sheets=useMemo(()=>modelSheets(model,identity),[model,identity]);
  const viewport=useRef(null);
  const [code,setCode]=useState(initialSheet),[zoom,setZoom]=useState(100);
  const [editor,setEditor]=useState(focus??{kind:'walls',id:''}),[error,setError]=useState('');
  const index=Math.max(0,sheets.findIndex(s=>s.code===code)),sheet=sheets[index];
  const status=useMemo(()=>modelEdit(model,editor,'view'),[model,editor]);
  function show(i){setCode(sheets[i].code);setZoom(100);viewport.current?.scrollTo(0,0)}
  function act(action,key,value){
    try{
      const next=modelEdit(model,editor,action,key,value);
      if(next.ignored)return;
      if(next.error)throw Error(next.error);
      if(next.model)onChange(next.model);
      setEditor(next.editor);
      setError('');
    }catch(err){setError(err.message)}
  }
  const actions=Object.fromEntries(['collection','object','add','duplicate','delete','remove','cancel'].map(action=>
    [action,key=>act(action,key)]));
  function pick(e){act('pick',e.target.closest('[data-entity]')?.dataset.entity)}
  // BF-UI. Keep validated drawing markup and private browser callbacks local.
  // Blood receives only sheet labels, the editing state and the model data.
  return nativeView('model_view',{
    model,kind:editor.kind,index,zoom,error,...status,
    sheets:sheets.map(({code,title})=>({code,title})),checks:report.checks,
    canImport:!!importModel
  },{
    import:importModel,
    model:()=>download('building.json',JSON.stringify(model,null,2),'application/json'),
    sheet:()=>download(sheet.code+'.svg',sheet.svg,'image/svg+xml'),
    cad:()=>download('building-plans.dxf',modelDxf(model),'application/dxf'),
    offline:()=>download('model-study.html',documentSet(model,identity),'text/html'),
    ...actions,show,zoom:setZoom,edit:(value,key)=>act('edit',key,value),
    submit:e=>{e.preventDefault();act('submit')}
  },{
    highlight:<style>{status.saved&&!status.adding?'.modelEditor .meViewport [data-entity="'+status.saved+'"]>*:not(text){stroke:#c66332;stroke-width:2.6px}':''}</style>,
    viewport:<div ref={viewport} className="meViewport" tabIndex={0} role="region" aria-label="Drawing preview">
      <div style={{width:zoom+'%'}} onClick={pick} dangerouslySetInnerHTML={{__html:sheet.svg}}/>
    </div>
  });
}
