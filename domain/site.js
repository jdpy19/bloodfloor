// BF-LOCATION. Only public boundary data and the two input numbers go to
// the geometry test. No street address, external geocoder or location log.
import map from './boundaries.json' with {type:'json'};
import routing from './routing.json' with {type:'json'};
import catalog from './regulations.json' with {type:'json'};
import profiles from './permits.json' with {type:'json'};
import {blood,vector,describe} from './blood.js';

export const permitRevision='e9fa9b048881540bb726e5342f838fb3a5a43e9a2381c857471f5af15fa34dfa';
const layers=map.features.map(({properties,geometry})=>({
  properties,values:Float64Array.from(geometry.coordinates.flatMap(polygon=>[
    polygon.length,...polygon.flatMap(ring=>[2*ring.length,...ring.flat()])
  ]))
}));
const documents=catalog.documents.map(({id,jurisdiction,kind,effective,until})=>({id,jurisdiction,kind,effective,until}));

export function resolveSite({site:{latitude,longitude},jurisdiction:requested,work}){
  const b=blood();
  const features=layers.map(({properties,values})=>({
    ...properties,hit:vector(values,(p,n)=>b.site_polygon(latitude,longitude,p,n),b)
  }));
  const match=JSON.parse(describe('site_route',{features,routing,documents,requested,asOf:work?.code.asOf}));
  return {...match,boundaries:map.retrieved,catalog:catalog.revision};
}

const byId=Object.fromEntries(catalog.documents.map(({id,url})=>[id,{url}]));
export function permitProfile(route,facts={}){
  if(route?.status!=='matched')return;
  const sources=Object.fromEntries(route.sources.map(id=>[id,byId[id]]));
  return JSON.parse(describe('permit_profile',{route,profiles,sources,facts}));
}

export const reviewOffice=d=>d.site?resolveSite(d).office:d.jurisdiction;

// Only the private project and its design key keep precise coordinates.
// The empty input preserves the original project shape and historical hash.
export function sitePreview(value,project){
  if(!value.trim())return {};
  const parts=value.split(',').map(s=>s.trim());
  const [latitude,longitude]=parts.map(Number);
  if(parts.length!==2||!parts.every(s=>/^[+-]?\d+(?:\.\d+)?$/.test(s))||!blood().site_valid(latitude,longitude))
    return {invalid:true};
  const site={latitude,longitude};
  return {site,match:resolveSite({...project,site})};
}

export function placeProject(project,preview){
  if(preview.invalid)throw Error('Enter latitude and longitude in decimal degrees.');
  const {site,...rest}=project;
  if(!preview.site)return site?{...rest,jurisdiction:'Unconfirmed'}:rest;
  return {...rest,site:preview.site};
}
