import test from 'node:test';
import assert from 'node:assert/strict';
import {starter,validate,basis,propose,recordState,replaceDimensions,projectDay} from './domain/project.js';
import {coord,withCoord,canonical} from './domain/contract.js';
import {emptyDevelopment,sampleDevelopment,validateDevelopment} from './domain/development.js';
import {checkProject,publicReview} from './domain/review.js';
import {verifier} from './domain/verify.js';

const plan=(...features)=>({...emptyDevelopment(),features});
const lot=(id='lot-1',x=0,y=0)=>({
  id,name:'Lot '+id,kind:'lot',notes:'',padZ:null,project:null,
  points:[[x,y],[x+10,y],[x+10,y+10],[x,y+10]]
});
const home='92218af4-de84-40ad-b113-3b2ee29845ff';
const line={id:'ROW',kind:'road',name:'Main',notes:'',width:null,points:[[0,0],[100,0]]};
const check=(...features)=>validateDevelopment(plan(...features));

test('Legacy snapshots keep their references and all development revisions bind the complete plan',async()=>{
  const old=starter();
  assert.equal(await basis(old),'4c5e8139aaab4fe6e37190600d4a4878636b7e1ec2a8ddf75ad3503bdd5effee');
  assert.notEqual(await basis({...old,development:emptyDevelopment()}),await basis(old));
  const d={...old,development:plan(lot(),line)};
  const hash=await basis(d);
  d.records.brief={note:'Development review',by:'QA',date:projectDay(),basis:hash,file:null};
  assert.equal(recordState(d,'brief',hash),'recorded');
  assert.equal(await basis(canonical(d)),hash);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(d))),d);
  for(const patch of [{project:home},{padZ:0},{notes:'Regraded'},{points:lot('lot-1',2,2).points}]){
    const revised=validate({...d,development:plan({...lot(),...patch},line)});
    const changed=await basis(revised);
    assert.notEqual(changed,hash);
    assert.equal(recordState(revised,'brief',changed),'outdated');
  }
  assert.deepEqual(propose(d,{risers:16}).development,d.development);
  assert.deepEqual(replaceDimensions(d,{points:[]}).development,d.development);
  assert.deepEqual(withCoord(structuredClone(d),{field:coord(d).field}).development,d.development);
  assert.throws(()=>validate({...old,development:null}),/development field/);
  assert.throws(()=>validate({...old,development:undefined}),/development field/);
});

test('The example is an editable independent snapshot with all six layer kinds',()=>{
  const example=sampleDevelopment();
  const d=validate({...starter(),development:example});
  assert.equal(d.development,example);
  assert.deepEqual([...new Set(example.features.map(f=>f.kind))].sort(),
    ['electric','grade','lot','retention','road','sewer']);
  example.features[0].points[0][0]+=1;
  assert.notDeepEqual(example,sampleDevelopment());
  const blank=emptyDevelopment();
  blank.features.push(line);
  assert.deepEqual(emptyDevelopment().features,[]);
});

test('A house review neither publishes neighborhood labels and links nor authorizes work',async()=>{
  const development=plan({...lot(),project:home,notes:'Private pad and survey observations'});
  development.name='Private connection register';
  const d={...starter(),development};
  const review=publicReview(checkProject(d,await basis(d),verifier()));
  assert.equal(review.approval,false);
  assert.equal(review.allowedToBuild,false);
  for(const privateText of [development.name,development.features[0].notes,home])
    assert.ok(!JSON.stringify(review).includes(privateText));
});

test('The closed schema excludes external links, nested projects and derived results',()=>{
  for(const bad of [null,[],{name:'PUD'},Object.create(plan()),{...plan(),features:{}},
    {...plan(),approval:true},{name:' ',features:[]},{name:'PUD\nPlan',features:[]}])
    assert.throws(()=>validateDevelopment(bad));
  for(const bad of [null,{kind:'toString'},{kind:'building'},{kind:['road']},Object.create(line),
    {...line,width:undefined},{...line,slope:1},{...line,id:'A B'},{...line,id:['A']},{...line,id:'x'.repeat(65)},
    {...line,name:'\ud800'},{...line,name:'A'.repeat(81)},{...line,notes:'\u202e'},{...line,notes:'N'.repeat(501)}])
    assert.throws(()=>check(bad));
  for(const project of ['sample','https://example.org',home.toUpperCase(),[home],starter(),undefined])
    assert.throws(()=>check({...lot(),project}),/saved home/);
  assert.throws(()=>check(line,line),/unique/);
  assert.throws(()=>check({...lot(),project:home},{...lot('lot-2',10),project:home}),/one lot/);
  assert.doesNotThrow(()=>check({...lot(),project:home}));
});

test('Unknown readings stay distinct from measured zero and incoherent numeric fields fail before serialization',()=>{
  const {width,...base}=line;
  const cut={...base,kind:'grade',startZ:-100000,endZ:100000};
  const basin={...base,kind:'retention',storage:0,required:1e12,points:lot().points};
  check(cut);
  check(basin);
  check({...line,width:10000});
  check({...cut,kind:'sewer',startZ:0,endZ:null});
  for(const value of [undefined,Infinity,NaN,'0',false,1e12+1]){
    assert.throws(()=>check({...line,width:value}),/width/);
    assert.throws(()=>check({...basin,required:value}),/volume/);
    assert.throws(()=>check({...cut,startZ:value}),/elevation/);
    assert.throws(()=>check({...lot(),padZ:value}),/elevation/);
  }
  assert.throws(()=>check({...line,width:0}),/width/);
  assert.throws(()=>check({...basin,storage:-1}),/volume/);
  assert.throws(()=>check({...cut,endZ:-100001}),/elevation/);
});

test('Sketch precision, tuple arity and point count are bounded before entering the engine',()=>{
  check({...line,points:[[-100000,-1.001],[100000,1.001]],id:'a'.repeat(64),name:'A'.repeat(80),notes:'💧'.repeat(250)});
  for(const points of [null,[],[[1,1]],Array(65),[null,[0,0]],[[1],[2,3]],[[1,2,3],[2,3]],
    [[2,2],[1,undefined]],[[2,2],[NaN,0]],[[100000.001,1],[0,0]],[[0,.0001],[1,2]],[[0,1],['3',4]]])
    assert.throws(()=>check({...line,points}),/points|offsets/);
  assert.throws(()=>check({...lot(),points:line.points}),/3–64/);
  assert.throws(()=>check({...line,points:[[1,1],[1,1]]}),/duplicate/i);
  assert.throws(()=>check({...lot(),points:[[0,0],[1,1],[2,2]]}));
  const rows=Array.from({length:256},(_,i)=>lot(String(i),10*(i%16),10*Math.floor(i/16)));
  check(...rows);
  assert.throws(()=>check(...rows,line),/256/);
});

test('Adjacent lots can share edges or corners but nested and crossing interiors cannot be saved',()=>{
  check(lot(),lot('west',-10),lot('south',0,10),lot('northeast',10,-10),lot('north',0,-10));
  for(const other of [lot('same'),lot('edge',1),lot('diagonal',-1,-1),
    {...lot('inside'),points:[[1,1],[2,2],[2,1]]}])
    assert.throws(()=>check(lot(),other),/overlap/);
  // A set of disjoint diagonal strips defeats simple bounding-box rejection.
  const strips=Array.from({length:32},(_,i)=>{
    const top=Array.from({length:32},(_,n)=>[n*20,n*20+i*4+n%2]);
    return {...lot(String(i)),points:top.concat(top.toReversed().map(([x,y])=>[x,y+1]))};
  });
  assert.throws(()=>check(...strips),/Simplify/);
});
