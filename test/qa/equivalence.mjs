// BF-ENGINE. Exercise both implementations on identical inputs. The retired
// JS engine is read only from this immutable historical tree, never shipped.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const references=['36603551f5d58cf7bd30f626d290f9f784eec6e3c62fc1c7d60be664592f44ba',
  'b02ab6beccc3ef3cbb9c76db803d2f754bb699311ddc1d7cc88c0263f81f5f16',
  '7217cf364e222b833155d23eec8e4d7fe8f05cb79dfa4ddddf8849732ea0b9a8'];
const load=async dir=>{
  const get=path=>import(pathToFileURL(join(dir,path+'.js')));
  const {load}=await get('domain/verify');
  const check=await load(readFileSync(join(dir,'public/fieldwork.wasm')));
  const tools={check};
  for(const file of ['domain/project','domain/contract','domain/review','domain/engineering',
    'domain/proposals','domain/intake','drawings/cad','drawings/model-cad','domain/field','domain/stages','domain/asbuilt','domain/permit','drawings/plot','drawings/documents','drawings/bim','drawings/projection','drawings/sheets']){
    Object.assign(tools,await get(file));
  }
  return tools;
};
const stats={projects:0,verdicts:0,numeric:0,asBuilt:0,sheets:0,edgeChecks:0,projectionPoints:0,contactChecks:0,
  beamLimitChecks:0,beamPowerCases:0,views:0,ifc:0,calibrations:0,dxf:0,proposals:0,imports:0,rotations:0};
const seeded=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
let random;
const pick=n=>Math.floor(random()*n);

function design(old,i){
  const project=old.starter();
  project.jurisdiction=['City of Noblesville','Hamilton County','Unconfirmed','Other'][i%4];
  const p=project.p;
  Object.assign(p,{width:648+pick(19)*12,depth:456+pick(13)*12,split:216+pick(9)*6,
    hall:84+pick(5)*6,porch:60+pick(9)*6,pitch:6+pick(7),rise:116+pick(21),
    risers:13+pick(6),tread:9+pick(9)/4,side:20,front:30,rear:40,accuracy:i%3,
    x:pick(211),y:pick(331),startZ:816+random(),endZ:814+random(),run:10+random()*125});
  if(i%3)p.points=[[0,0],[180+pick(61),0],[240,360],[0,300+pick(61)]];
  if(i%7===0)p.points.reverse();
  if(i%11===0)p.points=[[0,0],[210,360],[0,360],[240,0]];
  const m=old.currentModel(project);
  if(i%2){
    m.openings[0].offset=pick(300);
    m.stairs[0].dir=['East','West','North','South'][pick(4)];
    m.roofs[0].shape=['Gable X','Gable Y','Flat'][pick(3)];
    m.spaces[0].w=60+random()*220;
    m.members.push({id:'QA1',level:'L1',axis:'Y',length:120,x:12,y:14,z:97,width:4,depth:12,
      count:1+pick(7),spacing:18,spec:'Synthetic',type:'Beam'});
  }
  let eng=old.seedEngineering();
  Object.assign(eng.boundary,{name:'S',grid:'local',datum:'test',source:'test',east:200,north:100,
    limit:20,margin:i%5});
  function add(group,row){
    eng=old.addEngineeringRow(eng,group);
    Object.assign(eng[group].at(-1),{name:'Sample',source:i%17?'Synthetic':''},row);
  }
  const b={span:5+random()*20,trib:3+random()*12,b:3+random(),h:6+random()*10,
    dead:20,variable:40,line:pick(50),point:pick(900),livePoint:pick(250),
    E:1600000,Fb:1000,Fv:100,Fc:400,seat:2,totalRatio:240,variableRatio:360,
    post:5000,baseArea:3,extra:1500,soil:1500};
  add('beams',{...b,member:i%2?'QA1':''});
  add('beams',{...b,from:'B1',dead:10,variable:25,span:10});
  if(i%5===0)eng.beams[0].E=null;
  if(i%3===0)eng.beams.reverse();
  add('thermal',{wall:1200,uw:.05,glass:250,ug:.4,roof:2000,ur:.025,inside:70,
    outside:pick(40),other:4000,capacity:16000});
  add('power',{va:2400,volts:120,distance:pick(300),resistance:1,drop:3,amps:20});
  add('water',{inlet:65,rise:random()*30,loss:15,required:35,flow:12,diameter:1,velocity:4});
  add('easements',{ax:15,ay:30,bx:random()*240,by:random()*360,radius:5,margin:1});
  const triangle={xA:0,yA:0,zA:0,fA:random(),xB:18,yB:0,zB:0,fB:-random(),xC:0,yC:12,zC:0,fC:-1};
  add('grades',triangle);
  add('grades',{...triangle,xA:i%3?18:2,yA:12});
  add('utilities',{ax:0,ay:0,bx:60,by:80,start:900,end:898+random()*3,
    groundStart:906,groundEnd:904,diameter:11,wall:1,slope:1,cover:4});
  add('drainage',{duration:20,tc:15,acres:5,intensity:4,before:.2,after:random(),capacity:11});
  add('disturbance',{kind:'Single-family lots in development',count:1+pick(20),area:random()});
  const work=old.coord(project);
  return old.withCoord(project,{engineering:eng,model:i%2?m:null,code:{...work.code,scope:'new',asOf:'2024-01-01'}});
}

function compare(a,b,path){
  if(typeof a==='number')stats.numeric++;
  if(path.endsWith('.state'))stats.verdicts++;
  if(Object.is(a,b))return;
  if(a instanceof Map||b instanceof Map){assert.deepStrictEqual(b,a,path);return}
  if(a&&b&&typeof a==='object'&&typeof b==='object'){
    assert.equal(Array.isArray(a),Array.isArray(b),path);
    assert.deepStrictEqual(Object.keys(b).sort(),Object.keys(a).sort(),path);
    for(const k of Object.keys(a))compare(a[k],b[k],path+'.'+k);
  }else assert.equal(b,a,path);
}
// IEEE 754 positive finite binary64 numbers are ordered by their bit patterns.
// A fixed decimal step could miss a one-bit deflection regression.
function beamBoundaries(old,next){
  const value=new Float64Array(1),bits=new BigUint64Array(value.buffer);
  function adjacent(x,steps){
    assert(Number.isFinite(x)&&x>0);
    value[0]=x;
    bits[0]+=BigInt(steps);
    return value[0];
  }
  const site=old.starter().p;
  const sheet=old.addEngineeringRow(old.seedEngineering(),'beams');
  const beam=Object.assign(sheet.beams[0],{name:'Bending',source:'Synthetic',trib:10,b:4,dead:20,variable:40,
    line:0,point:0,livePoint:0,E:1600000,Fb:1000,Fv:100,Fc:400,seat:2,totalRatio:240,variableRatio:360,
    post:5000,baseArea:3,extra:1500,soil:1500});
  function check(label){
    const before=old.engineeringReport(sheet,site);
    compare(before,next.engineeringReport(sheet,site),label);
    assert(Number.isFinite(before.results.B1.calculation.total.deflection),label);
    return before;
  }
  // Includes 8.82 and 9.54 ft, where changing pow implementations flipped
  // decisions in the original migration. Exercise both sides of each limit.
  for(let i=0;i<300;i++){
    Object.assign(beam,{span:8+i/100,h:10+i/100});
    const calc=old.engineeringReport(sheet,site).results.B1.calculation;
    for(const step of [-2,-1,0,1,2]){
      for(const key of ['total','variable'])beam[key+'Ratio']=adjacent(calc.span/calc[key].deflection,step);
      const label='beam span '+beam.span+' ft, divisor offset '+step;
      const report=check(label);
      for(const id of ['ENG-B1-TOTAL','ENG-B1-VARIABLE']){
        const {state}=report.checks.find(c=>c.id===id);
        if(Math.abs(step)===2)assert.equal(state,step<0?'pass':'fail',label+' '+id);
        stats.beamLimitChecks++;
      }
    }
  }
  // Exercise cubed depth, cubed span and fourth-power span through the
  // public API. Cover the input endpoints and linear and logarithmic samples.
  Object.assign(beam,{totalRatio:240,variableRatio:360,point:325,livePoint:75});
  function powerCase(span,h){
    Object.assign(beam,{span,h});
    check('beam powers, span '+span+' ft, depth '+h+' in');
    stats.beamPowerCases++;
  }
  for(const span of [.00001,200])for(const h of [.00001,500])powerCase(span,h);
  const sample=seeded(284757559);
  for(let i=0;i<512;i++){
    const dimension=max=>i%2 ? .00001+(max-.00001)*sample() : .00001*(max/.00001)**sample();
    powerCase(dimension(200),dimension(500));
  }
}
// Keep placement, representation, references and text byte-exact. Pin the
// generated IDs across the two serializers and strip only the export time.
function massing(api,p){
  const uuid=crypto.randomUUID;
  let index=0;
  try{
    crypto.randomUUID=()=>('00000000-0000-4000-8000-'+String(++index).padStart(12,'0'));
    return api.ifc(p).replace(/(FILE_NAME\('fieldwork\.ifc',')\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ'/,"$1FIXED'");
  }finally{crypto.randomUUID=uuid}
}

function calibration(engine){
  const choose=seeded(54218);
  for(let i=0;i<1024;i++){
    const coords=Array.from({length:8},()=>Math.floor(choose()*6500));
    const distance=offset=>Math.hypot(coords[offset+2]-coords[offset],coords[offset+3]-coords[offset+1]);
    const a=engine.measure_trace(...coords.slice(0,4)),b=engine.measure_trace(...coords.slice(4));
    assert.equal(a,distance(0));
    assert.equal(b,distance(4));
    const known=choose()*1000,unit=i%2?12:1;
    const inches=known*unit*distance(4)/distance(0);
    assert.equal(engine.measure_length(a,b,known,unit,0),inches);
    assert.equal(engine.measure_length(a,b,known,unit,1),Math.round(inches));
    stats.calibrations++;
  }
}

async function run(old,next){
  calibration(next.check.blood);
  const rotations=Array.from({length:721},(_,i)=>i-360);
  const angleSource=seeded(0xBAD1A5);
  for(let exponent=4;exponent<=307;exponent++) {
    const angle=(1+angleSource()*8)*10**exponent;
    rotations.push(angle,-angle);
  }
  rotations.push(11922,-11922,Number.MAX_VALUE,-Number.MAX_VALUE);
  for(const angle of rotations){
    const transform='translate(1.125 -2.5) scale(-1 1) rotate('+angle+')';
    assert.deepStrictEqual(next.cadTransform(transform),old.cadTransform(transform),'CAD rotation '+angle);
    stats.rotations++;
  }
  for(let i=0;i<256;i++){
    const d=i===0?old.starter():design(old,i);
    const hash=await old.basis(d);
    if(i){
      const basis=i%13?hash:'e'.repeat(64);
      const note={basis,by:'Test',date:'2024-01-01',note:'Reference',file:null};
      d.records.boundary={...note,values:{distance:200,error:[.15,.1501,.1499][i%3]}};
      d.records.civil={...note,values:{wall:812,out:811.5+random()-.5}};
      d.records.final={...note,readings:{risers:[8,8.25,8.375],treads:[10,10.375]}};
      d.work.code.readings['rail.ST1']={basis,reference:'rail',exception:false,value:33+pick(7)};
      d.work.code.rooms={Z1:{basis,reference:'room',type:'bedroom',window:[24,35,43+pick(3)]}};
      d.work.field=old.appendField(d.work.field,basis,{kind:'issue',title:'Dimension',owner:'QA',note:'Verify',
        date:'2024-01-01',status:i%5?'open':'hold',due:'2024-01-02'});
    }
    const input=structuredClone(d);
    assert.equal(await next.basis(input),hash);
    const views=t=>{
      const model=t.currentModel(input);
      const report=t.check(input,hash);
      return {model,report,review:t.checkProject(input,hash,t.check),progress:t.progress(input,hash,report),packet:t.permitPreview(input,hash)};
    };
    const before=views(old),after=views(next);
    compare(before,after,'project '+i);
    assert.deepStrictEqual(input,d);
    assert.equal(after.review.approval,false);
    assert.equal(after.review.allowedToBuild,false);
    assert.equal(massing(next,input.p),massing(old,input.p),'IFC '+i);
    stats.ifc++;
    for(const view of ['elevation','section','axon','floor','upper','plot']){
      assert.deepStrictEqual(next[view](input.p),old[view](input.p),view+' '+i);
      stats.views++;
    }
    if(i%8<=1){
      assert.equal(next.dxf(input.p),old.dxf(input.p),'template DXF '+i);
      assert.equal(next.modelDxf(after.model),old.modelDxf(before.model),'model DXF '+i);
      stats.dxf+=2;
      const patch=i%2?{objects:[{collection:'levels',id:'L1',changes:{name:'Ground · '+i}}]}:
        {changes:{x:input.p.x+.125}};
      const preview=t=>t.previewProposal(input,'sample',i,{project:'sample',base:i,design:hash,...patch},t.check);
      compare(await preview(old),await preview(next),'proposal '+i);
      stats.proposals++;
      const model=structuredClone(before.model);
      model.levels[0].name='Ground · '+i;
      model.members=model.members.filter(r=>r.id!=='QA1');
      model.spaces[0].w+=.125;
      const inspect=t=>t.inspectBuilding(input,model,t.check);
      compare(await inspect(old),await inspect(next),'import '+i);
      stats.imports++;
      assert.deepStrictEqual(input,d);
    }
    if(i%32===0){
      const a=old.modelSheets(before.model),b=next.modelSheets(after.model);
      assert.deepStrictEqual(b,a,'drawing set '+i);
      stats.sheets+=a.length;
    }
    const dim={id:'L1',key:'z',observed:(random()*300-150).toFixed(6),tolerance:(random()*3).toFixed(6)};
    before.model.levels[0].z=after.model.levels[0].z=i%3?random()*50-25:5e-324;
    compare(old.compareDimension(before.model,dim),next.compareDimension(after.model,dim),'as-built '+i);
    stats.asBuilt++;
    stats.projects++;
  }
  for(let i=0;i<=600;i++){
    const d=old.starter(),theta=i*Math.PI/1200;
    d.p.points=[[0,0],[.00001*Math.cos(theta),.00001*Math.sin(theta)],[240,0],[240,360],[0,360]];
    compare(old.check(d).lot,next.check(d).lot,'short edge '+i);
    stats.edgeChecks++;
  }
  // An east wall exactly on the sketch boundary must never move to the
  // inside when a GeoJSON polygon is imported again into a fresh project.
  const touching=JSON.stringify({type:'Polygon',coordinates:[[[-86,38.003],[-85.999,38.003],
    [-85.999,38.004],[-86,38.004],[-86,38.003]]]});
  const placement=api=>{
    const d=api.starter();
    Object.assign(d.p,api.readParcel(touching),{x:228.15054608373714});
    return api.check(d).checks.find(c=>c.id==='GEO-03').state;
  };
  assert.equal(placement(old),'fail');
  assert.equal(placement(next),'fail');
  stats.contactChecks++;
  for(let i=0;i<10000;i++){
    const x=random()*300-150,y=random()*179.99-89.995;
    const data=JSON.stringify({type:'Polygon',coordinates:[[[x,y],[x+.001,y],[x,y+.002],[x,y]]]});
    const a=old.readParcel(data),b=next.readParcel(data);
    assert.deepStrictEqual(b,a,'projection at '+x+', '+y);
    stats.projectionPoints+=a.points.length;
    if(i%40===0 && a.lotW>125){
      const d=old.starter();
      const limit=a.lotW-d.p.width/12;
      for(const x of [limit-1e-10,limit,limit+1e-10]){
        Object.assign(d.p,a,{x});
        const expected=old.check(d).lot;
        Object.assign(d.p,b);
        assert.deepStrictEqual(next.check(d).lot,expected,'east wall contact at '+y);
        stats.contactChecks++;
      }
    }
  }
  for(const [a,b] of [[179.99999999999997,89.99],[-179.99999999999997,-89.99],[180,89.99],[-180,-89.99]]){
    const data=JSON.stringify({type:'Polygon',coordinates:[[[0,b],[a,b],[0,Math.sign(b)*90],[0,b]]]});
    assert.deepStrictEqual(next.readParcel(data),old.readParcel(data),'longitude wrap '+a);
    stats.projectionPoints+=3;
  }
  beamBoundaries(old,next);
}
for(const baseline of references){
  const root=mkdtempSync(join(tmpdir(),'bloodfloor-reference-'));
  const archived=join(root,'reference.tar');
  try{
    execFileSync('git',['archive',baseline,'--output='+archived,'domain','drawings','package.json','public/fieldwork.wasm']);
    execFileSync('tar',['xf',archived,'-C',root]);
    random=seeded(0x00b100d);
    for(const key of Object.keys(stats))stats[key]=0;
    await run(await load(root),await load(resolve('.')));
    console.log('Release equivalence',baseline.slice(0,12),JSON.stringify(stats));
  }finally{
    rmSync(root,{recursive:true,force:true});
  }
}
