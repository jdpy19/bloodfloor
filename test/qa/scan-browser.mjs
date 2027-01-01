// BF-FILES. Exercise the shipped readers and CSP with disposable synthetic
// sheets. Never connect to an existing session or permit a remote request.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {chromium} from 'playwright-core';
import {studio} from '../../server/http.mjs';

const password=randomUUID(),app=studio({password,filename:':memory:'});
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
app.listen(0,'127.0.0.1');
try{
  await once(app,'listening');
  const origin='http://127.0.0.1:'+app.address().port;
  const context=await browser.newContext({httpCredentials:{username:'studio',password,origin}});
  const seen=[],failures=[];
  await context.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==origin||request.method()!=='GET'){
      failures.push('Unexpected network request');
      return route.abort();
    }
    seen.push(url.pathname);
    return route.continue();
  });
  const print=await context.newPage();
  await print.setContent('<style>@page{size:640px 220px;margin:0}p{font:32px sans-serif;margin:50px;break-before:page}</style>'+
    '<p>FIRST SHEET</p><p>BENCHMARK 810.25 FT</p>');
  const sheet=await print.pdf({preferCSSPageSize:true});
  await print.setContent('<style>@page{size:680px 260px;margin:0}</style><canvas width="640" height="220"></canvas>');
  await print.evaluate(()=>{
    const ctx=document.querySelector('canvas').getContext('2d');
    ctx.font='28px sans-serif';
    ctx.fillText('BENCHMARK 810.25 FT',30,100);
  });
  const imageOnly=await print.pdf({preferCSSPageSize:true});
  await print.close();
  const page=await context.newPage();
  page.on('pageerror',e=>failures.push(e.message));
  page.on('console',msg=>{if(msg.type()==='error')failures.push(msg.text().slice(0,200))});
  await page.goto(origin+'/');
  await page.locator('.farmChoice').waitFor({timeout:12000});
  assert(!seen.includes('/scan-browser.js'));
  const imported=await page.evaluate(async raw=>{
    const {readPage}=await import('/scan-browser.js');
    const file=new File([Uint8Array.from(raw)],'control.pdf',{type:'application/pdf'});
    const result=await readPage(file,2,false);
    return {...result,preview:result.preview.slice(0,23)};
  },Array.from(sheet));
  assert.deepEqual(imported,{method:'text',text:'BENCHMARK 810.25 FT',count:2,preview:'data:image/jpeg;base64,'});
  assert(!seen.includes('/scan-ocr.js'));
  for(const [pdf,number,force] of [[sheet,2,true],[imageOnly,1,false]]){
    const rendered=await page.evaluate(async ({raw,number,force})=>{
      const {readPage}=await import('/scan-browser.js');
      const file=new File([Uint8Array.from(raw)],'control.pdf',{type:'application/pdf'});
      const {text,method,count}=await readPage(file,number,force);
      return {text,method,count};
    },{raw:Array.from(pdf),number,force});
    assert.equal(rendered.method,'ocr');
    assert.equal(rendered.count,number);
    assert.match(rendered.text,/810\.25/);
  }
  for(const type of ['image/png','image/jpeg']){
    const image=await page.evaluate(async type=>{
      const {readPage}=await import('/scan-browser.js');
      const canvas=document.createElement('canvas');
      canvas.width=1900;canvas.height=400;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,1900,400);
      ctx.fillStyle='black';ctx.font='60px sans-serif';
      ctx.fillText('BENCHMARK 810.25 FT',100,160);
      const source=await new Promise(resolve=>canvas.toBlob(resolve,type));
      const {text,method,count,preview}=await readPage(source,1,false);
      const thumbnail=new Image();
      thumbnail.src=preview;await thumbnail.decode();
      return {text,method,count,width:thumbnail.width};
    },type);
    assert.equal(image.method,'ocr');
    assert.equal(image.count,1);
    assert(image.width<=1600);
    assert.match(image.text,/810\.25/);
  }
  const errors=await page.evaluate(async raw=>{
    const {readPage}=await import('/scan-browser.js');
    const pdf=new Blob([Uint8Array.from(raw)]),bad=new Blob(['UNSUPPORTED'.repeat(4)]);
    const huge=new Uint8Array(30);
    huge.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,50,0,0,0,50,0]);
    const inputs=[[pdf,0],[pdf,1.2],[pdf,5001],[pdf,3],[bad,1],[bad,2],[new Blob(['%PDF-1.7'+'?'.repeat(60)]),1],
      [new Blob([huge]),1],[new Blob([new Uint8Array(12*1024*1024+1)]),1]];
    const errors=[];
    for(const params of inputs){
      try{await readPage(...params);throw Error('Unexpected success')}
      catch(e){errors.push(e.message)}
    }
    return errors;
  },Array.from(sheet));
  for(const [i,fragment] of ['5000','5000','5000','2 pages','intact','one page','Cannot read','megapixel','12 MiB'].entries()){
    assert(errors[i].includes(fragment),errors[i]);
  }
  for(const name of ['/scan-pdf.js','/scan-ocr.js','/scan-core.js','/eng.traineddata.gz'])assert(seen.includes(name),name);
  const licenses=await page.evaluate(async()=>await (await fetch('/scan-licenses.txt')).text());
  for(const name of ['pdfjs-dist','tesseract.js','tesseract.js-core','@tesseract.js-data/eng'])assert(licenses.includes(name));
  assert.deepEqual(failures,[]);
  console.log('Local PDF text, image-only PDF, forced OCR, PNG, JPEG, previews, network isolation and limits passed.');
}finally{
  await browser.close();
  app.closeAllConnections();app.close();
}
