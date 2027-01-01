// BF-DEVELOPMENT. A reversible alternative to the Option 1 sketch. Coordinates
// use its local feet east and south. Elevations share the unconfirmed terrain
// datum. None of the dimensions or thresholds below is an adopted standard.
import {bakerJamesFarm,farmDrives,farmBoundary,farmStudyPlacement} from './bakerJamesFarm.js';
import {farmHouse} from './farmHouses.js';
import {farmBuilding} from './farmBuildings.js';
import {elevation,terrain} from './farmGrade.js';
import {analyzeFeature} from './developmentAnalysis.js';

const snap=n=>Math.round(n*1000)/1000;
const n1=n=>n.toFixed(1);
const n2=n=>n.toFixed(2);
const whole=n=>Math.round(n).toLocaleString('en-US');
const chain=points=>analyzeFeature({kind:'grade',points}).length;
const closed=points=>[...points,points[0]];
const box=(x,y,w,d)=>[[x,y],[x+w,y],[x+w,y+d],[x,y+d]].map(pt=>pt.map(snap));
const area=points=>analyzeFeature({kind:'retention',points}).area;
const ground=([x,y])=>elevation(terrain.grid,x,y);

// Court center, entry walk route around the building, service exit on the
// actual enclosed plate, and index of the receiving storm structure.
// The last walk segment meets the south porch on the entry door axis.
const lots={
  F:{court:[838,-748],walk:[[828,-748]],exit:[803.711,-780],branch:0},
  H1:{court:[-126,-455],walk:[[-116,-455],[-100,-455]],exit:[-145,-426.41],branch:6},
  H2:{court:[213,-498],walk:[[203,-498],[177,-498]],exit:[204,-476.331],branch:4},
  H3:{court:[381,-40],walk:[[381,-30]],exit:[440,-31.365],branch:2},
  H4:{court:[-238,-55],walk:[[-238,-45]],exit:[-294,-42.157],branch:6},
  H5:{court:[66,69],walk:[[66,79]],exit:[24,79.464],branch:4},
  H6:{court:[461,-365],walk:[[461,-355]],exit:[482.142,-312],branch:0}
};
const source=bakerJamesFarm().features;
const path=id=>source.find(f=>f.id===id).points;
const siteKey=features=>JSON.stringify(features.map(f=>
  [f.kind,f.id,f.points,f.width,f.startZ,f.endZ,f.padZ,f.required,f.storage]));
const reference=siteKey(source);
const signatures=new Map();
function buildingKey(m){
  // Ignore property insertion order and non-geometric notes.
  return JSON.stringify([
    m.levels.map(l=>[l.id,l.z]),
    m.floors.map(f=>[f.id,f.level,f.x,f.y,f.w,f.d,f.use]),
    m.walls.map(w=>[w.id,w.level,w.axis,w.side,w.x,w.y,w.length]),
    m.openings.map(o=>[o.id,o.type,o.host,o.offset,o.w,o.sill])
  ]);
}
function home(lot,b){
  if(!b?.outlines||!b.p||!b.model||b.observed)return null;
  const id=lot.id,design=farmHouse(id);
  const expected=farmStudyPlacement(lot,design.dimensions);
  if(b.p.x!==expected.x||b.p.y!==expected.y)return null;
  if(!signatures.has(id))signatures.set(id,buildingKey(farmBuilding(design)));
  if(signatures.get(id)!==buildingKey(b.model))return null;
  // Require the mapped outlines and the linked model to describe the
  // same placement. A stale map cannot move site connections silently.
  const ox=expected.x+Math.min(...lot.points.map(pt=>pt[0]));
  const oy=expected.y+Math.min(...lot.points.map(pt=>pt[1]));
  const plates=b.model.floors.filter(f=>f.level==='GROUND').map(f=>box(ox+f.x/12,oy+f.y/12,f.w/12,f.d/12));
  if(JSON.stringify(plates)!==JSON.stringify(b.outlines.map(rect=>rect.map(pt=>pt.map(snap)))))return null;
  const corners=plates.flat();
  const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
  const x=Math.min(...xs),y=Math.min(...ys),south=Math.max(...ys);
  const center=[(x+Math.max(...xs))/2,(y+south)/2];
  const level=ground(center);
  if(level===null)return null;
  const pad=Math.round(level*10)/10;
  const walls=new Map(b.model.walls.map(w=>[w.id,w]));
  const door=b.model.openings.find(o=>{
    const wall=walls.get(o.host);
    return o.type==='Door'&&wall.level==='GROUND'&&wall.side==='South';
  });
  const entry=[snap(x+(walls.get(door.host).x+door.offset+door.w/2)/12),snap(south)];
  return {id,pad,entry,door:door.id,...lots[id]};
}

function run(kind,id,label,points,startZ,endZ,lot){
  const {length,slope}=analyzeFeature({kind:'grade',points,startZ,endZ});
  return {kind,id,label,points,lot,startZ,endZ,length,slope};
}
const profile=r=>[r.label,n1(r.length),n2(r.startZ),n2(r.endZ),n2(r.slope)];
const columns=['Route','Run ft','From ft','To ft','Grade %'];
// Sample interpolated grade differences. Subdivision adds no accuracy
// beyond the source grid. Retain the number of unsupported samples.
function sample(points,levels){
  const depths=[];
  let missing=0;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],count=Math.ceil(chain([a,b])/5);
    for(let j=0;j<=count;j++){
      const z=ground(a.map((v,k)=>v+(b[k]-v)*j/count));
      if(z===null)missing++;
      else depths.push(z-levels[i-1]-(levels[i]-levels[i-1])*j/count);
    }
  }
  return {depths,missing};
}
function earth(line){
  const {points,startZ,endZ,length}=line;
  const levels=points.map((_,i)=>i===0?startZ:startZ+(endZ-startZ)*chain(points.slice(0,i+1))/length);
  const {depths}=sample(points,levels);
  return [n1(Math.max(0,...depths)),n1(Math.max(0,-Math.min(...depths)))];
}
function accessFor(houses){
  const drives=[],walks=[],lines=[];
  for(const {id,pad,entry,court,walk,door} of houses){
    // Shift H4 south along the road from the new sanitary tie. Keep the
    // entire 12 ft wide throat west of the H4/H5 concept line.
    const start=id==='H4'?[-203.809,-111.275]:farmDrives[id][0];
    const [x,y]=court,dx=start[0]-x,dy=start[1]-y;
    const t=10/Math.max(Math.abs(dx),Math.abs(dy));
    const edge=[snap(x+dx*t),snap(y+dy*t)];
    const drive=run('drive','drive-'+id,id,[start,edge],ground(start),pad-.5,id);
    const parking={id:'court-'+id,kind:'court',label:id+' court',lot:id,points:closed(box(x-10,y-10,20,20))};
    const yTurn=snap(entry[1]+10);
    const path=[...walk,[walk.at(-1)[0],yTurn],[entry[0],yTurn],entry];
    const foot=run('walk','walk-'+id,id,path,pad-.5,pad,id);
    lines.push(drive,parking,foot);
    drives.push([...profile(drive),n1(pad),...earth(drive)]);
    walks.push([...profile(foot),door,n1(pad+1),...earth(foot)]);
  }
  return {lines,sections:[
    {title:'Driveways and parking',summary:'12 ft drives to 20 × 20 ft parking courts. Retain the 24 ft loop.',
      columns:[...columns,'Pad ft','Cut ft','Fill ft'],rows:drives,notes:[
        'Use contour ground at each road center and set the court rim 6 in below the trial pad. Intercept runoff at the court. Shift H4 west of the lot line. Cut and fill are maximum sampled centerline depths at 5 ft intervals or closer.',
        'Confirm SR 19 access with INDOT. Check road profiles, sight distance, fire access, turning paths, pavement and driveway transitions before fixing grades.'
      ]},
    {title:'Entry walks',summary:'4 ft walks from the parking court to the porch, aligned with the entry door. Review deep cuts at H1 and H4 and fill at H5.',
      columns:[...columns,'Door','Floor ft','Cut ft','Fill ft'],rows:walks,notes:[
        'Walk to pad level. Allow a further 1 ft to the proposed floor. Resolve steps or a ramp, landings, threshold and crossfall.',
        'Grades are end-to-end averages. Check maximum centerline cuts and fills against survey. Compare terracing at H1 and H4 and a raised walk at H5. Verify retaining needs and accessible routes.'
      ]}
  ]};
}

// Trace every run from high to low. Use Blood to measure each polyline.
// Intermediate junctions take their elevation from remaining station length.
function trunk(kind,id,label,points,endZ,fall){
  const z=endZ+chain(points)*fall;
  const line=run(kind,id,label,points,z,endZ);
  line.inverts=points.map((_,i)=>i===points.length-1?endZ:endZ+chain(points.slice(i))*fall);
  return line;
}
function drainageFor(houses,rainIn){
  // The prismoidal rule is exact for this ideal rectangular bowl with
  // constant side slopes. Exclude freeboard from the active water volume.
  const pool=box(-580,-600,230,370);
  const depth=5;
  const storage=depth*(area(box(-555,-575,180,320))+4*area(box(-567.5,-587.5,205,345))+area(pool))/6;
  const crest=closed(box(-587.5,-607.5,245,385));
  const bank=sample(crest,crest.map(()=>792.5));
  const runoff=area(farmBoundary)*rainIn/12;
  const margin=storage-runoff;
  const basin={id:'pool',kind:'basin',label:'High water',points:closed(pool),storage,runoff,margin,depth};
  const north=trunk('trunk','north','North',[[869,-735],[830,-656],[603,-593],[355,-583],[213,-582],
    [89,-582],[-143,-539],[-230,-523],[-355,-500]],790,.003);
  const south=trunk('trunk','south','South',[[391,-330],[379,-147],[329,-101],[233,-18],[60,-20],
    [-98,-22],[-203,-136],[-205,-260],[-355,-280]],790,.003);
  const drains=houses.map(({id,pad,court,branch})=>{
    const receiver=['F','H1','H2'].includes(id)?north:south;
    return run('drain','drain-'+id,id,[court,receiver.points[branch]],pad-3.25,receiver.inverts[branch],id);
  });
  return {lines:[basin,north,south,...drains],basin,sections:[
    {title:'Detention basin',summary:whole(Math.abs(margin))+' ft³ '+(margin<0?'shortfall':'remaining')+' at '+n2(rainIn)+' in of effective runoff. No confirmed outlet.',
      columns:['Water level','Elevation ft','Width ft','Length ft','Area ft²'],
      rows:[['Bottom','786.0','180','320','57,600'],['High','791.0','230','370','85,100']],notes:[
        'Assume uniform runoff across the 45.24 ac outline and no release. Compare '+whole(runoff)+' ft³ with '+whole(storage)+' ft³ of geometric storage. This is a volume sensitivity only.',
        'Allow 5H:1V banks and 1.5 ft of freeboard. Study a controlled west outlet with a high-level bypass. If gravity cannot empty the bowl, 48 h drawdown of full storage would average '+n2(storage/(48*3600))+' ft³/s before inflow. No receiving drain or discharge right is confirmed.',
        'The 792.5 ft crest requires up to '+n1(-Math.min(...bank.depths))+' ft fill at sampled points. Terrain coverage is incomplete. Check embankment stability, catchments, routing, release rate, tailwater, groundwater and overflow.'
      ]},
    {title:'Storm collectors',summary:'Two routes to the east bank. Outlets are 1 ft under water at the high stage.',
      columns,rows:[profile(north),profile(south)],notes:[
        'Assume 0.30% fall with outlets at 790 ft, submerged by 1 ft at high water. Check backwater, pipe sizes, cover and utility crossings. Obtain corridor rights.'
      ]},
    {title:'Court inlets',summary:'Pitch courts to center grates 3 in below the rim. Connect to the nearer collector.',
      columns,rows:drains.map(profile),notes:[
        'Start inverts 2.5 ft below the grate. Add an uphill interceptor and route roof water separately to storm inlets. Check inlet bypass and surface relief away from the house.'
      ]}
  ]};
}

// Screening only. Compare inside invert plus a 9 in allowance to interpolated
// ground at each bend and at no more than 5 ft intervals. Do not extrapolate
// across a missing tile or the off-site connection.
function coverProfile(line){
  const {missing,depths}=sample(line.points,line.inverts);
  const low=depths.length?Math.min(...depths)-.75:null;
  return {cover:missing?null:low,low,high:depths.length?Math.max(...depths):null};
}

// Evaluate the actual horizontal crossings of the two fixed networks.
// Any storm invert below the trial clearance above the sanitary crown
// requires a new profile, even if it could instead cross underneath.
function stormCrossings(mains,storm){
  const delta=(a,b)=>[a[0]-b[0],a[1]-b[1]];
  const cross=([x,y],[u,v])=>x*v-y*u;
  const segments=lines=>lines.flatMap(l=>l.points.slice(1).map((p,i)=>{
    const z=l.inverts??[l.startZ,l.endZ];
    return {a:l.points[i],v:delta(p,l.points[i]),z:t=>z[i]+t*(z[i+1]-z[i])};
  }));
  const sewers=segments(mains),gaps=[];
  for(const s of segments(storm))for(const m of sewers){
    const d=delta(m.a,s.a),det=cross(s.v,m.v);
    // The locked reference lines have no collinear overlaps. A parallel
    // pair gives nonfinite parameters, which cannot satisfy both ranges.
    const t=cross(d,m.v)/det,u=cross(d,s.v)/det;
    if(t>=0&&t<=1&&u>=0&&u<=1)gaps.push(s.z(t)-m.z(u)-.75);
  }
  return {count:gaps.length,gap:Math.min(...gaps)};
}
function sewerFor(houses,receiverFt,storm){
  // A closed road is not a closed gravity loop. Stop the east arm at H6.
  // The west arm ends at the outlet tee. Reverse the short tail into the
  // east arm. Remove the upstream spur before the farm connection.
  const w=path('collector-west');
  const connection=trunk('main','tie','Off-site',path('connection'),receiverFt,.005);
  const outlet=trunk('main','out','Outlet',path('outlet'),connection.startZ,.005);
  const west=trunk('main','west','West',[...w.slice(0,7),[-215.704,-124.247],w[8]],outlet.startZ,.005);
  const east=trunk('main','east','East',[[396.965,-318],...path('collector-east').slice(0,7).reverse(),w[8]],outlet.startZ,.005);
  const farm=trunk('main','farm','Farm',path('collector-farm').slice(1),west.startZ,.004);
  const mains=[farm,west,east,outlet,connection];
  const ties={F:[farm,0],H1:[west,4],H2:[west,1],H3:[east,3],H4:[west,7],H5:[east,5],H6:[east,0]};
  const laterals=houses.map(({id,pad,exit})=>{
    const [main,index]=ties[id];
    const points=[exit,main.points[index]],startZ=pad-4;
    const line=run('lateral','service-'+id,id,points,startZ,startZ-chain(points)*.02,id);
    line.tie=main.inverts[index];
    line.drop=line.endZ-line.tie-2/12;
    return line;
  });
  for(const main of mains)Object.assign(main,coverProfile(main));
  const shallow=mains.filter(m=>m.low!==null&&m.low<3);
  const deepest=Math.max(...mains.map(m=>m.high).filter(Number.isFinite));
  const crossing=stormCrossings([...mains,...laterals],storm);
  const maximum=Math.min(...laterals.map(l=>receiverFt+l.drop));
  const blocked=laterals.filter(l=>l.drop<0);
  return {lines:[...mains,...laterals],crossing,maximum,sections:[
    {title:'Gravity mains',summary:'8 in mains at 0.40% from the farm and 0.50% elsewhere to an assumed '+n2(receiverFt)+' ft receiving invert. '+
        (blocked.length?'Insufficient fall at '+blocked.map(l=>l.label).join(', ')+'.':'Minimum spare fall '+n2(maximum-receiverFt)+' ft before losses.')+
        (shallow.length?' Below 3 ft trial cover on '+shallow.map(m=>m.label).join(', ')+'.':''),
      columns:[...columns,'Cover ft'],rows:mains.map(m=>[...profile(m),m.cover===null?'Unknown':n2(m.cover)]),notes:[
        'Send farm flow west. Move the H6 tie 38 ft south to start the east branch clear of its storm lead. Both arms drain to the outlet tee. Add structures at bends and junctions. Confirm the off-site easement and actual receiving invert.',
        'Sample every 5 ft or closer. Unknown means incomplete terrain. Allow 9 in above the invert for the crown. '+(deepest>0?'Deepest sampled invert is '+n1(deepest)+' ft below terrain. ':'All sampled inverts exceed ground. ')+'Verify trenching, bedding, cover, flow and capacity.',
        crossing.count+' storm crossings. Least storm invert above sanitary crown is '+n2(crossing.gap)+' ft. '+(crossing.gap<1.5?'Revise for the 1.5 ft trial gap. ':'')+'Check actual wall thicknesses and clearances.'
      ]},
    {title:'House laterals',summary:blocked.length?'Insufficient fall at '+blocked.map(l=>l.label).join(', ')+'. Regrade or evaluate pumping.':'6 in laterals at 2% fall to proposed drop connections.',
      columns:[...columns,'Main ft','Drop ft'],rows:laterals.map(l=>[...profile(l),n2(l.tie),n2(l.drop)]),notes:[
        'Start 6 in services 4 ft below each pad at 2% fall. Drop is remaining fall after a 2 in crown offset. A negative value is a deficit. Detail cleanouts and drop structures with the utility.',
        'The limiting receiving invert is about '+n1(maximum)+' ft before allowing for losses. Move the H4 junction 20.57 ft west of the proposed H5 line. Verify cover below the H2 court, survey, easements, plumbing exits, backups and service depths.'
      ]}
  ]};
}

export function siteOptions(plan,buildings,{rainIn=2,receiverFt=780}={}){
  if(!Number.isFinite(rainIn)||rainIn<0||rainIn>12||!Number.isFinite(receiverFt)||receiverFt<750||receiverFt>820)return null;
  if(siteKey(plan.features)!==reference)return null;
  const houses=plan.features.filter(f=>f.kind==='lot').map(l=>home(l,buildings.get(l.project)));
  if(houses.includes(null))return null;
  // Break references to module constants before exposing any line geometry.
  const drainage=drainageFor(houses,rainIn);
  return structuredClone({approval:false,access:accessFor(houses),drainage,sewer:sewerFor(houses,receiverFt,drainage.lines.slice(1))});
}
