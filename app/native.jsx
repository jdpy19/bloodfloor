'use client';
import {createElement,Fragment} from 'react';
import {describe} from '../domain/blood.js';

// BF-UI. Only compiled views choose tags, attributes and action names.
// Project data reaches React as text and scalar values. Local resources
// and browser callbacks stay in the supplied slots and action map.
export function nativeView(name,input,actions,slots){
  function node(item,key){
    if(typeof item==='string')return item;
    const [tag,{click,change,submit,blur,keydown,arg,...props},...children]=item;
    // BF-UI. The ABI 8 sidebar includes a fixed neighborhood shortcut.
    // Render only destinations available in this project's workspace.
    if(name==='studio_layout'&&click==='go'&&!Object.hasOwn(input.destinations,arg))return null;
    // ABI 8 includes a single default reference image. Only the host's
    // catalog component can replace it, never an imported image URL.
    if(name==='studio_layout'&&tag==='img'&&props.src==='/house.svg'&&slots.conceptImage)
      return createElement(Fragment,{key},slots.conceptImage);
    // The farm models have no alternate template drawings or reset action.
    if(input.detailed&&name==='workspace_view'&&props.className==='wsHint')return null;
    // Keep the compiled destinations, actions and locked state in one disclosure
    // while the detailed floor plans have their own drawing controls.
    if(input.detailed&&name==='workspace_view'&&input.tab==='model'&&props.className==='wsBand')
      return <details key={key} className="wsBand workspaceMenu"
        onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.firstChild.focus()}}}
        onClick={e=>{if(e.target.closest('button'))e.currentTarget.open=false}}>
        <summary>Project tools</summary>{children.map(node)}
      </details>;
    if(input.detailed&&name==='studio_layout'&&click==='go'&&arg==='concept')
      return <button className="outline wsSwitch" key={key} onClick={()=>actions.dialog('brief')}>Project brief</button>;
    if(tag==='slot')return createElement(Fragment,{key:props.name},slots[props.name]);
    if(submit)props.onSubmit=actions[submit];
    if(blur)props.onBlur=actions[blur];
    if(keydown)props.onKeyDown=actions[keydown];
    if(click)props.onClick=e=>{e.preventDefault();actions[click](arg)};
    if(change)props.onChange=e=>actions[change](e.target.value,arg,e.target);
    if(tag==='fragment')return createElement(Fragment,{key},children.map(node));
    return createElement(tag,{key,...props},...children.map(node));
  }
  return node(JSON.parse(describe(name,input)),0);
}
