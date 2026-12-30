import test from 'node:test';
import assert from 'node:assert/strict';
import {start,click,change,aria,modal,q,all,close,downloads} from './dom.mjs';
import {standards} from '../domain/standards.js';
import index from '../domain/regulations.json' with {type:'json'};

test('standards register links open findings to scoped evidence, source, stage and downloadable references',async()=>{
  await start();
  await click('Standards');
  assert.match(q('.bfContext').textContent,/unconfirmed/i);
  assert.equal(all('.bfSources details').length,standards.length);
  await change(aria('Find a source or check'),'in-16');
  assert.equal(all('.bfSources details').length,3);
  const first=q('.bfSources details');
  await click(first.querySelector('summary'));
  assert.match(first.textContent,/IN-16 · fail/);
  assert.equal(first.querySelector('a').target,'_blank');
  await change(aria('Project stage'),'Closeout');
  assert.equal(all('.bfSources details').length,0);
  await click('Reset filters');
  await click(q('.bfOptions input'));
  assert(all('.bfSources details').length>0);
  await change(aria('Find a source or check'),'ASTM-D1586');
  assert.match(modal().textContent,/Blow counts cannot/);
  await click('Full register');
  const out=JSON.parse(await downloads.get('standards.json').text());
  assert.equal(out.sources.length,standards.length);
  assert.equal(out.allowedToBuild,false);
  await close();
  await click('Review fix');
  await click('Review standards & evidence');
  assert.equal(aria('Find a source or check').value,'IN-STAIRS');
  assert.match(modal().textContent,/Record every finished riser/);
  await close();
  await click('Project tools');
  await click('Standards');
  assert.equal(aria('Find a source or check').value,'');
  await close();
  await click('AI workspace');
  await click('Agent input');
  const agent=JSON.parse(await [...downloads].find(([name])=>name.endsWith('-input.json'))[1].text());
  assert.deepEqual(agent.standards,out);
});

test('codes separate source jurisdiction from project authority and preserve the full index',async()=>{
  await start();
  await click('Standards');
  const profile=q('.bfContext').textContent;
  await click('Codes & ordinances');
  const cards=()=>all('.bfSources details');
  const office=()=>aria('Source jurisdiction');
  const search=()=>aria('Find a code or topic');
  assert.equal(cards().length,index.documents.length);
  for(const name of ['Indiana','Hamilton County, Indiana','Noblesville, Indiana']){
    await change(office(),name);
    const expected=index.documents.filter(row=>row.jurisdiction===name);
    assert(expected.length>0);
    assert.equal(cards().length,expected.length);
    assert(cards().every(card=>q('summary small',card).textContent.startsWith(name+' · ')));
  }
  await change(search(),'sewer');
  assert.equal(q('.bfContext').textContent,profile);
  assert.match(modal().textContent,/do not authorize work or change the automated checks/);
  for(const [id,section] of [['NOB-SEWER',/50\.008/],['NOB-UDO-SEWER',/159\.080/]]){
    const row=index.documents.find(source=>source.id===id);
    const card=cards().find(item=>q('dd strong',item).textContent.startsWith(id+' · '));
    assert.ok(card,id);
    await click(q('summary',card));
    const link=q('a',card);
    assert.match(link.textContent,section);
    assert.equal(link.rel,'noopener noreferrer');
    if(id==='NOB-SEWER'){
      assert.match(card.textContent,/PDF indexed/);
      assert.equal(link.href,row.url+'#page=6');
      assert.match(row.sha256,/^[0-9a-f]{64}$/);
      assert(card.textContent.includes(row.sha256));
    }else{
      assert.match(card.textContent,/Link only/);
      assert.doesNotMatch(card.textContent,/PDF SHA-256/);
      assert.equal(link.href,row.url);
    }
  }
  await click('Download index');
  const out=JSON.parse(await downloads.get('regulations.json').text());
  assert.deepEqual(out,index);
  assert.equal(out.version,1);
  assert.match(out.revision,/^[0-9a-f]{64}$/);
  await change(search(),'NOB-NO-SUCH-SOURCE');
  assert.equal(cards().length,0);
  assert.match(modal().textContent,/No matching sources/);
  await click('Reset filters');
  assert.equal(search().value,'');
  assert.equal(office().value,'');
  assert.equal(cards().length,index.documents.length);
  await click('Back to standards');
  assert.equal(cards().length,standards.length);
  await click('Full register');
  assert.equal(JSON.parse(await downloads.get('standards.json').text()).allowedToBuild,false);
  await close();
});

test('a scoped review still warns about unmapped findings and missing direct links',async()=>{
  const {createElement}=await import('react');
  const {renderToStaticMarkup}=await import('react-dom/server');
  const {default:Standards}=await import('../app/standards.jsx');
  const review={code:{scope:true,jurisdiction:'Hamilton County',asOf:'2025-10-10'},checks:[{id:'NEW-UNMAPPED',state:'pass'}]};
  const html=renderToStaticMarkup(createElement(Standards,{review,initial:''}));
  assert.match(html,/Selected profile is within/);
  assert.match(html,/2025-10-10/);
  assert.match(html,/role="alert">Unmapped findings require manual review · NEW-UNMAPPED/);
  assert.match(html,/No linked check in this design/);
});
