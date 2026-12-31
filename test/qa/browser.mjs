// BF-UI. This test owns its loopback instance and disposable credentials. Never
// attach to an existing browser, application, user profile or project.
import {chromium} from 'playwright-core';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {studio} from '../../server/http.mjs';

const password=randomUUID();
const app=studio({password,filename:':memory:'});
app.listen(0,'127.0.0.1');
await once(app,'listening');
const origin='http://127.0.0.1:'+app.address().port;
const axe=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
  for(const [width,height] of [[1440,960],[390,844]]){
    const context=await browser.newContext({viewport:{width,height},httpCredentials:{username:'studio',password,origin}});
    const page=await context.newPage();
    await page.addInitScript({path:axe});
    page.setDefaultTimeout(10000);
    const failures=[];
    page.on('pageerror',e=>failures.push(e.message));
    page.on('response',r=>{if(r.status()>=400&&r.status()!==401)failures.push(r.status()+' '+new URL(r.url()).pathname)});
    await page.goto(origin+'/?project=sample');
    await page.locator('.app:not([inert])').waitFor();
    assert(await page.locator('.sheets .active').isVisible());
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const audit=async()=>{
    const violations=await page.evaluate(async()=>{
      const result=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
      return result.violations.map(r=>[r.id,r.nodes.length,r.nodes.slice(0,5).map(n=>[n.target.join(' '),n.failureSummary?.slice(0,150)])]);
    });
    console.log('Accessibility',width,JSON.stringify(violations));
    assert.deepEqual(violations,[]);
    };
    await audit();
    if(width<800)await page.getByRole('button',{name:'Project navigation'}).click();
    await page.locator('.labelTitle').click();
    await page.getByLabel(/^House coordinates/).fill('40.044708, -86.001106');
    await page.locator('.bfSite').filter({hasText:'Noblesville'}).waitFor();
    await audit();
    await page.getByRole('button',{name:'Update brief'}).click();
    if(width<800 && !await page.getByRole('button',{name:'Standards',exact:true}).isVisible())await page.getByRole('button',{name:'Project navigation'}).click();
    await page.getByRole('button',{name:'Standards',exact:true}).click();
    const sources=page.getByRole('region',{name:'Standards register'});
    await sources.getByRole('searchbox').fill('IN-STAIRS');
    await sources.locator('summary').first().click();
    assert(await sources.getByText('Evidence to obtain').first().isVisible());
    await audit();
    await sources.getByRole('button',{name:'Codes & ordinances'}).click();
    assert.equal(await sources.locator('option').filter({hasText:'Marion County'}).count(),0);
    await sources.getByLabel('Source jurisdiction').selectOption('Noblesville, Indiana');
    await sources.getByRole('searchbox').fill('sewer');
    await sources.locator('summary').filter({hasText:'City sewer use'}).click();
    assert(await sources.locator('details[open]').getByText('PDF SHA-256').isVisible());
    await audit();
    await page.keyboard.press('Escape');
    await sources.waitFor({state:'hidden'});
    await page.locator('.sheets button').filter({hasText:'Upper floor'}).click();
    assert.equal(new URL(page.url()).searchParams.get('sheet'),'A102');
    await page.locator('.save').click();
    const modal=page.getByRole('dialog');
    await modal.getByRole('button',{name:'Save revision'}).click();
    await page.waitForURL(url=>url.searchParams.get('project')?.length===36);
    const project=new URL(page.url()).searchParams.get('project');
    await page.reload();
    await page.locator('.app:not([inert])').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('project'),project);
    if(width<800)await page.getByRole('button',{name:'Project navigation'}).click();
    await page.getByRole('button',{name:'Revision history'}).click();
    await modal.getByText(/Initial design/).first().waitFor();
    await page.keyboard.press('Escape');
    await modal.waitFor({state:'hidden'});
    assert.deepEqual(failures,[]);
    console.log(browser.version(),width,height,'save, reload, history and keyboard checks passed');
    // A valid but incompatible module must not open the workspace or
    // silently report a previously cached verification.
    await page.route('**/fieldwork.wasm',route=>route.fulfill({
      contentType:'application/wasm',body:Buffer.from([0,97,115,109,1,0,0,0])
    }));
    await page.reload();
    await page.getByText(/verification engine could not start/i).waitFor();
    assert.equal(await page.locator('.app').count(),0);
    await page.unroute('**/fieldwork.wasm');
    await page.getByRole('button',{name:'Reload',exact:true}).click();
    await page.locator('.app:not([inert])').waitFor();
    assert.deepEqual(failures,[]);
    console.log(width,'incompatible module blocked, reload recovered');
    await context.close();
  }
}finally{
  await browser?.close();
  app.closeAllConnections();
  app.close();
}
