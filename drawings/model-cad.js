// AC1009 (R12) plan geometry, directly from the edited model. All elevations
// share the same NW origin. A negative layer color switches a layer off on open.
// There is no standard R12 INSUNITS field. Store architectural display units,
// a model-space calibration line and an explicit drawing note instead.
import {blood} from '../domain/blood.js';
import {tape,values,limits,mid,member,ridge,cuts,jambs,flight} from './geometry.js';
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
const point=(x,y,id=10)=>[id,x,id+10,-y,id+20,0];

// Store the bounds of the emitted geometry only, in model coordinates.
// Use them first to position the notices, then to fit the complete viewport.
export function planWriter(){
  const body=[];
  const extents=[];
  const emit=(...pairs)=>writeGroups(body,...pairs);
  function bounds(){
    const [,[left,top,right,bottom]]=tape('draw_bounds',6,extents,true);
    return {left,top,right,bottom};
  }
  function line(layer,x,y,X,Y){
    if(decimal(x)===decimal(X)&&decimal(y)===decimal(Y))return;
    extents.push(x,y,X,Y);
    emit(0,'LINE',8,layer,...point(x,y),...point(X,Y,11));
  }
  function rect(layer,r){
    const {x,y,w,d}=r;
    const [used,v]=tape('draw_rectangle',24,[1,0,0,1,0,0],x,y,typeof w==='number'?w:NaN,typeof d==='number'?d:NaN,0);
    if(used<0)throw Error('Invalid CAD rectangle');
    if(!used)return;
    extents.push(v[0],v[1],v[6],v[7]);
    emit(0,'POLYLINE',8,layer,66,1,...point(0,0),70,1);
    for(let i=0;i<used;i+=3)emit(0,'VERTEX',8,layer,...point(v[i],v[i+1]),70,0);
    emit(0,'SEQEND',8,layer);
  }
  function text(layer,x,y,value,height=5,rotation=0){
    const content=plain(value);
    if(!content)return;
    extents.push(...values('draw_text_bounds',4,x,y,height,content.length,!!rotation));
    emit(0,'TEXT',8,layer,...point(x,y),40,height,1,content,50,rotation,7,'STANDARD',72,1,...point(x,y,11),73,2);
  }
  return {line,rect,text,body,bounds};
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
      text(labels,...mid(r),title,blood().draw_room_size(r.w,r.d,title.length));
    }
    for(const w of on('walls',id)){
      const t=thickness(w),horizontal=w.axis==='X';
      const holes=hosted(w.id),solids=cuts(w,t,holes,1);
      for(let i=0;i<=holes.length;i++){
        const [x,y,width,d]=solids.slice(3+4*i,7+4*i);
        if(width&&d)rect(L('A-WALL'),{x,y,w:width,d});
        const opening=holes[i];
        if(!opening)break;
        const r=lineBox(w,t,opening.offset,opening.w),v=jambs(r,w,t);
        const glass=opening.type==='Window'||opening.type==='Dormer';
        const layer=L(glass?'A-GLAZ':'A-OPEN');
        if(glass){rect(layer,r);line(layer,...v.slice(0,4))}
        else{line(layer,...v.slice(4,8));line(layer,...v.slice(8,12))}
        text(layer,v[16],v[17],opening.id,4,horizontal?0:90);
      }
      text(L('A-TAGS'),...mid(lineBox(w)),w.id+' / '+w.assembly,3,horizontal?0:90);
    }
    for(const stair of m.stairs.filter(s=>s.level===id||s.to===id)){
      const layer=L('A-STAIR'),r=stairBox(stair),{v,vertical,label}=flight(r,stair,id);
      rect(layer,r);
      for(let i=4;i<v.length;i+=4)line(layer,...v.slice(i,i+4));
      text(layer,v[2],v[3],stair.id+' '+label,4,vertical?90:0);
    }
    for(const roof of on('roofs',id)){
      const layer=L('A-ROOF'),v=ridge(roof);
      rect(layer,roof);
      if(roof.shape.startsWith('Gable'))line(layer,...v.slice(0,4));
      text(layer,v[4],v[5],roof.id+' '+roof.shape+' '+decimal(roof.pitch)+'/12');
    }
    for(const group of ['footings','members'])for(const item of on(group,id)){
      const layer=L(group==='footings'?'S-BASE':'S-FRAME');
      for(let i=0;i<(item.count??1);i++){
        const r=i?repeatMember(item,i):item;
        if(r.width)rect(layer,lineBox(r,r.width));
        line(layer,...member(lineBox(r),r).slice(0,4));
      }
      const [,,,,x,y]=member(lineBox(item),item);
      const pending=!item.width||!item.depth||item.base===null;
      text(layer,x,y,item.id+(pending?' TBD':''),4,item.axis==='X'?0:90);
    }
    if(floors.length){
      const b=limits(floors),[,v]=tape('draw_plan_dims',30,b),layer=L('A-DIMS');
      for(let i=0;i<24;i+=4)line(layer,...v.slice(i,i+4));
      text(layer,v[24],v[25],decimal(b[4])+' IN');
      text(layer,v[26],v[27],decimal(b[5])+' IN',5,90);
      text(L('A-NOTES'),v[28],v[29],id+' '+level.name+' / FLOOR '+decimal(level.z)+' IN / PRELIMINARY',7);
    }
  }
  const plan=bounds(),notice='A-STATUS';
  const notes=values('draw_notices',11,plan.left,plan.right,plan.bottom),[cx,baseline]=notes;
  text(notice,cx,baseline,'FIELDWORK / PRELIMINARY - NOT FOR CONSTRUCTION OR PERMIT / '+issues+' OPEN MODEL CHECKS',8);
  text(notice,cx,notes[2],'1 UNIT = 1 INCH / MODEL SPACE 1:1 / NW ORIGIN / EAST +X / NORTH +Y / ALL PLANS AT Z 0',6);
  text(notice,cx,notes[3],'LEVELS SHARE ORIGIN. TO CHANGE LEVELS, TOGGLE LAYERS BY LEVEL ID. FIRST LEVEL '+levels[0].id,6);
  text(notice,cx,notes[4],'SHOW PLATE, ZONE, TAGS, ROOF, BASE AND FRAME BY LAYER. VERIFY ALL TBD SIZES.',6);
  text(notice,cx,notes[5],'STATIC FLOOR EXTENTS. OPENINGS PROJECTED. NO SWINGS, ROOF CUTS OR ENGINEERED DETAILS.',6);
  line(notice,...notes.slice(6,10));
  text(notice,cx,notes[10],'120 IN SCALE CHECK',5);
  const {left,top,right,bottom}=bounds();
  const [x,y,X,Y,cy,height,ratio]=values('draw_model_view',7,left,top,right,bottom);
  head(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1009',9,'$LUNITS',70,4,9,'$LUPREC',70,5,9,'$INSBASE',...point(0,0),
    9,'$EXTMIN',...point(x,y),9,'$EXTMAX',...point(X,Y),0,'ENDSEC');
  head(0,'SECTION',2,'TABLES');
  const table=(name,size)=>head(0,'TABLE',2,name,70,size);
  table('VPORT',1);
  head(0,'VPORT',2,'*ACTIVE',70,0,10,0,20,0,11,1,21,1,12,cx,22,cy,16,0,26,0,36,1,
    17,0,27,0,37,0,40,height,41,ratio,0,'ENDTAB');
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
