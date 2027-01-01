// BF-DEVELOPMENT. Names and watercolors follow the gallery order at
// https://bakerjamesfarm.com/developer/homes/ . The site does not specify
// floor plans. Dimensions and lot assignments are illustrative design inputs.
// Linear building dimensions use inches. Pitch is rise per 12 in of run.
export const farmHouses=[
  {
    id:'stone-cottage',name:'Stone Cottage',material:'Fieldstone · slate roof',
    alt:'Stone cottage with paired dormers and an arched timber door.',
    assumptions:'The proposal places two dormers above the living room. Resolve the roof cuts, arch support and stone returns at the entry.',
    dimensions:{width:672,depth:480,split:222,hall:90,porch:60,pitch:11,rise:122,risers:16,tread:10}
  },
  {
    id:'brick-manor',name:'Brick Manor',material:'Warm brick · steep gables',
    alt:'Brick manor with two tall chimneys and a garden walk.',
    assumptions:'The proposal pairs two steep brick gables with a lower-pitch cross roof. The two illustrated chimneys are excluded. Locate flues and supports before coordinating roof penetrations.',
    dimensions:{width:840,depth:576,split:264,hall:108,porch:72,pitch:12,rise:132,risers:17,tread:10.5}
  },
  {
    id:'cedar-house',name:'Cedar House',material:'Cedar shakes · stone base',
    alt:'Cedar house with a sheltered timber porch above a stone foundation.',
    assumptions:'The long timber porch and dormer wing set the front elevation. Establish the post grid and coordinate the stone base with the entry level and drainage.',
    dimensions:{width:720,depth:528,split:234,hall:96,porch:108,pitch:9,rise:126,risers:16,tread:10}
  },
  {
    id:'orchard-cottage',name:'Orchard Cottage',material:'Fieldstone · compact gables',
    alt:'Small cottage with a bay window beside flowering apple trees.',
    assumptions:'The projecting bay is represented by a rectangular room. Confirm the window profile, seat depth and support below the bay.',
    dimensions:{width:648,depth:456,split:216,hall:84,porch:60,pitch:10,rise:120,risers:16,tread:10}
  },
  {
    id:'garden-house',name:'Garden House',material:'Handmade brick · green shutters',
    alt:'Symmetrical two-story garden house behind flower beds.',
    assumptions:'The five-bay front and rear glasshouse are proposed. Check sash alignment and resolve glazing, drainage and the glasshouse roof connection.',
    dimensions:{width:768,depth:552,split:246,hall:102,porch:66,pitch:8,rise:128,risers:17,tread:10.25}
  },
  {
    id:'woodland-house',name:'Woodland House',material:'Cedar shakes · stone chimney',
    alt:'Cedar house with a shaded porch among mature trees.',
    assumptions:'The study steps down from the hearth gable to the porch wing. The stone chimney is excluded. Confirm the hearth position, flue route and support.',
    dimensions:{width:696,depth:504,split:222,hall:90,porch:90,pitch:8,rise:124,risers:16,tread:10}
  },
  {
    id:'meadow-house',name:'Meadow House',material:'Fieldstone · timber entry',
    alt:'Long stone house with a low roof facing a meadow.',
    assumptions:'The loft sits behind the single-story front rooms. Check sightlines, roof transitions and timber connections over the porch.',
    dimensions:{width:864,depth:468,split:258,hall:108,porch:84,pitch:6,rise:118,risers:16,tread:10}
  },
  {
    id:'modern-farmhouse',name:'Modern Farmhouse',material:'White board and batten · metal roof',
    alt:'White farmhouse with black windows and a wide timber porch.',
    assumptions:'The porch spans the two front gables and breakfast wing. Confirm porch posts, window alignment, metal roof seams and water discharge.',
    dimensions:{width:792,depth:504,split:240,hall:96,porch:96,pitch:9,rise:126,risers:16,tread:10.25}
  }
].map(concept=>({...concept,image:'/'+concept.id+'.webp'}));
