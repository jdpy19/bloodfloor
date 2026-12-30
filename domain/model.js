// Orthogonal construction model. Inches, +X east, +Y south, +Z above datum.
// Stable identifiers let dimensions, sheets, schedules and AI patches refer to
// the same objects. No supplied quantity or analysis result is trusted.
import {openings as windowLayout,rooms,upperRooms} from '../drawings/sheets.js';

const text=(label,max=64)=>({label,type:'text',max});
const num=(label,min=.125,max=6000,optional=false,type='number')=>({label,type,min,max,optional});
const pick=(label,...items)=>({label,type:'enum',items});
const ref=(label,source)=>({label,type:'ref',source});
const axis=pick('Direction','X','Y');
const level=ref('Level','levels'),assembly=ref('Assembly','assemblies');
const xy={x:num('X',-6000),y:num('Y',-6000)};
const box={...xy,w:num('Width'),d:num('Depth')};
const line={...xy,axis,length:num('Length')};
const name=text('Name',50);
export const modelTypes={
  levels:{name,z:num('Floor elevation',-1200,3600),height:num('Clear height',1,600)},
  assemblies:{name,thickness:num('Thickness',.125,120),spec:text('Material / specification',200)},
  floors:{level,name,...box,use:pick('Use','Enclosed','Porch','Garage'),assembly},
  walls:{level,...line,side:pick('Face','Interior','North','South','East','West'),support:pick('Support','Undetermined','Bearing','Partition'),assembly},
  openings:{host:ref('Wall','walls'),type:pick('Type','Window','Door','Slider','Dormer','Passage'),offset:num('From start',0),w:num('Width'),h:num('Height',.1,600),sill:num('Sill',0,600),detail:text('Product / detail',120)},
  roofs:{level,...box,shape:pick('Profile','Gable X','Gable Y','Flat'),pitch:num('Rise per 12',0,36),knee:num('Eave height',0,600),assembly},
  stairs:{level,to:ref('Upper level','levels'),...xy,dir:pick('Up toward','North','South','East','West'),width:num('Clear width',1,240),risers:num('Risers',2,60,false,'integer'),tread:num('Tread depth',1,40)},
  members:{level,...line,type:pick('Type','Joist','Beam','Rafter','Truss','Header','Rim'),z:num('Bottom above floor',-600,600),count:num('Quantity',1,125,false,'integer'),spacing:num('Spacing',0,600),width:num('Member width',.125,120,true),depth:num('Member depth',.125,240,true),spec:text('Grade / detail',120)},
  footings:{level,...line,base:num('Base above floor',-1200,100,true),width:num('Width',.125,600,true),depth:num('Depth',.125,600,true),spec:text('Reinforcement / detail',120)},
  spaces:{level,name,...box}
};
export const modelLabels={levels:'Levels',assemblies:'Assemblies',floors:'Floor plates',walls:'Walls',openings:'Openings',roofs:'Roofs',stairs:'Stairs',members:'Framing',footings:'Footings',spaces:'Spaces'};
const limits={levels:6,assemblies:32,floors:32,walls:160,openings:180,roofs:24,stairs:12,members:80,footings:80,spaces:100};
const assert=(v,err)=>{if(!v)throw Error(err)};
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
function exact(v,keys,msg){
  assert(plain(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k)),msg);
}
export function validateModel(m){
  exact(m,['version',...Object.keys(modelTypes)],'Expected all construction model collections.');
  assert(m.version==='building/1','Unsupported building format.');
  const ids=new Set();
  for(const [k,fields] of Object.entries(modelTypes)){
    const list=m[k];
    assert(Array.isArray(list)&&list.length<=limits[k],modelLabels[k]+' must be a list of at most '+limits[k]+'.');
    if(['levels','floors','assemblies'].includes(k))assert(list.length,'Keep at least one entry in '+modelLabels[k]+'.');
    for(const row of list){
      exact(row,['id',...Object.keys(fields)],'Check the fields for '+modelLabels[k]+'.');
      const id=row.id;
      assert(typeof id==='string'&&/^[A-Z][A-Z0-9_-]{0,15}$/.test(id)&&!ids.has(id),'Use unique IDs of up to 16 uppercase letters, numbers, dashes or underscores, beginning with a letter.');
      ids.add(id);
      for(const [key,f] of Object.entries(fields)){
        const n=row[key],msg=id+' · '+f.label;
        if(f.type==='ref'){
          assert(typeof n==='string'&&Array.isArray(m[f.source])&&m[f.source].some(r=>r?.id===n),msg+' needs an existing reference.');
        }else if(f.type==='text'){
          assert(typeof n==='string'&&n.trim()&&n.length<=f.max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff\ufffe\uffff]/u.test(n),msg+' needs 1–'+f.max+' printable characters.');
        }else if(f.type==='enum'){
          assert(f.items.includes(n),msg+' must be one of '+f.items.join(', ')+'.');
        }else if(!(f.optional&&n===null)){
          assert(Number.isFinite(n)&&n>=f.min&&n<=f.max&&(f.type!=='integer'||Number.isInteger(n)),msg+' must be '+f.min+'–'+f.max+(f.type==='integer'?' as an integer.':'.'));
        }
      }
      if(k==='walls'&&row.side!=='Interior'){
        assert((row.axis==='Y')===['East','West'].includes(row.side),id+' · Side and direction are inconsistent.');
      }
      if(k==='stairs')assert(row.level!==row.to,id+' · Choose different levels.');
    }
  }
  assert(m.members.reduce((n,r)=>n+r.count,0)<=650,'Keep at most 650 framing members per model.');
  return m;
}
export function patchModel(m,request){
  validateModel(m);
  exact(request,['collection','id','changes'],'Supply collection, id and changes.');
  const {collection:k,id,changes}=request;
  assert(typeof k==='string'&&Object.hasOwn(modelTypes,k)&&plain(changes)&&Object.keys(changes).length,'Missing edit or unknown collection.');
  const row=m[k].find(t=>t.id===id);
  assert(row,'Unknown object.');
  for(const field of Object.keys(changes))assert(Object.hasOwn(modelTypes[k],field),'Cannot change '+field+'.');
  return validateModel({...m,[k]:m[k].map(t=>t===row?{...t,...changes}:t)});
}
const rnd=n=>Math.round(n*10000)/10000;
export function seedModel(p){
  const {width:w,depth:d,split:s,wall:t,height,rise,pitch,porch,hall,tread,risers}=p;
  const m={version:'building/1',...Object.fromEntries(Object.keys(modelTypes).map(k=>[k,[]]))};
  m.levels=[{id:'L1',name:'Ground floor',z:0,height},{id:'L2',name:'Upper floor',z:rise,height:96}];
  const assembly=(id,name,thickness,spec)=>m.assemblies.push({id,name,thickness,spec});
  assembly('EXT','Exterior wall',t,'Concept envelope. Specify structure, insulation, flashing and cladding.');
  assembly('INT','Partition',4,'Nominal thickness. Confirm bearing and rating.');
  assembly('FLR','Floor zone',rise-height,'Floor zone allowance. Verify framing, services and finishes.');
  assembly('SLB','Base floor',6,'Thickness is a placeholder. Foundation type and build-up unresolved.');
  assembly('RF','Roof zone',10,'Illustrative zone. Verify framing, ventilation and roof covering.');
  assembly('PCH','Porch deck',8,'Unverified deck build-up. Confirm support and weathering.');
  m.floors=[{id:'F1',name:'Main',level:'L1',x:0,y:0,w,d,use:'Enclosed',assembly:'SLB'},
    {id:'F2',name:'Upper',level:'L2',x:0,y:0,w,d,use:'Enclosed',assembly:'FLR'},
    {id:'F3',name:'Porch',level:'L1',x:w/2-144,y:d,w:288,d:porch,use:'Porch',assembly:'PCH'}];
  m.roofs=[{id:'R1',level:'L2',x:0,y:0,w,d,shape:'Gable X',pitch,knee:52,assembly:'RF'}];
  const wall=(level,axis,x,y,length,side='Interior')=>{
    const id='W'+(m.walls.length+1);
    m.walls.push({id,level,axis,x,y,length,side,support:'Undetermined',assembly:side==='Interior'?'INT':'EXT'});
    return id;
  };
  const opening=(host,offset,w,type='Door',sill=0,h=80)=>{
    const id='O'+(m.openings.length+1);
    m.openings.push({id,host,offset:rnd(offset),w,h,sill,type,detail:'Verify dimensions and product'});
  };
  const panes=windowLayout(p);
  for(const [level,windows] of [['L1',panes],['L2',{north:[],south:[panes.south[0],[w/2],panes.south[1]].map(([x])=>[x,54]),west:panes.west.slice(0,2),east:panes.east}]]){
    for(const [side,axis,x,y,l] of [['North','X',0,t/2,w],['South','X',0,d-t/2,w],['West','Y',t/2,t,d-2*t],['East','Y',w-t/2,t,d-2*t]]){
      const host=wall(level,axis,x,y,l,side);
      if(level==='L1')m.footings.push({id:'B'+(m.footings.length+1),level,axis,x,y,length:l,base:null,width:null,depth:null,spec:'Perimeter intent only. Design pending.'});
      for(const [center,span] of windows[side.toLowerCase()])opening(host,center-span/2-(axis==='Y'?y:x),span,side==='South'&&level==='L2'?'Dormer':'Window',30,54);
      if(level==='L1'&&side==='South')opening(host,w/2-21,42);
    }
  }
  const a=Math.round(.4*d),b=Math.round(.65*d),j=Math.round(.57*s);
  const a2=Math.round(.41*d),b2=a2-36,e=w-180;
  const main=wall('L1','Y',s,t,d-2*t),bath=wall('L1','X',t,a,s-t-2);
  opening(main,a-46-t,36);opening(main,b+43-t,36);
  opening(bath,j-46-t,32);opening(bath,j+14-t,32);
  wall('L1','Y',j,a+2,b-a-4);wall('L1','X',t,b,s-t-2);
  const west=wall('L2','Y',s,t,d-2*t),east=wall('L2','Y',e,b2-2,d-b2+2-t);
  opening(west,b2-48-t,34);opening(west,a2+14-t,36);opening(east,a2+14-b2+2,36);
  for(const [u,v] of [[t,s-2],[e+2,w-t]]){
    wall('L2','X',u,b2,v-u);
    const host=wall('L2','X',u,a2,v-u);
    for(const start of [7,(v-u)/2+3])opening(host,start,(v-u)/2-10,'Slider');
  }
  const L=(w+hall)/2;
  m.stairs=[{id:'ST1',level:'L1',to:'L2',x:L,y:d-60-(risers-1)*tread,dir:'North',risers,width:42,tread}];
  for(const [level,zones] of [['L1',rooms(p)],['L2',upperRooms(p)]])for(const {name,x,y,w,h} of zones){
    m.spaces.push({id:'Z'+(m.spaces.length+1),level,name,x,y,w,d:h});
  }
  return validateModel(m);
}

export function stairBox(s){
  const run=(s.risers-1)*s.tread;
  return {x:s.x,y:s.y,w:['North','South'].includes(s.dir)?s.width:run,d:['North','South'].includes(s.dir)?run:s.width};
}
export function lineBox(r,thickness=0,offset=0,length=r.length){
  return r.axis==='X'?{x:r.x+offset,y:r.y-thickness/2,w:length,d:thickness}:{x:r.x-thickness/2,y:r.y+offset,w:thickness,d:length};
}
export function repeatMember(r,i){
  return {...r,x:r.x+(r.axis==='Y'?i*r.spacing:0),y:r.y+(r.axis==='X'?i*r.spacing:0)};
}
export function roofRise(r){
  return r.shape==='Flat'?0:(r.shape==='Gable X'?r.d:r.w)*r.pitch/24;
}
export function roofHeight(r,x,y){
  if(x<r.x||x>r.x+r.w||y<r.y||y>r.y+r.d)return null;
  return r.knee+(r.shape==='Flat'?0:Math.min(r.shape==='Gable X'?Math.min(y-r.y,r.y+r.d-y):Math.min(x-r.x,r.x+r.w-x))*r.pitch/12);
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

const eps=1e-7;
const overlap=(a,b,c,d)=>Math.min(b,d)-Math.max(a,c)>eps;
const clash=(a,b)=>overlap(a.x,a.x+a.w,b.x,b.x+b.w)&&overlap(a.y,a.y+a.d,b.y,b.y+b.d);
const pairs=(rows,fn)=>{for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++)fn(rows[i],rows[j])};
const covers=(runs,from,to)=>{
  let end=from;
  for(const [a,b] of runs.sort((x,y)=>x[0]-y[0])){
    if(a>end+eps)break;
    end=Math.max(end,b);
  }
  return end>=to-eps;
};
// Slice the rectangle wherever an edge changes and test union coverage
// through the full depth. A notch in a plate must never be filled by its bounds.
function covered(r,plates){
  const xs=[...new Set([r.x,r.x+r.w,...plates.flatMap(f=>[f.x,f.x+f.w]).filter(x=>x>r.x&&x<r.x+r.w)])].sort((a,b)=>a-b);
  return xs.slice(1).every((x,i)=>covers(plates.filter(f=>f.x<=xs[i]+eps&&f.x+f.w>=x-eps).map(f=>[f.y,f.y+f.d]),r.y,r.y+r.d));
}
function perimeterGaps(plates,walls,depth){
  const gaps=[];
  for(const p of plates)for(const [side,axis,coord,start,span,sign] of [
    ['North','X',p.y,p.x,p.w,-1],['South','X',p.y+p.d,p.x,p.w,1],
    ['West','Y',p.x,p.y,p.d,-1],['East','Y',p.x+p.w,p.y,p.d,1]
  ]){
    const run=r=>axis==='X'?[r.x,r.x+r.w]:[r.y,r.y+r.d];
    const sideOf=r=>axis==='X'?sign>0?r.y+r.d:r.y:sign>0?r.x+r.w:r.x;
    const shared=plates.filter(r=>r!==p&&Math.abs((axis==='X'?sign>0?r.y:r.y+r.d:sign>0?r.x:r.x+r.w)-coord)<eps);
    const edges=walls.filter(r=>r.side!=='Interior').map(depth).filter(r=>Math.abs(sideOf(r)-coord)<eps);
    if(!covers([...shared,...edges].map(run),start,start+span))gaps.push(p.id+' '+side.toLowerCase());
  }
  return gaps;
}
export function modelReport(m){
  validateModel(m);
  const {byId,levels,on,hosted,wallDepth,outline}=indexModel(m);
  const checks=[];
  function add(id,title,state,detail){checks.push({id:'BLD-'+id,title,state,detail,ref:'Building model · local inches'});}
  function screen(id,title,errors,good,prefix,applicable=true){
    add(id,title,errors.length?'fail':applicable?'pass':'unknown',errors.length?
      prefix+' '+errors.slice(0,6).join(', ')+(errors.length>6?' and '+(errors.length-6)+' more.':'.'):applicable?good:'No objects supplied for this comparison.');
  }
  const footprint=on('floors',levels[0].id).map(({x,y,w,d})=>({x,y,w,d}));
  const plate=[],zones=[],walls=[],joints=[],cuts=[],stairs=[],roof=[],framing=[],support=[],gap=[];
  const counts={},beams=[];
  function quantity(id,key,amount,unit){
    const k=id+'_'+key;
    if(!counts[k])counts[k]={id,label:key,value:0,unit};
    counts[k].value+=amount;
  }
  for(const [n,l] of levels.entries()){
    const all=on('floors',l.id),enclosed=outline(l.id),ws=on('walls',l.id),ss=on('spaces',l.id);
    if(!all.length)plate.push(l.id+' has no plate');
    else if(!enclosed.length)plate.push(l.id+' has no enclosed plate');
    if(n>0){
      const low=levels[n-1],maxThickness=Math.max(0,...enclosed.map(p=>byId[p.assembly].thickness));
      if(l.z-low.z<low.height+maxThickness-eps)plate.push(low.id+' / '+l.id+' vertical overlap');
    }
    pairs(all,(a,b)=>{if(clash(a,b))plate.push(a.id+' / '+b.id)});
    for(const p of all)quantity(p.assembly,'Gross floor',p.w*p.d/144,'ft²');
    for(const s of ss)if(!covered(s,enclosed))zones.push(s.id+' outside plate');
    pairs(ss,(a,b)=>{if(clash(a,b))zones.push(a.id+' / '+b.id)});
    gap.push(...perimeterGaps(enclosed,ws,wallDepth));
    pairs(ws,(a,b)=>{
      const x=wallDepth(a),y=wallDepth(b);
      if(!clash(x,y))return;
      if(a.axis===b.axis)walls.push(a.id+' / '+b.id+' parallel overlap');
      else {
        const [h,v]=a.axis==='X'?[a,b]:[b,a];
        if(v.x>h.x+eps&&v.x<h.x+h.length-eps&&h.y>v.y+eps&&h.y<v.y+v.length-eps)joints.push(a.id+' / '+b.id);
      }
    });
    for(const w of ws){
      const box=wallDepth(w);
      if(!covered(box,enclosed))walls.push(w.id+' outside plate');
      if(w.side!=='Interior'){
        const at=w.side==='East'?box.x+box.w:w.side==='West'?box.x:w.side==='South'?box.y+box.d:box.y;
        if(!enclosed.some(p=>Math.abs(at-(w.side==='East'?p.x+p.w:w.side==='West'?p.x:w.side==='South'?p.y+p.d:p.y))<eps))walls.push(w.id+' face not on edge');
      }
      quantity(w.assembly,'Gross wall length',w.length/12,'ft');
      const entries=hosted(w.id);
      for(const o of entries){
        if(o.offset+o.w>w.length+eps)cuts.push(o.id+' exceeds '+w.id);
        if(o.h+o.sill>l.height+eps)cuts.push(o.id+' above clear height');
        if(o.type==='Door'&&o.sill>eps)cuts.push(o.id+' door above floor');
        const hole=lineBox(w,byId[w.assembly].thickness,o.offset,o.w);
        // A partition commonly stops at the host face. Contact across the
        // opening still blocks it, while a jamb touching its edge is allowed.
        const throat=w.axis==='X'?{...hole,y:hole.y-2*eps,d:hole.d+4*eps}:{...hole,x:hole.x-2*eps,w:hole.w+4*eps};
        for(const other of ws)if(w!==other&&clash(throat,wallDepth(other)))cuts.push(o.id+' / '+other.id);
        if(o.type!=='Dormer')for(const r of on('roofs',l.id)){
          // A partial roof can cut an opening even when both outer corners
          // lie outside it. The low point is at an end of the clipped span.
          const x0=Math.max(r.x,hole.x),y0=Math.max(r.y,hole.y);
          const x1=Math.min(r.x+r.w,hole.x+hole.w),y1=Math.min(r.y+r.d,hole.y+hole.d);
          if(x1<=x0||y1<=y0)continue;
          if(Math.min(roofHeight(r,x0,y0),roofHeight(r,x1,y1))+eps<o.h+o.sill)cuts.push(o.id+' above '+r.id);
        }
        quantity(w.assembly,'Opening area',o.w*o.h/144,'ft²');
      }
      pairs(entries,(a,b)=>{if(overlap(a.offset,a.offset+a.w,b.offset,b.offset+b.w)&&overlap(a.sill,a.sill+a.h,b.sill,b.sill+b.h))cuts.push(a.id+' / '+b.id)});
    }
    const roofs=on('roofs',l.id);
    for(const r of roofs){
      if((r.shape==='Flat')!==(r.pitch===0))roof.push(r.id+' profile / pitch');
      const span=r.shape==='Gable X'?r.d:r.w;
      quantity(r.assembly,'Main roof surface',r.w*r.d*Math.hypot(1,2*roofRise(r)/span)/144,'ft²');
    }
    if(n===levels.length-1)for(const f of enclosed)if(!covered(f,roofs))roof.push(f.id+' uncovered');
    pairs(roofs,(a,b)=>{if(clash(a,b))joints.push(a.id+' / '+b.id+' roof intersection')});
    const flights=m.stairs.filter(s=>s.level===l.id||s.to===l.id);
    for(const s of flights){
      const b=stairBox(s);
      if(!covered(b,enclosed))stairs.push(s.id+' outside '+l.id);
      if(s.level===l.id&&levels[n+1]?.id!==s.to)stairs.push(s.id+' must lead to next level');
      for(const w of ws)if(clash(b,wallDepth(w)))stairs.push(s.id+' / '+w.id);
      for(const z of ss)if(clash(b,z))stairs.push(s.id+' / '+z.id);
    }
    pairs(flights,(a,b)=>{if(clash(stairBox(a),stairBox(b)))joints.push(a.id+' / '+b.id+' stacked flights')});
    if(n>0&&!m.stairs.some(s=>s.to===l.id))stairs.push(l.id+' missing stair');

    for(const r of on('members',l.id)){
      if(r.count>1&&(r.spacing<=0||r.width&&r.spacing<r.width))framing.push(r.id+' repeated overlap');
      for(let i=0;i<r.count;i++){
        const b=lineBox(repeatMember(r,i),r.width??.125);
        if(!covered(b,[...all,...roofs]))framing.push(r.id+' beyond plan');
        const lower=l.z+r.z,upper=lower+(r.depth??.125);
        for(const s of m.stairs)if(lower<byId[s.to].z&&upper>byId[s.level].z&&clash(stairBox(s),b))framing.push(r.id+' / '+s.id);
        beams.push({r,b,lower,upper});
      }
      quantity(r.id,'Member length',r.length*r.count/12,'ft');
    }
    for(const w of ws.filter(w=>w.support==='Bearing')){
      const under=n?on('walls',levels[n-1].id).filter(r=>r.support==='Bearing'):on('footings',l.id);
      const runs=under.filter(a=>a.axis===w.axis&&Math.abs(a.axis==='X'?a.y-w.y:a.x-w.x)<eps)
        .map(a=>{const start=a.axis==='X'?a.x:a.y;return[start,start+a.length]});
      const start=w.axis==='X'?w.x:w.y;
      if(!covers(runs,start,start+w.length))support.push(w.id);
    }
  }
  // Member elevations are global even if objects belong to different stories.
  const conflicts=new Set();
  pairs(beams,(a,b)=>{
    if(a.r===b.r||!clash(a.b,b.b)||!overlap(a.lower,a.upper,b.lower,b.upper))return;
    const key=a.r.id+' / '+b.r.id;
    if(conflicts.has(key))return;
    conflicts.add(key);
    if(a.r.depth&&b.r.depth&&a.r.width&&b.r.width)framing.push(key);
    else joints.push(key+' depth unconfirmed');
  });
  for(const f of m.footings){
    quantity(f.id,'Footing centerline',f.length/12,'ft');
    if(f.width&&f.depth)quantity(f.id,'Footing prism',f.length*f.width*f.depth/46656,'yd³');
  }
  screen('01','Floor coordination',plate,'No overlapping plates or in-story height conflicts.','Intersecting or missing plates.');
  screen('02','Space allocation',zones,'Entered rectangular zones fit without overlap.','Review space bounds.',m.spaces.length>0);
  screen('03','Wall alignment',walls,'Wall extents fit the associated enclosed floor plates.','Review wall placement.',m.walls.length>0);
  screen('04','Exterior closure',gap,'Exterior wall faces cover the modeled perimeter.','Missing exterior faces.',m.floors.some(f=>f.use!=='Porch'));
  screen('05','Opening coordination',cuts,'Opening intervals fit hosts without modeled overlaps. Verify framing and head details.','Review openings.',m.openings.length>0);
  screen('06','Stair clearance in plan',stairs,'Stair rectangles fit the two levels without striking walls or room zones.','Review flights.',m.stairs.length>0);
  screen('07','Roof coverage',roof,'Main roof extents cover enclosed plates on the top level.','Review roof geometry.',m.roofs.length>0);
  if(!framing.length&&m.members.some(r=>!r.width||!r.depth))add('08','Framing clashes','unknown','Enter member depths and widths to check their full extents.');
  else screen('08','Framing clashes',framing,'No conflicts found among entered member boxes, plan extents and stair prisms.','Review members.',m.members.length>0&&m.members.every(r=>r.width&&r.depth));
  if(joints.length)add('09','Unresolved intersections','review',joints.slice(0,6).join(', ')+'. Resolve intersections with details.');
  if(support.length)add('10','Bearing transfers','review','No continuous support on the same centerline at '+support.join(', ')+'. Verify engineered transfers.');
  const missing=[!m.footings.length&&'footings',m.footings.some(f=>f.base==null||!f.width||!f.depth)&&'footing sizes',!m.members.length&&'framing',m.members.some(r=>!r.width||!r.depth)&&'member sizes',m.walls.some(w=>w.support==='Undetermined')&&'bearing decisions'].filter(Boolean);
  add('11','Structure and assemblies',missing.length?'unknown':'review',(missing.length?'Missing '+missing.join(', ')+'. ':'')+'Verify material specifications, soil, gravity and lateral load paths, spans, headers, connections and foundation design separately.');
  add('12','Drawing coordination','review','Check roof intersections, dormer openings, flashing, stairs, headroom, guards, swing clearances, exits, utilities and every change against the issued details. Room labels are manual zones.');
  return {checks,footprint,quantities:Object.values(counts).map(q=>({...q,value:rnd(q.value)})),flights:m.stairs.map(s=>({id:s.id,rise:byId[s.to].z-byId[s.level].z,riser:(byId[s.to].z-byId[s.level].z)/s.risers,run:(s.risers-1)*s.tread})),approval:false};
}
