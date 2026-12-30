import {build} from 'esbuild';
import {writeFileSync} from 'node:fs';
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
  external:['/dm-sans.woff2'],outfile:'dist/studio.js'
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
