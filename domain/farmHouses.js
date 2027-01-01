import {farmBuilding} from './farmBuildings.js';
import {withCoord} from './contract.js';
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
  home.notes=concept.name+' · '+concept.material+'. Exterior watercolor reference. Proposed layout, dimensions, materials and placement require verification. '+concept.assumptions;
  Object.assign(home.p,concept.dimensions);
  validate(home);
  return validate(withCoord(home,{model:farmBuilding(concept)}));
}
