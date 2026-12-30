import {blood,text,outText,render} from '../domain/blood.js';
// Public view, built from a structural allowlist. Treat every label and ID in
// the private source as sensitive, including text on non-exported schedules.
import {validateModel} from '../domain/model.js';

let fields;
const geometry=()=>fields??=JSON.parse(outText(1024,blood().gallery_fields)[1]);
function requireGallery(valid){if(!valid)throw Error('Unexpected building data in gallery')}
// Transfer the selected primitives only. In particular an object with a
// toJSON method must never be able to pass itself off as a dimension.
function values(keys,row){
  return keys.map(k=>{
    const v=row[k]
    requireGallery(typeof v==='string'||Number.isFinite(v))
    return v
  })
}
export function galleryGeometry(collection,source){
  requireGallery(Object.hasOwn(geometry(),collection))
  const [keys]=geometry()[collection],data=values(keys,source)
  requireGallery(text(JSON.stringify([collection,data]),blood().gallery_geometry))
  return Object.fromEntries(keys.map((key,i)=>[key,data[i]]))
}

export function gallery(model){
  validateModel(model)
  const packet=Object.fromEntries(Object.entries(geometry()).map(([kind,[keys,links]])=>[
    kind,model[kind].map(r=>[...links.map(key=>key?r[key]:null),values(keys,r)])
  ]))
  return text(JSON.stringify(packet),(p,n)=>render((q,m)=>blood().gallery_public(p,n,q,m),131072))+controls
}

// This script runs offline on the exported HTML page.
const controls=`<script>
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
