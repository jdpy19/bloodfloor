// Exercise the actual React tree, Blood engine, project routes and isolated local storage.
// Only browser APIs missing from jsdom, local assets and the transport are supplied here.
import {after, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {transformSync} from 'esbuild';
import {JSDOM} from 'jsdom';
import {act,createElement,StrictMode} from 'react';
import {invoke, setUser} from '../tests-runtime.mjs';

const dom = new JSDOM('<!doctype html><main id="root"></main>', {
  url:'https://studio.example/', pretendToBeVisual:true
});
const {window} = dom;
for (const key of ['window','document','location','history','HTMLElement','HTMLButtonElement','SVGElement','Node','Event','MouseEvent','KeyboardEvent']) {
  globalThis[key] = window[key];
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.confirm = window.confirm = () => true;
globalThis.Image = window.Image = class {
  naturalWidth = 800;
  naturalHeight = 600;
  async decode() {}
};
globalThis.DOMPoint = class {
  constructor(x,y){ Object.assign(this,{x,y}); }
  matrixTransform(){ return this; }
};
window.SVGElement.prototype.getScreenCTM = () => ({a:1, inverse:() => ({})});
window.Element.prototype.setPointerCapture = () => {};
window.Element.prototype.scrollIntoView = () => {};
window.HTMLDialogElement.prototype.showModal = function(){ this.open = true; };
window.HTMLDialogElement.prototype.close = function(){ this.open = false; };

const downloads = new Map();
const objects = new Map();
URL.createObjectURL = blob => {
  const url = 'blob:' + crypto.randomUUID();
  objects.set(url,blob);
  return url;
};
URL.revokeObjectURL = url => objects.delete(url);
window.HTMLAnchorElement.prototype.click = function(){ downloads.set(this.download,objects.get(this.href)); };
// Timers used only to clear notifications and revoke downloads shouldn't hold Node open.
const schedule = globalThis.setTimeout;
globalThis.setTimeout = (fn,ms,...args) => {
  const timer = schedule(fn,ms,...args);
  if(ms >= 4000) timer.unref();
  return timer;
};
const wasm = readFileSync('public/fieldwork.wasm');
let offline;
globalThis.fetch = async (url,opts={}) => {
  if(url === offline) return new Response('',{status:503});
  if(url === '/fieldwork.wasm') return new Response(wasm);
  const headers = new Headers(opts.headers);
  if(opts.body instanceof Blob) headers.set('Content-Length',String(opts.body.size));
  return invoke(new URL(url,location).href,{...opts,headers});
};

const {createRoot} = await import('react-dom/client');
const {fireEvent} = await import('@testing-library/dom');
const loaders = {
  resolve(specifier,context,next){
    return next(context.parentURL?.endsWith('.jsx') && /^\.\/\w+$/.test(specifier) ? specifier+'.jsx' : specifier,context);
  },
  load(url,context,next){
    if(url.endsWith('.css')) return {format:'module',shortCircuit:true,source:''};
    if(!url.endsWith('.jsx')) return next(url,context);
    const sourcefile = fileURLToPath(url);
    const {code} = transformSync(readFileSync(sourcefile,'utf8'),{
      sourcefile, loader:'jsx', jsx:'automatic', format:'esm', target:'es2022', sourcemap:'inline'
    });
    return {format:'module', shortCircuit:true, source:code};
  }
};
const hooks = registerHooks(loaders);
const {default:Studio} = await import('../app/studio.jsx');
hooks.deregister();

const all = (selector,inNode=document) => [...inNode.querySelectorAll(selector)];
const q = (selector,inNode=document) => inNode.querySelector(selector);
const modal = () => q('dialog');
const label = el => el.getAttribute('aria-label') || el.textContent.trim();
function lookup(nodes,name) {
  const found = nodes.find(el => name instanceof RegExp ? name.test(label(el)) : label(el) === name);
  assert.ok(found,'Expected '+name+' in '+nodes.map(el=>label(el).slice(0,60)).join(' | '));
  return found;
}
const btn = (name,scope=modal() || document) => lookup(all('button',scope),name);
const field = (name,scope=modal() || document) => q('input,textarea,select',lookup(all('label',scope),name));
const aria = name => q('[aria-label="'+name+'"]');
const turn = async fn => act(async () => {
  fn?.();
  await new Promise(resolve => setImmediate(resolve));
});
const click = (el,scope) => turn(() => fireEvent.click(typeof el === 'string' || el instanceof RegExp ? btn(el,scope) : el));
const change = (el,value) => turn(() => fireEvent.change(el,{target:{value:String(value)}}));
const file = (el,...files) => turn(() => fireEvent.change(el,{target:{files}}));
const key = (key,options={},el=window) => turn(() => fireEvent.keyDown(el,{key,...options}));
async function until(condition) {
  for(let i=0; i<100 && !condition(); i++) await act(() => new Promise(resolve => schedule(resolve,10)));
  assert.ok(condition(),'Timed out. '+document.body.textContent.slice(-400));
}
const view = name => click(name,q('.wsBand'));
const close = () => click('Close');
const pdf = () => new File(['%PDF-1.7\n%%EOF\n'],'plan.pdf',{type:'application/pdf'});
const png = () => new File([Uint8Array.of(137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82)],'plan.png',{type:'image/png'});
let root;
async function start(query='',failure='',options={}){
  setUser(options.user || crypto.randomUUID());
  offline = failure;
  history.replaceState(null,'','/?project='+(options.project ?? 'sample')+query);
  if(options.client){
    q('#root').id = 'studio';
    const clientHooks = registerHooks(loaders);
    try {
      await act(async () => { ({root} = await import('../app/client.jsx')); });
    } finally { clientHooks.deregister(); }
  } else {
    root = createRoot(q('#root'));
    const app = createElement(Studio);
    await turn(() => root.render(options.strict ? createElement(StrictMode,null,app) : app));
  }
  await until(() => q('.app') || q('.loading button'));
}
afterEach(async () => {
  await act(() => root?.unmount());
  if(q('#studio')) q('#studio').id = 'root';
  root = null;
  objects.clear();
  downloads.clear();
});
after(() => dom.window.close());

const stage = index => click(all('.stages button')[index]);
const settled = () => until(() => q('.app:not([inert]) .topbar:not([inert])'));
async function dimension(name,value,commit='Enter') {
  const el = aria(name);
  await turn(() => el.focus());
  await change(el,value);
  await key(commit,{},el);
  await settled();
}
async function save(reason){
  await settled();
  await key('s',{ctrlKey:true});
  await change(field('Change summary'),reason);
  await click('Save revision');
  await until(() => !modal() || q('.error'));
  assert.ok(!modal(),q('.error')?.textContent);
}
const pointer = (target,type,x=0,y=0,id=1) => turn(() => fireEvent['pointer'+type](target,{pointerId:id,button:0,clientX:x,clientY:y}));
async function tap(target,x,y){
  await pointer(target,'Down',x,y);
  await pointer(target,'Up',x,y);
}
export { start, q, all, click, change, field, btn, aria, view, until, turn, file, pdf, png, stage, downloads, tap, fireEvent, modal, close, settled, dimension, save, key, pointer, label, lookup, objects, window };
