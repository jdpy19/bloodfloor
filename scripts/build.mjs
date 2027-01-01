import {build} from 'esbuild';
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {starter} from '../domain/project.js';
import {currentModel} from '../domain/contract.js';
import {modelSheets} from '../drawings/documents.js';
import {gallery} from '../drawings/gallery.js';
import '../build-gallery.mjs';

const model=currentModel(starter());
writeFileSync('public/modern-farmhouse-gallery.html',gallery(model));
writeFileSync('public/house.svg',modelSheets(model).find(s=>s.code==='A201').svg);
execFileSync('sh',['package-kit.sh']);
await build({
  entryPoints:['app/client.jsx'],bundle:true,platform:'browser',jsx:'automatic',
  define:{'import.meta.url':'undefined','globalThis.process':'undefined','process.env.NODE_ENV':'"production"'},target:'es2022',minify:true,
  external:['/dm-sans.woff2','/scan-browser.js'],outfile:'dist/studio.js'
});
await build({
  stdin:{contents:`
    export * as projects from './app/api/projects/route.ts';
    export * as files from './app/api/files/route.ts';
    export * as mcp from './app/mcp/route.ts';`,resolveDir:process.cwd()},
  plugins:[{name:'local-bindings',setup(builder){
    builder.onResolve({filter:/^(cloudflare:workers|\.\/chatgpt-auth|.*\.wasm\?module)$/},()=>({
      path:'../server/bindings.mjs',external:true
    }));
  }}],
  define:{'process.env.NODE_ENV':'"production"'},bundle:true,platform:'node',
  target:'node24',format:'esm',outfile:'dist/routes.mjs'
});

// BF-BUILD. Use the locked local readers, workers and English model. Ship
// their license notices with the assets, separately from the initial app.
await build({
  entryPoints:['scripts/scan-browser.mjs'],bundle:true,platform:'browser',
  target:'es2022',format:'esm',minify:true,outfile:'dist/scan-browser.js'
});
for(const [source,name] of [
  ['pdfjs-dist/build/pdf.worker.min.mjs','scan-pdf.js'],
  ['tesseract.js/dist/worker.min.js','scan-ocr.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js','scan-core.js'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz'],
  ...['jbig2.wasm','openjpeg.wasm','qcms_bg.wasm'].map(name=>['pdfjs-dist/wasm/'+name,name])
])copyFileSync('node_modules/'+source,'dist/'+name);
const notices=['pdfjs-dist/LICENSE','tesseract.js/LICENSE.md','tesseract.js-core/LICENSE',
  'tesseract.js/dist/worker.min.js.LICENSE.txt','regenerator-runtime/LICENSE',
  'bmp-js/LICENSE','idb-keyval/LICENCE','is-url/LICENSE-MIT','wasm-feature-detect/LICENSE','zlibjs/LICENSE',
  '@tesseract.js-data/eng/package.json',...['JBIG2','OPENJPEG','QCMS','PDFJS_JBIG2','PDFJS_OPENJPEG','PDFJS_QCMS']
    .map(name=>'pdfjs-dist/wasm/LICENSE_'+name)];
writeFileSync('dist/scan-licenses.txt',notices.map(path=>path+'\n\n'+readFileSync('node_modules/'+path,'utf8')).join('\n\n'));
