// BF-LOCATION. Independently checked with GEOS against the original county
// layers on 2026-12-30. Keep these WGS84 latitude, longitude pairs independent
// of the packed map so a projection or coordinate-order regression is visible.
import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveSite} from './domain/site.js';

const hamilton=[
  ['Arcadia',40.174168,-86.019960],
  ['Atlanta',40.214245,-86.025904],
  ['Carmel',39.963498,-86.121736],
  ['Cicero',40.123729,-86.023775],
  ['Fishers',39.943503,-85.942549],
  ['Noblesville',40.044708,-86.001106],
  ['Sheridan',40.158901,-86.185070],
  ['Westfield',40.029443,-86.146302]
];
const marion=[
  ['Beech Grove',39.715943,-86.087834],
  ['Clermont',39.814250,-86.322301],
  ['Crows Nest',39.857207,-86.167486],
  ['Cumberland',39.777956,-85.966654],
  ['Homecroft',39.669533,-86.128918],
  ['Indianapolis',39.703277,-86.200089],
  ['Lawrence',39.867710,-85.980592],
  ['Meridian Hills',39.890217,-86.157617],
  ['North Crows Nest',39.867070,-86.162441],
  ['Rocky Ripple',39.847914,-86.175010],
  ['Southport',39.660858,-86.115977],
  ['Speedway',39.791169,-86.242860],
  ['Spring Hill',39.834491,-86.193465],
  ['Warren Park',39.785404,-86.053868],
  ['Williams Creek',39.900755,-86.150401],
  ['Wynnedale',39.832592,-86.200272]
];
const unincorporated=[
  ['Arcadia',40.175705,-86.046788],
  ['Atlanta',40.207653,-86.049570],
  ['Carmel',39.960130,-86.051875],
  ['Cicero',40.136067,-86.093277],
  ['Fishers',39.985219,-86.038555],
  ['Noblesville',40.086314,-86.008159],
  ['Westfield',40.072831,-86.217755],
  ['Hamilton County',40.145903,-85.929366]
];

const locate=(latitude,longitude,jurisdiction='Unconfirmed')=>
  resolveSite({site:{latitude,longitude},jurisdiction});

function matched(lat,lon,county,city,planning){
  const result=locate(lat,lon);
  const label=[city||'Unincorporated',planning,lat,lon].join(' ');
  assert.equal(result.status,'matched',label);
  assert.equal(result.county,county+', Indiana',label);
  assert.equal(result.municipality,city?city+', Indiana':'',label);
  assert.equal(result.planning,planning+', Indiana',label);
  assert.equal(result.office,'Other',label);
  assert.equal(result.approval,false,label);
  return result;
}

function held(lat,lon,status){
  const result=locate(lat,lon,'City of Noblesville');
  assert.equal(result.status,status,[lat,lon].join(', '));
  assert.equal(result.office,'Other');
  assert.equal(result.candidate,'');
  assert.equal(result.approval,false);
  assert.deepEqual(result.sources,[]);
}

test('every mapped Hamilton municipality has separate corporate and planning matches',()=>{
  for(const [city,lat,lon] of hamilton)matched(lat,lon,'Hamilton County',city,city);
  // County headquarters sits within Noblesville. The office name is not a location.
  matched(40.04608946,-86.01526487,'Hamilton County','Noblesville','Noblesville');
});

test('Marion County includes the Indianapolis balance, eleven included towns and four excluded municipalities in the 2026 snapshot',()=>{
  for(const [city,lat,lon] of marion)matched(lat,lon,'Marion County',city,'Marion County');
  // Smaller disconnected components in the original Marion municipal layer.
  matched(39.702453,-86.081067,'Marion County','Beech Grove','Marion County');
  matched(39.784929,-86.047832,'Marion County','Warren Park','Marion County');
  held(39.780000,-85.930000,'outside'); // Cumberland on the Hancock County side.
});

test('unincorporated houses can belong to municipal planning areas or to county enclaves',()=>{
  for(const [plan,lat,lon] of unincorporated)matched(lat,lon,'Hamilton County','',plan);
  // A hole in the Noblesville planning polygon contains a separate county district.
  const enclave=matched(40.0122128,-85.9263128,'Hamilton County','','Hamilton County');
  assert.equal(enclave.candidate,'Hamilton County');
  assert.equal(locate(40.0122128,-85.9263128,'City of Noblesville').office,'Other');
  assert.equal(locate(40.0122128,-85.9263128,'Hamilton County').office,'Hamilton County');
});

test('municipal disagreement, unassigned planning territory and swapped coordinates withhold selection',()=>{
  held(40.00131826,-86.16190657,'conflict'); // Carmel corporate, Westfield planning.
  held(40.0074043,-85.9186249,'gap'); // More than 30 m from every planning edge.
  held(-86.001106,40.044708,'outside');
});

test('the 25 m review band applies on both sides of Speedway’s eastern edge',()=>{
  // Independent orthogonal offsets in the engine’s conservative local metric.
  // The midpoint and 24.9 m offsets require review. The 25.1 m pins resolve.
  held(39.791391450,-86.225687550,'boundary');
  held(39.791394210,-86.225391143,'boundary');
  held(39.791388690,-86.225983957,'boundary');
  matched(39.791394232,-86.225388763,'Marion County','Indianapolis','Marion County');
  matched(39.791388668,-86.225986337,'Marion County','Speedway','Marion County');
});
