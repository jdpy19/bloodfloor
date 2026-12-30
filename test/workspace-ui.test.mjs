import test from 'node:test';
import assert from 'node:assert/strict';
import {start,click,change,field} from './dom.mjs';

test('rechecking an incomplete bedroom keeps unknown measurements blank',async()=>{
  await start('&view=code');
  await change(field(/^Verified use/),'bedroom');
  await change(field('Source reference'),'Details A1');
  await change(field(/^Net clear width/),30);
  await change(field(/^Net clear height/),36);
  await click('Record room');
  await click('Recheck room');
  assert.equal(field(/^Sill above/).value,'');
});
