import {view} from './sheets.js'

const inputs=({width,depth,split,wall,hall,risers,tread,rise,height,porch})=>
  [width,depth,split,wall,hall,risers,tread,rise,height,porch]
export const elevation=p=>view('svg_profile',[...inputs(p),p.pitch],false,'profile')
export const section=p=>view('svg_profile',[...inputs(p),p.pitch],true,'profile')
export const axon=p=>view('svg_axon',inputs(p),p.rotation||0,'cutaway')
