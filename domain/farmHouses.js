import {starter,validate} from './project.js';
import {farmHouses} from './farmConcepts.js';
export {farmHouses};

// BF-DEVELOPMENT. Assign seven distinct concepts to the demo only. The
// Meadow House remains available for a single build or a different lot.
const examples=new Map([
  ['F','modern-farmhouse'],['H1','brick-manor'],['H2','cedar-house'],
  ['H3','stone-cottage'],['H4','woodland-house'],['H5','garden-house'],['H6','orchard-cottage']
]);
export function farmHouse(lotId){
  const id=examples.get(lotId);
  return farmHouses.find(h=>h.id===id);
}

export function farmStarter(concept,title=concept.name){
  const home=starter(title,true);
  home.concept=concept.id;
  home.location='Baker James Farm · Design study';
  home.notes=concept.name+' · '+concept.material+'. The watercolor guides exterior style. Dimensions and room layouts are design assumptions. Verify site, orientation and fit.';
  Object.assign(home.p,concept.dimensions);
  return validate(home);
}
