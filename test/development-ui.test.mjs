import test from 'node:test';
import assert from 'node:assert/strict';
import {start,settled,save,view,click,change,btn,q,aria,field,until,turn,fireEvent,window,key,all,file} from './dom.mjs';
import {starter} from '../domain/project.js';
import {sampleDevelopment} from '../domain/development.js';

const svg=()=>q('.devDrawing');
const header=()=>q('.topbar');
const row=name=>btn(name,q('.devIndex'));
const lot=()=>row(/^Lot 01/);
const control=name=>click(name,q('.development'));
const after=async name=>{await control(name);await settled()};
const startPlan=async()=>{
  await start('&view=development');
  await after('Use example');
};

test('the neighborhood example is read-only, layer totals persist and private homes open independently',async t=>{
  await start();
  await click('Neighborhood');
  assert.equal(new URL(location.href).searchParams.get('view'),'development');
  assert.equal(all('[data-feature]').length,39);
  await click(lot());
  assert.equal(q('.devHome'),null);
  await control(/^Lots/);
  assert.equal(q('.devEditor'),null);
  assert.match(btn(/^Lots/,q('.devLayers')).textContent,/28 · 0 linked/);
  await control(/^Lots/);
  await after('Use example');
  assert.match(q('.devHead').textContent,/Example data/);
  await change(aria('Filter feature list'),'grade');
  assert.equal(all('.devIndex button').length,3);
  await change(aria('Find a lot or utility'),'nothing here');
  assert.match(q('.devIndex').textContent,/No matching/);
  await change(aria('Find a lot or utility'),'swale');
  assert.equal(all('.devIndex button').length,3);
  await click(row(/^Central swale/));
  assert.match(q('.devEditor').textContent,/Average slope/);
  await control('Clear selection');
  assert.equal(aria('Filter feature list').value,'grade');
  assert.equal(aria('Find a lot or utility').value,'swale');
  await change(aria('Filter feature list'),'');
  await change(aria('Find a lot or utility'),'');
  await click(lot());
  await control('Rename development');
  assert.ok(q('.devRail').hasAttribute('inert'));
  await control('Cancel');
  assert.ok(!q('.devRail').hasAttribute('inert'));
  const original=globalThis.confirm;
  t.after(()=>{globalThis.confirm=original});
  globalThis.confirm=()=>false;
  await control('Create home');
  assert.match(q('.devHome').textContent,/No linked/);
  globalThis.confirm=original;
  await control('Create home');
  await until(()=>q('.devHome strong'));
  await settled();
  assert.match(q('.devHome').textContent,/Lot 01 · Home/);
  assert.equal(q('.devDrawing [data-feature="example-0"] tspan').textContent,'Linked');
  const opened=t.mock.method(window,'open',()=>{});
  await control('Open home');
  const [path,target,flags]=opened.mock.calls[0].arguments;
  assert.match(path,/^\/\?project=[a-f0-9-]{36}$/);
  assert.equal(target,'_blank');
  assert.equal(flags,'noopener');
  await save('First site plan');
  assert.equal(new URL(location.href).searchParams.get('view'),'development');
  await click(lot());
  assert.match(q('.devHome').textContent,/Revision 1/);
  await control('Delete feature');
  await after('Remove from plan');
  assert.match(btn(/^Lots/,q('.devLayers')).textContent,/27 · 0 linked/);
  await click('Undo',header());
  await settled();
  assert.match(btn(/^Lots/,q('.devLayers')).textContent,/28 · 1 linked/);
  await view('Overview');
  await view('Neighborhood');
  await click(lot());
  await control('Edit feature');
  await change(field('Feature name'),'Revised lot');
  await after('Apply changes');
  assert.equal(q('.devEditor h3').textContent,'Revised lot');
  await click('History',q('.wsBar'));
  await until(()=>q('dialog .option'));
  await click(/First site plan/);
  await until(()=>q('dialog .diff'));
  assert.match(q('.diff').textContent,/NeighborhoodChanged/i);
});

test('an imported home outside this workspace stays unavailable in the map, index and totals',async()=>{
  await start();
  const data={...starter(),development:sampleDevelopment()};
  data.development.features[0].project=crypto.randomUUID();
  await click(q('.projectName'));
  await file(q('dialog input[type=file]'),new File([JSON.stringify(data)],'site.json'));
  await until(()=>!q('dialog'));
  await settled();
  await click('Neighborhood');
  assert.match(q('.devUnavailable').textContent,/Unavailable home links · 1/);
  assert.match(btn(/^Lots/,q('.devLayers')).textContent,/28 · 0 linked/);
  assert.equal(q('[data-feature="example-0"] tspan').textContent,'Unavailable');
  assert.ok(q('[aria-label="Home unavailable"]',lot()));
  await click(lot());
  assert.match(q('.devEditor').textContent,/Home unavailable/);
  await control('Edit feature');
  await change(field(/^Home project/),'');
  await after('Apply changes');
  assert.equal(q('.devUnavailable'),null);
  assert.ok(btn('Create home'));
});

test('fit includes typed points beyond the initial grid and clearing a field removes the old preview',async()=>{
  await start('&view=development');
  await after('Start blank');
  assert.doesNotMatch(q('.devHead').textContent,/Example data/);
  await control('Draw');
  await control('Enter coordinates');
  const box=()=>svg().getAttribute('viewBox').split(' ').map(Number);
  const original=box();
  for(const [i,[east,south]] of [[80000,80000],[80100,80000],[80100,80100]].entries()){
    await change(aria('East '+(i+1)+' (ft)'),east);
    await change(aria('South '+(i+1)+' (ft)'),south);
  }
  assert.deepEqual(box(),original);
  assert.equal(all('.devDrawing circle').length,3);
  await control('Fit plan');
  const [x,y,width,height]=box();
  assert.ok(x<80000&&x+width>80100&&y<80000&&y+height>80100);
  await change(aria('East 1 (ft)'),'');
  assert.equal(all('.devDrawing circle').length,0);
  await control('Fit plan');
  assert.deepEqual(box(),original);
});

test('a concave lot cannot draw its label over a neighbor inside its bounding box',async()=>{
  await start();
  const data={...starter(),development:sampleDevelopment()};
  const [inner,outer]=data.development.features;
  inner.points=[[50,50],[300,50],[300,300],[50,300]];
  outer.points=[[0,0],[300,0],[300,50],[50,50],[50,300],[0,300]];
  data.development.features=[inner,outer];
  await click(q('.projectName'));
  await file(q('dialog input[type=file]'),new File([JSON.stringify(data)],'lots.json'));
  await until(()=>!q('dialog'));
  await settled();
  await click('Neighborhood');
  for(const lot of [inner,outer]){
    const group=q('[data-feature="'+lot.id+'"]');
    const clip=q('clipPath',group);
    assert.equal(q('text',group).getAttribute('clip-path'),'url(#'+clip.id+')');
    assert.equal(q('polygon',clip).getAttribute('points'),lot.points.join(' '));
  }
  assert.notEqual(...all('.devDrawing clipPath').map(node=>node.id));
});

test('freehand coordinates, keyboard entry, validation, cancellation and editing locks',async()=>{
  await start('&view=development');
  await after('Start blank');
  await control('Rename development');
  await control('Cancel');
  await control('Rename development');
  await change(aria('Development name'),'    ');
  await control('Rename');
  assert.match(q('.devRename [role=alert]').textContent,/name/);
  await change(aria('Development name'),'Glen Woods');
  await after('Rename');
  await control('Draw');
  assert.ok(header().hasAttribute('inert'));
  await key('s',{ctrlKey:true});
  assert.equal(q('dialog'),null);
  await control('Enter coordinates');
  await after('Cancel');
  await change(aria('Feature type'),'sewer');
  await control('Draw');
  await control('Enter coordinates');
  await change(field('Feature name'),'Main');
  await change(field('Start invert (ft)'),'105');
  await change(field('End invert (ft)'),'104.81');
  for(const [label,value] of [['East 1',0],['South 1',0],['East 2',450],['South 2',150]]){
    await change(aria(label+' (ft)'),value);
  }
  await after('Add to plan');
  assert.match(q('.devEditor').textContent,/474.342 ft/);
  await control('Clear selection');
  assert.match(row(/^Main/).textContent,/-0.0401%/);
  assert.match(svg().textContent,/-0.0401%/);
  await change(aria('Feature type'),'lot');
  await control('Draw');
  await control('Cancel');
  await control('Draw');
  const place=async(x,y)=>{
    await mouse('Down',x,y);
    await mouse('Up',x,y);
  };
  await place(125000,0);
  assert.match(q('.devInstructions').textContent,/100,000/);
  await place(15,30);
  await control('Undo point');
  await place(35,25);
  await place(35,55);
  await control('Fit plan');
  assert.ok(btn('Finish drawing').disabled);
  await place(65,55);
  await control('Finish drawing');
  await change(field('Feature name'),'Corner parcel');
  await after('Add to plan');
  assert.match(q('.devEditor').textContent,/450 ft²/);
  await change(aria('Feature type'),'electric');
  await control('Draw');
  await turn(()=>{
    fireEvent.pointerCancel(svg());
  });
  for(let i=0;i<=64;i++)await place(i,0);
  assert.match(q('.devInstructions').textContent,/64 points/);
  await after('Cancel');
});

// jsdom's pointer events lack mouse coordinates. Dispatch a MouseEvent
// with the same pointer event name to exercise the SVG transform boundary.
const mouse=(type,x,y,el=svg(),button=0)=>turn(()=>fireEvent(el,new MouseEvent('pointer'+type.toLowerCase(),
  {bubbles:true,button,clientX:x,clientY:y})));

test('selecting lots on the plan, panning, zooming, and canceling a pointer',async()=>{
  await startPlan();
  const shape=q('[data-feature="example-0"] polygon');
  const full=svg().getAttribute('viewBox');
  await mouse('Down',12,20,shape);
  await mouse('Move',13,21);
  await mouse('Up',13,21);
  assert.equal(q('.devEditor h3').textContent,'Lot 01');
  await control('Zoom to selection');
  assert.notEqual(svg().getAttribute('viewBox'),full);
  await control('Zoom in');
  await control('Zoom out');
  await control('Fit plan');
  assert.equal(svg().getAttribute('viewBox'),full);
  await mouse('Move',25,48);
  await mouse('Down',0,0);
  await mouse('Move',25,48);
  await mouse('Up',25,48);
  assert.notEqual(svg().getAttribute('viewBox'),full);
  await mouse('Down',1,2,shape,2);
  await mouse('Up',1,2);
  await control('Edit feature');
  await mouse('Down',1,2);
  await mouse('Up',1,2);
  assert.ok(q('.devEditor form'));
  await control('Cancel');
  await mouse('Down',1,2);
  await mouse('Up',1,2);
  assert.equal(q('.devEditor'),null);
  await click(row(/^Orchard Lane/));
  await control('Edit feature');
  await change(field('Road width (ft)'),'');
  await after('Apply changes');
  assert.match(q('.devEditor').textContent,/Road widthUnknown/);
  await click('Clear selection');
  await click(row(/^East basin/));
  await control(/^Retention/);
  assert.equal(q('.devEditor'),null);
});

test('home creation leaves a small lot unlinked, then accepts a corrected lot and a bounded home title',async()=>{
  await startPlan();
  await click(lot());
  await control('Edit feature');
  await change(field('Feature name'),'L'.repeat(80));
  for(const i of [2,3])await change(aria('East '+i+' (ft)'),10);
  await after('Apply changes');
  await control('Create home');
  await until(()=>q('.toast'));
  assert.match(q('.toast').textContent,/Lot width/);
  assert.ok(btn('Create home'));
  await control('Edit feature');
  for(const i of [2,3])await change(aria('East '+i+' (ft)'),100);
  await after('Apply changes');
  await control('Create home');
  await until(()=>q('.devHome strong'));
  assert.match(q('.devHome strong').textContent,/^L{80} · [a-f0-9]{6}$/);
});
