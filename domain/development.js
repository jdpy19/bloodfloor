import {blood,text} from './blood.js';
import {analyzeFeature,lotsOverlap} from './developmentAnalysis.js';
export {sampleDevelopment} from './developmentSample.js';

// BF-DEVELOPMENT. Product limits for a bounded local sketch in feet, not
// construction criteria. Only entered facts survive a project round trip.
export const developmentLimits=Object.freeze({
  features:256,points:64,name:80,notes:500,coordinate:100000,width:10000,storage:1e12
});
const limits=developmentLimits;
const attributes={
  lot:['project','padZ'],road:['width'],sewer:['startZ','endZ'],
  electric:[],grade:['startZ','endZ'],retention:['storage','required']
};

export function emptyDevelopment(){
  return {name:'New development',features:[]};
}

function check(ok,message){
  if(!ok)throw Error(message);
}
function exact(row,keys){
  check(row&&[Object.prototype,null].includes(Object.getPrototypeOf(row))&&
    Object.keys(row).length===keys.length&&keys.every(key=>Object.hasOwn(row,key)),
    'Unexpected or missing development field.');
}
function clean(value,max){
  return typeof value==='string'&&value.length<=max&&
    !/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(value);
}
function name(value){
  check(clean(value,limits.name)&&value.trim()&&!/[\n\u2028\u2029]/.test(value),
    'Enter a single-line development or feature name of 1–80 characters.');
}
function elevation(value){
  return Number.isFinite(value)&&Math.abs(value)<=limits.coordinate;
}
function point(value){
  // Reconstruct to avoid rejecting exact decimal inputs such as 1.001
  // when the intermediate floating point product is just below 1001.
  return elevation(value)&&value===Math.round(value*1000)/1000;
}
function validateAttributes(row,linked){
  for(const key of attributes[row.kind]){
    const value=row[key];
    if(value===null)continue;
    if(key==='project'){
      check(typeof value==='string'&&value.length===36&&text(value,blood().service_id),'Choose a saved home project.');
      check(!linked.has(value),'A home project can only be linked to one lot in this development.');
      linked.add(value);
    }else if(key==='width'){
      check(Number.isFinite(value)&&value>0&&value<=limits.width,'Enter a positive road width up to 10,000 ft.');
    }else if(key==='storage'||key==='required'){
      check(Number.isFinite(value)&&value>=0&&value<=limits.storage,'Enter a volume from 0 to 1 trillion cubic feet.');
    }else{
      check(elevation(value),'Enter an elevation from −100,000 to 100,000 ft.');
    }
  }
}

function validateLots(lots){
  // Skip disjoint boxes and touching boundaries before the Blood test.
  // Bound worst-case work even for adversarial interleaved, concave lots.
  let budget=2000000;
  const boxes=[];
  for(const lot of lots){
    const xs=lot.points.map(p=>p[0]),ys=lot.points.map(p=>p[1]);
    const left=Math.min(...xs),top=Math.min(...ys),right=Math.max(...xs),bottom=Math.max(...ys);
    for(const prev of boxes){
      if(left>=prev.right||top>=prev.bottom||right<=prev.left||bottom<=prev.top)continue;
      budget-=lot.points.length*prev.lot.points.length;
      check(budget>=0,'Simplify complex lot boundaries before adding more lots.');
      check(!lotsOverlap(lot,prev.lot),'Lots “'+lot.name+'” and “'+prev.lot.name+'” overlap.');
    }
    boxes.push({lot,left,top,right,bottom});
  }
}

export function validateDevelopment(plan){
  exact(plan,['name','features']);
  name(plan.name);
  check(Array.isArray(plan.features)&&plan.features.length<=limits.features,'Use up to 256 development features.');
  const ids=new Set(),linked=new Set(),lots=[];
  for(const row of plan.features){
    check(typeof row?.kind==='string'&&Object.hasOwn(attributes,row.kind),'Unknown development feature type.');
    exact(row,['id','name','kind','points','notes',...attributes[row.kind]]);
    check(typeof row.id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(row.id)&&!ids.has(row.id),'Use a unique development feature ID.');
    ids.add(row.id);
    name(row.name);
    check(clean(row.notes,limits.notes),'Use plain text notes up to 500 characters.');
    validateAttributes(row,linked);
    const min=row.kind==='lot'||row.kind==='retention'?3:2;
    check(Array.isArray(row.points)&&row.points.length>=min&&row.points.length<=limits.points,
      'Enter '+min+'–64 points for this feature.');
    for(const p of row.points){
      check(Array.isArray(p)&&p.length===2&&point(p[0])&&point(p[1]),
        'Enter east and south offsets from −100,000 to 100,000 ft with up to three decimals.');
    }
    analyzeFeature(row);
    if(row.kind==='lot')lots.push(row);
  }
  validateLots(lots);
  return plan;
}
