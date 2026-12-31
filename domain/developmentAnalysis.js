// BF-ENGINE. The project validator checks tuple shape, numeric types and
// feature attributes first. Blood owns topology and all measured quantities.
import {blood,vector,vectors,outVector,frame} from './blood.js';

const kinds=['road','sewer','electric','retention','lot','grade'];
const issues=[
  '', 'Use 2–64 line points or 3–64 polygon corners in local feet, within ±100000 and at most three decimal places.',
  'Remove duplicate points, including a repeated closing corner.',
  'Remove crossings and retraced segments. Use a simple line or a polygon with nonzero area.'
];
const reading=value=>Number.isFinite(value)?value:null;

export function analyzeFeature({kind,points,startZ,endZ}){
  const [area,length,slope]=vector(points.flat(),(p,n)=>outVector(3,(q,m)=>{
    const status=blood().development_feature(kinds.indexOf(kind),p,n,startZ??NaN,endZ??NaN,q,m);
    if(status)throw Error(issues[status]);
  }));
  return {area:reading(area),length:reading(length),slope:reading(slope)};
}

// Simple polygons only. Shared boundaries do not constitute a conflict.
export function lotsOverlap(a,b){
  return !!vectors([a.points.flat(),b.points.flat()],blood().development_overlap);
}

export function summarizeDevelopment({features}){
  const values=features.flatMap(feature=>{
    const {area,length}=analyzeFeature(feature);
    return [kinds.indexOf(feature.kind),area??length,Number(Boolean(feature.project))];
  });
  const [road,sewer,electric,retention,lots,linked]=frame('development_summary',values,6);
  return {road,sewer,electric,retention,lots,linked};
}
