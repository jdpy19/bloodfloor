import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {createHash,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {extname} from 'node:path';
import {files,projects,mcp} from '../dist/routes.mjs';
import {storage} from './bindings.mjs';

const sha=value=>createHash('sha256').update(value).digest();
const routes=new Map([['/api/projects',projects],['/api/files',files],['/mcp',mcp]]);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css',
  '.svg':'image/svg+xml','.wasm':'application/wasm','.woff2':'font/woff2','.zip':'application/zip','.pdf':'application/pdf'};
const appPolicy="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'self' blob:; frame-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const assets=new Map();
for(const f of ['index.html','studio.js','studio.css','favicon.svg','dm-sans.woff2','fieldwork.wasm','house.svg',
  'fieldwork-kit.zip','modern-farmhouse.pdf','modern-farmhouse-study.pdf','modern-farmhouse.html','modern-farmhouse-gallery.html']){
  const body=readFileSync(new URL('../'+(f.startsWith('studio.')?'dist/':'public/')+f,import.meta.url));
  const script=extname(f)==='.html' && body.toString().match(/<script>([\s\S]*?)<\/script>/);
  const policy=extname(f)==='.pdf'?"default-src 'none'; frame-ancestors 'self'; object-src 'self' blob:; base-uri 'none'":script?"default-src 'none'; script-src 'sha256-"+sha(script[1]).toString('base64')+"'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'":appPolicy;
  assets.set(f==='index.html'?'/':'/'+f,{body,type:types[extname(f)],policy});
}

export function studio({password,filename}){
  if(typeof password!=='string'||!/^[!-~]{20,128}$/.test(password))throw Error('Set BLOODFLOOR_PASSWORD to 20–128 random printable ASCII characters without spaces.');
  const expected=sha('Basic '+Buffer.from('studio:'+password).toString('base64'));
  const db=storage(filename);
  const server=createServer({requestTimeout:30000,headersTimeout:10000,maxHeaderSize:8192},async(req,res)=>{
    const authority='127.0.0.1:'+req.socket.localPort;
    const origin='http://'+authority;
    const fail=status=>{res.writeHead(status,{'Connection':'close'});res.end()};
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Content-Security-Policy',appPolicy);
    if(req.headers.host!==authority||!req.url.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\'))return fail(400);
    if((req.headers.origin!==undefined&&req.headers.origin!==origin)||
      ['cross-site','same-site'].includes(req.headers['sec-fetch-site']))return fail(403);
    if(!timingSafeEqual(expected,sha(req.headers.authorization??''))){
      res.setHeader('WWW-Authenticate','Basic realm="Bloodfloor"');
      return fail(401);
    }
    try{
      const url=new URL(origin+req.url);
      const endpoint=routes.get(url.pathname);
      if(!endpoint){
        const asset=assets.get(url.pathname);
        if(!asset)return fail(404);
        if(!['GET','HEAD'].includes(req.method))return fail(405);
        res.writeHead(200,{'Content-Type':asset.type,'Content-Security-Policy':asset.policy,'Content-Length':asset.body.length});
        return res.end(asset.body);
      }
      if(!['GET','POST'].includes(req.method)||!endpoint[req.method])return fail(405);
      const headers=new Headers(req.headers);
      headers.delete('authorization');
      const request=new Request(url,{method:req.method,headers,...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})});
      const response=await db.run(()=>endpoint[req.method](request));
      const bytes=Buffer.from(await response.arrayBuffer());
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(bytes);
    }catch{
      fail(500);
    }
  });
  server.maxConnections=32;
  server.on('close',db.close);
  return server;
}
