// BF-INPUT. Use only an in-memory studio and synthetic source. Refuse
// outside network requests and fail on any attempt to upload the original.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {chromium} from 'playwright-core';
import {studio} from '../../server/http.mjs';

const axe=createRequire(import.meta.url).resolve('axe-core/axe.min.js');

async function scan(page){
  const data=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=1260;canvas.height=490;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.font='52px sans-serif';ctx.fillStyle='black';
    const rows=['Supply: 240 V','Design demand: 4800 VA','Design current limit: 25 A'];
    rows.forEach((line,i)=>ctx.fillText(line,75,120+i*125));
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return {buffer:Buffer.from(data,'base64'),mimeType:'image/png',name:'electrical.png'};
}

async function audit(page){
  const errors=await page.evaluate(async()=>{
    const result=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
    const issues=result.violations.map(r=>[r.id,r.nodes.map(n=>n.target.join(' '))]);
    for(const node of document.querySelectorAll('html,dialog[open],dialog article,.sourceDesk,.srcColumns,.srcPane,.srcForm,.srcLog')){
      if(node.scrollWidth>node.clientWidth)issues.push(['overflow',node.className||node.tagName,node.clientWidth,node.scrollWidth]);
    }
    return issues;
  });
  assert.deepEqual(errors,[]);
}

async function verify(browser,width,height){
  const password=randomUUID(),app=studio({password,filename:':memory:'});
  app.listen(0,'127.0.0.1');
  try{
    await once(app,'listening');
    const origin='http://127.0.0.1:'+app.address().port;
    const context=await browser.newContext({viewport:{width,height},httpCredentials:{username:'studio',password,origin}});
    const failures=[],saved=[];
    let saveRequested=false;
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===origin&&url.pathname!=='/api/files'){
        if(req.method()==='GET')return route.continue();
        if(saveRequested&&req.method()==='POST'&&url.pathname==='/api/projects'){
          saved.push(req.postDataJSON().data);
          return route.continue();
        }
      }
      failures.push('Unexpected network request');
      return route.abort();
    });
    const page=await context.newPage();
    await page.addInitScript({path:axe});
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>failures.push(e.message));
    page.on('response',r=>{if(r.status()>=400&&r.status()!==401)failures.push(r.status()+' '+new URL(r.url()).pathname)});
    try{
      await page.goto(origin+'/?project=sample');
      await page.locator('.app:not([inert])').waitFor();
      const file=await scan(page);
      const open=page.getByRole('button',{name:'Project inputs',exact:true});
      const dialog=page.getByRole('dialog',{name:'Project inputs'});
      const field=name=>dialog.getByLabel(name,{exact:true});
      const action=name=>dialog.getByRole('button',{name,exact:true});
      const undo=page.locator('.app button[aria-label="Undo"]');
      assert(await undo.isDisabled());
      await open.click();
      assert.equal(await dialog.locator('.srcLog').count(),0);
      await dialog.getByRole('combobox',{name:'Input type'}).selectOption('power');
      await field('Read a document').setInputFiles(file);
      await dialog.getByText(/Optical character recognition/).waitFor({timeout:60000});
      const raw=await dialog.locator('pre').innerText();
      await dialog.getByAltText('Source sheet').evaluate(img=>img.decode());
      assert.equal(await field('Supply (V)').inputValue(),'240',raw);
      assert.equal(await field('Design demand (VA)').inputValue(),'4800',raw);
      assert.equal(await field('Design current limit (A)').inputValue(),'25',raw);
      assert.equal(await field('One-way distance (ft)').inputValue(),'');
      assert.equal(await field('Source page').inputValue(),'1');
      assert.equal(await field('Document or calculation').inputValue(),file.name);
      assert.equal(await dialog.getByLabel(/Store the original/).isChecked(),false);
      assert.equal(await action('Apply to draft').count(),0);
      assert(await undo.isDisabled());
      await audit(page);
      await field('Label').fill('Panel A');
      await field('Sheet or reference').fill('E101');
      await field('Edition').fill('Rev 1');
      await field('Checked by').fill('Test reviewer');
      await action('Review changes').click();
      const consent=dialog.getByLabel(/I compared the values/);
      const apply=action('Apply to draft');
      await consent.waitFor();
      const preview=await dialog.locator('.srcCompare dt').evaluateAll(terms=>Object.fromEntries(
        terms.map(t=>[t.textContent.trim(),t.nextElementSibling.textContent])));
      assert.deepEqual(preview,{'Supply V':'240','Design demand VA':'4800','Design current limit A':'25',Label:'Panel A'});
      assert(await apply.isDisabled());
      assert.equal(await dialog.locator('.srcLog').count(),0);
      assert.deepEqual(saved,[]);
      await audit(page);
      await consent.check();
      assert(await apply.isEnabled());
      await field('Edition').fill('Rev 2');
      assert.equal(await apply.count(),0);
      await action('Review changes').click();
      assert(await apply.isDisabled());
      await consent.check();
      assert(await undo.isDisabled());
      await apply.click();
      await dialog.waitFor({state:'hidden'});
      await page.locator('.app:not([inert])').waitFor();
      assert(await undo.isEnabled());
      assert.deepEqual(saved,[]);
      await page.locator('.save').click();
      saveRequested=true;
      await page.getByRole('dialog').getByRole('button',{name:'Save revision'}).click();
      await page.waitForURL(url=>url.searchParams.get('project')?.length===36);
      saveRequested=false;
      assert.equal(saved.length,1);
      const d=saved[0],row=d.work.engineering.power[0],entry=d.inputs[0];
      assert.equal(d.inputs.length,1);
      assert.equal(d.work.engineering.power.length,1);
      assert.deepEqual([row.id,row.name,row.volts,row.va,row.amps,row.distance],['E1','Panel A',240,4800,25,null]);
      assert.deepEqual([entry.target,entry.method,entry.page,entry.file],['E1','ocr',1,null]);
      const digest=createHash('sha256').update(file.buffer).digest('hex');
      assert.equal(entry.digest,digest);
      assert(!JSON.stringify(d).includes('data:image/'));
      await page.reload();
      await page.locator('.app:not([inert])').waitFor();
      await open.click();
      const log=dialog.locator('.srcLog');
      await log.getByText('Matches draft').waitFor();
      assert.match(await log.innerText(),/Electrical supply · E1/);
      assert.match(await log.innerText(),/E101 · Rev 2 · p. 1/);
      await log.locator('summary').click();
      assert.match(await log.innerText(),/Checked by Test reviewer/);
      assert.match(await log.innerText(),/Original held separately/);
      assert((await log.innerText()).includes(digest));
      assert.equal(await log.getByRole('link',{name:'Download original'}).count(),0);
      await audit(page);
      assert.deepEqual(failures,[]);
      console.log(width,height,'local OCR, consent reset, saved worksheet, private register and accessibility passed.');
    }catch(error){
      if(failures.length)console.error(failures);
      throw error;
    }finally{await context.close()}
  }finally{app.closeAllConnections();app.close()}
}

const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
try{
  await verify(browser,1440,960);
  await verify(browser,390,844);
}finally{await browser.close()}
