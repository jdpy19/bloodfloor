// BF-ENGINE. Three isolated service-load studies. All capacities and loads are
// scenario inputs. Never add them to the project, model or source register.
import {farmBuilding} from './farmBuildings.js';
import {farmHouses} from './farmConcepts.js';
import {indexModel,roofHeight} from './model.js';
import {engineeringReport,seedEngineering,addEngineeringRow} from './engineering.js';

const n=(v,k=1)=>Number(v.toFixed(k));
const lb=v=>n(v,0).toLocaleString('en-US')+' lb';
const section=r=>r.b+' × '+r.h+' in';
const hold=summary=>({approval:false,sections:[{title:'Structural sizing',summary,columns:[],rows:[],
  notes:['Use the current member and load schedules for an independent design.']}]});

// These framing assumptions apply only to the eight original layouts.
// Compare values, not serialization order. An edit to a support, opening,
// section, landing or assembly can invalidate the load path.
function matches(model,reference){
  return ['levels','assemblies','floors','walls','openings','roofs','stairs','members','footings'].every(k=>
    model[k]?.length===reference[k].length&&reference[k].every((row,i)=>
      Object.entries(row).every(([key,value])=>model[k][i]?.[key]===value)));
}

// BF-ENGINE. Delegate simple-span response, stress and deflection to the
// same Blood worksheet as the editor. The source stays blank. An available
// section is only a comparison against the assumed effective properties.
function compare(d,inputs,depths){
  const book=addEngineeringRow(seedEngineering(),'beams');
  book.beams=depths.map((h,i)=>({...book.beams[0],id:'B'+(i+1),name:'Assumption only',point:0,livePoint:0,
    totalRatio:240,variableRatio:360,...inputs,h}));
  const {results}=engineeringReport(book,d.p);
  const alternatives=book.beams.map(row=>{
    const c=results[row.id].calculation;
    const ratios=[['bending',c.stress/row.Fb],['shear',c.shear/row.Fv],['bearing',c.bearing/row.Fc],
      ['total deflection',c.total.deflection*row.totalRatio/c.span],
      ['variable deflection',c.variable.deflection*row.variableRatio/c.span]];
    const [limit,ratio]=ratios.sort((a,b)=>b[1]-a[1])[0];
    return {row,c,limit,ratio};
  });
  const match=alternatives.find(a=>a.ratio<=1);
  const trial=match??alternatives.at(-1);
  return {...trial,alternatives,exceeded:!match};
}
const demand=({limit,ratio,exceeded})=>(exceeded?'Over limit · ':'')+Math.ceil(1000*ratio)/10+'% '+limit;

// Simple, independent bays with a splice over each intermediate support.
// Center the clear bay on the entry. End post axes coincide with the beam
// ends, so their bases extend outside the paving and need separate pads.
function canopy(d,index,roofPsf){
  const {BEAM:beam,HOOD:hood,CANOPY:assembly}=index.byId;
  const run=beam.length/12,bays=run>50?7:run>20?5:1;
  const span=run/bays,post=5.5;
  const stations=Array.from({length:bays+1},(_,i)=>beam.x+beam.length*i/bays);
  // Equilibrium about the wall for a uniformly loaded roof projection D
  // with a beam inset 6 inches. Reaction width = D² / (2 × support run).
  const trib=hood.d**2/(24*(beam.y-hood.y));
  const point=hood.shape==='Gable Y';
  const area=trib*run,dead=20;
  // For a front gable, place the full symmetric front roof reaction at
  // midspan. Otherwise use distributed truss reactions.
  const load=point?{point:area*dead,livePoint:area*roofPsf,dead:0,variable:0}:{dead,variable:roofPsf};
  const trial=compare(d,{span,trib,...load,line:25,b:5.125,seat:post/2,E:1400000,Fb:1200,Fv:150,Fc:400},
    [7.5,9,10.5,12]);
  const {row,c}=trial;
  const supports=stations.map((x,i)=>({x,y:beam.y,force:c.total.reaction*(i===0||i===bays?1:2)}));
  const force=Math.max(...supports.map(s=>s.force));
  // Reserve 500 psf gross for the post, pier, pad and soil cover. Select
  // a square breadth in 6 inch steps. No concrete strength or depth check.
  const side=Math.max(18,6*Math.ceil(2*Math.sqrt(force/(1500-500))));
  const pressure=force/(side/12)**2+500;
  const low=roofHeight(hood,beam.x,beam.y+row.b/2);
  const lift=Math.ceil(beam.z+row.h+assembly.thickness+1-low);
  return {trial,bays,stations,supports,run,span,post,force,side,pressure,low,lift,point,trib};
}

// Study the widest exterior opening on the ground floor. Assume
// framing perpendicular to this wall over the local wing. Roof pressure
// acts on projected area. A second floor needs another bearing line if
// the wing exceeds the assumed 20 ft joist span.
function opening(d,index,roofPsf){
  const member=index.on('members','GROUND').filter(m=>m.type==='Header').sort((a,b)=>b.length-a.length)[0];
  const wall=index.byId[index.byId[member.id.slice(1)].host];
  const x=member.axis==='X',cx=member.x+(x?member.length/2:0),cy=member.y+(x?0:member.length/2);
  const roof=d.work.model.roofs.find(r=>r.x<=cx&&cx<=r.x+r.w&&r.y<=cy&&cy<=r.y+r.d);
  const trib=(x?roof.d:roof.w)/24;
  const upper=roof.level==='UPPER',floor=upper?Math.min(10,trib):0;
  const seat=4.5;
  const trial=compare(d,{span:(member.length+seat)/12,trib,dead:25+15*floor/trib,
    variable:roofPsf+40*floor/trib,line:upper?240:40,b:5.25,seat,E:1800000,Fb:1800,Fv:200,Fc:500},
    [7.25,9.25,11.875,14]);
  return {trial,member,wall,roof,trib,floor,stock:member.length+2*seat};
}

// One proposed joist line per house, station in local inches perpendicular
// to the span. Each 16 inch strip is below an upper plate, clear of stair
// and opening projections. The wall faces still need verified bearings.
const strips={
  'stone-cottage':['W31','W34','P3',161],
  'brick-manor':['W48','W55','P5',41],
  'cedar-house':['W44','W45','P4',329],
  'orchard-cottage':['W2','W3','P2',17],
  'garden-house':['W29','W30','P2',395],
  'woodland-house':['W32','W44','P4',377],
  'meadow-house':['W23','W3','P3',81],
  'modern-farmhouse':['W8','W24','P4',337]
};
function joist(d,index){
  const [a,b,plate,station]=strips[d.concept];
  const start=index.byId[a],end=index.byId[b];
  const along=start.axis==='X'?'y':'x';
  const span=(end[along]-start[along])/12;
  const trial=compare(d,{span,trib:16/12,dead:15,variable:40,line:0,b:1.75,seat:1.75,
    E:1800000,Fb:1800,Fv:200,Fc:500},[7.25,9.25,11.875]);
  return {a,b,plate,station,axis:start.axis,span,trial,remaining:index.byId.DECK.thickness-trial.row.h};
}

export function frameOptions(d,settings={}){
  const {roofPsf=30}=settings;
  if(!Number.isFinite(roofPsf)||roofPsf<20||roofPsf>60)return hold('Choose a variable roof load from 20 to 60 psf for this study.');
  const concept=farmHouses.find(h=>h.id===d?.concept);
  const model=d?.work?.model;
  if(!concept||!model||!d.p||!matches(model,farmBuilding(concept)))
    return hold('The framing study requires an unchanged gallery structure. Confirm the load path for this model.');
  const index=indexModel(model);
  const porch=canopy(d,index,roofPsf),header=opening(d,index,roofPsf);
  const floorBay=joist(d,index),j=floorBay.trial;
  const {run,span,post,stations,supports,force,side,pressure,low,lift,point,trial:beam}=porch;
  const {trial:lintel,member,wall,roof,trib,floor,stock}=header;
  const load=point?'Apply '+lb(beam.c.total.point)+' at midspan plus 25 lb/ft beam weight. Verify ridge and eave reactions.':
    'Apply '+n(beam.c.total.line,0)+' lb/ft including 25 lb/ft beam weight. Combine reactions at shared posts.';
  const sections=[
    {title:'Porch framing',summary:run+' ft run · '+supports.length+' posts · '+n(span,2)+' ft on center',
      columns:['Element','Trial size','Demand'],
      rows:[
        ['BEAM',section(beam.row),demand(beam)],
        ['Posts',post+' in square',lb(force)+' maximum'],
        ['Isolated pads',side+' × '+side+' × 12 in',n(pressure,0).toLocaleString('en-US')+' psf gross'],
        ['Canopy','Raise '+lift+' in',n(low-index.byId.BEAM.z,2)+' in available above beam base']
      ],
      notes:[
        'Post centers from the west beam end in feet · '+stations.map(x=>n((x-stations[0])/12,2)).join(', ')+'. Clear span between posts is '+n(span-post/12,2)+' ft. End posts extend beyond the paving.',
        'Assume 20 psf dead + '+roofPsf+' psf variable over '+n(porch.trib,2)+' ft tributary width. '+load,
        'Use separate spans with 2.75 in seats. Each end carries '+lb(beam.c.total.reaction)+'. Total beam deflection is '+n(beam.c.total.deflection,3)+' in.',
        'Reserve 8 in vertically for the roof and 1 in for detailing. Check the revised ridge, windows and flashing. Confirm uplift, lateral restraint, splices and post stability.',
        'Assume 1,500 psf gross bearing with 500 psf reserved for supports and soil cover. Verify soil, frost protection, pad thickness and reinforcement.'
      ]},
    {title:'Upper floor',summary:floorBay.plate+' · '+floorBay.a+' to '+floorBay.b+' · '+floorBay.axis+' = '+floorBay.station+' in',
      columns:['Element','Trial size','Demand'],
      rows:[
        ['Solid joist',section(j.row),demand(j)],
        ['Span',n(floorBay.span,2)+' ft on centers',n(j.c.total.deflection,3)+' in deflection'],
        ['Each end','1.75 in bearing',lb(j.c.total.reaction)],
        ['Floor zone',index.byId.DECK.thickness+' in',n(floorBay.remaining,3)+' in remaining']
      ],
      notes:[
        'One 16 in strip at 15 psf dead + 40 psf live. Reserve the remaining depth for deck and finish. Coordinate ducts, vibration and concentrated loads.',
        'Assume bearing at both wall axes. Verify the support walls, headers and continuous foundations under them. The trial does not size adjacent bays.'
      ]},
    {title:'Opening header',summary:member.id+' on '+wall.id+' · '+member.length+' in clear · '+roof.id+' above',
      columns:['Element','Trial size','Demand'],
      rows:[
        ['Header',section(lintel.row),demand(lintel)],
        ['Length',stock+' in with seats',lb(lintel.c.total.line)+'/ft'],
        ['Each end','4.5 in bearing',lb(lintel.c.total.reaction)],
        ['Deflection',n(lintel.c.total.deflection,3)+' in total',n(lintel.c.variable.deflection,3)+' in variable']
      ],
      notes:[
        'Widest ground opening only. Assume '+n(trib,2)+' ft of roof at 25 + '+roofPsf+' psf and '+lintel.row.line+' lb/ft for framing and wall.'+
          (floor?' Add '+n(floor,2)+' ft of floor at 15 + 40 psf. Confirm intermediate bearing.':''),
        'Assume framing perpendicular to '+wall.id+'. Verify truss reactions, masonry lintels, adjacent jambs and foundation transfer.',
        'Trial shear stress '+n(lintel.c.shear)+' psi. Bearing stress '+n(lintel.c.bearing)+' psi.'+
          (lintel.exceeded?' Reject this section and revisit the span or member family.':''),
        'Assumed effective timber properties in psi · bending / shear / end bearing / E. Porch 1,200 / 150 / 400 / 1.4M. Header and joist 1,800 / 200 / 500 / 1.8M.',
        'Independent simple spans at L/240 total and L/360 variable. No saved load cases are included. Verify snow drift, wind, products, exposure and connections.'
      ]}
  ];
  if(d.work.engineering?.beams.length)sections[0].summary+=' Reconcile all three trials with the project load cases.';
  return {approval:false,sections,porch,header,floorBay};
}
