import {tape,values,limits,boxData,mid,member,ridge,cuts,jambs,flight as stairPlan} from './geometry.js';
import {blood,vector} from '../domain/blood.js';
import {escapeMarkup as esc} from './markup.js';
// All graphic coordinates are recomputed from the same object model. Keep
// identity, confidence and size legible when printed at full sheet size.
import {validateModel,modelReport,indexModel,lineBox,stairBox,roofRise,roofHeight,repeatMember} from '../domain/model.js';

const n=x=>Number(x.toFixed(3));
const inch=x=>x===null?'TBD':n(x)+'″';
const ink='#1c344b',pen='#4e6b7f',pale='#c9d8e2',aqua='#006e62',gold='#a14b26';
const path=(d,color=ink,weight=1.45,dash='',fill='none')=>'<path d="'+d+'" fill="'+fill+'" stroke="'+color+'" stroke-width="'+weight+'" stroke-dasharray="'+(dash||'none')+'"/>';
const line=(x,y,X,Y,c,w,d)=>path('M'+n(x)+' '+n(y)+'L'+n(X)+' '+n(Y),c,w,d);
const rect=(x,y,w,h,fill='none',stroke=ink,sw=1.5,dash='')=>'<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(Math.max(0,w))+'" height="'+n(Math.max(0,h))+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'" stroke-dasharray="'+(dash||'none')+'"/>';
const tx=(x,y,s,size=16,c=ink,align='start',bold=500)=>'<text x="'+n(x)+'" y="'+n(y)+'" font-size="'+size+'" font-weight="'+bold+'" text-anchor="'+align+'" fill="'+c+'">'+esc(s)+'</text>';
const group=(o,v)=>'<g data-entity="'+o.id+'">'+v+'</g>';
function bounds(rectangles){
  const [x,y,,,w,d]=limits(rectangles);
  return {x,y,w,d};
}
function sheet(code,title,subtitle,body,scale,warning){
  const ids={24:'½″',48:'¼″',64:'3/16″',96:'⅛″',128:'3/32″',192:'1/16″'};
  const label=scale?(ids[scale]?ids[scale]+' = 1′ 0″ · ':'')+'1:'+scale:'NOT TO SCALE';
  const bar=Array.from({length:4},(_,i)=>rect(1450+48*i,1063,48,13,i%2?'white':ink)).join('');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1728 1152" width="36in" height="24in" font-family="Arial,sans-serif" stroke-linejoin="round" role="img"><title>'+esc(code+' · '+title+' · Preliminary only')+'</title>'+
    rect(0,0,1728,1152,'white','none')+rect(24,24,1680,1104)+line(24,88,1704,88)+line(24,1034,1704,1034)+
    tx(50,64,'FIELDWORK   /   MODEL STUDY',22,aqua,'start',700)+tx(1678,63,'PRELIMINARY · NOT FOR CONSTRUCTION',22,gold,'end',700)+
    tx(50,119,subtitle,17,pen)+body+tx(50,1010,warning,16,gold)+
    tx(48,1091,code,36,ink,'start',700)+line(188,1034,188,1128)+tx(216,1074,title,24,ink,'start',700)+
    tx(216,1104,'Local inches · Model reference only · No permit or professional approval',16,pen)+
    line(910,1034,910,1128)+tx(938,1074,label,19,ink,'start',650)+tx(938,1104,'Print at 100% · 36 × 24 in · Verify bar',16,pen)+line(1380,1034,1380,1128)+bar+tx(1450,1105,'4 in print check',16,pen)+'</svg>';
  return {code,title,svg};
}
function viewport(b){
  const [den,k]=values('draw_scale',2,b.w,b.d),view=[...boxData(b),k];
  const X=x=>blood().draw_axis(x,b.x,b.w,k,false),Y=y=>blood().draw_axis(y,b.y,b.d,k,true);
  const stroke=([x,y,a,b],...style)=>line(X(x),Y(y),X(a),Y(b),...style);
  const box=(r,...options)=>rect(X(r.x),Y(r.y),r.w*k,r.d*k,...options);
  function dim(x,y,end,vertical=false){
    if(vertical)return '<g transform="translate('+n(x)+' '+n(y)+') rotate(-90)">'+dim(0,0,end)+'</g>';
    const v=values('draw_dimension',22,x,y,end,k);
    return line(...v.slice(2,6),pen,1.1)+[6,14].map(i=>line(...v.slice(i,i+4),pen,1)+line(...v.slice(i+4,i+8),ink,1.8)).join('')+
      tx(v[0],v[1],inch(end),17,ink,'middle',550);
  }
  const measure=()=>dim(X(b.x),Y(b.y)-45,b.w)+dim(X(b.x)-47,Y(b.y+b.d),b.d,true);
  return {k,X,Y,den,box,stroke,measure,view};
}
function modelBounds(m,index){
  const rows=[...m.floors,...m.roofs,...m.walls.map(index.wallDepth),...m.stairs.map(stairBox),...m.spaces,...m.footings.map(f=>lineBox(f,f.width??0))];
  for(const r of m.members)for(const i of [0,r.count-1])rows.push(lineBox(repeatMember(r,i),r.width??0));
  return bounds(rows);
}

function plan(m,index,l,i,mode){
  const {on,hosted,wallDepth,outline,thickness}=index;
  const all=outline(l.id,true);
  const rows=[...all,...on('walls',l.id).map(wallDepth)];
  const foot=mode==='base',frame=mode==='frame',roof=mode==='roof';
  if(foot)rows.push(...on('footings',l.id).map(f=>lineBox(f,f.width??0)));
  if(roof)rows.push(...on('roofs',l.id));
  if(frame)for(const r of on('members',l.id))for(const j of [0,r.count-1])rows.push(lineBox(repeatMember(r,j),r.width??0));
  const b=rows.length?bounds(rows):modelBounds(m,index);
  const {X,Y,k,den,box,stroke,measure}=viewport(b);
  let v=tx(1615,191,'N',19,ink,'middle',700)+path('M1615 201l-10 32 10 -7 10 7Z',ink,1.5,'',ink);
  const center=(r,str,dy=5,color=ink,sz=15)=>{const [x,y]=mid(r);return tx(X(x),Y(y)+dy,str,sz,color,'middle',600)};
  for(const f of all)v+=group(f,box(f,f.use==='Porch'?'#edf5f3':'#fcfdfd',pen,1.9)+(f.use==='Porch'?center(f,f.id+' · '+f.use):''));
  if(mode==='plan')for(const r of on('spaces',l.id)){
    const size=blood().draw_room(r.w,r.d,k,r.name.length),short=!size;
    const label=short?r.id:r.id+' · '+r.name;
    v+=group(r,box(r,'#f1f6f8',pale,1,'5 4')+center(r,label,short?5:-2,ink,short?13:16)+
      (size===2?center(r,inch(r.w)+' × '+inch(r.d),18,pen,14):''));
  }
  for(const w of on('walls',l.id)){
    const r=wallDepth(w);
    if(foot||frame||roof){v+=box(r,'#ecf1f4',pale,1);continue;}
    const t=thickness(w);
    let result=box(r,w.support==='Bearing'?aqua:ink,ink,1);
    const holes=hosted(w.id);
    const [show,u,z]=cuts(w,t,holes,k);
    if(show){
      const x=X(u),y=Y(z);
      result+=rect(x-18,y-9,36,18,'white',ink,1)+tx(x,y+4.5,w.id,12,ink,'middle',700);
    }
    v+=group(w,result);
    for(const o of holes){
      const r=lineBox(w,t,o.offset,o.w);
      const windo=['Window','Dormer'].includes(o.type),a=jambs(r,w,t);
      let body=box(r,'white',windo?aqua:pen,1.4);
      if(windo)body+=stroke(a.slice(12,16),aqua);
      const x=X(a[20])+a[18],y=Y(a[21])+a[19];
      body+=tx(x,y,o.id,12,windo?aqua:pen,'middle',700);
      v+=group(o,body);
    }
  }
  if(!foot&&!roof)for(const s of m.stairs.filter(s=>[s.level,s.to].includes(l.id))){
    const r=stairBox(s),{v:steps,label}=stairPlan(r,s,l.id);
    let body=box(r,'white',aqua,1.8);
    for(let j=4;j<steps.length;j+=4)body+=stroke(steps.slice(j,j+4),pen,1.1);
    body+=rect(X(steps[0])-19,Y(steps[1])-10,38,20,'white',aqua,1)+center(r,label.slice(0,4),4,aqua,12);
    v+=group(s,body);
  }
  if(foot)for(const f of on('footings',l.id)){
    const q=lineBox(f,f.width??0);
    const from=lineBox(f);
    v+=group(f,(f.width?box(q,'#e4efeb',aqua,1.75):'')+
      stroke(member(from,f),f.width?aqua:gold,2.1,'11 4')+
      center(q,f.id+(f.width?'':' · TBD'),f.axis==='X'?-12:5,f.width?aqua:gold));
  }
  if(frame)for(const r of on('members',l.id)){
    let body='';
    for(let j=0;j<r.count;j++){
      const item=repeatMember(r,j),a=lineBox(item);
      if(r.width)body+=box(lineBox(item,r.width),'#deebe7',aqua,.9);
      body+=stroke(member(a,item),r.width?aqua:gold,1,r.width?'':'6 3');
    }
    v+=group(r,body+center(lineBox(r),r.id+' × '+r.count,-9,aqua));
  }
  if(roof)for(const r of on('roofs',l.id)){
    let body=box(r,'#edf5f3',aqua,2.5);
    if(r.shape.startsWith('Gable'))body+=stroke(ridge(r),aqua,2,'9 3');
    v+=group(r,body+center(r,r.id+' · '+r.shape+' · '+n(r.pitch)+'/12',-13,aqua,18));
  }
  if((frame&&!on('members',l.id).length)||(foot&&!on('footings',l.id).length))v+=center(b,'NO '+(foot?'FOOTINGS':'FRAMING')+' ENTERED · REFERENCE PLAN ONLY',0,gold,20);
  const title=foot?'Foundation intent':frame?'Framing layout':roof?'Roof plan':'Floor plan';
  const code=(foot?'S1':frame?'S2':roof?'A3':'A1')+String(i+1).padStart(2,'0');
  const caption=foot?'Dashed orange indicates unassigned footing widths. Verify depth, bearing, soil and all supports.':frame?'Framing paths use modeled member centerlines. Bearings, connections, stair trimmers and structural capacity require design.':roof?'Main roof footprints only. Confirm framing, dormers, overhangs, intersections, ventilation and drainage.':'Labeled openings show clear locations only. Verify handing, actual products, access, stairs and room boundaries before use.';
  return sheet(code,title+' · '+l.id,l.name+'    /    Finished floor '+inch(l.z)+'    /    Overall extents shown. See component schedules for local coordinates.',v+measure(),den,caption);
}

function projection(m,index,along,flip,b=modelBounds(m,index)){
  const {levels,byId}=index;
  const heights=[
    ...m.footings.flatMap(f=>[0,byId[f.level].z,f.base??0,0]),
    ...m.floors.flatMap(f=>[0,byId[f.level].z,-byId[f.assembly].thickness,0]),
    ...m.roofs.flatMap(r=>[1,byId[r.level].z,r.knee,roofRise(r)]),
    ...levels.flatMap(l=>[1,l.z,l.height,0])];
  const [,[low,high]]=tape('draw_heights',2,heights,levels[0].z);
  const [,[x,y,w,d]]=tape('draw_projection',4,boxData(b),along,flip,low,high);
  const paper=viewport({x,y,w,d}),{view}=paper;
  const face=(r,length,l,above,height,section)=>tape('draw_face',4,view,offset(r),length,flip,l.z,above?.z??NaN,height,section)[1];
  const offset=r=>along?r.x:r.y,span=r=>along?r.w:r.d;
  const roof=(r,section,cut)=>vector(boxData(r),(p,n)=>tape('draw_roof',8,view,p,n,along,flip,section,byId[r.level].z,r.knee,r.pitch,['Gable X','Gable Y','Flat'].indexOf(r.shape),cut)[1]);
  return {...paper,offset,span,face,roof};
}
function elevation(m,index,side,i){
  const {levels,byId,hosted}=index;
  const alongX=['South','North'].includes(side),flip=['North','East'].includes(side);
  const {Y,den,measure,offset,face,roof,view}=projection(m,index,alongX,flip);
  let v='';
  for(const l of levels){
    const above=levels[levels.indexOf(l)+1];
    for(const w of m.walls.filter(w=>w.level===l.id&&w.side===side)){
      const r=m.roofs.find(r=>r.level===l.id&&roofHeightAt(r,w)!==null);
      v+=group(w,rect(...face(w,w.length,l,above,r?r.knee:l.height,false),'#f5f9fa',ink,2));
    }
  }
  for(const r of m.roofs){
    const [x,y,end,top,cx,w,h,gable]=roof(r,false,0);
    const body=gable?path('M'+x+' '+y+'L'+cx+' '+top+'L'+end+' '+y+'Z',ink,2,'','#edf3f3'):rect(x,top,w,h,'#deebe9',ink,2);
    v+=group(r,body+tx(cx,top-12,r.id+' · '+n(r.pitch)+'/12',15,aqua,'middle',600));
  }
  for(const w of m.walls.filter(w=>w.side===side)){
    const h=byId[w.level].z;
    for(const o of hosted(w.id)){
      const [,a]=tape('draw_window',15,view,offset(w),w.length,flip,h,o.sill,o.h,o.offset,o.w);
      const [,y,d,,,,,,cx]=a;
      let body=rect(...a.slice(0,4),'white',ink,1.8);
      if(['Window','Dormer'].includes(o.type))body+=line(...a.slice(4,8),pen,1)+line(...a.slice(8,12),pen,1);
      if(o.type==='Dormer')body+=path('M'+a[12]+' '+y+'L'+cx+' '+a[13]+'L'+a[14]+' '+y,pen,1.3,'4 2');
      if(d>22)body+=tx(cx,y-14,o.id,13,aqua,'middle',600);
      v+=group(o,body);
    }
  }
  for(const l of levels)v+=line(123,Y(-l.z),1610,Y(-l.z),pen,.8,'13 4')+tx(1614,Y(-l.z)-5,l.id+' '+inch(l.z),14,pen,'end');
  return sheet('A20'+i,side+' elevation','Exterior projections by wall face. Overall envelope includes modeled plates, foundations and roof extents.',v+measure(),den,'Orthographic study. Hidden surfaces may overlap. Dormer symbols do not resolve roof cuts. Verify all grades, porch supports and ties.');
}
function roofHeightAt(r,w){
  const [x,y]=mid(lineBox(w));
  return roofHeight(r,x,y);
}

function section(m,index,flight,i,dimensions){
  const {byId,wallDepth}=index,b=modelBounds(m,index);
  const alongX=!!flight&&['East','West'].includes(flight.dir);
  const cut=flight?blood().draw_mid(alongX?flight.y:flight.x,flight.width):mid(b)[0];
  const intersects=r=>blood().draw_intersects(alongX?r.y:r.x,alongX?r.d:r.w,cut);
  const {X,Y,k,den,measure,view,offset,span,face,roof:profileAt}=projection(m,index,alongX,false,b);
  let v='';
  for(const f of m.floors.filter(intersects)){
    const z=byId[f.level].z,porch=f.use==='Porch';
    const holes=m.stairs.filter(s=>s.to===f.level).map(stairBox).filter(intersects).flatMap(r=>[offset(r),span(r)]);
    const [used,a]=vector(holes,(p,n)=>tape('draw_plate',6+n,view,p,n,offset(f),span(f),z,byId[f.assembly].thickness,porch));
    let body='';
    for(let j=4;j<used;j+=2)body+=rect(a[j],a[0],a[j+1],a[1],'#dce7ea',pen,1.5);
    v+=group(f,body+tx(a[2],a[3],f.id+' '+inch(z),15,pen,porch?'middle':'end'));
  }
  for(const w of m.walls){
    const r=wallDepth(w);
    if(!intersects(r))continue;
    const level=byId[w.level],above=index.levels.find(l=>l.z>level.z);
    const roof=m.roofs.find(r=>r.level===w.level&&intersects(r));
    const wall=face(r,span(r),level,above,roof&&w.side!=='Interior'?roof.knee:level.height,true);
    const openings=index.hosted(w.id).filter(o=>intersects(lineBox(w,index.thickness(w),o.offset,o.w)));
    v+=group(w,rect(...wall,ink)+openings.map(o=>rect(wall[0],Y(-level.z-o.sill-o.h),wall[2],o.h*k,'white',ink)).join(''));
  }
  for(const f of m.footings){
    const r=lineBox(f,f.width||0);
    if(f.base===null||!f.width||!f.depth||!intersects(r))continue;
    v+=group(f,rect(X(offset(r)),Y(-byId[f.level].z-f.base-f.depth),span(r)*k,f.depth*k,'#dae9e2',ink,1.5));
  }
  for(const r of m.roofs.filter(intersects)){
    const [x,y,end,z,cx,,,gable]=profileAt(r,true,cut);
    const profile=gable?'M'+x+' '+y+'L'+cx+' '+z+'L'+end+' '+y:'M'+x+' '+z+'H'+end;
    v+=group(r,path(profile,aqua,3)+tx(cx,z-13,r.id+' · '+n(r.pitch)+'/12',15,aqua,'middle',600));
  }
  if(flight){
    const s=flight,{run,rise}=dimensions,lower=byId[s.level].z;
    const [,a]=tape('draw_flight',2*s.risers+1,view,offset(s),['North','West'].includes(s.dir),run,rise,lower,s.tread);
    let d='M'+a[0]+' '+a[1];
    for(let j=2;j<a.length;j++)d+=(j%2?' H':' V')+a[j];
    v+=group(s,path(d,aqua,3));
  }
  const title=flight?'Stair profile · '+flight.id:'Building section';
  const detail=flight?flight.risers+' risers at '+inch(dimensions.riser)+' · '+(flight.risers-1)+' treads at '+inch(flight.tread):'Typical cut';
  return sheet('A4'+String(i+1).padStart(2,'0'),title,(alongX?'West to east · Y ':'North to south · X ')+inch(cut)+'    /    '+detail,v+measure(),den,'Reference section. Verify roof cuts, wall tops, deck thickness, rails, landings and stair openings. Undefined footings omitted.');
}

function schedules(m,report,index){
  const pages=[];
  function table(title,columns,rows,note){
    const rowCount=18;
    for(let start=0;start<Math.max(1,rows.length);start+=rowCount){
      let body=rect(48,160,1632,41,'#e2eeea','none');
      const draw=(items,y,heading=false)=>{
        let x=68;
        for(const [i,[key,width]] of columns.entries()){
          const label=String(heading?key:items[i]);
          const scale=blood().draw_schedule(width,label.length,heading);
          body+=tx(x,y,label,scale,heading?aqua:ink,'start',heading?650:500);
          x+=width;
        }
      };
      draw([],185,true);
      rows.slice(start,start+rowCount).forEach((row,i)=>{
        body+='<g data-entity="'+esc(row[0])+'">'+rect(48,201+i*42,1632,42,'transparent','none');
        draw(row,230+i*42);
        body+='</g>';
        body+=line(48,245+i*42,1680,245+i*42,pale,1.15);
      });
      if(!rows.length)body+=tx(68,240,'No objects entered · Required information pending',19,gold);
      pages.push(sheet('Q'+String(pages.length+1).padStart(3,'0'),title,'Schedules    /    '+rows.length+' entries    /    Page '+(start/rowCount+1)+' of '+Math.max(1,Math.ceil(rows.length/rowCount)),body,null,note));
    }
  }
  const common='Dimensions in inches from a local northwest datum. X east, Y south. Verify every listed dimension and specification.';
  const location=r=>inch(r.x)+' / '+inch(r.y);
  table('Floor plates and roofs',[['ID',150],['Level',125],['Name / profile',425],['X / Y',225],['Width × depth',235],['Eave, pitch',270],['Assembly',190]],
    [...m.floors,...m.roofs].map(r=>[r.id,r.level,r.name||r.shape,location(r),inch(r.w)+' × '+inch(r.d),r.shape?inch(r.knee)+' · '+n(r.pitch)+'/12':'—',r.assembly]),common);
  table('Wall schedule',[['Wall',165],['Level',165],['Face',205],['X / Y',260],['Axis',100],['Length',180],['Support',285],['Assembly',260]],
    m.walls.map(r=>[r.id,r.level,r.side,location(r),r.axis,inch(r.length),r.support,r.assembly]),'Wall coordinates indicate the start of each centerline. Verify header design, bearing decisions and joint details.');
  table('Door and window schedule',[['ID',140],['Wall',136],['Type',142],['From start',120],['Width × height',216],['Sill',106],['Product / detail',770]],
    m.openings.map(r=>[r.id,r.host,r.type,inch(r.offset),inch(r.w)+' × '+inch(r.h),inch(r.sill),r.detail]),'Nominal opening geometry only. Confirm rough and net clear openings, head and sill heights, flashing, glass and hardware.');
  table('Room and zone schedule',[['Zone',180],['Level',170],['Name',550],['X / Y',260],['Width × depth',255],['Gross ft²',195]],
    m.spaces.map(r=>[r.id,r.level,r.name,location(r),inch(r.w)+' × '+inch(r.d),n(blood().room(r.w,r.d,index.byId[r.level].height,0))]),'Rectangular zone area includes low headroom. Does not establish legal habitable area. Verify wall faces after edits.');
  table('Framing schedule',[['ID',110],['Level',105],['Type',115],['X / Y',200],['Z offset',126],['Axis / length',143],['Count @ O.C.',150],['Width × depth',205],['Specification',470]],
    m.members.map(r=>[r.id,r.level,r.type,location(r),inch(r.z),r.axis+' · '+inch(r.length),r.count+' @ '+inch(r.spacing),inch(r.width)+' × '+inch(r.depth),r.spec]),'Z is the member bottom relative to the level. Repetition advances perpendicular to the axis toward increasing coordinates.');
  table('Footing schedule',[['ID',145],['Level',120],['X / Y',225],['Axis / length',180],['Base offset',160],['Width × depth',220],['Specification',570]],
    m.footings.map(r=>[r.id,r.level,location(r),r.axis+' · '+inch(r.length),inch(r.base),inch(r.width)+' × '+inch(r.depth),r.spec]),'Base offset is measured upward from the associated level. An incomplete row does not describe a buildable footing.');
  table('Assembly register',[['ID',145],['Name',380],['Thickness',150],['Material / specification',950]],
    m.assemblies.map(r=>[r.id,r.name,inch(r.thickness),r.spec]),'Assembly thicknesses are geometric allowances. Add manufacturer data, layer details, fasteners, joints and performance criteria separately.');
  table('Material quantities',[['ID',230],['Measurement',550],['Quantity',260],['Unit',190],['Basis',390]],
    report.quantities.map(r=>[r.id,r.label,n(r.value),r.unit,'Gross modeled geometry']),'Geometric sums only. No deductions for joints, stair voids, waste or intersections. Resolve conflicts before ordering.');
  return pages;
}
export function modelSheets(model,identity){
  const m=validateModel(model),index=indexModel(m),report=modelReport(m);
  const pages=index.levels.map((l,i)=>plan(m,index,l,i,'plan'));
  for(const side of ['South','West','North','East'])pages.push(elevation(m,index,side,pages.length-index.levels.length+1));
  index.levels.forEach((l,i)=>{if(index.on('roofs',l.id).length)pages.push(plan(m,index,l,i,'roof'))});
  (m.stairs.length?m.stairs:[null]).forEach((s,i)=>pages.push(section(m,index,s,i,report.flights[i])));
  index.levels.forEach((l,i)=>{
    if(!i||index.on('footings',l.id).length)pages.push(plan(m,index,l,i,'base'));
    pages.push(plan(m,index,l,i,'frame'));
  });
  const all=pages.concat(schedules(m,report,index));
  if(!identity)return all;
  const project=Array.from(String(identity.name||'Building').replace(/[\u0000-\u001f]/g,' ')).slice(0,39).join('');
  const revision=Number.isSafeInteger(identity.revision)&&identity.revision>0?'Rev '+identity.revision:'Draft';
  const stamp=/^[a-f0-9]{64}$/.test(identity.hash)?identity.hash.slice(0,12):'Unlinked';
  const tag=tx(870,62,project+'  /  '+revision+'  /  '+stamp,16,ink,'middle',600);
  return all.map(s=>({...s,svg:s.svg.replace('</svg>',()=>tag+'</svg>')}));
}

export function documentSet(model,identity){
  const sheets=modelSheets(model,identity),report=modelReport(model);
  const actions=sheets.map(s=>'<option>'+s.code+' · '+esc(s.title)+'</option>').join('');
  const pages=sheets.map(s=>'<article aria-label="'+s.code+'">'+s.svg+'</article>').join('');
  const issues=report.checks.filter(c=>c.state!=='pass').length;
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; script-src &apos;unsafe-inline&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;"><title>Fieldwork · Model study</title><style>'+
    '*{box-sizing:border-box}body{margin:0;color:#19333c;background:#e7eeef;font:16px system-ui}nav{background:white;display:flex;flex-wrap:wrap;gap:10px;padding:12px;align-items:center}button,select{padding:10px;color:inherit;background:white;border:1px solid #a5bbbf;border-radius:6px;font:inherit;max-width:100%}button{cursor:pointer}strong{color:#974426;font-size:14px}main{overflow:auto}article{background:white}svg{display:block;width:100%;height:auto}@media screen{body.active{display:grid;height:100dvh;grid-template-rows:auto minmax(0,1fr)}.active article{display:none}.active article.selected{display:block;width:var(--width,100%)}}@page{size:36in 24in;margin:0}@media print{nav{display:none}main{overflow:visible}article,svg{width:36in;height:24in;display:block}article{break-after:page}article:last-child{break-after:auto}}'+
    '</style></head><body><nav><select id="list" aria-label="Sheets">'+actions+'</select><button id="back">Prev</button><button id="next">Next</button><button id="less" aria-label="Zoom out">−</button><button id="fit">100%</button><button id="more" aria-label="Zoom in">+</button><button id="print">Print set</button><strong>Preliminary · '+issues+' open model checks · No approval</strong></nav><main>'+pages+'</main>'+
    '<script>(()=>{const $=id=>document.getElementById(id),list=$("list"),pages=[...document.querySelectorAll("article")];let z=1;function zoom(k){z=Math.max(1,Math.min(6,k));document.body.style.setProperty("--width",z*100+"%");$("fit").textContent=z*100+"%";$("less").disabled=z===1;$("more").disabled=z===6}function show(i){list.selectedIndex=i;pages.forEach((a,j)=>a.classList.toggle("selected",i===j));$("back").disabled=!i;$("next").disabled=i===pages.length-1;zoom(1);document.querySelector("main").scrollTo(0,0)}function select(i){if(i<0||i>=pages.length)return;show(i);location.hash=pages[i].getAttribute("aria-label")}function jump(){show(Math.max(0,pages.findIndex(p=>p.getAttribute("aria-label")===location.hash.slice(1))))}window.onhashchange=jump;list.onchange=()=>select(list.selectedIndex);$("back").onclick=()=>select(list.selectedIndex-1);$("next").onclick=()=>select(list.selectedIndex+1);$("more").onclick=()=>zoom(z+.5);$("less").onclick=()=>zoom(z-.5);$("fit").onclick=()=>zoom(1);$("print").onclick=()=>window.print();document.body.classList.add("active");jump()})();</script></body></html>';
}
