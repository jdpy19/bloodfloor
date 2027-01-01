// BF-DEVELOPMENT. Baker James Farm, PD–01, preliminary municipal sewer loop.
// https://bakerjamesfarm.com/development/sewer/
// https://bakerjamesfarm.com/maps/sewer-plan.kml
// This snapshot uses the drawing's local feet east and south from
// 86.019° W, 40.066° N. Scale longitude by 279893.654181 ft/degree
// and latitude by −364291.014388 ft/degree. The 0.001 ft editing grid
// does not indicate survey accuracy. Keep the GIS and deed areas separate.
export const farmBoundary=[
  [-611.327,-1140.659],[-616.928,195.62],[-97.221,179.124],[320.462,165.875],[414.909,162.88],
  [612.152,156.626],[657.385,155.193],[660.247,134.78],[665.926,106.496],[519.204,76.693],
  [634.075,-165.617],[723.894,-355.066],[758.932,-396.665],[839.335,-366.45],[964.795,-582.189],
  [1012.535,-667.039],[1040.73,-724.971],[1065.18,-781.549],[1098.037,-869.75],
  [1119.576,-944.377],[1133.559,-1002.763],[1144.266,-1059.857],[1152.603,-1114.511],
  [1157.692,-1168.593],[1079.46,-1167.357],[-98.869,-1148.755]
];

// Insert the adjoining lot vertices along the farm's south edge before
// testing topology. This keeps both sides of each shared edge identical
// after rounding the KML coordinates to the editing grid.
const lots={
  F:[...farmBoundary.slice(16),farmBoundary[0],[-613.166,-701.964],[-315.6,-703.271],
    [-3.985,-704.64],[125,-705.204],[378.047,-706.31],[390,-706.421],[620,-708.562],[1034.622,-712.422]],
  H1:[[-3.985,-704.64],[-315.6,-703.271],[-315.6,-200.403],[125,-200.403],[125,-705.204]],
  H2:[[378.047,-706.31],[125,-705.204],[125,-200.403],[390,-200.403],[390,-706.421]],
  H3:[[320.462,165.875],[414.909,162.88],[495,160.341],[495,-200.403],[225,-200.403],[225,168.903]],
  H4:[[-615.268,-200.403],[-616.928,195.62],[-195.134,182.232],[-195.134,-200.403]],
  H5:[[225,168.903],[225,-200.403],[-195.134,-200.403],[-195.134,182.232],[-97.221,179.124]],
  H6:[[390,-706.421],[390,-200.403],[620,-200.403],[620,-708.562]]
};

export const farmDrives={
  F:[[899.071,-748.815],[837.085,-781.337]],
  H1:[[-140.857,-523.294],[-128.038,-454.478]],
  H2:[[213.45,-566.692],[213.756,-496.693]],
  H3:[[343.226,-90.421],[389.947,-38.294]],
  H4:[[-197.321,-104.199],[-248.915,-56.891]],
  H5:[[59.616,-1.892],[58.756,68.103]],
  H6:[[396.781,-364.227],[466.781,-364.507]]
};
export const farmEnvelopes={
  F:[[847.843,-801.841],[826.327,-760.834],[795.578,-776.967],[817.094,-817.974]],
  H1:[[-105.276,-458.718],[-150.799,-450.238],[-144.44,-416.101],[-98.917,-424.581]],
  H2:[[236.91,-496.794],[190.602,-496.592],[190.754,-461.867],[237.062,-462.07]],
  H3:[[372.705,-22.841],[407.188,-53.748],[430.364,-27.889],[395.882,3.017]],
  H4:[[-264.562,-73.956],[-233.267,-39.826],[-258.861,-16.358],[-290.156,-50.488]],
  H5:[[35.603,67.818],[81.908,68.388],[81.481,103.11],[35.176,102.54]],
  H6:[[466.873,-341.354],[466.688,-387.659],[501.412,-387.798],[501.597,-341.493]]
};
export const farmHomes=Object.fromEntries(Object.entries(farmEnvelopes).map(([id,points])=>
  [id,[0,1].map(axis=>points.reduce((sum,pt)=>sum+pt[axis],0)/points.length)]));

export function isFarmLot(lot){
  return lot.kind==='lot'&&Object.hasOwn(lots,lot.id)&&JSON.stringify(lots[lot.id])===JSON.stringify(lot.points);
}

// Copy only the center of the concept envelope. The child uses a separate
// unrotated house template. Check the footprint, access and setbacks there.
export function farmPlacement(lot,p){
  if(!isFarmLot(lot))return {};
  const offset=(axis,inches)=>{
    const origin=Math.min(...lot.points.map(pt=>pt[axis]));
    return Math.round((farmHomes[lot.id][axis]-origin-inches/24)*1000)/1000;
  };
  return {x:offset(0,p.width),y:offset(1,p.depth)};
}

// BF-DEVELOPMENT. Proposed east/south translations (ft) from the original
// envelope centers. Use only for new linked studies. The design comparison
// in docs/SITE-REVIEW.md lists the tradeoffs. Never move an existing revision.
const offsets={F:[-40,-5],H1:[-20,35],H2:[4,25],H3:[26,14],H4:[-26,24],H5:[-47,17],H6:[25,43]};
export function farmStudyPlacement(lot,p){
  if(!isFarmLot(lot))return {};
  const {x,y}=farmPlacement(lot,p);
  const [east,south]=offsets[lot.id];
  return {x:Math.round((x+east)*1000)/1000,y:Math.round((y+south)*1000)/1000};
}

const approach=[[1168.146,-1105.849],[1085.845,-1104.791],[841.394,-638.886],[604.327,-574.188],[355.448,-567.314]];
const roadLoop=[[355.448,-567.314],[89.185,-566.148],[-228.942,-506.885],[-221.651,-130.733],
  [-105.372,-3.92],[241.951,0.35],[397.681,-139.228],[396.408,-457.531],[355.448,-567.314]];
const collector=[[355.448,-567.314],[205.45,-566.657],[89.185,-566.148],[57.727,-560.288],
  [-148.722,-521.829],[-228.942,-506.885],[-221.651,-130.733],[-191.914,-98.303],[-107.479,-6.218],
  [-105.372,-3.92],[-46.376,-3.195],[51.617,-1.99],[241.951,0.35],[349.184,-95.761],
  [397.681,-139.228],[397.085,-288.227],[396.813,-356.227],[396.408,-457.531],[355.448,-567.314]];
const laterals={
  F:[[833.368,-774.253],[895.354,-741.73]],
  H1:[[-135.902,-453.013],[-148.722,-521.829]],
  H2:[[205.756,-496.658],[205.45,-566.657]],
  H3:[[395.904,-43.634],[349.184,-95.761]],
  H4:[[-243.508,-50.994],[-191.914,-98.303]],
  H5:[[50.756,68.005],[51.617,-1.99]],
  H6:[[466.813,-356.507],[396.813,-356.227]]
};

// These are the allocation targets in the original study. They are not
// an area calculation or a determination of ownership.
export const farmTargets=Object.freeze({F:15,H1:5,H2:3,H3:2,H4:2,H5:2,H6:2});

export function bakerJamesFarm(){
  const features=[];
  function add(id,kind,name,points,notes,attributes){
    // Do not share mutable vertices between independent editor features.
    features.push({id,kind,name,points:structuredClone(points),notes,...attributes});
  }
  for(const [i,[id,points]] of Object.entries(lots).entries()){
    const name=id==='F'?'Farmstead':id;
    const budget=(id==='F'?'Retained farm':'Sale lot')+' · '+farmTargets[id]+' acres';
    add(id,'lot','Lot '+(i+1)+' · '+name,points,budget+' in the deed budget. The map shows gross concept boundaries. Verify by survey.',
      {padZ:null,project:null});
  }
  // Split each closed line into two open paths with a common junction.
  // Keep every segment exactly once, including the return to the approach.
  const road=(id,name,points)=>add(id,'road',name,points,'The estimate assumes 24 ft of pavement. Confirm the required section.',{width:24});
  road('approach','SR 19 entrance',approach);
  road('loop-west','West loop',roadLoop.slice(0,5));
  road('loop-east','East loop',roadLoop.slice(4));
  add('detention','retention','Detention',[[-615.268,-200.403],[-315.6,-200.403],[-315.6,-637.824],[-613.435,-637.824],[-614.646,-348.918]],
    'Three acres reserved for the basin, banks and maintenance access. Confirm storage and outlet.',{storage:null,required:null});
  const sewer=(id,name,points,notes='Proposed route. Confirm grades, easements and capacity.')=>
    add(id,'sewer',name,points,notes,{startZ:null,endZ:null});
  sewer('collector-west','West loop collector',collector.slice(0,10));
  sewer('collector-east','East loop collector',collector.slice(9));
  sewer('collector-farm','Farm collector',[[899.071,-748.815],[895.354,-741.73],...approach.slice(2)]);
  sewer('outlet','On-site outlet',[[-107.479,-6.218],[-122.691,7.73],[-330.703,101.24],[-585.227,142.864],[-587.677,194.692]]);
  sewer('connection','Off-site connection',[[-587.677,194.692],[-606.574,594.374]],
    'Proposed crossing of adjoining land. Obtain an easement and verify the manhole, grades and capacity.');
  for(const [id,points] of Object.entries(laterals))sewer('lateral-'+id,id+' lateral',points);
  return {name:'Baker James Farm · Option 1',features};
}
