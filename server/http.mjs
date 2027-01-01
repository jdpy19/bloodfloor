import {createServer} from 'node:http';
import {createServer as createSecureServer} from 'node:https';
import {blood,text} from '../domain/blood.js';
import {farmHouses} from '../domain/farmConcepts.js';
import {budgets} from './access.mjs';
import {Readable} from 'node:stream';
import {createHash,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {extname} from 'node:path';
import {files,projects,mcp} from '../dist/routes.mjs';
import {storage} from './bindings.mjs';

const sha=value=>createHash('sha256').update(value).digest();
const routes=[null,files,projects,mcp];
const types={'.gz':'application/gzip','.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css',
  '.webp':'image/webp','.svg':'image/svg+xml','.wasm':'application/wasm','.woff2':'font/woff2','.zip':'application/zip','.pdf':'application/pdf'};
const appPolicy="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'self' blob:; frame-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const assets=new Map();
const built=['studio.js','studio.css','scan-browser.js','scan-ocr.js','scan-pdf.js','scan-core.js',
  'eng.traineddata.gz','scan-licenses.txt','jbig2.wasm','openjpeg.wasm','qcms_bg.wasm'];
for(const f of ['index.html',...built,'favicon.svg','dm-sans.woff2','fieldwork.wasm','house.svg',
  ...farmHouses.map(h=>h.image.slice(1)),
  'fieldwork-kit.zip','modern-farmhouse.pdf','modern-farmhouse-study.pdf','modern-farmhouse.html','modern-farmhouse-gallery.html']){
  const body=readFileSync(new URL('../'+(built.includes(f)?'dist/':'public/')+f,import.meta.url));
  const script=extname(f)==='.html' && body.toString().match(/<script>([\s\S]*?)<\/script>/);
  const policy=extname(f)==='.pdf'?"default-src 'none'; frame-ancestors 'self'; object-src 'self' blob:; base-uri 'none'":script?"default-src 'none'; script-src 'sha256-"+sha(script[1]).toString('base64')+"'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'":appPolicy;
  assets.set(f==='index.html'?'/':'/'+f,{body,type:types[extname(f)],policy});
}

// NIST AU-2, AU-3 and SI-4. Keep request data, supplied identifiers and credentials
// out of the audit stream. Operator log transport and retention are separate.
const labels=['unknown','files','projects','agent','health','asset'];
const emit = record => console.info(JSON.stringify(record));
export function studio({password,filename,managed,store,audit=emit}){
  if(!managed && (typeof password!=='string'||!/^[!-~]{20,128}$/.test(password)))throw Error('Set BLOODFLOOR_PASSWORD to 20–128 random printable ASCII characters without spaces.');
  const expected=managed?null:sha('Basic '+Buffer.from('studio:'+password).toString('base64'));
  const db=storage(filename,{...store,managed:Boolean(managed)});
  const limits=budgets(!managed);
  const listen=managed?createSecureServer:createServer;
  const server=listen({...managed?.tls,requestTimeout:30000,headersTimeout:10000,maxHeaderSize:8192},async(req,res)=>{
    const authority=managed?.authority??'127.0.0.1:'+req.socket.localPort;
    const origin=managed?.origin??'http://'+authority;
    const started=performance.now();
    let actor=null, resource='unknown';
    if(managed){
      res.setHeader('Strict-Transport-Security','max-age=31536000');
      res.once('close',()=>audit({
        event:'http',at:new Date().toISOString(),requestId:crypto.randomUUID(),
        actor,resource,method:req.method,status:res.writableFinished?res.statusCode:499,
        durationMs:Math.round(performance.now()-started)
      }));
    }
    const fail=status=>{
      if(status===429)res.setHeader('Retry-After','2');
      res.writeHead(status,{'Connection':'close'});
      res.end();
    };
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Content-Security-Policy',appPolicy);
    try{
      if(!limits.accept())return fail(429);
      const h=req.headers;
      const rejected=text(req.url,(p,n)=>blood().service_request(p,n,h.host===authority,
        h.origin===undefined||h.origin===origin,!!managed,req.method==='GET',
        h['sec-fetch-mode']==='navigate',h['sec-fetch-dest']==='document',
        ['cross-site','same-site'].includes(h['sec-fetch-site']),h['content-encoding']!==undefined,
        req.headersDistinct.authorization?.length??0));
      if(rejected)return fail(rejected);
      const url=new URL(origin+req.url);
      const route=text(url.pathname,(p,n)=>blood().service_route(p,n,assets.has(url.pathname)));
      resource=labels[route];
      const authorization=req.headers.authorization;
      const decision=managed?await managed.authorize(authorization,resource):
        timingSafeEqual(expected,sha(authorization??''))?{userId:'local-owner'}:{status:401};
      if(decision.status===401){
        if(!limits.invalid())return fail(429);
        res.setHeader('WWW-Authenticate',managed?'Bearer realm="Bloodfloor"':'Basic realm="Bloodfloor"');
      }
      if(decision.status)return fail(decision.status);
      const {userId}=decision;
      actor=sha(userId).toString('hex');
      if(!limits.owner(actor,req.method==='POST'))return fail(429);
      const status=text(req.method,(p,n)=>blood().service_method(route,p,n));
      if(status)return fail(status);
      if(resource==='health'){
        if(!db.healthy()||!await db.scanReady())return fail(503);
        res.writeHead(200,{'Content-Type':'application/json'});
        return res.end(JSON.stringify({ready:true,storage:db.usage()}));
      }
      const endpoint=routes[route];
      if(!endpoint){
        const asset=assets.get(url.pathname);
        res.writeHead(200,{'Content-Type':asset.type,'Content-Security-Policy':asset.policy,'Content-Length':asset.body.length});
        return res.end(asset.body);
      }
      const headers=new Headers();
      for(const field of ['content-length','content-type','x-fieldwork','origin','sec-fetch-site']){
        if(req.headers[field]!==undefined)headers.set(field,req.headers[field]);
      }
      const request=new Request(url,{method:req.method,headers,...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})});
      const response=await db.run(()=>endpoint[req.method](request),userId);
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
