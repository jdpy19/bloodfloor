// BF-DEVELOPMENT. A synthetic subdivision on a local grid. No site or
// municipal data, home identifiers or field observations are implied.
export function sampleDevelopment(){
  const features=[];
  function add(kind,name,points,values,notes='Illustrative layout only.'){
    features.push({id:'example-'+features.length,kind,name,points,notes,...values});
  }
  let n=0;
  for(const [y,count] of [[0,8],[195,6],[350,6],[545,8]]){
    for(let i=0;i<count;i++){
      const x=i*110;
      add('lot','Lot '+String(++n).padStart(2,'0'),[[x,y],[x+110,y],[x+110,y+135],[x,y+135]],
        {padZ:n===5?null:Math.round((798-y/100-i/3)*10)/10,project:null});
    }
  }
  add('road','Orchard Lane',[[-95,165],[910,165],[950,205],[950,475],[910,515],[-95,515]],{width:30});
  add('road','Meadow Drive',[[-30,165],[-30,720]],{width:32});
  add('road','Mill Street',[[690,165],[690,515]],{width:26});
  add('retention','East basin',[[755,214],[854,214],[906,267],[906,410],[858,461],[774,461],[730,418],[730,270]],
    {storage:58000,required:null},'Confirm storage target and outfall with the drainage study.');
  add('grade','North swale',[[5,-28],[455,-36],[888,-20],[911,68],[875,201]],{startZ:799,endZ:790});
  add('grade','South swale',[[5,705],[560,705],[907,692],[911,555],[872,470]],{startZ:794,endZ:789});
  add('grade','Central swale',[[12,340],[403,340],[726,340]],{startZ:795,endZ:790});
  add('sewer','North sanitary main',[[934,210],[902,173],[-22,173],[-22,720]],{startZ:789,endZ:780});
  add('sewer','South sanitary main',[[936,475],[903,523],[-22,523]],{startZ:786,endZ:781.4});
  add('electric','Primary feeder',[[-42,720],[-42,151],[914,151],[963,201],[963,482],[914,530]],{});
  add('electric','South feeder',[[-42,530],[914,530]],{});
  return {name:'Orchard Commons',features};
}
