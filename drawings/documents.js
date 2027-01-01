import {blood,render,text} from '../domain/blood.js'
import {escapeMarkup as esc} from './markup.js'
import {studyRegister} from './study.js'
import {validateModel,modelReport} from '../domain/model.js'

// BF-DRAW. Preserve code-point truncation and the original schedule order
// alongside the engine's geometric order. Blood produces the model sheets.
function identityLabel(identity){
  if(!identity)return ''
  const project=Array.from(String(identity.name||'Building').replace(/[\u0000-\u001f\ud800-\udfff]/gu,' ')).slice(0,39).join('')
  const revision=Number.isSafeInteger(identity.revision)&&identity.revision>0?'Rev '+identity.revision:'Draft'
  const stamp=/^[a-f0-9]{64}$/.test(identity.hash)?identity.hash.slice(0,12):'Unlinked'
  return project+'  /  '+revision+'  /  '+stamp
}

export function modelSheets(model,identity){
  const data=JSON.stringify([validateModel(model),identityLabel(identity)])
  return JSON.parse(text(data,(p,n)=>render((q,l)=>blood().model_svg(p,n,q,l),262144)))
}

export function reviewSheets(model,identity){
  const sheets=modelSheets(model,identity);
  return [...studyRegister(model,identity,sheets,identityLabel(identity)),...sheets];
}

export function documentSet(model,identity){
  const sheets=reviewSheets(model,identity),report=modelReport(model);
  const actions=sheets.map(s=>'<option>'+s.code+' · '+esc(s.title)+'</option>').join('');
  const pages=sheets.map(s=>'<article aria-label="'+s.code+'">'+s.svg+'</article>').join('');
  const issues=report.checks.filter(c=>c.state!=='pass').length;
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; script-src &apos;unsafe-inline&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;"><title>Fieldwork · Model study</title><style>'+
    '*{box-sizing:border-box}body{margin:0;color:#19333c;background:#e7eeef;font:16px system-ui}nav{background:white;display:flex;flex-wrap:wrap;gap:10px;padding:12px;align-items:center}button,select{padding:10px;color:inherit;background:white;border:1px solid #a5bbbf;border-radius:6px;font:inherit;max-width:100%}button{cursor:pointer}strong{color:#974426;font-size:14px}main{overflow:auto}article{background:white}svg{display:block;width:100%;height:auto}@media screen{body.active{display:grid;height:100dvh;grid-template-rows:auto minmax(0,1fr)}.active article{display:none}.active article.selected{display:block;width:var(--width,100%)}}@page{size:36in 24in;margin:0}@media print{nav{display:none}main{overflow:visible}article,svg{width:36in;height:24in;display:block}article{break-after:page}article:last-child{break-after:auto}}'+
    '</style></head><body><nav><select id="list" aria-label="Sheets">'+actions+'</select><button id="back">Prev</button><button id="next">Next</button><button id="less" aria-label="Zoom out">−</button><button id="fit">100%</button><button id="more" aria-label="Zoom in">+</button><button id="print">Print set</button><strong>Preliminary · '+issues+' open model checks · No approval</strong></nav><main>'+pages+'</main>'+
    '<script>(()=>{const $=id=>document.getElementById(id),list=$("list"),pages=[...document.querySelectorAll("article")];let z=1;function zoom(k){z=Math.max(1,Math.min(6,k));document.body.style.setProperty("--width",z*100+"%");$("fit").textContent=z*100+"%";$("less").disabled=z===1;$("more").disabled=z===6}function show(i){list.selectedIndex=i;pages.forEach((a,j)=>a.classList.toggle("selected",i===j));$("back").disabled=!i;$("next").disabled=i===pages.length-1;zoom(1);document.querySelector("main").scrollTo(0,0)}function select(i){if(i<0||i>=pages.length)return;show(i);location.hash=pages[i].getAttribute("aria-label")}function jump(){show(Math.max(0,pages.findIndex(p=>p.getAttribute("aria-label")===location.hash.slice(1))))}window.onhashchange=jump;list.onchange=()=>select(list.selectedIndex);$("back").onclick=()=>select(list.selectedIndex-1);$("next").onclick=()=>select(list.selectedIndex+1);$("more").onclick=()=>zoom(z+.5);$("less").onclick=()=>zoom(z-.5);$("fit").onclick=()=>zoom(1);$("print").onclick=()=>window.print();document.body.classList.add("active");jump()})();</script></body></html>';
}
