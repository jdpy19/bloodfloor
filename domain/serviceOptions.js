// BF-ENGINE. A read-only comparison for the two-story gallery shells. Keep
// the trial workbook separate from the project. Blank sources intentionally
// prevent Blood from treating the scenario inputs as documented values.
import {canonical} from './contract.js';
import {engineeringReport,seedEngineering} from './engineering.js';
import {farmBuilding} from './farmBuildings.js';
import {farmHouses} from './farmConcepts.js';
import {modelReport} from './model.js';

const total=(items,fn)=>items.reduce((n,item)=>n+fn(item),0);
const whole=n=>Math.round(n).toLocaleString('en-US');
const one=n=>n.toFixed(1);
const asKva=va=>one(va/1000)+' kVA';
const shell=m=>JSON.stringify(canonical([m.levels,m.floors.filter(f=>f.use!=='Porch'),m.walls,m.spaces,m.assemblies,m.roofs]));
const area=p=>p.w*p.d/144;
const bed=s=>/bedroom|nursery/i.test(s.name);
const bath=s=>/bath|en suite/i.test(s.name);

// Project dimensions are inches. Use horizontal ceiling projections. In
// these layouts each upper plate sits entirely over an enclosed lower plate.
// Include the rim band once in the lower wall. Use nominal exterior openings
// including dormer windows, with a single assumed U for doors and glazing.
function winter(m,outside){
  const floors=m.levels.map(l=>total(m.floors.filter(f=>f.level===l.id&&f.use==='Enclosed'),area));
  const sqft=floors[0]+floors[1];
  const fresh=30*(1+m.spaces.filter(bed).length);
  const thermal=m.levels.map((l,i)=>{
    const walls=m.walls.filter(w=>w.level===l.id&&w.side!=='Interior');
    const glass=total(m.openings.filter(o=>walls.some(w=>w.id===o.host)),o=>o.w*o.h/144);
    const height=i===0?m.levels[1].z-l.z:l.height;
    const wall=total(walls,w=>w.length*height/144)-glass;
    const roof=i===0?floors[0]-floors[1]:floors[1];
    const floorUA=i===0?floors[0]*.03:0;
    const leakage=floors[i]*l.height/12*.2/60;
    const outdoor=leakage+fresh*.3*floors[i]/sqft;
    // Standard air approximation, 60 min/h × 0.075 lb/ft³ × 0.24 Btu/lb°F.
    const other=(floorUA+1.08*outdoor)*(70-outside);
    return {id:'H'+(i+1),name:l.name,source:'',wall,uw:.06,glass,ug:.30,roof,ur:.025,
      inside:70,outside,other,capacity:null};
  });
  return {thermal,sqft,floors,fresh};
}

// Choose the largest shared projection or the least orthogonal gap.
// A room overlap is a place to investigate a chase, never a clear shaft.
function waste(wet){
  const pairs=[];
  for(const low of wet.filter(s=>s.level==='GROUND')){
    for(const high of wet.filter(s=>s.level==='UPPER')){
      const x=Math.min(low.x+low.w,high.x+high.w)-Math.max(low.x,high.x);
      const y=Math.min(low.y+low.d,high.y+high.d)-Math.max(low.y,high.y);
      pairs.push({low,high,overlap:Math.max(0,x)*Math.max(0,y)/144,
        offset:(Math.max(0,-x)+Math.max(0,-y))/12});
    }
  }
  if(!pairs.length)return 'No upper wet rooms are labeled.';
  const {low,high,offset,overlap}=pairs.sort((a,b)=>a.offset-b.offset||b.overlap-a.overlap)[0];
  const label=low.name+' '+low.id+' and '+high.name+' '+high.id;
  return offset?'No wet rooms stack. Study separate risers at '+label+' ('+one(offset)+' ft minimum orthogonal gap).':
    'Study a shared chase at '+label+' ('+whole(overlap)+' ft² of plan overlap).';
}

// Room centers provide an orthogonal route allowance, not a pipe layout.
// Include six feet above the target floor, plus a separate fitting allowance.
function supply(m,base){
  const wet=m.spaces.filter(s=>bath(s)||/powder|kitchen|laundry|washroom/i.test(s.name));
  const flow=wet.filter(bath).length*2.5+4;
  const paths=wet.map(room=>{
    const rise=(m.levels.find(l=>l.id===room.level).z-m.levels[0].z)/12+6;
    const dx=Math.abs(base.x+base.w/2-room.x-room.w/2);
    const dy=Math.abs(base.y+base.d/2-room.y-room.d/2);
    return {room:room.id,name:room.name,rise,length:(dx+dy)/12+rise};
  });
  // Bound the pressure check by combining the longest run and highest rise,
  // even when these occur on different branches.
  const far=paths.sort((a,b)=>b.length-a.length)[0];
  const rise=Math.max(...paths.map(p=>p.rise));
  const water=[1,1.25].map((diameter,i)=>({id:'W'+(i+1),name:'Cold main '+diameter+' in',
    source:'',inlet:45,rise,loss:12,required:20,flow,diameter,velocity:5}));
  return {water,far,rise,flow,stack:waste(wet)};
}

// EIA, 3,412 Btu/kWh. Compare a simultaneous winter load at the panel.
// This balanced resistive equivalent cannot select a feeder or protection.
function electrical(sqft,btu){
  const general=2*sqft+4500,appliances=12000+5000+4500;
  const compressor=btu/3412*1000/2/.95;
  const va=general+appliances+compressor+7500;
  const simultaneous={id:'E1',name:'Winter coincidence',source:'',va,volts:240,
    amps:200,distance:80,resistance:.10,drop:2};
  // Study only. No credit in a service calculation for assumed interlocks.
  const managed={...simultaneous,id:'E2',name:'Storage heater and dryer deferred',va:va-4500-5000};
  return {general,appliances,compressor,va,power:[simultaneous,managed]};
}

export function serviceOptions(d,{outside=0}={}){
  const concept=farmHouses.find(h=>h.id===d.concept),m=d.work?.model;
  const hold={sections:[],approval:false};
  if(!concept||!m||![-10,0,10].includes(outside))return hold;
  // Preserve member and opening edits. Do not reuse zone, room or chase
  // assumptions on a changed shell or a building with geometry failures.
  if(shell(m)!==shell(farmBuilding(concept)))return hold;
  const geometry=modelReport(m);
  if(geometry.checks.some(c=>c.state==='fail'))return hold;

  const ground=m.spaces.filter(s=>s.level==='GROUND');
  const base=ground.find(s=>/^(Laundry|Utility)$/.test(s.name))??
    ground.find(s=>s.name==='Mudroom')??ground.find(s=>/^(Service hall|Pantry)$/.test(s.name));
  const origin=base.name+' '+base.id;
  const {thermal,sqft,floors,fresh}=winter(m,outside);
  const {water,far,rise,flow,stack}=supply(m,base);
  const study={...seedEngineering(),thermal,water};
  const evaluate=()=>engineeringReport(study,d.p,geometry.footprint,m).results;
  const first=evaluate();
  const zones=thermal.map((row,i)=>{
    const {btu}=first[row.id].calculation;
    const cfm=btu/(1.08*30);
    return {name:row.name,area:floors[i],btu,cfm,duct:Math.ceil(cfm/700*144)};
  });
  const btu=total(zones,z=>z.btu);
  const {general,appliances,compressor,va,power}=electrical(sqft,btu);
  study.power=power;
  for(const row of water){
    // Darcy–Weisbach in feet of head. Use the Blood velocity at full
    // simultaneous flow and the same 2.31 ft/psi as its pressure check.
    const speed=first[row.id].calculation.velocity;
    row.loss+=.025*(far.length+25)/(row.diameter/12)*speed**2/(2*32.174)/2.31;
  }
  const results=evaluate();
  const {amps,percent}=results.E1.calculation;
  const managedAmps=results.E2.calculation.amps;
  const mains=water.map(row=>({diameter:row.diameter,...results[row.id].calculation,over:results[row.id].state==='fail'}));
  const sections=[{
    title:'Heating and air',
    summary:whole(btu)+' Btu/h at '+outside+' °F · ducted heat pump with two zones',
    columns:['Zone','Area (ft²)','Heat (Btu/h)','Air (cfm)','Supply (in²)'],
    rows:zones.map(z=>[z.name,whole(z.area),whole(z.btu),whole(z.cfm),String(z.duct)]),
    notes:[
      'Reserve a closet by '+origin+'. Reserve hall soffits for insulated trunks and separate returns. Check headroom. Assume no joist cuts. Add balanced ventilation at '+fresh+' cfm and exhaust wet rooms outdoors.',
      'Wall, opening, ceiling and floor areas in ft². '+thermal.map((t,i)=>t.name+' '+[t.wall,t.glass,t.roof,i===0?floors[0]:0].map(whole).join(' / ')).join('. ')+'. Assume U values of 0.06, 0.30, 0.025 and 0.03 Btu/(h·ft²·°F), respectively.',
      'Assume 70 °F indoors, a vented crawlspace, 0.2 air changes/h and 70% heat recovery. Trial ventilation is 30 cfm plus 30 per bedroom including nurseries.',
      'Supply free area assumes 30 °F rise and 700 ft/min. Verify weather, leakage, ventilation, cooling, humidity and cold-weather capacity. Complete Manual J loads, Manual S selection and Manual D duct design.'
    ]
  },{
    title:'Electrical supply',
    summary:'Winter trial · '+asKva(va)+' · '+one(amps)+' A at 240 V · '+(results.E1.state==='fail'?'Over 200 A trial':'Within 200 A trial')+
      '. Deferring the dryer and water heater gives '+one(managedAmps)+' A.',
    columns:['Simultaneous loads','Allowance','Basis'],
    rows:[
      ['Lighting and outlets',asKva(general),'2 VA/ft² plus 4.5 kVA for kitchen and laundry'],
      ['Appliances',asKva(appliances),'Range 12, dryer 5, water heater 4.5 kVA'],
      ['Heat pump',asKva(compressor),'COP 2.0 and power factor 0.95'],
      ['Auxiliary heat','7.5 kVA','Concurrent resistance heat']
    ],
    notes:[
      'Reserve a dry panel wall near '+origin+'. Separate equipment circuits from lighting and outlets. Confirm utility entry and working space.',
      'Balanced 120/240 V with all loads on. Calculate code demand separately. At 80 ft one way and 0.10 Ω per 1,000 ft per conductor, resistive drop is '+percent.toFixed(2)+'% against a 2% target.',
      'Verify load controls before assuming reduced demand. Check nameplates, backup heat, leg balance, conductors and protection. Excludes EVs, well pumps and outbuildings.'
    ]
  },{
    title:'Water and waste',
    summary:flow+' gpm · '+one(far.length)+' ft to '+far.name+' '+far.room+'. '+stack,
    columns:['Clear bore (in)','Speed (ft/s)','Residual (psi)','Trial limits'],
    rows:mains.map(w=>[String(w.diameter),one(w.velocity),one(w.residual),w.over?'Outside target':'Within target']),
    notes:[
      'Reserve a manifold and storage heater by '+origin+'. Coordinate stacks, vents, cleanouts and the sewer exit with framing and foundations.',
      'Assume 2.5 gpm per full bath and 4 gpm combined for kitchen and laundry. Exclude extra sinks, irrigation and pool use. Test the longest room-center path at full flow with '+one(rise)+' ft maximum rise, 25 ft for fittings, Darcy factor 0.025 and 12 psi other losses.',
      'Assume 45 psi flowing at entry. Targets are at most 5 ft/s and at least 20 psi residual. Verify supply, fixture demand, branches, hot water recovery and backflow controls.'
    ]
  }];
  for(const [i,key] of ['thermal','power','water'].entries()){
    if(d.work.engineering[key].length)sections[i].summary+=' Reconcile with the project worksheet.';
  }
  return {sections,approval:false,study,zones,btu,va,amps,managedAmps,mains,far};
}
