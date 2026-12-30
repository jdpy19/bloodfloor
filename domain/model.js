// Orthogonal construction model. Inches, +X east, +Y south, +Z above datum.
// Stable identifiers let dimensions, sheets, schedules and AI patches refer to
// the same objects. No supplied quantity or analysis result is trusted.
import {blood,vector,outVector,text as wireText} from './blood.js';

const text=(label,max=64)=>({label,type:'text',max});
// The model UI and JSON field catalog read geometry bounds lazily, after
// the same engine used for verification has been installed.
const ranges=['length','coordinate','elevation','clear','width','offset','height','vertical','pitch','stairWidth','risers','tread','memberZ','count','depth','base','footing'];
function num(label,range='length',optional=false,type='number'){
  const kind=ranges.indexOf(range);
  return {label,type,get min(){return blood().geom_limit(kind,false)},get max(){return blood().geom_limit(kind,true)},optional};
}
const pick=(label,...items)=>({label,type:'enum',items});
const ref=(label,source)=>({label,type:'ref',source});
const axis=pick('Direction','X','Y');
const level=ref('Level','levels'),assembly=ref('Assembly','assemblies');
const xy={x:num('X','coordinate'),y:num('Y','coordinate')};
const box={...xy,w:num('Width'),d:num('Depth')};
const line={...xy,axis,length:num('Length')};
const name=text('Name',50);
export const modelTypes={
  levels:{name,z:num('Floor elevation','elevation'),height:num('Clear height','clear')},
  assemblies:{name,thickness:num('Thickness','width'),spec:text('Material / specification',200)},
  floors:{level,name,...box,use:pick('Use','Enclosed','Porch','Garage'),assembly},
  walls:{level,...line,side:pick('Face','Interior','North','South','East','West'),support:pick('Support','Undetermined','Bearing','Partition'),assembly},
  openings:{host:ref('Wall','walls'),type:pick('Type','Window','Door','Slider','Dormer','Passage'),offset:num('From start','offset'),w:num('Width'),h:num('Height','height'),sill:num('Sill','vertical'),detail:text('Product / detail',120)},
  roofs:{level,...box,shape:pick('Profile','Gable X','Gable Y','Flat'),pitch:num('Rise per 12','pitch'),knee:num('Eave height','vertical'),assembly},
  stairs:{level,to:ref('Upper level','levels'),...xy,dir:pick('Up toward','North','South','East','West'),width:num('Clear width','stairWidth'),risers:num('Risers','risers',false,'integer'),tread:num('Tread depth','tread')},
  members:{level,...line,type:pick('Type','Joist','Beam','Rafter','Truss','Header','Rim'),z:num('Bottom above floor','memberZ'),count:num('Quantity','count',false,'integer'),spacing:num('Spacing','vertical'),width:num('Member width','width',true),depth:num('Member depth','depth',true),spec:text('Grade / detail',120)},
  footings:{level,...line,base:num('Base above floor','base',true),width:num('Width','footing',true),depth:num('Depth','footing',true),spec:text('Reinforcement / detail',120)},
  spaces:{level,name,...box}
};
export const modelLabels={levels:'Levels',assemblies:'Assemblies',floors:'Floor plates',walls:'Walls',openings:'Openings',roofs:'Roofs',stairs:'Stairs',members:'Framing',footings:'Footings',spaces:'Spaces'};
const wireOrder=['levels','floors','walls','openings','roofs','stairs','members','footings','spaces','assemblies'];
const assert=(v,err)=>{if(!v)throw Error(err)};
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
function exact(v,keys,msg){
  assert(plain(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k)),msg);
}
const invalidID='Use unique IDs of up to 16 uppercase letters, numbers, dashes or underscores, beginning with a letter.';
export function validateModel(m){
  exact(m,['version',...Object.keys(modelTypes)],'Expected all construction model collections.');
  assert(m.version==='building/1','Unsupported building format.');
  const network=[];
  for(const [k,fields] of Object.entries(modelTypes)){
    const list=m[k],limit=blood().geom_count_limit(wireOrder.indexOf(k));
    assert(Array.isArray(list)&&list.length<=limit,modelLabels[k]+' must be a list of at most '+limit+'.');
    if(['levels','floors','assemblies'].includes(k))assert(list.length,'Keep at least one entry in '+modelLabels[k]+'.');
    for(const row of list){
      exact(row,['id',...Object.keys(fields)],'Check the fields for '+modelLabels[k]+'.');
      const id=row.id;
      assert(typeof id==='string'&&id.length<=16,invalidID);
      const links=[wireOrder.indexOf(k),id];
      network.push(links);
      for(const [key,f] of Object.entries(fields)){
        const n=row[key],msg=id+' · '+f.label;
        if(f.type==='ref'){
          assert(typeof n==='string'&&n.length<=16,msg+' needs an existing reference.');
          links.push(n);
        }else if(f.type==='text'){
          assert(typeof n==='string'&&n.trim()&&n.length<=f.max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff\ufffe\uffff]/u.test(n),msg+' needs 1–'+f.max+' printable characters.');
        }else if(f.type==='enum'){
          assert(f.items.includes(n),msg+' must be one of '+f.items.join(', ')+'.');
        }else if(!(f.optional&&n===null)){
          assert(Number.isFinite(n)&&blood().geom_bound(n,f.min,f.max,f.type==='integer'),msg+' must be '+f.min+'–'+f.max+(f.type==='integer'?' as an integer.':'.'));
        }
      }
      if(k==='walls'){
        assert(blood().geom_direction(row.axis==='Y',modelTypes.walls.side.items.indexOf(row.side)),id+' · Side and direction are inconsistent.');
      }
    }
  }
  const error=wireText(JSON.stringify(network),blood().geom_network);
  if(error){
    const [kind,id]=network[Math.floor((error-1)/4)];
    assert(error%4!==1,invalidID);
    assert(error%4!==0,id+' · Choose different levels.');
    const field=Object.values(modelTypes[wireOrder[kind]]).filter(f=>f.type==='ref')[error%4-2];
    throw Error(id+' · '+field.label+' needs an existing reference.');
  }
  assert(vector(m.members.map(r=>r.count),blood().geom_capacity),'Keep at most 650 framing members per model.');
  return m;
}
export function patchModel(m,request){
  validateModel(m);
  exact(request,['collection','id','changes'],'Supply collection, id and changes.');
  const {collection:k,id,changes}=request;
  assert(typeof k==='string'&&Object.hasOwn(modelTypes,k)&&plain(changes)&&Object.keys(changes).length,'Missing edit or unknown collection.');
  const keys=Object.keys(changes);
  const index=wireText(JSON.stringify([m[k],id,keys]),blood().revision_patch);
  assert(index!==-1,'Unknown object.');
  assert(index>=0,'Cannot change '+keys[-index-2]+'.');
  const row=m[k][index];
  return validateModel({...m,[k]:m[k].map(t=>t===row?{...t,...changes}:t)});
}
// BF-DRAW. These labels and IDs are stable parts of the interchange format.
// geom_template supplies the grid shared by model, sheets and room review.
const zoneLabels=[
  ['primary','Primary'],['bath','Bath'],['closet','Closet'],['study','Study'],['kitchen','Kitchen'],['dining','Dining'],['foyer','Foyer'],['great','Great room'],
  ['bed2','Bedroom 2'],['bed3','Bedroom 3'],['bath2','Bath 2'],['loft','Loft'],['westCloset','West closet'],['eastCloset','East closet'],['upperHall','Hall'],['landing','Landing']
];
function compute(fn,input,size){
  return vector(input,(ptr,len)=>outVector(size,(dst,n)=>assert(fn(ptr,len,dst,n),'Invalid building geometry data.')));
}
export function template({width,depth,split,wall,hall,risers,tread,rise,height}){
  const values=compute(blood().geom_template,[width,depth,split,wall,hall,risers,tread,rise,height],390);
  const [a,b,m,k,q,left,bottom,top,u,v,e,west,center,east,porchX,floorZone]=values;
  const rows=(start,n,count)=>Array.from({length:count},(_,i)=>values.slice(start+i*n,start+(i+1)*n));
  const panes=rows(16,2,10),zones=rows(36,4,16).map(([x,y,w,h],i)=>({id:zoneLabels[i][0],name:zoneLabels[i][1],x,y,w,h}));
  return {
    grid:{a,b,m,k,q,left,bottom,top},upperGrid:{a:u,b:v,e,L:left,B:bottom,T:top,dormers:[west,center,east]},
    openings:{north:panes.slice(0,3),south:panes.slice(3,5),west:panes.slice(5,8),east:panes.slice(8)},
    rooms:zones.slice(0,8),upperRooms:zones.slice(8),walls:rows(100,3,18),cuts:rows(154,2,29),porchX,floorZone,
    axes:rows(212,3,18),hosts:rows(266,4,29),allowances:values.slice(382)
  };
}
export function seedModel(p){
  const {width:w,depth:d,wall:t,height,rise,pitch,porch,tread,risers}=p;
  const plan=template(p);
  const [upperHeight,partition,slab,roof,deck,porchWidth,knee,flightWidth]=plan.allowances;
  const m={version:'building/1',...Object.fromEntries(Object.keys(modelTypes).map(k=>[k,[]]))};
  m.levels=[{id:'L1',name:'Ground floor',z:0,height},{id:'L2',name:'Upper floor',z:rise,height:upperHeight}];
  const assembly=(id,name,thickness,spec)=>m.assemblies.push({id,name,thickness,spec});
  assembly('EXT','Exterior wall',t,'Concept envelope. Specify structure, insulation, flashing and cladding.');
  assembly('INT','Partition',partition,'Nominal thickness. Confirm bearing and rating.');
  assembly('FLR','Floor zone',plan.floorZone,'Floor zone allowance. Verify framing, services and finishes.');
  assembly('SLB','Base floor',slab,'Thickness is a placeholder. Foundation type and build-up unresolved.');
  assembly('RF','Roof zone',roof,'Illustrative zone. Verify framing, ventilation and roof covering.');
  assembly('PCH','Porch deck',deck,'Unverified deck build-up. Confirm support and weathering.');
  m.floors=[{id:'F1',name:'Main',level:'L1',x:0,y:0,w,d,use:'Enclosed',assembly:'SLB'},
    {id:'F2',name:'Upper',level:'L2',x:0,y:0,w,d,use:'Enclosed',assembly:'FLR'},
    {id:'F3',name:'Porch',level:'L1',x:plan.porchX,y:d,w:porchWidth,d:porch,use:'Porch',assembly:'PCH'}];
  m.roofs=[{id:'R1',level:'L2',x:0,y:0,w,d,shape:'Gable X',pitch,knee,assembly:'RF'}];
  plan.walls.forEach(([x,y,length],i)=>{
    const [story,direction,face]=plan.axes[i];
    const level='L'+story,axis=modelTypes.walls.axis.items[direction],side=modelTypes.walls.side.items[face];
    m.walls.push({id:'W'+(i+1),level,axis,x,y,length,side,support:'Undetermined',assembly:face?'EXT':'INT'});
    if(story===1&&face)m.footings.push({id:'B'+(i+1),level,axis,x,y,length,base:null,width:null,depth:null,spec:'Perimeter intent only. Design pending.'});
  });
  plan.cuts.forEach(([offset,w],i)=>{
    const [wall,kind,h,sill]=plan.hosts[i];
    m.openings.push({id:'O'+(i+1),host:'W'+wall,offset,w,h,sill,type:modelTypes.openings.type.items[kind],detail:'Verify dimensions and product'});
  });
  m.stairs=[{id:'ST1',level:'L1',to:'L2',x:plan.grid.left,y:plan.grid.top,dir:'North',risers,width:flightWidth,tread}];
  for(const [level,zones] of [['L1',plan.rooms],['L2',plan.upperRooms]])for(const {name,x,y,w,h} of zones){
    m.spaces.push({id:'Z'+(m.spaces.length+1),level,name,x,y,w,d:h});
  }
  return validateModel(m);
}

function boxFrom(fn,...args){
  const [x,y,w,d]=[0,1,2,3].map(k=>fn(...args,k));
  return {x,y,w,d};
}
const northSouth=s=>['North','South'].includes(s.dir);
const profile=r=>modelTypes.roofs.shape.items.indexOf(r.shape);
export function stairBox(s){
  return boxFrom(blood().geom_stair,s.x,s.y,northSouth(s),s.width,s.risers,s.tread);
}
export function lineBox(r,thickness=0,offset=0,length=r.length){
  return boxFrom(blood().geom_line,r.x,r.y,r.axis==='Y',thickness,offset,length);
}
export function repeatMember(r,i){
  const at=blood().geom_repeat;
  return {...r,x:at(r.x,r.axis==='Y',i,r.spacing),y:at(r.y,r.axis==='X',i,r.spacing)};
}
export function roofRise(r){
  return blood().geom_rise(r.w,r.d,r.pitch,profile(r));
}
export function roofHeight(r,x,y){
  const h=blood().geom_height(r.x,r.y,r.w,r.d,r.knee,r.pitch,profile(r),x,y);
  return h<0?null:h;
}
export function indexModel(m){
  const byId=Object.fromEntries(Object.keys(modelTypes).flatMap(k=>m[k].map(e=>[e.id,e])));
  const levels=[...m.levels].sort((a,b)=>a.z-b.z);
  const on=(k,l)=>m[k].filter(r=>r.level===l);
  const hosted=id=>m.openings.filter(o=>o.host===id).sort((a,b)=>a.offset-b.offset);
  const thickness=r=>byId[r.assembly].thickness;
  const wallDepth=r=>lineBox(r,thickness(r));
  const outline=(l,includePorch=false)=>on('floors',l).filter(f=>includePorch||f.use!=='Porch');
  return {byId,levels,on,hosted,thickness,wallDepth,outline};
}

// BF-MODEL. Pack numeric rows in the same order as ge_decode. Text and
// user-supplied identifiers stay in the host's local dictionary.
function encodeModel(m,{byId,levels,hosted,thickness}){
  const ids=['',...Object.keys(byId)],key=new Map(ids.map((name,i)=>[name,i]));
  const rect=r=>[key.get(r.id),key.get(r.level),r.x,r.y,r.w,r.d];
  const line=r=>[key.get(r.id),key.get(r.level),r.x,r.y,r.axis==='Y',r.length];
  const groups=[
    levels.map(r=>[key.get(r.id),r.z,r.height]),
    m.floors.map(r=>[...rect(r),key.get(r.assembly),thickness(r),r.use==='Porch']),
    m.walls.map(r=>[...line(r),thickness(r),key.get(r.assembly),modelTypes.walls.side.items.indexOf(r.side),modelTypes.walls.support.items.indexOf(r.support)]),
    m.walls.flatMap(r=>hosted(r.id)).map(r=>[key.get(r.id),key.get(r.host),r.offset,r.w,r.h,r.sill,modelTypes.openings.type.items.indexOf(r.type)]),
    m.roofs.map(r=>[...rect(r),r.pitch,r.knee,profile(r),key.get(r.assembly)]),
    m.stairs.map(r=>[key.get(r.id),key.get(r.level),key.get(r.to),r.x,r.y,northSouth(r),r.width,r.risers,r.tread,byId[r.level].z,byId[r.to].z]),
    m.members.map(r=>[...line(r),r.z,r.count,r.spacing,r.width,r.depth]),
    m.footings.map(r=>[...line(r),r.base!=null,r.width,r.depth]),
    m.spaces.map(rect)
  ];
  return {ids,input:[...groups.map(g=>g.length),...groups.flat(2)]};
}

const messages=[
  '{a}','{a} has no plate','{a} has no enclosed plate','{a} / {b} vertical overlap','{a} / {b}','{a} outside plate',
  '{a} north','{a} south','{a} west','{a} east','{a} / {b} parallel overlap','{a} face not on edge',
  '{a} exceeds {b}','{a} above clear height','{a} door above floor','{a} above {b}','{a} profile / pitch',
  '{a} uncovered','{a} / {b} roof intersection','{a} outside {b}','{a} must lead to next level','{a} / {b} stacked flights',
  '{a} missing stair','{a} repeated overlap','{a} beyond plan','{a} / {b} depth unconfirmed','footings','footing sizes',
  'framing','member sizes','bearing decisions'
];
const screenText=[
  ['Floor coordination','No overlapping plates or in-story height conflicts.','Intersecting or missing plates.'],
  ['Space allocation','Entered rectangular zones fit without overlap.','Review space bounds.'],
  ['Wall alignment','Wall extents fit the associated enclosed floor plates.','Review wall placement.'],
  ['Exterior closure','Exterior wall faces cover the modeled perimeter.','Missing exterior faces.'],
  ['Opening coordination','Opening intervals fit hosts without modeled overlaps. Verify framing and head details.','Review openings.'],
  ['Stair clearance in plan','Stair rectangles fit the two levels without striking walls or room zones.','Review flights.'],
  ['Roof coverage','Main roof extents cover enclosed plates on the top level.','Review roof geometry.'],
  ['Framing clashes','No conflicts found among entered member boxes, plan extents and stair prisms.','Review members.'],
  ['Unresolved intersections'],['Bearing transfers'],['Structure and assemblies'],['Drawing coordination']
];
const states=['pass','fail','unknown','review',null,'unknown'];
const measures=[['Gross floor','ft²'],['Gross wall length','ft'],['Opening area','ft²'],['Main roof surface','ft²'],
  ['Member length','ft'],['Footing centerline','ft'],['Footing prism','yd³']];

export function modelReport(m){
  validateModel(m);
  const index=indexModel(m),{levels,on}=index;
  const {ids,input}=encodeModel(m,index),out=compute(blood().geom_report,input,2336);
  const footprint=on('floors',levels[0].id).map(({x,y,w,d})=>({x,y,w,d}));
  const checks=[];
  for(const [index,[title,good,prefix]] of screenText.entries()){
    const start=index*20,code=out[start],state=states[code],total=out[start+1];
    if(!state)continue;
    const errors=Array.from({length:Math.min(total,6)},(_,j)=>{
      const i=start+2+3*j;
      return messages[out[i]].replace('{a}',ids[out[i+1]]).replace('{b}',ids[out[i+2]]);
    }).join(', ');
    const number=index+1;
    let detail;
    if(number===12)detail='Check roof intersections, dormer openings, flashing, stairs, headroom, guards, swing clearances, exits, utilities and every change against the issued details. Room labels are manual zones.';
    else if(number===11)detail=(total?'Missing '+errors+'. ':'')+'Verify material specifications, soil, gravity and lateral load paths, spans, headers, connections and foundation design separately.';
    else if(number===10)detail='No continuous support on the same centerline at '+out.slice(240,240+total).map(id=>ids[id]).join(', ')+'. Verify engineered transfers.';
    else if(number===9)detail=errors+'. Resolve intersections with details.';
    else if(code===5)detail='Enter member depths and widths to check their full extents.';
    else if(total)detail=prefix+' '+errors+(total>6?' and '+(total-6)+' more.':'.');
    else detail=state==='pass'?good:'No objects supplied for this comparison.';
    checks.push({id:'BLD-'+String(number).padStart(2,'0'),title,state,detail,ref:'Building model · local inches'});
  }
  const quantities=Array.from({length:out[400]},(_,n)=>{
    const i=401+3*n,[label,unit]=measures[out[i+1]];
    return {id:ids[out[i]],label,value:out[i+2],unit};
  });
  const flights=m.stairs.map(({id},n)=>({id,rise:out[2300+n*3],riser:out[2301+n*3],run:out[2302+n*3]}));
  return {checks,footprint,quantities,flights,approval:false};
}
