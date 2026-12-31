import test from 'node:test';
import assert from 'node:assert/strict';
import {start,q,all,click,btn,change,field,aria,view,downloads,settled,until,file,pdf,save} from './dom.mjs';

async function open(){
  await start();
  await click(q('.labelTitle'));
  await change(field(/^House coordinates/),'39.867710,-85.980592');
  await click('Update brief');
  await settled();
  await click('Project tools');
  await view('Code review');
  await change(field(/^Permitting office/),'Lawrence, Indiana');
  await settled();
  await change(field(/^Project scope/),'new');
  await settled();
  await change(field('Governing date'),'2026-09-01');
  await settled();
}
const action=source=>all('.permitAction').find(el=>el.textContent.includes(source));
const record=async(row,text)=>{
  await click(btn(/Add reference|Review reference/,row));
  await change(field(/^Permit, inspection/,row),text);
  await click(btn('Record reference',row));
  await settled();
};

test('the permit panel follows disturbance limits and keeps private determinations out of print',async()=>{
  await open();
  assert.equal(all('.permitPhase').length,4);
  const summary=()=>q('.permitPanel p').textContent;
  assert.match(summary(),/need evidence/);
  await click(q('.permitPhase summary'));
  const area=field(/^Total disturbance/);
  await change(area,-1);
  assert.equal(area.value,'');
  await change(area,'199');
  await change(field(/^Larger common/),'no');
  await settled();
  assert.match(action('MAR-LAW-DRAIN').textContent,/Below 200/);
  await change(area,'200');
  await change(field(/^Private well/),'yes');
  await settled();
  assert.match(action('MAR-LAW-DRAIN').textContent,/City stormwater application/);
  assert.match(action('IN-WELL').textContent,/Condition reported/);
  const row=action('IN-STORM');
  await click(btn('Add reference',row));
  assert.equal(btn('Record reference',row).disabled,true);
  await click('Cancel',row);
  await record(row,'PRIVATE-203 Department response');
  assert.match(row.textContent,/Reference recorded/);
  const before=summary();
  await click('Printable checklist');
  const html=await downloads.get('permit-checklist.html').text();
  assert.match(html,/City stormwater application/);
  assert.doesNotMatch(html,/PRIVATE-203|39\.867710|85\.980592/);
  await record(row,'Revised note');
  assert.equal(summary(),before);
  await change(area,'43560');
  await settled();
  assert.match(row.textContent,/Coverage review triggered/);
  assert.match(row.textContent,/Recheck evidence/);
  await click('Review reference',row);
  await click('Clear reference',row);
  assert.doesNotMatch(row.textContent,/Revised note/);
  await change(area,'');
  await settled();
  assert.match(row.textContent,/Confirm disturbance/);
  await save('Permit review');
});

test('private evidence is tied to the selected document and page',async()=>{
  await open();
  await click('Open plan room');
  await click('Add PDF set');
  await file(aria('Choose a PDF'),pdf());
  for(const [k,v] of [['Set title','Drawings'],['Revision','Issue A'],['Issue date','2025-01-02'],[/^Sheet index/,'1 | S101 | Structure\n2 | S102 | Roof']]){
    await change(field(k,q('.fwEntry')),v);
  }
  await click('Add set to draft');
  await until(()=>q('.fwView'));
  const id=aria('Drawing set and revision').value;
  await view('Code review');
  const select=aria('Construction plans');
  await change(select,id+'#1');
  await settled();
  const row=all('.permitAction').find(el=>el.textContent.includes('MAR-LAW-DOCS')&&el.textContent.includes('Evidence needed'));
  assert(row);
  await record(row,'Commissioner record 22');
  assert.match(row.textContent,/Reference recorded/);
  await change(select,id+'#2');
  assert.match(row.textContent,/Recheck evidence/);
  await change(select,'');
  assert.match(row.textContent,/Link current sheet/);
});
