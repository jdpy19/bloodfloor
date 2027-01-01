// BF-DRAW. Supplement the unchanged Blood sheets with a review register.
// Inputs are the validated revision, its model checks and a known catalog
// reference. Keep project notes, records, addresses and file paths out.
import {escapeMarkup as esc} from './markup.js';
import {farmCoordination} from '../domain/farmCoordination.js';
import {farmHouses} from '../domain/farmConcepts.js';
import {farmDrives,farmEnvelopes,isFarmLot} from '../domain/bakerJamesFarm.js';
import {gapLabel} from '../domain/farmAccess.js';
import {farmModelGrade,padComparison,terrain} from '../domain/farmGrade.js';
import {modelReport} from '../domain/model.js';

const ink='#193b36',rule='#b5c7c2',muted='#465f5c',alert='#8d4523';
const num=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
const text=(x,y,value,size=18,weight=400,color=ink)=>
  '<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+color+'">'+esc(value)+'</text>';
const line=(x,y,x2)=>'<path d="M'+x+' '+y+'H'+x2+'" stroke="'+rule+'" stroke-width="1.5"/>';
const label=(x,y,s)=>text(x,y,s,15,700,muted);
const lines=(s,n)=>String(s).replace(/\s+/g,' ').trim().match(new RegExp('.{1,'+n+'}(?: |$)|.{1,'+n+'}','gu'));
const block=(x,y,arr,size=18)=>arr.map((s,i)=>text(x,y+i*(size+6),s,size)).join('');
const general=i=>'G'+String(i).padStart(3,'0');

function frame({code,title},stamp,body){
  // 36 × 24 in matches the printed sheet set. No graphic scale on registers.
  return '<svg xmlns="http://www.w3.org/2000/svg" width="36in" height="24in" viewBox="0 0 1728 1152" font-family="Arial,sans-serif" role="img" aria-label="'+esc(title)+'">'+
    '<rect width="1728" height="1152" fill="white"/><rect x="26" y="26" width="1676" height="1100" fill="none" stroke="'+ink+'" stroke-width="2"/>'+
    text(64,79,'BLOODFLOOR    /    SCHEMATIC DESIGN',19,700)+text(1055,79,'FOR COORDINATION ONLY    /    NOT FOR CONSTRUCTION',18,700,alert)+line(64,104,1664)+
    text(64,166,title,40,700)+text(1532,166,code,40,700)+body+line(64,1032,1664)+
    text(64,1084,stamp,20,700)+label(1240,1084,'36 × 24 IN    /    NO SCALE    /    NO APPROVAL')+'</svg>';
}

function indexRows(sheets){
  const rows=[];
  for(const {code,title} of sheets){
    const name=title.split(' · ')[0];
    const last=rows.at(-1);
    if(last?.name===name)last.end=code;
    else rows.push({name,start:code,end:code});
  }
  return rows.map(({name,start,end},i)=>{
    const y=297+i*33;
    return line(978,y-23,1664)+text(978,y,start===end?start:start+' – '+end,18,700)+text(1200,y,name);
  }).join('');
}

// Public register follows the same revision as the schedule. A comparison
// is never a release. Model-specific exceptions stay visible after edits.
function reviewItems(coord,checks,ref){
  const rows=[
    ['Design','Original brief',ref.assumptions],
    ['Survey / civil','Site control','Verify boundary, datum, grades, setbacks and easements. Reconcile access, utility routes and entry orientation with the actual footprint. The building uses local axes.'],
    ['Architecture','Envelope and plans','Confirm opening sizes, handing, stair voids, landings, headroom and exit paths. Detail roof valleys, flashings and porch supports. Room connections only show adjacency.'],
    ['Structural','Load path',coord.foundation.incomplete+' of '+coord.foundation.count+' footing runs lack dimensions. '+coord.framing.incomplete+' of '+coord.framing.count+' member rows lack sizes. Confirm soils, reactions, bearing and connections.'],
    ['Building services','Coordination','Locate equipment, chases, venting, penetrations and service entries. Reconcile structure and wet walls before detailing.'],
    ['Project lead','Issue control','Confirm the authority, applicable requirements and discipline reviews. Obtain coordinated documents for construction. Do not order materials from gross schedule quantities.']
  ];
  if(coord.porchSupport)rows.push(['Structural','Porch supports',coord.porchSupport.message]);
  for(const check of checks)if(check.state!=='pass'){
    rows.push([check.id+' / '+check.state,check.title,check.detail]);
  }
  for(const i of coord.issues)if(!checks.some(c=>c.id===i.code)){
    rows.push([i.level||'Building',i.id||i.code,i.message]);
  }
  return rows;
}

// C101 reads the linked lot snapshot and the same grade mesh as Terrain.
// The stamp identifies only the house. Never infer a lot for a standalone
// project or substitute today's lot for an archived house revision.
function plot(study,lot){
  const drive=farmDrives[lot.id],envelope=farmEnvelopes[lot.id];
  const bounds=[...study.outline,...drive,...envelope];
  const extent=k=>{
    const values=bounds.map(p=>p[k]),low=Math.min(...values),high=Math.max(...values);
    return [(low+high)/2,high-low];
  };
  const [cx,w]=extent(0),[cy,d]=extent(1),scale=Math.min(745/w,535/d);
  const locate=([x,y])=>[478+(x-cx)*scale,553+(y-cy)*scale];
  const points=row=>row.map(p=>locate(p).map(n=>n.toFixed(2))).join(' ');
  const contours=terrain.contours.map(({points:p,z})=>
    '<polyline points="'+points(p)+'" stroke-width="'+(z%5?1.3:2.6)+'"/>').join('');
  const [x,y]=locate(drive[1]);
  return '<defs><clipPath id="extent-C101"><rect x="64" y="240" width="828" height="625"/></clipPath></defs><g clip-path="url(#extent-C101)">'+
    '<rect x="64" y="240" width="828" height="625" fill="#f8f8f1" stroke="'+rule+'"/>'+
    '<g fill="none" stroke="#b4af93">'+contours+'</g>'+
    study.outlines.map(p=>'<polygon points="'+points(p)+'" fill="#a4d1be" fill-opacity=".6" stroke="'+ink+'" stroke-width="2.5"/>').join('')+
    '<g stroke="#82446e" fill="none" stroke-width="3"><polygon points="'+points(envelope)+'" stroke-dasharray="9 7"/>'+
    '<polyline points="'+points(drive)+'" stroke-width="5"/><circle cx="'+x+'" cy="'+y+'" r="8" fill="white"/></g>'+
    '<polyline points="'+points(study.section)+'" fill="none" stroke="'+ink+'" stroke-width="3" stroke-dasharray="8 5"/>'+
    study.section.map((p,i)=>{
      const [u,v]=locate(p);
      return '<circle cx="'+u+'" cy="'+v+'" r="15" fill="'+ink+'"/>'+text(u-7,v+7,'AB'[i],20,700,'white');
    }).join('')+'</g>';
}

function ground(study){
  const {profile,pad,run,gaps}=study;
  const z=profile.map(p=>p[1]),low=Math.min(...z,pad)-.4,high=Math.max(...z,pad)+.4;
  const x=s=>960+690*s/run,y=v=>292+142*(high-v)/(high-low);
  const line=profile.map(([s,v])=>[x(s),y(v)]).join(' ');
  // Interrupt the trial pad under gaps between wings. Ground is continuous.
  const spans=[0,...gaps.flat(),run];
  let bars='';
  for(let i=0;i<spans.length;i+=2)bars+='M'+x(spans[i])+' '+y(pad)+'H'+x(spans[i+1]);
  return '<polyline points="'+line+'" stroke="'+ink+'" fill="none" stroke-width="4"/>'+
    '<path d="'+bars+'" stroke="#a65226" stroke-width="3" stroke-dasharray="10 6"/>'+
    text(956,467,'A   '+num.format(study.low)+' ft',18,700)+text(1190,467,num.format(run)+' ft horizontal run')+
    text(1540,467,'B   '+num.format(study.high)+' ft',18,700);
}

function siteSheet(model,{lot,placement}){
  if(!lot||!isFarmLot(lot))return [];
  const s=farmModelGrade(lot,placement,model);
  if(!s)return [];
  const heading=lot.padZ===null?'Interpolated center':'Lot pad';
  const conflict=s.driveConflict?'The source drive ends inside the proposed footprint.':
    s.driveGap===0?'The drive touches or crosses a ground plate.':
    'Drive centerline to new placement · '+gapLabel(s.driveGap)+' ft minimum gap. Connect to entry.';
  const body=label(64,218,'01    /    '+lot.id+'    ·    CONTOURS AT 1 FT    /    GRID NORTH UP')+plot(s,lot)+
    text(64,903,'Green   /   Ground plates, including porch',18,700)+text(64,936,'Purple   /   Source drive and dashed concept envelope',18,700,'#82446e')+
    text(64,977,conflict,20,700,alert)+text(64,1008,'Verify orientation, entry landing, turning space, grades and drainage.',17)+
    label(956,218,'02    /    A–B GROUND PROFILE    /    VERTICAL SCALE EXAGGERATED')+
    text(956,258,'Existing ground from contours   /   Dashed line at '+s.pad+' ft trial elevation')+ground(s)+
    text(956,507,num.format(s.relief)+' ft rise   ·   '+num.format(s.slope)+'% average along A–B only. Check drive grades separately.',17)+
    line(956,543,1664)+label(956,584,'03    /    IN-PLACE VOLUMES    /    '+num.format(s.area)+' ft² FOOTPRINT')+
    label(956,634,'TRIAL PAD (ft)')+label(1210,634,'CUT (yd³)')+label(1440,634,'FILL (yd³)')+
    padComparison(lot,s).map((r,i)=>{
      const y=682+i*45,b=r.pad===s.pad?700:400;
      return line(956,y-30,1664)+text(956,y,Number(r.pad.toFixed(3)),20,b)+
        text(1210,y,Math.round(r.cut),20,b)+text(1440,y,Math.round(r.fill),20,b);
    }).join('')+
    text(956,825,heading+' at '+s.pad+' ft. Site inputs are separate from the house revision.',17,700)+
    text(956,865,'One level surface. Excludes stripping, slopes outside the footprint,',17)+
    text(956,890,'foundations, shrinkage and expansion. Confirm soils and pad design.',17)+
    line(956,920,1664)+label(956,960,'SOURCE    /    HAMCOTOPO 2024    ·    10 FT GRID    ·    DATUM UNVERIFIED')+
    text(956,1001,'Obtain a boundary and elevation survey before setting levels or pricing.',17);
  return [{code:'C101',title:'Site and grading study',body}];
}

export function studyRegister(model,identity,sheets,stamp){
  const ref=farmHouses.find(c=>c.id===identity?.concept);
  if(!ref)return [];
  const coord=farmCoordination(model),checks=modelReport(model).checks;
  const items=reviewItems(coord,checks,ref);
  const site=siteSheet(model,identity);
  if(identity.lot&&!site.length)items.push(['Survey / civil','Site study unavailable',
    'Check the linked parcel, placement, ground plates and contour coverage. No site quantities are included.']);
  const pages=[];
  // Long findings flow onto the next line or page instead of being elided.
  let y=296;
  for(const [owner,subject,message] of items){
    const detail=lines(message,96);
    const title=lines(subject,30);
    const height=Math.max(2,detail.length,title.length)*24+24;
    if(y+height>1030)y=296;
    if(y===296)pages.push({code:general(pages.length+2),title:'Open coordination items',
      body:label(64,236,'REVIEW AREA')+label(320,236,'SUBJECT / OBJECT')+label(716,236,'OPEN ITEM    /    VERIFY BEFORE ISSUE')});
    pages.at(-1).body+=line(64,y-32,1664)+text(64,y,owner,17,700,alert)+
      block(320,y,title,17)+block(716,y,detail,17);
    y+=height;
  }
  pages.push(...site);
  const cover={code:'G001',title:'Design basis and sheet index'};
  let body=text(64,236,ref.name,30,700)+text(64,272,'Baker James Farm   /   Exterior reference only',19,600,muted)+
    block(64,321,lines('The watercolor is the design reference. Layout, dimensions, placement and products are proposed. No field survey or construction release is included.',77))+
    label(64,450,'LEVEL')+label(331,450,'ENCLOSED')+label(527,450,'GARAGE')+label(717,450,'PORCH');
  for(const [i,l] of [...coord.levels,{id:'Total',...coord.totals}].entries()){
    const at=493+i*39;
    body+=line(64,at-27,905)+text(64,at,l.id,18,700)+
      [l.enclosedSqFt,l.garageSqFt,l.porchSqFt].map((n,j)=>text([331,527,717][j],at,num.format(n)+' ft²')).join('');
  }
  body+=label(64,806,'AREA BASIS')+block(64,842,lines('Gross floor plates include wall and stair zones. Areas are grouped by modeled use. They do not establish finished living area or saleable area.',77))+
    label(64,944,'DIMENSIONS')+block(64,975,lines('Local inches unless indicated. Compare written dimensions with the model. Check the print bar on each scaled sheet. Do not scale from the screen.',77))+
    label(978,236,'SHEET INDEX')+indexRows([cover,...pages,...sheets]);
  return [{...cover,body},...pages].map(({code,title,body})=>({code,title,svg:frame({code,title},stamp,body)}));
}
