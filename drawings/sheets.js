// Inches throughout. Partitions are four inches wide and referenced by centerline.
export function openings({width:w, depth:d, split:s}) {
  return {
    north:[[s/2,84], [s+110,72], [w*.83,96]],
    south:[[s/2,84], [w*.845,96]],
    west:[[d*.21,60], [d*.52,36], [d*.82,60]],
    east:[[d*.22,72], [d*.67,96]]
  }
}

function grid(p) {
  const {width:w,depth:d,split:s,hall,risers,tread}=p
  return {
    a:Math.round(.4*d), b:Math.round(.65*d), m:Math.round(.57*s),
    k:s+Math.round((w-s)*.54), q:Math.round(.42*d),
    left:(w+hall)/2, bottom:d-60, top:d-60-(risers-1)*tread
  }
}

export function rooms(p) {
  const {width:w,depth:d,split:s,wall:t}=p
  const {a,b,m,k,q,left}=grid(p)
  const room=(id,name,x,y,x2,y2)=>({id,name,x,y,w:x2-x,h:y2-y})
  return [
    room('primary','Primary',t,t,s-2,a-2),
    room('bath','Bath',t,a+2,m-2,b-2),
    room('closet','Closet',m+2,a+2,s-2,b-2),
    room('study','Study',t,b+2,s-2,d-t),
    room('kitchen','Kitchen',s+2,t,k,q),
    room('dining','Dining',k,t,w-t,q),
    room('foyer','Foyer',s+2,q,left-4,d-t),
    room('great','Great room',left+46,q,w-t,d-t)
  ]
}

const ink='#172b42', line='#637d90', pale='#a8bac5', wash='#edf2f4', paper='#fff'
const fractions=['','⅛','¼','⅜','½','⅝','¾','⅞']
function ft(v) {
  const u=Math.round(v*8)
  return Math.floor(u/96)+'′ '+Math.floor((u%96)/8)+fractions[u%8]+'″'
}

export function floor(p) { return drawPlan(p,false) }

export function upper(p) { return drawPlan(p,true) }

function drawPlan(p,second) {
  const {width:w,depth:d,split:s,wall:t,porch:pr,tread,risers}=p
  const {a,b,m,k,q,left:L,bottom:B,top:T}=grid(p)
  const list=rooms(p), windows=openings(p), c=w/2
  let out='<g stroke="'+line+'" fill="none" stroke-linejoin="round" stroke-width="1.05" font-family="Arial, sans-serif">'
  const group=(x,y,angle,draw,sx=1,sy=1)=>{
    out+='<g transform="translate('+x+' '+y+') rotate('+angle+') scale('+sx+' '+sy+')">'
    draw()
    out+='</g>'
  }
  function rect(x,y,width,height,r=0,fill='none',stroke=line,sw=1) {
    out+='<rect x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" rx="'+r+'" stroke="'+stroke+'" stroke-width="'+sw+'" fill="'+fill+'"/>'
  }
  function path(data,color=line,sw=1,dash='') {
    out+='<path d="'+data+'" stroke="'+color+'" stroke-width="'+sw+'" stroke-dasharray="'+(dash||'none')+'"/>'
  }
  function circle(x,y,r,fill='none',stroke=line) {
    out+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'"/>'
  }
  function text(x,y,str,size,weight=500,space=0,color=ink) {
    out+='<text text-anchor="middle" x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" letter-spacing="'+space+'" fill="'+color+'" stroke="none">'+str+'</text>'
  }
  const hit=(id,x,y,width,height,draw)=>{
    out+='<g data-part="'+id+'">'
    rect(x,y,width,height,0,'transparent','none')
    out+='<g pointer-events="none">'
    draw()
    out+='</g></g>'
  }
  function label(r,x,y) {
    const fs=Math.min(12.8,r.w*.135)
    text(x,y-2,r.name.toUpperCase(),fs,600,1.36)
    const dim=ft(r.w)+' × '+ft(r.h)
    text(x,y+13,dim,Math.min(11.9,(r.w-2)*2/dim.length),400,.03,'#34516c')
  }
  function planter(x,y,r=12) {
    circle(x,y,r*.8,wash)
    for(let i=0;i<7;i++) group(x,y,i*360/7,()=>{
      path('M0 0Q-6 -6 0 -'+r+'Q6 -6 0 0',line,.88)
    })
  }
  function chair(x,y,angle) {
    group(x,y,angle,()=>{
      rect(-10,-10,20,20,4,paper)
      path('M-10 -3V-7Q-10 -12 -4 -12H4Q10 -12 10 -7V-3',line,1.8)
    })
  }
  function lounge(x,y,angle,n=1) {
    group(x,y,angle,()=>{
      const width=n*28+10
      rect(-width/2,-17,width,34,5,wash)
      for(let i=0;i<n;i++) {
        const u=5-width/2+28*i
        rect(u,-10,28,26,3,paper)
        rect(u,-15,28,7,3,wash)
      }
      rect(-width/2,-9,5,24,2)
      rect(width/2-5,-9,5,24,2)
    })
  }
  function sink(x,y,width=20) {
    rect(x-width/2,y-7,width,14,4,paper)
    circle(x,y,1.3)
    path('M'+x+' '+(y-9)+'v5',line,1.8)
  }

  if(second) {
    const underlay=draw=>{
      out+='<g pointer-events="none">'
      draw()
      out+='</g>'
    }
    secondFloor(p,{group,rect,path,circle,text,hit,label,planter,chair,lounge,sink,
      wall,door,facade,dimension,underlay})
    return out+'</g>'
  }

  for(const r of list) hit(r.id,r.x,r.y,r.w,r.h,()=>{
    const x=r.x+r.w/2, y=r.y+r.h/2
    switch(r.id) {
      case 'primary': {
        const u=s-90, v=a/2-13
        rect(u-18,v-58,106,116,0,'none',pale,.8)
        rect(u,v-40,87,80,3,wash)
        for(const i of [-36,2]) rect(u+62,v+i,21,34,4,paper)
        rect(u,v-40,58,80,3,paper)
        path('M'+(u+48)+' '+(v-40)+'v80')
        for(const i of [-60,42]) {
          rect(s-20,v+i,18,18,1)
          circle(s-11,v+i+9,5)
        }
        planter(25,25,14)
        lounge(33,a-39,-133)
        label(r,(u+5)/2,v)
        break
      }
      case 'bath': {
        rect(6,b-24,m-54,22,1,wash)
        sink(24,b-13,17)
        sink(m-67,b-13,17)
        rect(m-46,b-46,44,44,0,'none',line,1.2)
        path('M'+(m-46)+' '+(b-46)+'l44 44m0 -44l-44 44',pale,.7)
        circle(m-24,b-24,2,paper)
        rect(9,a+9,8,20,2,wash)
        rect(17,a+11,19,16,8,paper)
        rect(18,a+14,14,10,5)
        label(r,x,y-7)
        break
      }
      case 'closet': {
        for(const u of [m+2,s-20]) {
          rect(u,a+2,18,b-a-4,0,wash,pale)
          for(let i=a+8;i<b-9;i+=6) path('M'+(u+2)+' '+i+'l14 4',pale,.9)
        }
        rect(m+3,y-15,s-m-6,33,0,paper,"none")
        label(r,x,y)
        break
      }
      case 'study': {
        const z=b+24
        rect(24,z-13,77,26,2,wash)
        rect(52,z,23,8,1,paper)
        path('M46 '+(z-6)+'h33',line,2.2)
        chair(63,z+25,180)
        planter(31,d-29)
        lounge(s-38,d-39,142)
        rect(s-17,b+5,15,35,0,wash)
        label(r,x+14,y+6)
        break
      }
      case 'kitchen': {
        rect(s+2,t,r.w-5,25,0,wash)
        rect(s+2,t+25,25,101,0,wash)
        for(let i=s+27;i<k-24;i+=30) path('M'+i+' '+t+'v25',pale)
        sink(s+110,18,32)
        rect(s+4,58,20,33,1,paper)
        for(const dx of [9,19]) for(const dy of [66,82]) circle(s+dx,dy,4)
        rect(s+2,101,27,35,1,paper)
        path('M'+(s+24)+' 101v35')
        const u=s+66, v=k-37
        rect(u,72,v-u,42,2,wash,line,1.4)
        path('M'+u+' 100H'+v,pale)
        const count=Math.floor((v-u)/28)
        for(let i=0;i<count;i++) {
          const ox=u+(i+.5)*(v-u)/count
          circle(ox,119,9,paper)
          circle(ox,119,6,'none',pale)
        }
        planter(v-18,86,9)
        label(r,x+8,(128+q)/2)
        break
      }
      case 'dining': {
        const z=82
        for(const sign of [-1,1]) {
          for(const dx of [-30,0,30]) chair(x+dx,z+sign*32,sign===1?180:0)
          chair(x+sign*61,z,sign*90)
        }
        rect(x-49,z-21,98,42,6,paper,line,1.25)
        planter(x,z,10)
        label(r,x,(128+q)/2)
        break
      }
      case 'foyer': {
        rect(s+2,b-40,15,72,1,wash)
        planter(s+9,b-28,7)
        rect(c-21,d-56,42,14,1,'none',pale)
        label(r,x+5,(b+d-66)/2)
        break
      }
      case 'great': {
        const z=q+87
        rect(x-77,z-68,154,140,0,'none',pale)
        rect(x-72,z-63,144,130,0,'none',pale,.7)
        lounge(x-54,z,-90,3)
        lounge(x+9,z-52,0,2)
        lounge(x+9,z+52,180,2)
        rect(x-13,z-27,34,54,6,wash)
        rect(x-7,z-18,15,11,1,paper)
        circle(x+8,z+9,6,paper)
        planter(w-29,d-29,15)
        label(r,x,z+99+(d-q-191)*.24)
        break
      }
    }
  })

  function wall(x,y,width,height) {
    rect(x,y,width,height,0,ink,ink,.45)
  }
  function door(x,y,size,angle,side) {
    group(x,y,angle,()=>{
      path('M0 '+size+'A'+size+' '+size+' 0 0 0 '+size+' 0',line,.98)
      rect(-1,0,2,size,0,paper,ink,.95)
    },1,side)
  }
  // Cut through the wall at every opening. The same intervals drive the elevations.
  function facade(x,y,angle,span,glazing,entry=false) {
    group(x,y,angle,()=>{
      const intervals=glazing.map(([u,v])=>[u-v/2,v,false])
      if(entry) intervals.push([c-21,42,true])
      let start=0
      for(const [u,v,isDoor] of intervals.sort((a,b)=>a[0]-b[0])) {
        wall(start,0,u-start,t)
        if(isDoor) {
          door(u,0,v,0,-1)
        } else {
          rect(u,0,v,t,0,'none',ink,1.35)
          path('M'+u+' '+t/2+'h'+v,line,1)
          const lites=Math.ceil(v/36)
          for(let i=1;i<lites;i++) rect(u+v*i/lites-1,0,2,t,0,ink,ink,.5)
          path('M'+(u-2)+' -1.8h'+(v+4),line,.8)
        }
        start=u+v
      }
      wall(start,0,span-start,t)
    })
  }
  out+='<g pointer-events="none">'
  facade(0,0,0,w,windows.north)
  facade(0,d-t,0,w,windows.south,true)
  facade(t,0,90,d,windows.west)
  facade(w,0,90,d,windows.east)
  const opening=b+43
  wall(s-2,t,4,a-46-t)
  wall(s-2,a-10,4,opening-a+10)
  wall(s-2,opening+36,4,d-t-opening-36)
  door(s+2,a-46,36,90,-1)
  door(s-2,opening+36,36,-90,-1)
  wall(t,a-2,m-t-46,4)
  wall(m-14,a-2,28,4)
  wall(m+46,a-2,s-m-46,4)
  door(m-46,a+2,32,0,1)
  door(m+14,a-2,32,0,-1)
  wall(m-2,a+2,4,b-a-4)
  wall(t,b-2,s-t,4)
  out+='</g>'

  hit('stair',L-4,T,50,B-T,()=>{
    wall(L-4,T,4,B-T)
    wall(L+42,T,4,B-T)
    for(let i=0;i<risers;i++) path('M'+L+' '+(B-i*tread)+'h42',line,1.13)
    path('M'+(L+21)+' '+(B-10)+'V'+(T+14)+'m-5 7l5 -7 5 7',ink,1.7)
    circle(L+21,B-10,2.7,paper,ink)

    text(L+21,B+18,'UP',11.4,600,1.12)
  })

  hit('porch',c-144,d,288,pr,()=>{
    const x=c-144
    rect(x,d,288,pr,0,'none',ink,1.55)
    rect(x+3,d,282,pr-3,0,'none',line,.9)
    for(let i=9;i<pr-4;i+=6) path('M'+(x+4)+' '+(d+i)+'h280','#ccd6da',.57)
    for(const offset of [-137,-51,51,137]) {
      rect(c+offset-6,d+pr-14,12,12,0,paper,ink,1.25)
      wall(c+offset-4,d+pr-12,8,8)
    }
    lounge(c-108,d+pr/2,15)
    lounge(c+108,d+pr/2,-15)
    planter(c-74,d+pr/2,9)
    planter(c+74,d+pr/2,9)
    label({name:'Porch',w:288,h:pr},c,d+pr/2)
  })

  function dimension(x,y,rot,marks,offset) {
    const dir=Math.sign(offset)
    group(x,y,rot,()=>{
      path('M'+(marks[0]-5)+' '+offset+'H'+(marks.at(-1)+5),line,.85)
      for(let i=0;i<marks.length;i++) {
        const u=marks[i]
        path('M'+u+' '+(dir*5)+'V'+(offset+dir*6),line,.76)
        path('M'+(u-3.5)+' '+(offset+3.5)+'l7 -7',ink,1.55)
        if(i) text((u+marks[i-1])/2,offset-4.5,ft(u-marks[i-1]),11.8,500,.24)
      }
    })
  }
  out+='<g pointer-events="none">'
  dimension(0,0,0,[0,s,k,w],-17)
  dimension(0,0,0,[0,w],-41)
  dimension(0,d,-90,[0,d-b,d-a,d],-17)
  dimension(0,d,-90,[0,d],-41)
  dimension(c-144,d+pr,0,[0,288],29)
  dimension(c+144,d+pr,-90,[0,pr],27)
  out+='</g></g>'
  return out
}

// The stair and the south dormer axes are common to both floors and the elevation.
function upperGrid(p) {
  const {left,bottom,top}=grid(p)
  const {width:w,depth:d}=p
  const [west,east]=openings(p).south
  const a=Math.round(.41*d)
  return {a,b:a-36,e:w-180,L:left,B:bottom,T:top,dormers:[west[0],w/2,east[0]]}
}

export function upperRooms(p) {
  const {width:w,depth:d,wall:t,split:s}=p
  const {a,b,e,L,T}=upperGrid(p)
  const zone=(id,name,x,y,X,Y)=>({id,name,x,y,w:X-x,h:Y-y})
  // Open rooms use the indicated rectangular zones, including low headroom.
  // The two closet faces open south into the bedrooms.
  return [
    zone('bed2','Bedroom 2',t,a+2,s-2,d-t),
    zone('bed3','Bedroom 3',e+2,a+2,w-t,d-t),
    zone('bath2','Bath 2',t,t,s-2,b-2),
    zone('loft','Loft',s+2,t,w-t,b-2),
    zone('westCloset','West closet',t,b+2,s-2,a-2),
    zone('eastCloset','East closet',e+2,b+2,w-t,a-2),
    zone('upperHall','Hall',s+2,b-2,L-4,d-t),
    zone('landing','Landing',L-4,b-2,e-2,T)
  ]
}

function secondFloor(p,tools) {
  const {width:w,depth:d,wall:t,split:s,pitch,tread,risers}=p
  const {a,b,e,L,B,T,dormers}=upperGrid(p)
  const {group,rect,path,circle,text,hit,label,planter,chair,lounge,sink,
    wall,door,facade,dimension,underlay}=tools
  const cuts=[96/pitch,384/pitch]
  const head='#688c96'
  const stripe=(x1,x2,y)=>path('M'+x1+' '+y+'H'+x2,head,.96,'6 4')
  underlay(()=>{
    // A 52-inch knee and the specified roof pitch define these profile guides.
    // Dormers interrupt the two guides at the south eave.
    for(const [i,offset] of cuts.entries()) {
      stripe(t,w-t,offset)
      let start=t
      for(const x of dormers) {
        stripe(start,x-44,d-offset)
        start=x+44
      }
      stripe(start,w-t,d-offset)
      for(const y of [offset,d-offset]) {
        stripe(w+1,w+10,y)
        text(w+21,y+3.6,i?'7′':'5′',11.5,600,.1,head)
      }
    }
    for(const x of dormers) {
      for(const dir of [-1,1]) {
        path('M'+(x+dir*44)+' '+(d-t)+'V'+(d-Math.max(44,cuts[1])),line,.87,'4 3')
      }
    }
  })

  for(const r of upperRooms(p)) hit(r.id,r.x,r.y,r.w,r.h,()=>{
    const x=r.x+r.w/2,y=r.y+r.h/2
    switch(r.id) {
      case 'bed2':
      case 'bed3': {
        const west=r.id==='bed2', u=west?s-2:e+2
        const v=a+Math.round((d-a)*.48), desk=west?dormers[0]:dormers[2]
        group(u,v,0,()=>{
          rect(-100,-47,99,94,0,'none',pale,.75)
          rect(-84,-31,83,62,3,wash)
          for(const j of [-28,2]) rect(-25,j,20,26,3,paper)
          rect(-84,-31,56,62,3,paper)
          path('M-38 -31v62')
          for(const j of [-53,35]) {
            rect(-19,j,18,18,2)
            circle(-10,j+9,5,wash)
          }
        },west?1:-1)
        // The desks sit below the 54-inch south dormer windows.
        rect(desk-27,d-26,54,20,1,wash)
        rect(desk-13,d-23,26,5,1,paper)
        chair(desk,d-38,0)
        const tx=west?(s-94)/2:w-80
        label(r,tx,west?v:a+46)
        break
      }
      case 'westCloset':
      case 'eastCloset': {
        // Two pairs of bypass doors, each drawn on separate tracks.
        const mid=x,span=r.w/2-10
        for(const origin of [r.x+7,mid+3]) {
          rect(origin,a-1.8,span/2+1,1.5,0,paper,ink,.95)
          rect(origin+span/2-1,a+.25,span/2+1,1.5,0,paper,ink,.95)
        }
        for(const u of [r.x+2,r.x+r.w-36]) {
          rect(u,b+3,34,19,0,wash,pale,.7)
          for(let j=4;j<=30;j+=5)path('M'+(u+j)+' '+(b+4)+'l3 16',pale,.9)
        }
        text(x,y+3.6,r.name.toUpperCase(),10.1,600,.65)
        break
      }
      case 'bath2': {
        // Fixtures occupy the higher central strip. The rear knee stays clear.
        rect(9,b-76,36,72,1,wash)
        rect(12,b-72,30,64,13,paper)
        circle(27,b-62,1.8)
        rect(49,b-24,82,22,1,wash)
        sink(69,b-13,23)
        sink(111,b-13,23)
        rect(s-82,67,36,3,0,pale,line,.8)
        rect(s-74,70,20,8,2,wash)
        rect(s-72,78,16,20,8,paper)
        rect(s-69,79,10,15,5)
        label(r,94,(64+b-24)/2)
        break
      }
      case 'loft': {
        const cx=w-113,cy=(64+b-2)/2
        rect(cx-94,cy-36,188,72,0,'none',pale,.83)
        lounge(cx,cy-17,0,3)
        lounge(cx-73,cy+10,-75)
        lounge(cx+73,cy+10,75)
        rect(cx-28,cy+10,56,21,4,paper)
        circle(cx+12,cy+20,6,wash)
        rect(cx-17,cy+15,12,9,1,wash)
        planter(s+25,78,11)
        label(r,(s+w-195)/2,cy)
        break
      }
      case 'upperHall': {
        label(r,x,(a+d-58)/2)
        const center=w/2
        rect(center-31,d-23,62,17,2,wash)
        rect(center-29,d-21,27,13,2,paper)
        rect(center+2,d-21,27,13,2,paper)
        break
      }
      case 'landing':
        text(L+21,T-16,'DN',11.4,650,1)
        break
    }
  })
  underlay(()=>{
    const {west,east}=openings(p)
    facade(0,0,0,w,[])
    facade(0,d-t,0,w,dormers.map(x=>[x,54]))
    // Gable-end casement locations align with openings on the floor below.
    facade(t,0,90,d,west.slice(0,2))
    facade(w,0,90,d,east)
    for(const [x,[mid,len],sign] of [[t,west[1],1],[w-t,east[1],-1]]) {
      group(x,mid,0,()=>{
        const opening=Math.min(36,len)
        path('M0 '+(-opening/2)+'l12 '+(opening/2)+'L0 '+(opening/2),line,.9,'3 2')
      },sign,1)
    }
    // Shared bath door and bedroom entries all swing out of the hall.
    wall(s-2,t,4,b-48-t)
    wall(s-2,b-14,4,a+14-b+14)
    door(s-2,b-14,34,-90,-1)
    wall(e-2,b-2,4,a+16-b)
    for(const j of [s,e]) {
      wall(j-2,a+50,4,d-t-a-50)
      door(j===s?j-2:j+2,a+14,36,90,j===s?1:-1)
    }
    for(const [u,v] of [[t,s-2],[e+2,w-t]]) {
      wall(u,b-2,v-u,4)
      wall(u,a-2,7,4)
      wall((u+v)/2-3,a-2,6,4)
      wall(v-7,a-2,7,4)
    }
  })
  hit('stair',L-4,T,50,B-T+4,()=>{
    // No curb across the top. Guard lines bound only the two sides and bottom.
    rect(L,T,42,B-T,0,wash,'none')
    for(let i=0;i<risers;i++) path('M'+L+' '+(T+i*tread)+'h42',line,1.1)
    for(const pad of [1,3.5]) {
      path('M'+(L-pad)+' '+T+'V'+(B+pad)+'H'+(L+42+pad)+'V'+T,ink,1.23)
    }
    for(const x of [L-2,L+44]) for(const y of [T+2,B+2]) wall(x-2,y-2,4,4)
    path('M'+(L+21)+' '+(T+10)+'V'+(B-14)+'m-5 -7l5 7 5 -7',ink,1.7)
    circle(L+21,T+10,2.7,paper,ink)
  })

  underlay(()=>{
    dimension(0,0,0,[0,s,e,w],-17)
    dimension(0,0,0,[0,w],-41)
    dimension(0,d,-90,[0,d-a,d],-17)
    dimension(0,d,-90,[0,d],-41)
    dimension(0,d,0,[0,...dormers,w],24)
    const cy=d+53
    path('M0 '+cy+'h31',head,1.1,'6 4')
    text(145,cy+3,'5′ AND 7′ PROFILE HEIGHTS',11.1,600,.77,head)
    text(w-125,cy+3,'52″ KNEE WALL    /    '+pitch+' IN 12 PITCH',11.1,600,.63)
  })
}
