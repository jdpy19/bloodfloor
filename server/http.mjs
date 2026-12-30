import {createServer} from 'node:http';
import {createServer as createSecureServer} from 'node:https';
import {budgets} from './access.mjs';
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

// NIST AU-2, AU-3 and SI-4. Keep request data, supplied identifiers and credentials
// out of the audit stream. Operator log transport and retention are separate.
const labels = new Map([['/api/files','files'],['/api/projects','projects'],['/mcp','agent'],['/healthz','health']]);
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
    if(!limits.accept())return fail(429);
    if(req.headers.host!==authority||!req.url.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\'))return fail(400);
    // A navigation back from the sign-in provider can retain cross-site
    // metadata. Only the empty app shell may be the landing document.
    const landing=managed&&req.method==='GET'&&req.url==='/'&&
      req.headers['sec-fetch-mode']==='navigate'&&req.headers['sec-fetch-dest']==='document';
    if((req.headers.origin!==undefined&&req.headers.origin!==origin)||
      (!landing&&['cross-site','same-site'].includes(req.headers['sec-fetch-site'])))return fail(403);
    if(req.headers['content-encoding']!==undefined)return fail(415);
    if(req.headersDistinct.authorization?.length>1)return fail(400);
    try{
      const url=new URL(origin+req.url);
      resource=labels.get(url.pathname)??(assets.has(url.pathname)?'asset':'unknown');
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
      if(resource==='health'){
        if(req.method!=='GET')return fail(405);
        if(!db.healthy()||!await db.scanReady())return fail(503);
        res.writeHead(200,{'Content-Type':'application/json'});
        return res.end(JSON.stringify({ready:true,storage:db.usage()}));
      }
      const endpoint=routes.get(url.pathname);
      if(!endpoint){
        const asset=assets.get(url.pathname);
        if(!asset)return fail(404);
        if(!['GET','HEAD'].includes(req.method))return fail(405);
        res.writeHead(200,{'Content-Type':asset.type,'Content-Security-Policy':asset.policy,'Content-Length':asset.body.length});
        return res.end(asset.body);
      }
      if(!['GET','POST'].includes(req.method)||!endpoint[req.method])return fail(405);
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
