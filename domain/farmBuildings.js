import {roofHeight,validateModel} from './model.js';
import {farmHouses} from './farmConcepts.js';

// BF-DEVELOPMENT. Each study has its own program and massing. The gallery
// illustrates exteriors. All dimensions, room uses and materials below are
// design assumptions, in local inches, with south toward the front porch.
// Wings specify [name, west, north, east, south, roof level, ridge axis,
// optional eave height, optional pitch]. A broad cross roof can have a
// shallower pitch than a narrow front gable. Roof junctions need review.
// Room bounds are partition axes or outside faces. A trailing room name
// adds a door, and a leading + requests a wide connecting passage.
// Front bay centers are shared across stories, measured from the west.
// Yard openings specify the room, exposed face and nominal opening width.
// Threshold elevations, landings, hardware and product sizes need review.
const plans={
  'stone-cottage':{
    front:[78,228,360,486,612],dormers:['Bedroom 2','Reading room'],
    yard:{'Dining room':['North',72],'Boot room':['East',36]},
    facade:'Fieldstone with pale joints and dressed stone at the arched entry',
    roof:'Slate tiles with twin dormers',window:'Oak casement with timber shutters',entry:'Arched oak entry',
    wings:[
      ['Parlor wing',0,144,156,456,'GROUND','Y'],
      ['Dormer block',156,0,420,432,'UPPER','X',84,7],
      ['Entry gable',420,0,552,480,'UPPER','Y'],
      ['Boot room wing',552,72,672,444,'GROUND','X',null,6]
    ],
    porch:[432,540,'Y'],core:['North',420,0,552,480,144],
    ground:[
      ['Study',0,144,156,282,'Parlor'],
      ['Parlor',0,282,156,456,'+Living room'],
      ['Kitchen',156,0,288,216,'+Dining room','+Living room'],
      ['Dining room',288,0,420,216,'+Rear hall','+Living room'],
      ['Living room',156,216,420,432,'+Entry hall'],
      ['Laundry',552,72,672,192,'Rear hall'],
      ['Bath',552,192,672,282,'Gallery'],
      ['Boot room',552,282,672,444,'Entry hall']
    ],
    upper:[
      ['Primary bedroom',156,0,324,180,'Upper hall','Primary bath'],
      ['Upper hall',324,0,420,180,'+Landing'],
      ['Primary bath',156,180,288,264],
      ['Family bath',288,180,420,264,'Reading room'],
      ['Bedroom 2',156,264,300,432,'Reading room'],
      ['Reading room',300,264,420,432,'+Front hall']
    ]
  },
  'brick-manor':{
    front:[90,240,324,438,534,666],sidelights:[438,534],dormers:['Front hall'],
    yard:{Conservatory:['North',84],Butlery:['East',36]},
    facade:'Red brick with soldier courses over openings and cut stone at the entry',
    roof:'Steep slate cross gables with paired dormers',window:'Painted timber sash with divided lights',entry:'Paneled oak with brick arch',
    wings:[
      ['West library',0,120,180,504,'GROUND','X'],
      ['Chimney gable',180,24,384,576,'UPPER','Y'],
      ['Great hall',384,0,588,576,'UPPER','X',84,5],
      ['Dining gable',588,24,744,564,'UPPER','Y'],
      ['Service wing',744,192,840,492,'GROUND','X',null,7]
    ],
    porch:[408,564,'Y'],core:['North',384,0,588,576,186],
    ground:[
      ['Garden study',0,120,180,300,'Library','Conservatory'],
      ['Library',0,300,180,504,'Drawing room'],
      ['Conservatory',180,24,384,240,'+Rear hall','+Salon'],
      ['Salon',180,240,384,396,'+Drawing room'],
      ['Drawing room',180,396,384,576,'+Entry hall'],
      ['Kitchen',588,24,744,246,'+Rear hall','Butlery','Service hall'],
      ['Service hall',588,246,744,390,'Gallery','Dining room'],
      ['Dining room',588,390,744,564,'+Entry hall'],
      ['Butlery',744,192,840,306,'Service hall'],
      ['Powder',744,306,840,390,'Service hall'],
      ['Silver store',744,390,840,492,'Dining room']
    ],
    upper:[
      ['Bedroom 2',180,24,384,174,'Landing'],
      ['Primary bath',180,174,282,294,'Primary bedroom'],
      ['Dressing room',282,174,384,294,'Primary bedroom'],
      ['Primary bedroom',180,294,384,576,'Front hall'],
      ['Bedroom 3',588,24,744,204,'Landing'],
      ['Laundry',588,204,744,294,'Gallery'],
      ['Family bath',588,294,744,396,'Gallery'],
      ['Bedroom 4',588,396,744,564,'Front hall']
    ]
  },
  'cedar-house':{
    front:[42,108,246,405,546,660],dormers:['Bedroom 3'],
    yard:{Sunroom:['East',72],Mudroom:['West',36]},
    facade:'Honey cedar shingles with a fieldstone water table and exposed timber posts',
    roof:'Weathered slate with timber eaves',window:'Wood casement with bronze hardware',entry:'Plank entry below timber porch',
    wings:[
      ['West dormers',0,96,150,528,'UPPER','X',84],
      ['Timber hall',150,0,492,528,'UPPER','Y'],
      ['Hearth wing',492,48,600,456,'UPPER','Y'],
      ['Stone base',600,108,720,384,'GROUND','Y']
    ],
    porch:[0,492,'X'],core:['East',150,192,492,318,240],
    ground:[
      ['Scullery',0,96,150,240,'Kitchen'],
      ['Mudroom',0,240,150,354,'Rear hall','Scullery'],
      ['Den',0,354,150,528,'Entry hall'],
      ['Kitchen',150,0,318,192,'+Rear hall','+Dining room'],
      ['Dining room',318,0,492,192,'+Stair hall'],
      ['Entry hall',150,318,318,528,'+Rear hall','+Gallery','+Great room'],
      ['Great room',318,318,492,528,'+Stair hall','+Hearth room'],
      ['Laundry',492,48,600,192,'Dining room'],
      ['Powder',492,192,600,282,'Stair hall'],
      ['Hearth room',492,282,600,456,'+Sunroom'],
      ['Garden store',600,108,720,222,'Laundry'],
      ['Sunroom',600,222,720,384]
    ],
    upper:[
      ['Bedroom 2',0,96,150,318,'Landing'],
      ['Bedroom 3',0,318,150,528,'Loft'],
      ['Studio',150,0,336,192,'Landing'],
      ['Bedroom 4',336,0,492,192,'Front hall'],
      ['Loft',150,318,294,528,'+Gallery','+Landing'],
      ['Primary bedroom',294,318,492,528,'Front hall'],
      ['Bath',492,48,600,204,'Bedroom 4'],
      ['Family bath',492,204,600,312,'Front hall'],
      ['Primary bath',492,312,600,456,'Primary bedroom']
    ]
  },
  'orchard-cottage':{
    front:[90,258,426,582],
    yard:{'Breakfast room':['North',72],'Service hall':['East',36]},
    facade:'Light fieldstone with a projecting timber bay and oak porch frame',
    roof:'Slate over compact orchard gable',window:'Cream bay sash with divided lights',entry:'Green half-glazed oak door',
    wings:[
      ['Orchard gable',0,0,180,456,'UPPER','Y'],
      ['Entry cottage',180,48,336,456,'UPPER','X',96,6],
      ['Kitchen ell',336,48,648,402,'GROUND','X']
    ],
    porch:[192,324,'Y'],core:['South',180,48,336,456,168],
    ground:[
      ['Breakfast room',0,0,180,186,'+Rear hall','+Library'],
      ['Library',0,186,180,288,'+Bay parlor'],
      ['Bay parlor',0,288,180,456,'+Entry hall'],
      ['Farm kitchen',336,48,516,228,'+Rear hall','+Gallery','+Keeping room'],
      ['Washroom',516,48,648,132,'Service hall'],
      ['Service hall',516,132,648,228,'Farm kitchen'],
      ['Keeping room',336,228,516,402,'+Entry hall'],
      ['Sewing room',516,228,648,402,'Keeping room']
    ],
    upper:[
      ['Bedroom 2',0,0,180,162,'Landing'],
      ['Bath',0,162,90,270,'Bedroom 2'],
      ['Primary bath',90,162,180,270,'Primary bedroom'],
      ['Primary bedroom',0,270,180,456,'Front hall']
    ]
  },
  'garden-house':{
    front:[84,234,384,534,684],
    yard:{'Winter garden':['North',96],Pantry:['West',36]},
    facade:'Handmade red brick, limestone entry surround and dark green shutters',
    roof:'Slate with a centered garden ridge',window:'Painted double-hung sash and green shutters',entry:'Paneled green door with fanlight',
    wings:[
      ['Five-bay house',0,108,768,552,'UPPER','X'],
      ['Glasshouse',180,0,588,108,'GROUND','X']
    ],
    porch:[318,450,'Y'],core:['West',192,258,576,384,300],
    ground:[
      ['Winter garden',180,0,588,108,'+Breakfast room','+Family room'],
      ['Kitchen',0,108,192,258,'+Breakfast room','Pantry'],
      ['Breakfast room',192,108,384,258,'+Rear hall'],
      ['Family room',384,108,576,258,'+Stair hall','+Music room'],
      ['Music room',576,108,768,258,'Study'],
      ['Pantry',0,258,102,384,'Dining room'],
      ['Powder',102,258,192,384,'Rear hall'],
      ['Study',576,258,768,384,'Stair hall','Drawing room'],
      ['Dining room',0,384,288,552,'+Entry hall','+Rear hall'],
      ['Entry hall',288,384,480,552,'+Gallery','+Drawing room'],
      ['Drawing room',480,384,768,552,'+Stair hall']
    ],
    upper:[
      ['Bedroom 3',0,108,270,258,'Landing'],
      ['Bath',270,108,384,258,'Bedroom 3'],
      ['Guest bath',384,108,498,258,'Bedroom 4'],
      ['Bedroom 4',498,108,768,258,'Front hall'],
      ['Dressing room',0,258,96,384,'Primary bedroom'],
      ['Primary bath',96,258,192,384,'Primary bedroom'],
      ['Linen room',576,258,672,384,'Front hall'],
      ['En suite',672,258,768,384,'Bedroom 2'],
      ['Primary bedroom',0,384,288,552,'Landing'],
      ['Garden overlook',288,384,480,552,'+Gallery'],
      ['Bedroom 2',480,384,768,552,'Front hall']
    ]
  },
  'woodland-house':{
    front:[60,144,294,462,624],dormers:['Front hall'],
    yard:{'Living room':['West',84],Utility:['East',36]},
    facade:'Weathered cedar shake and rough fieldstone at the chimney breast',
    roof:'Wooded gable with a broad shed dormer',window:'Stained timber casements',entry:'Glazed timber entrance',
    wings:[
      ['Hearth gable',0,24,204,504,'UPPER','Y'],
      ['Oak hall',204,0,372,504,'UPPER','X',84,6],
      ['Shaded porch rooms',372,0,552,504,'GROUND','X',null,5],
      ['Forest retreat',552,72,696,444,'GROUND','Y']
    ],
    porch:[216,372,'X'],core:['South',204,0,372,504,198],
    ground:[
      ['Reading nook',0,24,204,174,'+Rear hall','+Living room'],
      ['Living room',0,174,204,366,'+Fireside room'],
      ['Fireside room',0,366,204,504,'+Entry hall'],
      ['Kitchen',372,0,552,156,'+Rear hall','+Dining room'],
      ['Dining room',372,156,552,246,'+Guest hall'],
      ['Guest hall',372,246,552,348,'+Gallery','+Game room'],
      ['Game room',372,348,552,504,'+Entry hall'],
      ['Utility',552,72,696,186,'Kitchen'],
      ['Bath',552,186,696,297,'Guest hall'],
      ['Guest bedroom',552,297,696,444,'Guest hall']
    ],
    upper:[
      ['Bedroom 2',0,24,204,198,'Landing'],
      ['Bath',0,198,102,348,'Bedroom 2'],
      ['Primary bath',102,198,204,348,'Primary bedroom'],
      ['Primary bedroom',0,348,204,504,'Front hall']
    ]
  },
  'meadow-house':{
    front:[78,198,339,450,561,693,813],
    yard:{'Living room':['West',72],Mudroom:['East',36]},
    facade:'Pale fieldstone laid in long courses with timber porch brackets',
    roof:'Low slate ridge with rear loft',window:'Dark oak casement with shutters',entry:'Oak door under open truss',
    wings:[
      ['West suite',0,84,276,468,'GROUND','X'],
      ['Rear loft',276,0,624,228,'UPPER','X'],
      ['Meadow rooms',276,228,624,468,'GROUND','X'],
      ['East suite',624,84,864,468,'GROUND','X']
    ],
    porch:[384,516,'Y'],core:['East',276,102,624,228,366],
    ground:[
      ['Powder',276,0,366,102,'Rear hall'],
      ['Linen room',366,0,462,102,'Laundry'],
      ['Laundry',462,0,624,102,'Stair hall'],
      ['Primary bedroom',0,84,180,288,'Suite hall','Primary bath'],
      ['Primary bath',180,84,276,174],
      ['Suite hall',180,174,276,288,'Rear hall'],
      ['Living room',0,288,276,468,'+Library'],
      ['Library',276,228,402,468,'+Entry hall','+Rear hall'],
      ['Entry hall',402,228,498,468,'+Gallery','+Dining room'],
      ['Dining room',498,228,624,468,'+Stair hall','+Kitchen'],
      ['Bedroom 2',624,84,762,264,'Stair hall','Bath'],
      ['Bath',762,84,864,264],
      ['Kitchen',624,264,762,468,'Mudroom','Pantry'],
      ['Pantry',762,264,864,360],
      ['Mudroom',762,360,864,468]
    ],
    upper:[
      ['Hobby room',276,0,438,102,'Landing'],
      ['Archive',438,0,624,102,'Front hall']
    ]
  },
  'modern-farmhouse':{
    front:[60,168,330,576,726],
    yard:{'Family room':['North',96],Mudroom:['East',36]},
    facade:'White vertical board and batten, black trim and a timber porch rail',
    roof:'Charcoal standing-seam metal',window:'Black-framed divided-light casement',entry:'Paired glazed entry doors',entryWidth:72,
    wings:[
      ['West gable',0,72,228,504,'UPPER','Y'],
      ['Tall center gable',228,0,492,504,'UPPER','Y'],
      ['Breakfast wing',492,72,660,504,'UPPER','X',96,5],
      ['Service ell',660,72,792,372,'GROUND','X']
    ],
    porch:[0,660,'X'],core:['North',228,0,492,504,192],
    ground:[
      ['Family room',0,72,228,312,'+Rear hall','+Library'],
      ['Library',0,312,228,504,'Entry hall'],
      ['Kitchen',492,72,660,246,'+Rear hall','+Breakfast room'],
      ['Breakfast room',492,246,660,360,'+Gallery','+Dining room'],
      ['Dining room',492,360,660,504,'+Entry hall'],
      ['Pantry',660,72,792,162,'Kitchen'],
      ['Powder',660,162,792,252,'Mudroom'],
      ['Mudroom',660,252,792,372,'Breakfast room']
    ],
    upper:[
      ['Bedroom 2',0,72,228,228,'Landing'],
      ['Shared bath',0,228,108,336,'Bedroom 2','Bedroom 3'],
      ['Linen store',108,228,228,336,'Bedroom 3'],
      ['Bedroom 3',0,336,228,504,'Front hall'],
      ['Nursery',492,72,660,222,'Landing'],
      ['Bath',492,222,576,324,'Gallery'],
      ['Primary bath',576,222,660,324,'Primary bedroom'],
      ['Primary bedroom',492,324,660,504,'Front hall']
    ]
  }
};

const box=(x,y,X,Y)=>({x,y,w:X-x,d:Y-y});
const room=([name,x,y,X,Y,...links])=>({name,x,y,X,Y,links});
const segment=(axis,position,lo,hi)=>({
  axis,x:axis==='X'?lo:position,y:axis==='Y'?lo:position,length:hi-lo
});

// Reserve an unobstructed flight between two landings. The gallery beside
// the flight gives both landings a route independent of the stair itself.
function circulation(model,core,{risers,tread}){
  const [dir,x,y,X,Y,begin]=core,vertical=dir==='North'||dir==='South';
  const end=begin+(risers-1)*tread-4;
  model.stairs.push({id:'ST1',level:'GROUND',to:'UPPER',dir,width:42,risers,tread,
    x:vertical?x+8:begin-2,y:vertical?begin-2:y+2});
  function zones(upper){
    const first=upper?'Landing':'Rear hall',last=upper?'Front hall':vertical?'Entry hall':'Stair hall';
    return vertical?[
      [first,x,y,X,begin,'+Gallery'],
      ['Flight',x,begin,x+52,end],
      ['Gallery',x+52,begin,X,end,'+'+last],
      [last,x,end,X,Y]
    ]:[
      [first,x,y,begin,Y,'+Gallery'],
      ['Flight',begin,y,end,y+46],
      ['Gallery',begin,y+46,end,Y,'+'+last],
      [last,end,y,X,Y]
    ];
  }
  return {vertical,zones};
}

// Subtract neighbors from each face to identify exterior runs, including
// returns at a change in wing depth. A shared face is built exactly once.
function edges(rooms,vertical){
  const stair=rooms.find(r=>r.name==='Flight');
  const faces=rooms.flatMap(r=>[
    ['North','X',r.y,r.x,r.X],['South','X',r.Y,r.x,r.X],
    ['West','Y',r.x,r.y,r.Y],['East','Y',r.X,r.y,r.Y]
  ].map(([side,axis,at,a,b])=>({r,side,axis,at,a,b})));
  const opposite={North:'South',South:'North',West:'East',East:'West'};
  for(const face of faces){
    const {side,at,a,b}=face;
    face.shared=faces.filter(f=>f.side===opposite[side]&&f.at===at&&f.a<b&&f.b>a).sort((p,q)=>p.a-q.a);
    face.outside=[];
    let start=a;
    for(const f of face.shared){
      if(start<f.a)face.outside.push([start,f.a]);
      start=f.b;
    }
    if(start<b)face.outside.push([start,b]);
    // A zone adjoining both inside and outside stays rectangular. Its
    // partition at the wing transition takes up the extra lining depth.
    // Continue the heavier lining along the west stair wall where
    // the rear hall meets the deeper wing or an external return.
    const stairSide=vertical&&side==='West'&&face.r.x===stair.x;
    face.inset=face.outside.length||stairSide?8:2;
    face.r[side]=face.inset;
  }
  return faces;
}

// Keep windows clear of adjoining lower wings. A roof against an
// upper wall needs a separate section before introducing openings.
function abutsLowerRoof(roofs,axis,at,lo,hi){
  return roofs.some(r=>{
    if(r.level!=='GROUND'||r.id==='HOOD')return false;
    const [a,b,start,end]=axis==='X'?[r.y,r.y+r.d,r.x,r.x+r.w]:[r.x,r.x+r.w,r.y,r.y+r.d];
    return (a===at||b===at)&&lo<end&&hi>start;
  });
}

// BF-DEVELOPMENT. These sill and head heights express furnishing and
// privacy intent. Confirm the actual product and clear opening separately.
function glazing(name,dormer,width){
  if(/bath|powder|washroom|en suite/i.test(name))return [30,30,54,' · obscure glass'];
  if(/kitchen|scullery|laundry|pantry|utility/i.test(name))return [width,42,42,' · coordinate counter'];
  const note=/bedroom|nursery/i.test(name)?' · verify net escape opening and sill':'';
  return [width,dormer?60:54,30,note];
}

function story(m,level,rows,plan,vertical){
  const rooms=rows.map(room),faces=edges(rooms,vertical),lower=level==='GROUND';
  for(const r of rooms){
    r.clear=box(r.x+r.West,r.y+r.North,r.X-r.East,r.Y-r.South);
    if(r.name!=='Flight')m.spaces.push({id:'RM'+(m.spaces.length+1),name:r.name,level,...r.clear});
  }
  function wall(line,side,thickness){
    const id='W'+(m.walls.length+1);
    m.walls.push({level,id,...line,side,thickness});
    return id;
  }
  function opening(host,type,offset,w,h,sill,detail){
    m.openings.push({id:'OP'+(m.openings.length+1),host,type,offset,w,h,sill,detail});
  }
  for(const face of faces){
    const {r,side,axis,at}=face;
    const horizontal=axis==='X',positive=side==='South'||side==='East';
    const a=face.a+(horizontal?r.West:r.North),b=face.b-(horizontal?r.East:r.South);
    for(const [start,end] of face.outside){
      const lo=!horizontal&&start===face.a&&r.North===8?start+8:start;
      const hi=!horizontal&&end===face.b&&r.South===8?end-8:end;
      const line=segment(axis,at+(positive?-4:4),lo,hi);
      const host=wall(line,side,8);
      const from=Math.max(start+8,a),to=Math.min(end-8,b),span=to-from;
      const yard=lower&&plan.yard[r.name];
      if(side==='South'&&r.name==='Entry hall'){
        const [left,right]=plan.porch;
        const width=plan.entryWidth??42;
        opening(host,'Door',(left+right-width)/2-lo,width,84,0,plan.entry+' · confirm clear exit width and swing');
        for(const center of plan.sidelights??[])
          opening(host,'Window',center-lo-15,30,60,24,plan.window+' · coordinate glazing beside entry');
      }else if(yard&&side===yard[0]){
        const width=yard[1],service=width===36,center=(from+to)/2;
        opening(host,service?'Door':'Slider',center-width/2-lo,width,84,0,
          service?'Service door · verify swing, threshold and landing':'Garden slider · verify threshold, landing and drainage');
        // Keep a solid pier between each flanking light and the garden door.
        const space=(span-width)/2;
        if(!service&&space>=48){
          const light=Math.min(96,space-16);
          for(const x of [from+space/2,to-space/2])
            opening(host,'Window',x-lo-light/2,light,60,24,plan.window+' · coordinate glazing beside door');
        }
      }else if(span>=48&&!/linen|silver store/i.test(r.name)){
        const south=side==='South',dormer=!lower&&south&&plan.dormers?.includes(r.name);
        const bays=south?plan.front.filter(x=>x>=from+21&&x<=to-21):[];
        const count=bays.length||(span>=216?2:1);
        const [width,height,sill,note]=glazing(r.name,dormer,bays.length?42:span>=120?60:36);
        for(let i=0;i<count;i++){
          const center=bays[i]??from+span*(i+.5)/count;
          if(!lower&&abutsLowerRoof(m.roofs,axis,at,center-width/2,center+width/2))continue;
          // Allow 12 in above a regular upper window at both jambs.
          // This is a layout allowance. Header sizes and bearing are open.
          let h=height;
          if(!lower&&!dormer){
            const jambs=[center-width/2,center+width/2];
            const heights=m.roofs.filter(roof=>roof.level===level).flatMap(roof=>
              jambs.map(x=>horizontal?roofHeight(roof,x,at):roofHeight(roof,at,x)));
            h=Math.min(height,Math.min(...heights.filter(z=>z!==null))-sill-12);
          }
          const detail=h<height?' · low eave, verify header space':'';
          opening(host,dormer?'Dormer':'Window',center-lo-width/2,width,h,sill,plan.window+note+detail);
        }
      }
    }
    if(!positive)continue;
    for(const other of face.shared){
      const s=other.r;
      if((r.name==='Flight'||s.name==='Flight')&&horizontal===vertical)continue;
      // Continue the stair guard to the landing faces.
      const cap=r.name==='Flight'&&s.name==='Gallery'?2:0;
      const lo=Math.max(face.a,other.a)-cap,hi=Math.min(face.b,other.b)+cap;
      const thickness=face.inset+other.inset;
      const host=wall(segment(axis,at+(other.inset-face.inset)/2,lo,hi),'Interior',thickness);
      const passage=r.links.includes('+'+s.name)||s.links.includes('+'+r.name);
      if(!passage&&!r.links.includes(s.name)&&!s.links.includes(r.name))continue;
      const from=Math.max(a,other.a+(horizontal?s.West:s.North));
      const to=Math.min(b,other.b-(horizontal?s.East:s.South));
      const width=passage?Math.min(72,to-from-8):36;
      opening(host,passage?'Passage':'Door',(from+to-width)/2-lo,width,84,0,
        passage?'Cased opening':'Interior swing door · coordinate hand and clearance');
    }
  }
}

// At an offset T, a short return may complete a longer wall. Consolidate
// collinear segments, retaining the axis and station of every opening.
function consolidate(parts){
  let changed;
  do{
    changed=false;
    for(let i=0;i<parts.length;i++){
      const a=parts[i];
      for(let j=i+1;j<parts.length;j++){
        const b=parts[j];
        if(a.level!==b.level)continue;
        const joint=b.side==='Interior'&&!b.holes.length&&b.w<=10&&b.d<=10;
        if(!joint&&(a.side!==b.side||a.axis!==b.axis))continue;
        const alongX=a.axis==='X'&&a.y===b.y&&a.d===b.d&&(a.x+a.w===b.x||b.x+b.w===a.x);
        const alongY=a.axis==='Y'&&a.x===b.x&&a.w===b.w&&(a.y+a.d===b.y||b.y+b.d===a.y);
        if(!alongX&&!alongY)continue;
        if(alongX){a.x=Math.min(a.x,b.x);a.w+=b.w}
        else{a.y=Math.min(a.y,b.y);a.d+=b.d}
        a.holes.push(...b.holes);
        parts.splice(j--,1);
        changed=true;
      }
    }
  }while(changed);
}

// Give the envelope priority, then clip partitions to unoccupied area.
// This keeps the corner material out of duplicate wall quantities.
function joinWalls(m){
  const parts=[];
  const shells=m.walls.filter(w=>w.side!=='Interior');
  const partitions=m.walls.filter(w=>w.side==='Interior');
  for(const w of [...shells,...partitions.filter(w=>w.axis==='X'),...partitions.filter(w=>w.axis==='Y')]){
    const {level,axis,side,thickness}=w,horizontal=axis==='X';
    const begin=horizontal?w.x:w.y,at=horizontal?w.y:w.x;
    let pieces=[[begin,begin+w.length,at-thickness/2,at+thickness/2]];
    if(side==='Interior')for(const p of parts){
      if(p.level!==level)continue;
      const [x,y,width,height]=horizontal?[p.x,p.y,p.w,p.d]:[p.y,p.x,p.d,p.w];
      pieces=pieces.flatMap(([a,b,c,d])=>{
        const lo=Math.max(x,a),hi=Math.min(x+width,b),u=Math.max(c,y),v=Math.min(d,y+height);
        if(lo>=hi||u>=v)return [[a,b,c,d]];
        return [[a,lo,c,d],[hi,b,c,d],[lo,hi,c,u],[lo,hi,v,d]].filter(([a,b,c,d])=>a<b&&c<d);
      });
    }
    const hosted=m.openings.filter(o=>o.host===w.id);
    for(const o of hosted)o.offset+=begin;
    for(const [a,b,c,d] of pieces){
      const holes=hosted.filter(o=>o.offset>=a&&o.offset+o.w<=b);
      parts.push({level,side,axis,holes,...(horizontal?box(a,c,b,d):box(c,a,d,b))});
    }
  }
  consolidate(parts);
  m.walls=[];
  for(const {axis,x,y,w,d,level,side,holes} of parts){
    const line=axis==='X'?segment(axis,y+d/2,x,x+w):segment(axis,x+w/2,y,y+d);
    const id='W'+(m.walls.length+1),inside=side==='Interior',thickness=axis==='X'?d:w;
    const assembly=inside?'INT'+thickness:'SKIN';
    if(!m.assemblies.some(a=>a.id===assembly))m.assemblies.push({id:assembly,name:'Interior lining '+thickness,thickness,
      spec:'Finished partition zone. Verify services and structural role.'});
    m.walls.push({id,level,...line,side,assembly,support:inside?'Partition':'Undetermined'});
    if(level==='GROUND'&&!inside)m.footings.push({id:'FT'+id,level,...line,width:null,depth:null,base:null,
      spec:'Perimeter support intent. Verify soil, frost depth, reinforcement and bearing before sizing.'});
    for(const o of holes){
      o.host=id;
      o.offset-=axis==='X'?x:y;
      if(!inside)m.members.push({id:'H'+o.id,level,type:'Header',...line,length:o.w,
        x:axis==='X'?x+o.offset:line.x,y:axis==='Y'?y+o.offset:line.y,
        count:1,spacing:0,z:o.h+o.sill,width:null,depth:null,
        spec:'Opening span only. Establish loads, end bearings, lintel and attachment details.'});
    }
  }
}

export function farmBuilding(concept){
  // Only the catalog can start one of these fixed layouts. A later edit
  // applies to the saved building objects, with its own coordination review.
  const source=farmHouses.find(c=>c.id===concept.id);
  if(!source||!Object.entries(source.dimensions).every(([k,value])=>concept.dimensions[k]===value))
    throw Error('Unknown Baker James Farm design. Start with the catalog dimensions.');
  const plan=plans[concept.id];
  const {depth,porch,pitch,rise}=concept.dimensions;
  const m={version:'building/1',levels:[
    {id:'GROUND',name:'Ground floor',z:0,height:rise-14},
    {id:'UPPER',name:'Upper floor',z:rise,height:96}
  ],assemblies:[
    {id:'SKIN',name:'Exterior wall',thickness:8,spec:plan.facade},
    {id:'DECK',name:'Floor zone',thickness:14,spec:'Nominal floor zone. Coordinate joists, finishes and services.'},
    {id:'PAVING',name:'Entry porch',thickness:6,spec:'Exterior paving with drained perimeter. Confirm finish and support.'},
    {id:'COVER',name:'Main roof',thickness:10,spec:plan.roof},
    {id:'CANOPY',name:'Porch roof',thickness:8,spec:'Timber entry canopy. Coordinate flashing and drainage.'}
  ],floors:[],roofs:[],walls:[],openings:[],spaces:[],stairs:[],footings:[],members:[]};
  for(const [name,x,y,X,Y,level,axis,eave=96,slope=pitch] of plan.wings){
    const rect=box(x,y,X,Y);
    for(const story of m.levels){
      m.floors.push({id:'P'+(m.floors.length+1),name,level:story.id,...rect,use:'Enclosed',assembly:'DECK'});
      if(story.id===level)break;
    }
    m.roofs.push({id:'R'+(m.roofs.length+1),level,...rect,shape:'Gable '+axis,pitch:slope,knee:level==='GROUND'?rise-14:eave,assembly:'COVER'});
  }
  const [left,right,axis]=plan.porch,rect=box(left,depth,right,depth+porch);
  m.floors.push({id:'PORCH',level:'GROUND',name:'Entry porch',...rect,use:'Porch',assembly:'PAVING'});
  m.roofs.push({id:'HOOD',level:'GROUND',...rect,shape:'Gable '+axis,pitch:axis==='Y'?6:3,knee:96,assembly:'CANOPY'});
  m.members.push({id:'BEAM',level:'GROUND',...segment('X',depth+porch-6,left,right),
    type:'Beam',count:1,spacing:0,z:90,width:null,depth:null,spec:'Porch edge beam. Coordinate posts, spans and reactions.'});
  const {vertical,zones}=circulation(m,plan.core,concept.dimensions);
  story(m,'GROUND',[...plan.ground,...zones(false)],plan,vertical);
  story(m,'UPPER',[...plan.upper,...zones(true)],plan,vertical);
  joinWalls(m);
  return validateModel(m);
}
