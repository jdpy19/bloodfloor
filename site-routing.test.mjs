// BF-LOCATION. Keep real GIS fixtures separate from these decision tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blood,vector,describe} from './domain/blood.js';
import {propose,starter,validate,basis,designKey} from './domain/project.js';
import {coord,withCoord} from './domain/contract.js';
import {resolveSite,reviewOffice,sitePreview,placeProject} from './domain/site.js';
import {regulations,siteIndex,standardsReview,selectRegulations} from './domain/standards.js';
import {load} from './domain/verify.js';
import {checkProject,publicReview} from './domain/review.js';
import {permitPreview} from './domain/permit.js';
import {handover} from './drawings/handover.js';
import {runRegulations} from './regulations-cli.mjs';
import {runCli} from './work-cli.mjs';
import routing from './domain/routing.json' with {type:'json'};

const verify=await load(readFileSync('public/fieldwork.wasm'));
const house=(latitude,longitude,jurisdiction='City of Noblesville',asOf='2026-12-30')=>{
  const d={...starter(),site:{latitude,longitude},jurisdiction};
  return withCoord(d,{code:{...coord(d).code,asOf,scope:'new'}});
};
const ids=d=>resolveSite(d).sources;

test('a house pin changes the design basis and cannot smuggle a role or a missing number into stored projects',async()=>{
  const old=starter();
  const before=await basis(old);
  assert.deepEqual(sitePreview('   ',old),{});
  assert.deepEqual(placeProject(old,{}),old);
  for(const raw of ['1','39.7,','39.7, -86.1,1','90.1,1','0,180.1','0x12,0','-123,0','1,Infinity','1e1,4','40.1, -86.2 ft']){
    assert.throws(()=>placeProject(old,sitePreview(raw,old)),/decimal/);
  }
  const p=sitePreview(' 40.044708, -86.001106 ',old);
  const d=placeProject(old,p);
  assert.equal(p.match.municipality,'Noblesville, Indiana');
  assert.deepEqual(validate(d),d);
  assert.notEqual(await basis(d),before);
  assert.equal(designKey({...d,site:{longitude:d.site.longitude,latitude:d.site.latitude}}),designKey(d));
  assert.notEqual(designKey({...d,site:{...d.site,latitude:40.044709}}),designKey(d));
  assert.deepEqual(placeProject({...d,jurisdiction:'City of Noblesville'},{}),old);
  assert.equal(await basis(old),before);
  for(const site of [null,undefined,[],{},[40,-86],{...d.site,approved:true},...['40',null,NaN,Infinity,-91,91].map(latitude=>({...d.site,latitude})),{latitude:40,longitude:181}]){
    assert.throws(()=>validate({...d,site}));
  }
});

test('site selection separates Hamilton planning documents, municipal codes and county overlays',()=>{
  const all=new Set(regulations.documents.map(d=>d.id));
  for(const id of [...routing.countyOnly,...routing.extraterritorial])assert(all.has(id),id);
  const city=house(40.044708,-86.001106);
  const urban=ids(city);
  for(const id of ['NOB-PERMIT','NOB-SEWER','NOB-UDO','HAM-OSS','HAM-DRAIN','IN-IRC'])assert(urban.includes(id),id);
  for(const id of ['HAM-UDO','HAM-PERMIT','MAR-ZONE','HAM-CAR-UDO'])assert(!urban.includes(id),id);
  const rural=house(40.086314,-86.008159);
  assert(ids(rural).includes('NOB-UDO-SEWER'));
  assert(!ids(rural).includes('NOB-SEWER'));
  assert(!ids(rural).includes('NOB-PERMIT'));
  assert.equal(reviewOffice(rural),'Other');
  const county=house(40.145903,-85.929366,'Hamilton County');
  assert(ids(county).includes('HAM-PERMIT'));
  assert(!ids(county).includes('NOB-UDO'));
  assert.equal(reviewOffice(county),'Hamilton County');
  assert(!ids(house(39.96013,-86.051875)).includes('HAM-CAR-UDO'));
  assert.equal(resolveSite(house(39.857207,-86.167486)).missingLocalCode,true);
});

test('excluded cities retain countywide references and included towns get both local and Indianapolis sources',()=>{
  const speedway=ids(house(39.791169,-86.242860));
  assert(speedway.includes('MAR-SPEED-ZONE'));
  assert(speedway.includes('MAR-ZONE'));
  assert(speedway.every(id=>!id.startsWith('MAR-INDY-')&&!id.startsWith('HAM-')&&id!=='MAR-DRAIN-UPDATE'));
  const hills=ids(house(39.890217,-86.157617));
  assert(hills.includes('MAR-HILLS-CODE')&&hills.includes('MAR-INDY-PERMITS')&&hills.includes('MAR-DRAIN-UPDATE'));
  const cumberland=day=>ids(house(39.777956,-85.966654,'Other',day));
  const prior=cumberland('2026-12-31'),next=cumberland('2027-01-01'),unknown=cumberland('');
  assert(prior.includes('MAR-CUMB-PRIOR')&&prior.includes('MAR-INDY-PERMITS')&&!prior.includes('MAR-CUMB-PERMIT'));
  assert(next.includes('MAR-CUMB-PERMIT')&&!next.includes('MAR-INDY-PERMITS')&&!next.includes('MAR-CUMB-PRIOR'));
  assert(unknown.includes('MAR-CUMB-TRANSITION')&&['MAR-INDY-PERMITS','MAR-CUMB-PRIOR','MAR-CUMB-PERMIT'].every(id=>!unknown.includes(id)));
});

test('a stale office cannot activate a different permit packet or leak precise coordinates into public and agent reports',async()=>{
  for(const [d,office] of [
    [house(39.703277,-86.200089),'Other'],[house(40.044708,-86.001106,'Hamilton County'),'Other'],
    [house(40.086314,-86.008159),'Other'],[house(40.044708,-86.001106),'City of Noblesville'],
    [house(40.145903,-85.929366,'Hamilton County'),'Hamilton County'],[house(38.333333,-85.988899),'Other']
  ]){
    const hash=await basis(d),review=checkProject(d,hash,verify);
    const result=standardsReview(review),permit=permitPreview(d,hash);
    assert.equal(review.code.jurisdiction,office);
    assert.equal(result.jurisdiction,office);
    assert.equal(result.profileInScope,office!=='Other');
    assert.equal(permit.rows.length>0,office!=='Other');
    assert.equal(review.checks.some(c=>c.id.startsWith('CODE-DOC-')),office!=='Other');
    assert.equal(result.allowedToBuild,false);
    assert.equal(result.location.approval,false);
    assert.deepEqual(result.regulations.documents.map(s=>s.id),ids(d));
    assert.deepEqual(publicReview(review).standards,result);
    for(const number of Object.values(d.site))assert(!JSON.stringify(publicReview(review)).includes(String(number)));
    const cli=await runCli(['standards','review','-'],()=>JSON.stringify(d));
    const packet=JSON.parse(cli.stdout);
    assert.equal(packet.jurisdiction,office);
    assert.deepEqual(packet.regulations,result.regulations);
    if(office==='Other')assert(!handover(d,1,review,hash).includes('City of Noblesville'));
  }
});

test('locate CLI exposes only the candidate subset and rejects ambiguous coordinates and dates',()=>{
  const run=(...args)=>JSON.parse(runRegulations(['locate',...args]));
  for(const args of [[],[' '],['bad'],['0,0','2026-02-29'],['0,0','2026-01-01','extra']])assert.throws(()=>run(...args));
  const pin='39.703277,-86.200089';
  const current=run(pin,'2026-12-30');
  assert.equal(current.location.municipality,'Indianapolis, Indiana');
  assert.equal(current.regulations.catalogRevision,regulations.revision);
  assert.equal(current.location.approval,false);
  assert.deepEqual(run(pin).regulations,siteIndex(current.location));
  assert.equal(run('0,0').location.status,'outside');
  assert.deepEqual(selectRegulations(run('0,0').regulations,'','',''),[]);
});

test('bad rings, impossible feature results and arbitrary route packets are refused by Blood',()=>{
  const testRing=values=>vector(values,(p,n)=>blood().site_polygon(40,-86,p,n));
  for(const ring of [[],[0],[-1],[NaN],[1],[1,3,1,1,1],[1,8,0,0,0,1,1,1,0,1],[1,8,0,0,0,90.1,1,1,0,0]]){
    assert.equal(testRing(ring),-1);
  }
  const hit={hit:1,kind:'county',county:'Hamilton County, Indiana',name:'Hamilton County, Indiana'};
  const project=features=>JSON.parse(describe('site_route',{features,routing,documents:[]}));
  for(const row of [{...hit,hit:-1},{...hit,kind:'other'},{...hit,name:''}])assert.throws(()=>project([row]));
  assert.equal(project([hit,hit]).status,'conflict');
});

test('the Blood brief presents a location separately from confirmation',()=>{
  const route=resolveSite(house(40.044708,-86.001106));
  const form={name:'Example',pin:'40.044708, -86.001106',jurisdiction:'Unconfirmed'};
  const view=describe('studio_dialog',{dialog:'brief',form,route,busy:false});
  assert.match(view,/House coordinates/);
  assert.match(view,/Noblesville/);
  assert.match(view,/Unconfirmed/);
});

test('a move in local feet invalidates geographic selection and confirmation',()=>{
  const d=house(40.044708,-86.001106);
  for(const patch of [{x:2},{y:1}]){
    const moved=propose(d,patch);
    assert.equal('site' in moved,false);
    assert.equal(moved.jurisdiction,'Unconfirmed');
  }
  for(const patch of [{x:d.p.x},{y:d.p.y},{tread:11}]){
    assert.deepEqual(propose(d,patch).site,d.site);
  }
});
