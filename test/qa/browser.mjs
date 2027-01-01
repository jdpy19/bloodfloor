// BF-UI. This test owns its loopback instance and disposable credentials. Never
// attach to an existing browser, application, user profile or project.
import {chromium} from 'playwright-core';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {studio} from '../../server/http.mjs';

const axe=createRequire(import.meta.url).resolve('axe-core/axe.min.js');

// BF-UI. Use a fresh plan and home in the disposable studio for each
// viewport. Verify the link still resolves after a full project reload.
async function farm(page,audit,width,origin){
  await page.goto(origin+'/');
  await page.locator('.farmChoice').waitFor();
  const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  assert(await fits());
  await audit();
  const gallery=page.locator('.houseGrid img');
  assert.equal(await gallery.count(),8);
  await gallery.evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
  await page.locator('.farmChoice').click();
  await page.locator('.devDrawing').waitFor();
  assert(await fits());
  assert.equal(await page.locator('.devIndex button').filter({hasText:'Lot '}).count(),7);
  await audit();
  const pick=name=>page.getByRole('button',{name,exact:true}).click();
  await page.locator('.devDrawing .placedHome').first().waitFor();
  await pick('Access');
  await page.getByLabel('Focus on lot').selectOption('H4');
  assert.equal(await page.locator('.trialRoutes g').count(),21);
  assert(await fits());
  await audit();
  await pick('Drainage');
  await page.getByLabel('Effective runoff').selectOption('4');
  await page.getByText(/shortfall/).first().waitFor();
  assert(await fits());
  await audit();
  await pick('Sanitary');
  await page.getByLabel('Receiving invert').selectOption('785');
  assert.equal(await page.getByText(/Insufficient fall at F, H6/).count(),2);
  assert(await fits());
  await audit();
  await pick('Plan');
  await page.locator('.corridorReview summary').filter({hasText:'7 of 7 footprints checked'}).click();
  await page.getByText(/12 of 12 routes lack/).waitFor();
  assert(await fits());
  await audit();
  await page.getByRole('button',{name:'Inspect H1 siting'}).click();
  assert.equal(await page.locator('.devDrawing .terrainLayer polyline').count(),15);
  assert.match(await page.locator('.devHome').innerText(),/Brick Manor/);
  const trial=page.getByLabel('Trial pad elevation (ft)');
  await trial.press('End');
  assert.equal(await page.locator('.gradeVolumes strong').first().innerText(),'0 yd³');
  await page.locator('.gradeActions .textlink').click();
  assert(await page.locator('.devEditor').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await audit();
  await page.getByRole('button',{name:'Open home',exact:true}).click();
  const homePlan=page.locator('.housePlan');
  await homePlan.waitFor();
  assert.equal(await page.locator('.wsFrozen, .wsHint, .sheets').count(),0);
  assert.match(await homePlan.textContent(),/Garden study/);
  assert(await fits());
  await audit();
  await page.getByRole('button',{name:/^Inspect .+ on wall$/}).first().click();
  assert.match(await page.locator('.hdWall').innerText(),/Start station/);
  assert(await fits());
  await audit();
  await page.getByRole('button',{name:'Return to plan'}).click();
  await page.getByRole('button',{name:'Sheet index',exact:true}).click();
  const drawing=page.getByLabel('Drawing sheet',{exact:true});
  assert.equal(await drawing.inputValue(),'G001');
  for(const code of ['G001','G002','C101']){
    await drawing.selectOption(code);
    if(code==='C101')assert.match(await page.locator('.hdPaper').textContent(),/new placement · 28\.2 ft minimum gap/);
    const outside=await page.locator('.hdPaper svg text').evaluateAll(nodes=>nodes.filter(node=>{
      const {x,y,width,height}=node.getBBox();
      return x<26||y<26||x+width>1702||y+height>1126;
    }).map(node=>node.textContent));
    assert.deepEqual(outside,[]);
    assert(await fits());
    await audit();
  }
  await page.getByRole('button',{name:'Upper floor',exact:true}).click();
  assert.match(await homePlan.textContent(),/Bedroom 3/);
  await pick('Design options');
  await page.getByLabel('Variable roof load').selectOption('60');
  await page.getByText(/Over limit.*shear/).waitFor();
  assert(await fits());
  await audit();
  await pick('Building services');
  await page.getByLabel('Outdoor temperature').selectOption('-10');
  await page.locator('.optionBook summary').first().click();
  assert(await fits());
  await audit();
  await page.locator('.workspaceMenu summary').click();
  await page.getByRole('button',{name:'Engineering',exact:true}).waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.workspaceMenu[open]').count(),0);
  await page.getByRole('button',{name:'Schedules',exact:true}).click();
  await page.getByRole('button',{name:'Openings',exact:true}).click();
  assert(await fits());
  await audit();
  await page.getByRole('button',{name:'Construction review',exact:true}).click();
  assert.match(await page.locator('.hdReview').innerText(),/Footing dimensions missing/);
  await audit();
  await page.getByRole('button',{name:'Terrain',exact:true}).click();
  await page.locator('.sectionMap').waitFor();
  assert.equal(await page.locator('.gradeMesh g').count(),102);
  assert.match(await page.locator('.terrainStudy').innerText(),/57 yd³/);
  assert(await fits());
  await audit();
  await page.getByRole('button',{name:'Baker James Farm · Option 1',exact:true}).click();
  await page.locator('.devEditor').waitFor();
  assert.match(await page.locator('.devEditor h3').innerText(),/Lot 2/);
  await page.locator('.devEditor .terrainStudy').waitFor();
}

async function neighborhood(page,audit,width,origin){
  await page.goto(origin+'/?project=sample&view=development');
  const ready=()=>page.locator('.app:not([inert]) .topbar:not([inert])').waitFor();
  const button=name=>page.getByRole('button',{name,exact:true});
  const lot=page.locator('.devIndex button').filter({hasText:'Lot 01'});
  await button('Use example').click();
  await ready();
  await lot.waitFor();
  assert(await page.locator('.fwWorkspace').evaluate(node=>node.scrollWidth<=node.clientWidth));
  await audit();
  await lot.click();
  await button('Edit feature').click();
  await page.getByLabel('Pad elevation (ft)').fill('801.25');
  assert(await page.locator('.devEditor').evaluate(node=>node.scrollWidth<=node.clientWidth));
  await audit();
  await button('Apply changes').click();
  await ready();
  page.once('dialog',dialog=>dialog.accept());
  await button('Create home').click();
  await button('Open home').waitFor();
  const title=await page.locator('.devHome strong').innerText();
  await page.locator('.save').click();
  await page.getByRole('dialog').getByRole('button',{name:'Save revision'}).click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await page.waitForURL(url=>url.searchParams.get('project')?.length===36);
  const plan=new URL(page.url()).searchParams.get('project');
  await page.reload();
  await ready();
  await lot.click();
  await page.getByText('801.25 ft',{exact:true}).waitFor();
  await audit();
  await button('Open home').click();
  const home=page;
  await home.locator('.app:not([inert]) .sheets .active').waitFor({timeout:10000});
  const url=new URL(home.url());
  assert.equal(url.origin,origin);
  assert.equal(url.searchParams.get('view'),'concept');
  assert.equal(url.searchParams.get('project')?.length,36);
  assert.notEqual(url.searchParams.get('project'),plan);
  assert.equal(await home.locator('.projectName span').innerText(),title);
  assert(await home.evaluate(()=>window.opener===null));
  const parcel=await home.evaluate(async id=>{
    const response=await fetch('/api/projects?id='+id);
    const {lotW,lotD,points}=(await response.json()).data.p;
    return {lotW,lotD,points};
  },url.searchParams.get('project'));
  assert.deepEqual(parcel,{lotW:110,lotD:135,points:[[0,0],[110,0],[110,135],[0,135]]});
  // A later edit gives the home its own building model. Following the
  // unchanged lot link must open that model instead of the frozen template.
  url.searchParams.set('view','model');
  await home.goto(url.href);
  const support=tab=>tab.locator('form.mePanel').getByLabel(/^Support/);
  await support(home).selectOption('Bearing');
  await home.getByRole('button',{name:'Apply changes',exact:true}).click();
  await home.locator('.save').click();
  await home.getByLabel('Change summary').fill('Check linked building model');
  await home.getByRole('dialog').getByRole('button',{name:'Save revision'}).click();
  await home.getByRole('dialog').waitFor({state:'hidden'});
  assert.equal(new URL(home.url()).searchParams.get('parent'),plan);
  await button('Orchard Commons').click();
  await button('Open home').click();
  const edited=page;
  await support(edited).waitFor({timeout:10000});
  assert.equal(new URL(edited.url()).searchParams.get('project'),url.searchParams.get('project'));
  assert.equal(new URL(edited.url()).searchParams.get('view'),'model');
  assert.equal(await support(edited).inputValue(),'Bearing');
  assert(await edited.evaluate(()=>window.opener===null));
  await button('Orchard Commons').click();
  await page.waitForURL(next=>next.searchParams.get('project')===plan);
  await ready();
  await button('Open home').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('project'),plan);
  assert.equal(new URL(page.url()).searchParams.get('view'),'development');
  console.log(width,'neighborhood editing, revision reload and linked template and edited home passed');
}

// BF-UI. Each scenario owns a fresh studio and browser context. A fast
// runner can otherwise spend one workspace's request budget on unrelated
// examples. Keep the real limits, credentials and HTTP checks in every run.
async function verify(browser,width,height,scenario){
  const password=randomUUID();
  const app=studio({password,filename:':memory:'});
  app.listen(0,'127.0.0.1');
  try{
    await once(app,'listening');
    const origin='http://127.0.0.1:'+app.address().port;
    const context=await browser.newContext({viewport:{width,height},httpCredentials:{username:'studio',password,origin}});
    const page=await context.newPage();
    await page.addInitScript({path:axe});
    page.setDefaultTimeout(10000);
    const failures=[];
    page.on('pageerror',e=>failures.push(e.message));
    page.on('response',r=>{if(r.status()>=400&&r.status()!==401)failures.push(r.status()+' '+new URL(r.url()).pathname)});
    const audit=async()=>{
      const violations=await page.evaluate(async()=>{
        const result=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
        return result.violations.map(r=>[r.id,r.nodes.length,r.nodes.slice(0,5).map(n=>[n.target.join(' '),n.failureSummary?.slice(0,150)])]);
      });
      console.log('Accessibility',width,JSON.stringify(violations));
      assert.deepEqual(violations,[]);
    };
    try{
      await scenario(page,audit,width,origin,failures);
      assert.deepEqual(failures,[]);
    }catch(error){
      if(failures.length)console.error(width,scenario.name,'request or page errors',failures);
      throw error;
    }finally{
      await context.close();
    }
  }finally{
    app.closeAllConnections();
    app.close();
  }
}

async function standalone(page,audit,width,origin,failures){
  const context=page.context(),browser=context.browser();
  await page.goto(origin+'/?project=sample');
  await page.locator('.app:not([inert])').waitFor();
  assert(await page.locator('.sheets .active').isVisible());
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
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
  console.log(browser.version(),width,page.viewportSize().height,'save, reload, history and keyboard checks passed');
  // Reopen the saved site and check both the screen and script-free issue.
  await page.goto(origin+'/?project='+project+'&view=code');
  const ready=()=>page.locator('.app:not([inert])').waitFor();
  await ready();
  await page.getByLabel(/^Permitting office/).selectOption('City of Noblesville');
  await ready();
  await page.getByLabel(/^Total disturbance/).fill('43560');
  await ready();
  await page.locator('.permitPhase summary').first().click();
  await page.getByText('Coverage review triggered',{exact:true}).first().waitFor();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await audit();
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Printable checklist'}).click()]);
  assert.equal(download.suggestedFilename(),'permit-checklist.html');
  const offline=await context.newPage();
  await offline.goto('file://'+await download.path());
  assert(await offline.getByText('Occupancy and closeout').isVisible());
  assert.equal(await offline.locator('script').count(),0);
  assert(await offline.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await offline.close();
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
}

const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
try{
  for(const [width,height] of [[1440,960],[390,844]]){
    for(const scenario of [standalone,farm,neighborhood])await verify(browser,width,height,scenario);
  }
}finally{
  await browser.close();
}
