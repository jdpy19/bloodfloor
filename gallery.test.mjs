import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {seedModel,validateModel,modelTypes,patchModel} from './domain/model.js';
import {defaults} from './domain/project.js';
import {gallery} from './drawings/gallery.js';

function sensitiveCopy(){
  const copy=seedModel(defaults);
  copy.members.push({id:'M1',level:'L1',axis:'X',x:2000,y:-1900,z:20,length:64,count:3,spacing:16,width:16,depth:10,type:'Joist',spec:'Sensitive'});
  copy.footings[0].base=-900;
  const names=new Map();
  for(const type of Object.keys(modelTypes)){
    for(const row of copy[type])names.set(row.id,'PRIVATE_'+names.size);
  }
  for(const [k,fields] of Object.entries(modelTypes)){
    for(const row of copy[k]){
      row.id=names.get(row.id);
      for(const [key,f] of Object.entries(fields)){
        if(f.type==='ref')row[key]=names.get(row[key]);
        if(f.type==='text')row[key]='Confidential</svg><script>private()</script>';
      }
    }
  }
  copy.levels.forEach(l=>l.z+=900);
  return validateModel(copy);
}

test('public gallery retains geometry alone and never mutates the original building',()=>{
  const m=sensitiveCopy();
  const original=JSON.stringify(m);
  const html=gallery(m);
  assert.equal(html,gallery(seedModel(defaults)));
  assert.equal(original,JSON.stringify(m));
  assert.doesNotMatch(html,/private_|confidential|private\(\)|Ground floor|Bedroom 2|Exterior wall|Primary|data-entity/i);
  assert.match(html,/Room 1/);
  assert.match(html,/Level 1/);
  assert.throws(()=>gallery({...m,project:{parcel:'Private lot'}}));
  assert.throws(()=>gallery({...m,field:{}}));
  assert.throws(()=>gallery({...m,version:'building/2'}));
});

test('gallery includes only elevation, floor and roof sheets in the same self-contained file',()=>{
  const m=seedModel(defaults),html=gallery(m);
  assert.match(html,/Bloodfloor Studio/);
  assert.match(html,/Concept only/);
  assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(html,/<iframe|<img |<link |@import|url\(|src=|fetch\(|XMLHttpRequest|window\.open|localStorage/i);
  assert.equal(html.match(/<script>/g).length,1);
  const articles=Array.from(html.matchAll(/<article id="(.+?)"/g),s=>s[1]);
  const nav=Array.from(html.matchAll(/href="#(.+?)"/g),s=>s[1]);
  assert.deepEqual(articles,['A201','A202','A203','A204','A101','A102','A302']);
  assert.deepEqual(nav,articles);
  assert.equal(html.match(/NOT FOR CONSTRUCTION/g).length,articles.length);
  assert.doesNotMatch(html,/Framing layout|Footing schedule|Material quantities|Stair profile|Assembly register/);
  assert.notEqual(gallery(patchModel(m,{collection:'openings',id:'O4',changes:{w:70}})),html);
  m.roofs=[];
  assert.doesNotMatch(gallery(m),/id="A302"/);
});

test('interactive gallery loads a deep link, changes drawings, zooms and handles unknown fragments safely',()=>{
  const html=gallery(seedModel(defaults)),js=html.split('<script>')[1].split('</script>')[0];
  const location={hash:'#A102'},listeners={},elements={};
  const pages=Array.from(html.matchAll(/<article id="(.+?)"/g),([,id])=>({id,classList:{toggle(k,v){assert.equal(k,'active');elements[id]=v}}}));
  const links=pages.map(p=>({textContent:p.id,setAttribute(){},removeAttribute(){},scrollIntoView(){}}));
  const document={
    getElementById:id=>elements[id]??={},
    querySelectorAll:key=>key==='article'?pages:links,
    body:{classList:{add(){}}}
  };
  const dims={};
  elements.viewport={addEventListener:(k,v)=>{listeners[k]=v},clientWidth:375,clientHeight:450,scrollWidth:375,scrollHeight:450,style:{setProperty(k,v){dims[k]=v}}};
  runInNewContext(js,{location,document,addEventListener:(k,v)=>{listeners[k]=v}},{timeout:500});
  assert.equal(elements.A102,true);
  assert.equal(elements.position.textContent,'6 / 7');
  assert.equal(dims['--width'],'343px');
  elements.more.onclick();
  assert.equal(dims['--width'],'514.5px');
  assert.equal(elements.fit.textContent,'150%');
  listeners.dblclick();
  assert.equal(elements.fit.textContent,'Fit');
  listeners.dblclick();
  assert.equal(elements.fit.textContent,'225%');
  elements.next.onclick();
  assert.equal(location.hash,'A302');
  location.hash='#A302';
  listeners.hashchange();
  assert.equal(elements.A102,false);
  assert.equal(elements.next.disabled,true);
  assert.equal(elements.fit.textContent,'Fit');
  location.hash='#<script>';
  listeners.hashchange();
  assert.equal(elements.A201,true);
  assert.equal(elements.caption.textContent,'A201');
  assert.equal(elements.back.disabled,true);
  listeners.keydown({key:'ArrowRight',preventDefault(){}});
  assert.equal(location.hash,'A202');
});

test('BF-DRAW projection remaps reversed stories and removes a private survey datum',()=>{
  const source=sensitiveCopy();
  source.levels.reverse();
  assert.equal(gallery(source),gallery(seedModel(defaults)));
  source.levels[0].z=3500;
  source.levels[1].z=-1100;
  const original=structuredClone(source),html=gallery(source);
  assert.deepEqual(source,original);
  assert.doesNotMatch(html,/PRIVATE_|Confidential|private\(\)|data-entity/);
  source.levels.forEach(level=>level.z+=100);
  assert.equal(gallery(source),html);
});
