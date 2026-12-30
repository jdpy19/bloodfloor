// AC1009 (R12) plan geometry, directly from the edited model. All elevations
// share the same NW origin. A negative layer color switches a layer off on open.
// There is no standard R12 INSUNITS field. Store architectural display units,
// a model-space calibration line and an explicit drawing note instead.
import {decimal,writeGroups} from './r12.js';
import {validateModel,indexModel,modelReport,lineBox,stairBox,repeatMember} from '../domain/model.js';

const disciplines={
  'A-WALL':7,'A-OPEN':30,'A-GLAZ':4,'A-STAIR':3,'A-TEXT':7,'A-DIMS':2,'A-NOTES':1,
  'A-PORCH':33,'A-TAGS':9,'A-PLATE':8,'A-ZONE':9,'A-ROOF':5,'S-BASE':6,'S-FRAME':3
};
const auxiliary=new Set(['A-TAGS','A-PLATE','A-ZONE','A-ROOF','S-BASE','S-FRAME']);
// Never put user strings in group codes, block names, file references or
// commands. Limit printable labels and suppress CAD formatting sequences.
const plain=value=>String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
  .replace(/[^a-zA-Z0-9 .:=,+_()/'-]/g,' ').replace(/\s+/g,' ').trim().slice(0,96);
const mid=r=>[r.x+r.w/2,r.y+r.d/2];

const point=(x,y,id=10)=>[id,x,id+10,-y,id+20,0];

// Store the bounds of the emitted geometry only, in model coordinates.
// Use them first to position the notices, then to fit the complete viewport.
export function planWriter(){
  const body=[];
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  const emit=(...pairs)=>writeGroups(body,...pairs);
  function include(x,y){
    left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
  }
  function line(layer,x,y,X,Y){
    if(decimal(x)===decimal(X)&&decimal(y)===decimal(Y))return;
    include(x,y);include(X,Y);
    emit(0,'LINE',8,layer,...point(x,y),...point(X,Y,11));
  }
  function rect(layer,r){
    const {x,y,w,d}=r;
    if(!Number.isFinite(w)||!Number.isFinite(d)||w<0||d<0)throw Error('Invalid CAD rectangle');
    if(!w||!d)return;
    include(x,y);include(x+w,y+d);
    emit(0,'POLYLINE',8,layer,66,1,...point(0,0),70,1);
    for(const [a,b] of [[x,y],[x+w,y],[x+w,y+d],[x,y+d]])emit(0,'VERTEX',8,layer,...point(a,b),70,0);
    emit(0,'SEQEND',8,layer);
  }
  function text(layer,x,y,value,height=5,rotation=0){
    const content=plain(value);
    if(!content)return;
    const hx=rotation?height:content.length*height*.52;
    const hy=rotation?content.length*height*.52:height;
    include(x-hx,y-hy);include(x+hx,y+hy);
    emit(0,'TEXT',8,layer,...point(x,y),40,height,1,content,50,rotation,7,'STANDARD',72,1,...point(x,y,11),73,2);
  }
  return {line,rect,text,body,bounds:()=>({left,top,right,bottom})};
}

export function modelDxf(model){
  const m=validateModel(model),{levels,on,hosted,thickness}=indexModel(m);
  const issues=modelReport(m).checks.filter(c=>c.state!=='pass').length;
  const layers=new Map([['0',7],['A-STATUS',1]]);
  const header=[];
  const {body,line,rect,text,bounds}=planWriter();
  const head=(...pairs)=>writeGroups(header,...pairs);
  for(const [index,level] of levels.entries()){
    const id=level.id;
    const L=key=>id+'-'+key;
    for(const [name,color] of Object.entries(disciplines)){
      layers.set(L(name),index||auxiliary.has(name)?-color:color);
    }
    const floors=on('floors',id),labels=L('A-TEXT');
    for(const r of floors){
      rect(L('A-PLATE'),r);
      if(r.use==='Porch'){rect(L('A-PORCH'),r);text(labels,...mid(r),r.id+' Porch')}
    }
    for(const r of on('spaces',id)){
      rect(L('A-ZONE'),r);
      const title=plain(r.id+' '+r.name);
      text(labels,...mid(r),title,Math.max(.125,Math.min(7,r.w/(title.length+2),r.d/3)));
    }
    for(const w of on('walls',id)){
      const t=thickness(w),horizontal=w.axis==='X';
      // Remove the union of projected openings from the actual wall. Keep
      // individual aperture symbols even for conflicts so they remain visible.
      let from=0;
      function solid(end){
        if(end>from+1e-8)rect(L('A-WALL'),lineBox(w,t,from,end-from));
      }
      for(const opening of hosted(w.id)){
        solid(Math.min(w.length,opening.offset));
        from=Math.max(from,opening.offset+opening.w);
        const r=lineBox(w,t,opening.offset,opening.w),[x,y]=mid(r);
        const glass=opening.type==='Window'||opening.type==='Dormer';
        const layer=L(glass?'A-GLAZ':'A-OPEN');
        if(glass){
          rect(layer,r);
          if(horizontal)line(layer,r.x,y,r.x+r.w,y);else line(layer,x,r.y,x,r.y+r.d);
        }else if(horizontal){
          line(layer,r.x,r.y,r.x,r.y+r.d);line(layer,r.x+r.w,r.y,r.x+r.w,r.y+r.d);
        }else{
          line(layer,r.x,r.y,r.x+r.w,r.y);line(layer,r.x,r.y+r.d,r.x+r.w,r.y+r.d);
        }
        const offset=(t/2+6)*(['West','North'].includes(w.side)?-1:1);
        text(layer,x+(horizontal?0:offset),y+(horizontal?offset:0),opening.id,4,horizontal?0:90);
      }
      solid(w.length);
      text(L('A-TAGS'),...mid(lineBox(w)),w.id+' / '+w.assembly,3,horizontal?0:90);
    }
    for(const stair of m.stairs.filter(s=>s.level===id||s.to===id)){
      const layer=L('A-STAIR'),r=stairBox(stair),eastWest=['West','East'].includes(stair.dir);
      rect(layer,r);
      for(let i=1;i<stair.risers-1;i++){
        const step=i*stair.tread;
        if(eastWest)line(layer,r.x+step,r.y,r.x+step,r.y+r.d);
        else line(layer,r.x,r.y+step,r.x+r.w,r.y+step);
      }
      const up=stair.level===id;
      const direction=up?stair.dir:({West:'East',East:'West',North:'South',South:'North'})[stair.dir];
      text(layer,eastWest?r.x+r.w/2:r.x+r.w+7,eastWest?r.y-7:r.y+r.d/2,stair.id+(up?' UP ':' DN ')+direction.toUpperCase(),4,eastWest?0:90);
    }
    for(const roof of on('roofs',id)){
      const {x,y,w,d}=roof,layer=L('A-ROOF');
      rect(layer,roof);
      if(roof.shape==='Gable X')line(layer,x,y+d/2,x+w,y+d/2);
      if(roof.shape==='Gable Y')line(layer,x+w/2,y,x+w/2,y+d);
      text(layer,x+w/2,y-10,roof.id+' '+roof.shape+' '+decimal(roof.pitch)+'/12');
    }
    for(const group of ['footings','members'])for(const item of on(group,id)){
      const layer=L(group==='footings'?'S-BASE':'S-FRAME');
      for(let i=0;i<(item.count??1);i++){
        const r=i?repeatMember(item,i):item;
        if(r.width)rect(layer,lineBox(r,r.width));
        const axis=lineBox(r);
        line(layer,r.x,r.y,r.x+axis.w,r.y+axis.d);
      }
      const [x,y]=mid(lineBox(item));
      const pending=!item.width||!item.depth||item.base===null;
      text(layer,x+(item.axis==='Y'?6:0),y-(item.axis==='X'?6:0),item.id+(pending?' TBD':''),4,item.axis==='X'?0:90);
    }
    if(floors.length){
      const x=Math.min(...floors.map(f=>f.x)),y=Math.min(...floors.map(f=>f.y));
      const X=Math.max(...floors.map(f=>f.x+f.w)),Y=Math.max(...floors.map(f=>f.y+f.d));
      const layer=L('A-DIMS');
      line(layer,x,y-26,X,y-26);line(layer,x-26,y,x-26,Y);
      for(const a of [x,X])line(layer,a,y-31,a,y-19);
      for(const b of [y,Y])line(layer,x-31,b,x-19,b);
      text(layer,(x+X)/2,y-34,decimal(X-x)+' IN');
      text(layer,x-34,(y+Y)/2,decimal(Y-y)+' IN',5,90);
      text(L('A-NOTES'),(x+X)/2,Y+24,id+' '+level.name+' / FLOOR '+decimal(level.z)+' IN / PRELIMINARY',7);
    }
  }
  const plan=bounds(),cx=(plan.left+plan.right)/2,baseline=plan.bottom+26,notice='A-STATUS';
  text(notice,cx,baseline,'FIELDWORK / PRELIMINARY - NOT FOR CONSTRUCTION OR PERMIT / '+issues+' OPEN MODEL CHECKS',8);
  text(notice,cx,baseline+16,'1 UNIT = 1 INCH / MODEL SPACE 1:1 / NW ORIGIN / EAST +X / NORTH +Y / ALL PLANS AT Z 0',6);
  text(notice,cx,baseline+30,'LEVELS SHARE ORIGIN. TO CHANGE LEVELS, TOGGLE LAYERS BY LEVEL ID. FIRST LEVEL '+levels[0].id,6);
  text(notice,cx,baseline+44,'SHOW PLATE, ZONE, TAGS, ROOF, BASE AND FRAME BY LAYER. VERIFY ALL TBD SIZES.',6);
  text(notice,cx,baseline+58,'STATIC FLOOR EXTENTS. OPENINGS PROJECTED. NO SWINGS, ROOF CUTS OR ENGINEERED DETAILS.',6);
  line(notice,cx-60,baseline+74,cx+60,baseline+74);
  text(notice,cx,baseline+84,'120 IN SCALE CHECK',5);
  const {left,top,right,bottom}=bounds();
  const pad=Math.max(20,(right-left)*.035,(bottom-top)*.035);
  head(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1009',9,'$LUNITS',70,4,9,'$LUPREC',70,5,9,'$INSBASE',...point(0,0),
    9,'$EXTMIN',...point(left-pad,bottom+pad),9,'$EXTMAX',...point(right+pad,top-pad),0,'ENDSEC');
  head(0,'SECTION',2,'TABLES');
  const table=(name,size)=>head(0,'TABLE',2,name,70,size);
  table('VPORT',1);
  head(0,'VPORT',2,'*ACTIVE',70,0,10,0,20,0,11,1,21,1,12,cx,22,-(top+bottom)/2,16,0,26,0,36,1,
    17,0,27,0,37,0,40,bottom-top+2*pad,41,(right-left+2*pad)/(bottom-top+2*pad),0,'ENDTAB');
  table('LTYPE',1);
  head(0,'LTYPE',2,'CONTINUOUS',70,0,3,'Solid line',72,65,73,0,40,0,0,'ENDTAB');
  table('LAYER',layers.size);
  for(const [name,color] of layers)head(0,'LAYER',2,name,70,0,62,color,6,'CONTINUOUS');
  head(0,'ENDTAB');
  table('STYLE',1);
  head(0,'STYLE',2,'STANDARD',70,0,40,0,41,1,50,0,71,0,42,2.5,3,'txt',4,'',0,'ENDTAB');
  head(0,'ENDSEC',0,'SECTION',2,'BLOCKS',0,'ENDSEC',0,'SECTION',2,'ENTITIES');
  writeGroups(body,0,'ENDSEC',0,'EOF');
  return header.concat(body).join('\r\n')+'\r\n';
}
