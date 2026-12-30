import {escapeMarkup as escape} from './markup.js';
// Public view, built from a structural allowlist. Treat every label and ID in
// the private source as sensitive, including text on non-exported schedules.
import {modelTypes,validateModel} from '../domain/model.js';
import {modelSheets} from './documents.js';

const prefixes={levels:'L',assemblies:'A',floors:'F',walls:'W',openings:'O',roofs:'R',stairs:'ST',spaces:'Z'};
// A new numeric or choice field (for example, a site coordinate or cost)
// must never become public just because the private schema grew.
const geometry={
  levels:'z height',assemblies:'thickness',floors:'x y w d use',
  walls:'axis x y length side support',openings:'type offset w h sill',
  roofs:'x y w d shape pitch knee',stairs:'x y dir width risers tread',spaces:'x y w d'
};
export function galleryGeometry(collection,source){
  const result={};
  for(const field of geometry[collection].split(' ')){
    const spec=modelTypes[collection][field],value=source[field];
    if(spec.type==='enum'?!spec.items.includes(value):!Number.isFinite(value))
      throw Error('Unexpected building data in gallery');
    result[field]=value;
  }
  return result;
}

function publicModel(model){
  const source=validateModel(model);
  const levels=[...source.levels].sort((a,b)=>a.z-b.z);
  const result={version:'building/1',members:[],footings:[]};
  const remap=new Map();
  const arrays={...source,levels};
  for(const [k,prefix] of Object.entries(prefixes)){
    arrays[k].forEach((r,i)=>remap.set(r.id,prefix+(i+1)));
  }
  // Keep only relative story heights, even if the original used a survey
  // datum. Preserve valid model bounds across the full allowed height range.
  const datum=Math.max(levels[0].z,levels.at(-1).z-3600);
  for(const k of Object.keys(prefixes)){
    result[k]=arrays[k].map((r,i)=>{
      const row={id:remap.get(r.id),...galleryGeometry(k,r)};
      for(const [field,type] of Object.entries(modelTypes[k])){
        if(type.type==='text')row[field]=(k==='levels'?'Level ':k==='spaces'?'Room ':'Study ')+(i+1);
        if(type.type==='ref')row[field]=remap.get(r[field]);
      }
      if(k==='levels')row.z-=datum;
      return row;
    });
  }
  return validateModel(result);
}

export function gallery(model){
  const pages=modelSheets(publicModel(model))
    .filter(s=>/^A[123]\d{2}$/.test(s.code))
    .sort((a,b)=>'213'.indexOf(a.code[1])-'213'.indexOf(b.code[1]));
  const title=s=>escape(s.title.replace(/ · L(\d+)$/,' · Level $1'));
  const tabs=pages.map(s=>'<a href="#'+s.code+'">'+title(s)+'</a>').join('');
  const art=pages.map(s=>'<article id="'+s.code+'" aria-label="'+title(s)+'"><div class="paper">'+
    s.svg.replace(/ data-entity="[^"]*"/g,'')+'</div></article>').join('');
  return head+'<nav aria-label="Choose a drawing">'+tabs+'</nav>'+
    '<div id="viewport" tabindex="0" role="region" aria-label="Scrollable drawing">'+art+'</div>'+foot;
}

const head=`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<meta name="referrer" content="no-referrer">
<title>Bloodfloor Studio · House studies</title>
<style>
*{box-sizing:border-box}
:root{color-scheme:light;--ink:#183f34;--line:#d4d9d0;--garden:#154c39;--earth:#8a401e;--paper:#f6f5ef}
body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.45 system-ui,sans-serif}
header,footer,nav,footer div,.wordmark{display:flex;align-items:center}
header,footer{justify-content:space-between;gap:16px;padding:16px clamp(16px,4vw,60px)}
header{border-bottom:1px solid var(--line)}
.wordmark{gap:15px}
h1{margin:0;font:normal clamp(24px,3vw,37px)/1.1 Georgia,serif;letter-spacing:-.04em}
.mark{width:44px;height:44px;flex:none}
small{display:block;text-transform:uppercase;letter-spacing:.17em;font-weight:650;font-size:10px;margin-top:5px}
aside{color:var(--earth);font-size:13px;font-weight:550;text-align:right}
nav{gap:6px;padding:13px clamp(14px,4vw,60px);overflow-x:auto;scrollbar-width:thin;overscroll-behavior-x:contain}
a,button{color:inherit;border-radius:6px;padding:10px 14px;text-decoration:none;font:600 14px/1.3 system-ui,sans-serif;white-space:nowrap;cursor:pointer;flex:none;min-height:42px}
a:hover,button:hover{background:#e7ebe2}
a[aria-current=page]{background:var(--garden);color:white}
a:focus-visible,button:focus-visible,#viewport:focus-visible{outline:3px solid #b56534;outline-offset:-3px}
#viewport{background:#e5e9e3;overflow:auto;overscroll-behavior:contain;border-block:1px solid var(--line);min-height:0;min-width:0}
article{padding:16px;min-width:100%;display:flex;justify-content:center}
.paper{background:white;width:100%;flex:none;box-shadow:0 2px 15px #1d3d331a}
.paper svg{width:100%;height:auto;display:block}
footer{display:none;background:#fff;padding-block:max(12px,env(safe-area-inset-bottom))}
footer div{gap:6px}
button{border:1px solid var(--line);background:white;min-width:42px;padding:9px 12px}
button:disabled{opacity:.42;cursor:default}
output{font-size:13px;font-variant-numeric:tabular-nums;padding:0 8px;white-space:nowrap}
#caption{font:normal 20px/1.15 Georgia,serif;text-align:center}
#fit{min-width:72px;font-variant-numeric:tabular-nums}
@media screen{
.ready{height:100vh;height:100dvh;min-height:320px;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr)}
.ready footer{display:flex}
.ready article{display:none}
.ready article.active{display:flex;width:max(100%,var(--span,100%));min-height:100%;align-items:center}
.ready .paper{width:var(--width,100%)}
}
@media(max-width:720px){
header{gap:8px;padding:12px 14px;align-items:flex-start;flex-direction:column}
.mark{width:34px;height:34px}
.wordmark{gap:10px}
aside{font-size:12px}
small{font-size:9px;margin-top:3px}
nav{padding:8px 12px}
footer{padding-inline:10px;gap:6px;flex-wrap:wrap}
footer div{gap:3px}
output{padding:0 3px;font-size:12px}
button{padding-inline:9px}
#caption{display:none}
#fit{min-width:57px}
}
@media(max-height:480px) and (orientation:landscape){
header{padding-block:5px;flex-direction:row;align-items:center}
h1{font-size:20px}
small,.mark{display:none}
nav,footer{padding-block:4px}
}
@page{size:36in 24in;margin:0}
@media print{
header,nav,footer{display:none}
#viewport{overflow:visible;border:0}
article,.paper,.paper svg{display:block;width:36in;height:24in;box-shadow:none;padding:0}
article{break-after:page}
article:last-child{break-after:auto}
}
</style>
</head>
<body>
<header>
<div class="wordmark">
<svg class="mark" viewBox="0 0 44 44" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
<path d="M3 20 17 6l14 14M7 16v13m20-13v10M17 6h11l13 14H30m8 0v7M13 26v-8h8v6M2 31q17-10 40 0M3 36q16-9 38 0M8 40q14-7 28 0"/>
</svg>
<div><h1>Bloodfloor Studio</h1><small>Residential studies</small></div>
</div>
<aside>Concept only · No construction or permit approval</aside>
</header>
`;

const foot=`
<footer>
<div><button id="back" aria-label="Previous drawing">←</button><output id="position" aria-live="polite"></output><button id="next" aria-label="Next drawing">→</button></div>
<strong id="caption" aria-live="polite"></strong>
<div><button id="less" aria-label="Zoom out">−</button><button id="fit" aria-label="Fit drawing">Fit</button><button id="more" aria-label="Zoom in">+</button></div>
</footer>
<script>
(()=>{
  const $=id=>document.getElementById(id);
  const pages=Array.from(document.querySelectorAll('article'));
  const links=Array.from(document.querySelectorAll('nav a'));
  const view=$('viewport');
  let current=0,scale=1;
  function resize(factor,reset=false){
    const x=reset ? .5 : (view.scrollLeft+view.clientWidth/2)/view.scrollWidth;
    const y=reset ? .5 : (view.scrollTop+view.clientHeight/2)/view.scrollHeight;
    scale=Math.min(8,Math.max(1,factor));
    const fit=Math.max(1,Math.min(view.clientWidth-32,(view.clientHeight-32)*1.5));
    view.style.setProperty('--width',fit*scale+'px');
    view.style.setProperty('--span',fit*scale+32+'px');
    $('fit').textContent=scale===1?'Fit':Math.round(scale*100)+'%';
    $('less').disabled=scale===1;
    $('more').disabled=scale===8;
    view.scrollLeft=view.scrollWidth*x-view.clientWidth/2;
    view.scrollTop=view.scrollHeight*y-view.clientHeight/2;
  }
  function show(){
    const id=location.hash.slice(1);
    current=Math.max(0,pages.findIndex(p=>p.id===id));
    pages.forEach((p,i)=>{
      p.classList.toggle('active',current===i);
      if(i===current)links[i].setAttribute('aria-current','page');
      else links[i].removeAttribute('aria-current');
    });
    $('caption').textContent=links[current].textContent;
    $('position').textContent=(current+1)+' / '+pages.length;
    $('back').disabled=current===0;
    $('next').disabled=current===pages.length-1;
    links[current].scrollIntoView({block:'nearest',inline:'nearest'});
    resize(1,true);
  }
  function go(i){if(pages[i])location.hash=pages[i].id}
  $('back').onclick=()=>go(current-1);
  $('next').onclick=()=>go(current+1);
  $('more').onclick=()=>resize(scale*1.5);
  $('less').onclick=()=>resize(scale/1.5);
  $('fit').onclick=()=>resize(1,true);
  links.forEach((link,i)=>link.onclick=e=>{e.preventDefault();go(i)});
  addEventListener('hashchange',show);
  addEventListener('resize',()=>resize(scale));
  view.addEventListener('dblclick',()=>resize(scale>1?1:2.25,true));
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    if(e.key==='+'||e.key==='=')resize(scale*1.5);
    else if(e.key==='-')resize(scale/1.5);
    else if(e.key==='0')resize(1,true);
    else if(scale===1&&e.key==='ArrowRight')go(current+1);
    else if(scale===1&&e.key==='ArrowLeft')go(current-1);
    else return;
    e.preventDefault();
  });
  document.body.classList.add('ready');
  show();
})();
</script>
</body>
</html>`;
