// BF-DRAW. Blood owns model coordinates and placement. Only these fixed
// SVG templates, styles and unit strings are emitted by the host.
import {template} from '../domain/model.js'
import {blood} from '../domain/blood.js'
import {scene} from './geometry.js'
export const openings=p=>template(p).openings
export const rooms=p=>template(p).rooms
export const upperRooms=p=>template(p).upperRooms

const ink='#172b42',line='#637d90',head='#688c96'
const colors=['none',ink,line,'#a8bac5','#edf2f4','#fff',head,'#ccd6da']
const fractions=['','⅛','¼','⅜','½','⅝','¾','⅞']
function ft(v){
  const u=Math.round(v*8)
  return Math.floor(u/96)+'′ '+Math.floor((u%96)/8)+fractions[u%8]+'″'
}
const rect=(x,y,w,h,r,fill,stroke,sw)=>
  '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" stroke="'+stroke+'" stroke-width="'+sw+'" fill="'+fill+'"/>'
const text=(x,y,str,size,weight,space,color=ink)=>
  '<text text-anchor="middle" x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" letter-spacing="'+space+'" fill="'+color+'" stroke="none">'+str+'</text>'
const paths=[
  (x,y,d)=>'M'+x+' '+y+'v'+d,
  (x,y,d)=>'M'+x+' '+y+'h'+d,
  (x,y,d)=>'M'+x+' '+y+'V'+d,
  (x,y,d)=>'M'+x+' '+y+'H'+d,
  (x,y,u,v)=>'M'+x+' '+y+'l'+u+' '+v,
  r=>'M0 0Q-6 -6 0 -'+r+'Q6 -6 0 0',
  ()=>'M-10 -3V-7Q-10 -12 -4 -12H4Q10 -12 10 -7V-3',
  (x,y)=>'M'+x+' '+y+'l44 44m0 -44l-44 44',
  size=>'M0 '+size+'A'+size+' '+size+' 0 0 0 '+size+' 0',
  (x,y,d)=>'M'+x+' '+y+'V'+d+'m-5 7l5 -7 5 7',
  (x,y,d)=>'M'+x+' '+y+'V'+d+'m-5 -7l5 7 5 -7',
  opening=>'M0 -'+opening+'l12 '+opening+'L0 '+opening,
  (x,y,b,u)=>'M'+x+' '+y+'V'+b+'H'+u+'V'+y
]
export const floor=p=>drawPlan(p,false)
export const upper=p=>drawPlan(p,true)

function drawPlan(p,second){
  const {width,depth,split,wall,hall,risers,tread,porch,pitch}=p
  const [used,v]=scene('draw_plan',[width,depth,split,wall,hall,risers,tread,1,1,porch,second?pitch:1],second)
  if(used<0)throw Error('Invalid plan parameters')
  const parts=[...(second?upperRooms(p):rooms(p)),{id:'stair'},{id:'porch',name:'Porch',w:288,h:porch}]
  const notes=[
    (x,y,d)=>text(x,y,ft(d),11.8,500,.24),
    (x,y)=>text(x,y,'UP',11.4,600,1.12),
    (x,y,id)=>text(x,y,parts[id].name.toUpperCase(),10.1,600,.65),
    (x,y)=>text(x,y,'DN',11.4,650,1),
    (x,y,i)=>text(x,y,i?'7′':'5′',11.5,600,.1,head),
    (x,y)=>text(x,y,'5′ AND 7′ PROFILE HEIGHTS',11.1,600,.77,head),
    (x,y,n)=>text(x,y,'52″ KNEE WALL    /    '+n+' IN 12 PITCH',11.1,600,.63)
  ]
  let out='<g stroke="'+line+'" fill="none" stroke-linejoin="round" stroke-width="1.05" font-family="Arial, sans-serif">'
  const underlay='<g pointer-events="none">'
  for(let i=0;i<used;){
    const op=v[i++]
    if(op===1){
      out+='<g transform="translate('+v[i]+' '+v[i+1]+') rotate('+v[i+2]+') scale('+v[i+3]+' '+v[i+4]+')">'
      i+=5
    }else if(op===2)out+=underlay
    else if(op===3){
      out+='<g data-part="'+parts[v[i]].id+'">'+rect(...v.slice(i+1,i+5),0,'transparent','none',1)+underlay
      i+=5
    }else if(op===4)out+='</g>'
    else if(op===5)out+='</g></g>'
    else if(op===6){
      out+=rect(...v.slice(i,i+5),colors[v[i+5]],colors[v[i+6]],v[i+7])
      i+=8
    }else if(op===7){
      out+='<circle cx="'+v[i]+'" cy="'+v[i+1]+'" r="'+v[i+2]+'" fill="'+colors[v[i+3]]+'" stroke="'+colors[v[i+4]]+'"/>'
      i+=5
    }else if(op===8){
      const path=paths[v[i++]],n=v[i++],stroke=colors[v[i++]],weight=v[i++],dash=['none','6 4','4 3','3 2'][v[i++]]
      out+='<path d="'+path(...v.slice(i,i+n))+'" stroke="'+stroke+'" stroke-width="'+weight+'" stroke-dasharray="'+dash+'"/>'
      i+=n
    }else if(op===9){
      const r=parts[v[i]],dim=ft(r.w)+' × '+ft(r.h)
      out+=text(v[i+1],v[i+2],r.name.toUpperCase(),v[i+4],600,1.36)
      out+=text(v[i+1],v[i+3],dim,blood().draw_label_size(r.w,dim.length),400,.03,'#34516c')
      i+=5
    }else{
      out+=notes[v[i]](v[i+1],v[i+2],v[i+3])
      i+=4
    }
  }
  return out+'</g>'
}
