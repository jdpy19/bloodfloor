import test from 'node:test';
import assert from 'node:assert/strict';
import {start,click,change,field,all,q,label,view} from './dom.mjs';

test('house navigation keeps design tools and omits the development in both menus',async()=>{
  await start();
  await click('Project navigation');
  const sidebar=q('.sidebar.visible');
  assert.ok(sidebar);
  assert.ok(!all('button',sidebar).map(label).includes('Neighborhood'));
  await click('Project tools',sidebar);
  assert.deepEqual(all('.wsBand button').map(label),[
    'Concept','Overview','Building','Code review','Engineering','Survey & civil','Plan room','Reviews','Field log'
  ]);
  await view('Building');
  assert.ok(q('form.mePanel'));
  await view('Concept');
  assert.ok(q('.sheets .active'));
});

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
