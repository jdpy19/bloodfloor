import test from 'node:test';
import assert from 'node:assert/strict';
import {aria,change,click,field,q,save,settled,start,until} from './dom.mjs';

async function drawLot(points){
  await start('&view=development');
  await click('Start blank');
  await settled();
  await click('Draw');
  await click('Enter coordinates');
  await change(field('Feature name'),'Corner lot');
  for(const [i,[x,y]] of points.entries()){
    if(i>=3)await click('Add point');
    await change(aria('East '+(i+1)+' (ft)'),x);
    await change(aria('South '+(i+1)+' (ft)'),y);
  }
  await click('Add to plan');
  await settled();
  await click('Create home');
  await settled();
}

test('copying a 20 ft lot preserves each corner on the 0.001 ft grid in the saved home',async()=>{
  // A direct binary64 subtraction of 32.032 and 12.032 falls below 20.
  const points=[[12.032,-0.008],[32.032,-0.008],[32.032,99.992],[17.053,99.992],[12.032,94.991]];
  await drawLot(points);
  assert.ok(q('.devHome strong'),q('.toast')?.textContent);
  await save('Keep the lot link');
  const read=async id=>(await (await fetch('/api/projects?id='+id)).json()).data;
  const site=await read(new URL(location.href).searchParams.get('project'));
  const lot=site.development.features[0];
  assert.deepEqual(lot.points,points);
  const {p}=await read(lot.project);
  assert.equal(p.lotW,20);
  assert.equal(p.lotD,100);
  assert.deepEqual(p.points,[[0,0],[20,0],[20,100],[5.021,100],[0,94.999]]);
});

test('a lot one grid step below the supported width creates no project',async()=>{
  await drawLot([[12.032,0],[32.031,0],[32.031,100],[12.032,100]]);
  await until(()=>q('.toast'));
  assert.match(q('.toast').textContent,/Lot width/);
  assert.equal(q('.devHome strong'),null);
  assert.deepEqual(await (await fetch('/api/projects')).json(),[]);
});
