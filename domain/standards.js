// BF-TRACE. Keep the source profile separate from saved designs. A citation explains
// a decision or a review obligation. It never proves jurisdiction or approval.
import {stages} from './stages.js';

export const standardsVersion='bloodfloor-standards/1';
export const reviewedOn='2026-12-30';
export const residentialSource='https://codes.iccsafe.org/content/INRC2020P1';
export const citySource='https://www.noblesville.in.gov/DocumentCenter/View/376/Building-Permit-Submittal-Requirements-PDF';
export const countySource='https://www.hamiltoncounty.in.gov/DocumentCenter/View/17693/Building-Permit-PDF';
const register='https://www.in.gov/dhs/boards-and-commissions/fpbsc-rules/';
const amendments='https://clarkcounty.in.gov/images/2026/Planning/2020-Indiana-Residential-Code-Final-Rule.pdf';
const phases=stages.map(s=>s.name);
const [brief,site,design,engineering,permit,construction,inspection,closeout]=phases;
const lifecycle=[design,engineering,permit,construction,inspection];
const product=['domain/standards.js','domain/review.js','work-cli.mjs','app/standards.jsx'];
const trace=['standards.test.mjs','test/standards-ui.test.mjs'];
const code=['domain/review.js','domain/verify.js','engine/check.blood','engine/verification.blood'];
const codeTests=['regression.mjs','coordination.test.mjs'];
const worksheet=['engine/engineering.blood','domain/engineering.js','app/engineering.jsx'];
const structural=['engine/beam_power.blood',...worksheet];
const civil=['engine/civil.blood',...worksheet];
const engineeringTests=['engineering.test.mjs'];
const plans=['engine/verification.blood','engine/records.blood','domain/review.js','domain/permit.js'];
const planTests=['coordination.test.mjs','field.test.mjs'];
const log=['engine/records.blood','domain/field.js','domain/stages.js'];
const logTests=['field.test.mjs','asbuilt.test.mjs'];

export const standards=[
  {
    id:'IN-IRC',title:'Residential code applicability',kind:'Authority',authority:'Indiana Department of Homeland Security',
    edition:'2020 Indiana Residential Code',reference:'675 IAC 14-4.4 · effective 2019-12-26',url:register,
    scope:'The software screens selected provisions for a new detached home under the applicant-selected office and date.',
    limitations:'A mailing address, modeled level count and review date cannot establish legal jurisdiction or the controlling edition.',
    evidence:'Ask the reviewing office to confirm parcel, scope, permit date, amendments, exceptions and required design releases.',
    stages:[brief,site,...lifecycle],implementation:['engine/verification.blood','domain/contract.js','domain/review.js'],tests:['coordination.test.mjs']
  },
  {
    id:'IRC-2018',title:'Rooms, escape openings and egress',kind:'Comparison',authority:'Indiana with ICC model text',
    edition:'2018 IRC, first printing, as amended in Indiana',reference:'R304–305, R310.2 and R311',url:residentialSource,
    scope:'Compare selected finished dimensions, accessible openings and straight-flight geometry. Read each finding for the specific provision.',
    limitations:'Template zones and nominal window sizes cannot establish clear space, operability, travel paths, guards or exceptions.',
    evidence:'Verify room use, finished sections and opening schedules against the signed plans and field measurements.',
    stages:[design,permit,construction,inspection],implementation:[...code,'domain/contract.js'],tests:codeTests
  },
  {
    id:'IN-STAIRS',title:'Stair risers and treads',kind:'Comparison',authority:'Indiana Fire Prevention and Building Safety Commission',
    edition:'2020 residential amendments',reference:'675 IAC 14-4.4-16 and -17 · R311.7.5.1–2',url:amendments+'#page=9',
    scope:'Screen ordinary new straight stairs. Apply the state changes to the riser maximum and tread minimum before checking field spread.',
    limitations:'The model assumes equal risers. Existing framing, winders, special stairs, finish buildup and exceptions require separate review.',
    evidence:'Record every finished riser and tread in the flight. Check landings, headroom, railings, nosings and the approved stair section.',
    stages:[design,construction,inspection],implementation:code,tests:codeTests
  },
  {
    id:'IN-GRADE',title:'Surface drainage at foundations',kind:'Comparison',authority:'Indiana Fire Prevention and Building Safety Commission',
    edition:'2020 residential amendments',reference:'675 IAC 14-4.4-39 · R401.3',url:amendments+'#page=42',
    scope:'Compare an unobstructed pervious-soil transect from the wall to a point ten feet away using reported elevations.',
    limitations:'One transect cannot demonstrate drainage on every side. The amendment removes the first sentence of the model provision.',
    evidence:'Have the civil reviewer verify common datum, drainage routes, property limits, obstacles, impervious surfaces and exceptions.',
    stages:[site,engineering,construction,inspection],implementation:['domain/verify.js','engine/check.blood','engine/verification.blood'],tests:['regression.mjs']
  },
  {
    id:'IN-SURVEY',title:'Survey classification and relative accuracy',kind:'Comparison',authority:'Indiana State Board of Registration for Professional Surveyors',
    edition:'865 IAC 1-12, snapshot 2026-12-30',reference:'§ 7(c)–(f) · suburban survey class',url:'https://www.law.cornell.edu/regulations/indiana/865-IAC-1-12-7',
    scope:'Compare a reported relative positional accuracy for one pair of points on a single-family lot. Review the rule in the Indiana register.',
    limitations:'The linked text is a legal mirror. The calculation cannot establish a boundary, classify a subdivision, determine setback uncertainty or grant a variance.',
    evidence:'Have a licensed surveyor verify classification, monuments, record evidence, all required pairs, title exceptions and the controlling plat.',
    stages:[site,design,engineering,construction,closeout],implementation:['domain/verify.js','engine/check.blood','engine/verification.blood','domain/engineering.js','engine/projection.blood','engine/measurement.blood','engine/civil.blood'],tests:['regression.mjs','engineering.test.mjs']
  },
  {
    id:'NIST-FOOT',title:'Survey units and local coordinates',kind:'Method',authority:'NIST',
    edition:'International foot · 2023 transition',reference:'U.S. survey foot · revised unit conversion factors',url:'https://www.nist.gov/pml/us-surveyfoot/revised-unit-conversion-factors',
    scope:'Use the international foot, exactly 0.3048 m, for local civil inputs. Building objects use inches. The local plot has positive X east and positive Y south.',
    limitations:'A U.S. survey foot and an international foot differ. An offset in local coordinates cannot convert a legacy grid, datum or projection.',
    evidence:'Confirm CRS, epoch, benchmarks, axis directions and units. Request a documented transform for legacy data before entering coordinates.',
    stages:[site,design,engineering,construction,closeout],implementation:['drawings/plot.js','domain/engineering.js','engine/projection.blood','engine/measurement.blood','engine/civil.blood'],tests:['engineering.test.mjs','regression.mjs']
  },
  {
    id:'RFC-7946',title:'Parcel import',kind:'Exchange',authority:'IETF',
    edition:'RFC 7946 · 2016',reference:'§§ 3.1.1, 3.1.6 and 4',url:'https://www.rfc-editor.org/rfc/rfc7946.html',
    scope:'Import a single exterior GeoJSON polygon with longitude then latitude, in decimal degrees. Bare coordinate arrays are a separate local-foot input.',
    limitations:'Local planar approximation only. Holes and multipolygons are unsupported. The importer does not validate every GeoJSON requirement.',
    evidence:'Keep the source and have the surveyor compare imported dimensions, frontage, easements and placement with the recorded survey.',
    stages:[site,design],implementation:['engine/projection.blood','engine/measurement.blood','drawings/plot.js'],tests:['regression.mjs','drawings-quality.test.mjs']
  },
  {
    id:'AWC-DA6',title:'Beam actions and deflection',kind:'Method',authority:'American Wood Council',
    edition:'Design Aid 6 · file 0710',reference:'Simple beam · uniform and center point loads',url:'https://awc.org/wp-content/uploads/2021/12/AWC-DA6-BeamFormulas-0710.pdf',
    scope:'Compute simple-span rectangular beam responses for a service case. Compare with entered adjusted limits.',
    limitations:'No automatic selection of materials, load combinations, adjustment factors, connections, lateral bracing or complete load path.',
    evidence:'Have the engineer verify spans, tributary areas, member grades, reactions, deflection criteria, bearing and support details.',
    stages:[engineering,construction],implementation:structural,tests:engineeringTests
  },
  {
    id:'ASCE-7',title:'Structural loading and hazards',kind:'External review',authority:'ASCE and SEI',
    edition:'ASCE/SEI 7-22 · reference example',reference:'Minimum design loads and associated criteria',url:'https://www.asce.org/publications-and-news/codes-and-standards/asce-sei-7-22',
    scope:'Use the project engineer’s applicable load standard to establish the inputs for each load case.',
    limitations:'This example edition is not assumed adopted. The worksheet cannot derive design loads, validate combinations or check wind, seismic and uplift resistance.',
    evidence:'Retain the governing edition, hazard inputs, load combinations, lateral system design and signed calculations.',
    stages:[site,engineering,permit,construction],implementation:structural,tests:engineeringTests
  },
  {
    id:'ASTM-D1586',title:'Geotechnical input provenance',kind:'External review',authority:'ASTM International',
    edition:'ASTM D1586/D1586M-18e1 · example method',reference:'Standard penetration testing and split-barrel soil sampling',url:'https://store.astm.org/d1586_d1586m-18e01.html',
    scope:'If the geotechnical report uses this method, record its actual test designation, edition and the engineer’s interpreted bearing criterion.',
    limitations:'This is one possible investigation method. No penetration test is required or performed by this tool. Blow counts cannot be used directly as allowable pressure.',
    evidence:'Use the project geotechnical report for bearing, settlement, groundwater and footing recommendations. Confirm founding conditions in the field.',
    stages:[site,engineering,construction,inspection],implementation:worksheet,tests:engineeringTests
  },
  {
    id:'ACCA-J',title:'Residential heating and cooling',kind:'External review',authority:'Air Conditioning Contractors of America',
    edition:'Manual J · 8th edition',reference:'ANSI/ACCA 2 · residential load calculation',url:'https://www.acca.org/standards/technical-manuals/manual-j',
    scope:'The worksheet compares winter heat loss for one zone with the entered capacity. Use a full residential load calculation for sizing.',
    limitations:'The simplified envelope calculation omits a complete cooling, equipment selection, ventilation and duct analysis.',
    evidence:'Request room-by-room calculations, local design conditions, equipment selection and distribution design from the HVAC designer.',
    stages:[engineering,permit,construction,inspection],implementation:worksheet,tests:engineeringTests
  },
  {
    id:'IN-TRADES',title:'Power, water, utilities and energy',kind:'External review',authority:'Indiana Fire Prevention and Building Safety Commission',
    edition:'State adoption register · 2026-12-30 snapshot',reference:'675 IAC 14, 16, 17 and 18 · determine applicability',url:register,
    scope:'Compare entered limits for a resistive two-wire circuit, a flowing water path and one straight gravity run. Coordinate with the applicable utility standards.',
    limitations:'The software does not determine which trade provisions control, size a service, check protection or plumbing fixtures, or demonstrate energy compliance.',
    evidence:'Confirm effective editions and residential exclusions. Obtain trade calculations, utility approvals, equipment schedules and inspection records.',
    stages:[site,engineering,permit,construction,inspection],implementation:civil,tests:engineeringTests
  },
  {
    id:'FHWA-HDS2',title:'Stormwater peak flow',kind:'Method',authority:'Federal Highway Administration',
    edition:'FHWA-HIF-24-007',reference:'Highway Hydrology, HDS-2 § 6.2 · Rational Method',url:'https://www.fhwa.dot.gov/engineering/hydraulics/pubs/hif24007.pdf#page=181',
    scope:'Estimate a small catchment peak using C × i × A in customary units. Use a consistent storm and concentration time.',
    limitations:'This conventional approximation does not route runoff, size detention, test tailwater or establish an approved discharge rate.',
    evidence:'Have the civil engineer verify the applicable local criteria, rainfall intensity, contributing area, outlet, storage and overflow route.',
    stages:[site,engineering,permit,construction],implementation:civil,tests:engineeringTests
  },
  {
    id:'IN-CSGP',title:'Common plan of development',kind:'Authority',authority:'Indiana Department of Environmental Management',
    edition:'CSGP applicability guidance · 2026-12-30 snapshot',reference:'Land disturbance and single-family residential lot assumptions',url:'https://www.in.gov/idem/stormwater/construction-land-disturbance-permitting/applicability-of-the-csgp/',
    scope:'Aggregate the entered lot groups and other disturbed areas. Flag the one-acre threshold for review.',
    limitations:'A partial sum below one acre cannot establish exemption. Shared improvements, contiguous phases and separate permits require review.',
    evidence:'Document the full common plan, phasing and disturbance including roads and utilities. Confirm coverage with IDEM and the local authority before disturbing soil.',
    stages:[site,engineering,permit,construction,inspection],implementation:civil,tests:engineeringTests
  },
  {
    id:'NOB-PERMIT',title:'City residential submission',kind:'Authority',authority:'City of Noblesville',
    edition:'Submittal matrix · 2026-12-30 snapshot',reference:'One- and two-family residential · new construction row',url:citySource,
    scope:'Index the city checklist only when the user selects Noblesville. Engineered plans are conditional in that row.',
    limitations:'A linked drawing cannot establish completeness, city jurisdiction, zoning or a permit.',
    evidence:'Confirm the reviewing office, zoning district, PUD conditions, setbacks and permit checklist with the city. Keep the issued set and revisions.',
    stages:[site,design,permit,construction],implementation:plans,tests:planTests
  },
  {
    id:'NOB-INSPECT',title:'City inspection sequence',kind:'Authority',authority:'City of Noblesville',
    edition:'New residential packet · 2026-12-30 snapshot',reference:'One- and two-family structures · required inspections',url:'https://www.noblesville.in.gov/DocumentCenter/View/346/One-and-Two-Family-Residential-New-Construction-PDF',
    scope:'Track inspection records and holds when the city has jurisdiction.',
    limitations:'A user-entered closure cannot authorize covering work or occupancy. The application does not schedule inspections.',
    evidence:'Confirm the current sequence with the city and obtain each required inspection release before proceeding. Keep the final occupancy decision.',
    stages:[permit,construction,inspection,closeout],implementation:log,tests:logTests
  },
  {
    id:'HAM-PERMIT',title:'County plans and drainage',kind:'Authority',authority:'Hamilton County Plan Commission',
    edition:'Building permit packet · 2026-12-30 snapshot',reference:'Residential permit documents and county drainage sign-off',url:countySource,
    scope:'Index the county submission checklist when the user selects Hamilton County. Confirm jurisdiction and conditions separately.',
    limitations:'The index cannot establish deed validity, county drainage approval, professional seals or acceptance of a digital-only submission.',
    evidence:'Verify paper and digital requirements, truss calculations, plans, drainage sign-off, construction changes, inspections and occupancy with the county.',
    stages:[site,engineering,permit,construction,inspection,closeout],implementation:plans,tests:planTests
  },
  {
    id:'IEEE-754',title:'Numerical comparisons',kind:'Method',authority:'IEEE',
    edition:'IEEE 754-2019',reference:'Binary floating-point arithmetic',url:'https://standards.ieee.org/ieee/754/6210/',
    scope:'Use binary64 inputs in JavaScript and WebAssembly f64 calculations. Compare before formatting values for display.',
    limitations:'Finite precision and numerical tolerances are implementation choices. They cannot establish measurement accuracy or relax code thresholds.',
    evidence:'Check units, source precision, field uncertainty and borderline cases independently. Retain unrounded source dimensions.',
    stages:[site,design,engineering,inspection],implementation:['engine/engineering.blood','engine/beam_power.blood','engine/model.blood','engine/geometry.blood','engine/check.blood','engine/verification.blood','domain/verify.js','domain/engineering.js','engine/projection.blood','engine/measurement.blood','engine/civil.blood'],tests:['blood.test.mjs','regression.mjs','engineering.test.mjs']
  },
  {
    id:'ISO-129-1',title:'Drawing dimensions and tolerances',kind:'External review',authority:'ISO',
    edition:'ISO 129-1:2018',reference:'Technical product documentation · presentation of dimensions and tolerances',url:'https://www.iso.org/standard/64007.html',
    scope:'Use the dimension presentation guidance as a review reference for sheet units, legible dimensions and tolerance communication.',
    limitations:'Preliminary sheets have no complete construction dimensions or verified tolerance specification. Screen measurements are approximate.',
    evidence:'Cross-check written dimensions, scale bars, page size, tolerances and revision against the controlled drawing set. Never build from a screen measurement.',
    stages:[design,engineering,permit,construction,inspection],implementation:['engine/geometry.blood','engine/model.blood','drawings/documents.js','drawings/deliver.js'],tests:['model.test.mjs','drawings-quality.test.mjs']
  },
  {
    id:'ISO-16739-1',title:'IFC model exchange',kind:'Exchange',authority:'ISO and buildingSMART',
    edition:'ISO 16739-1:2018 · legacy IFC4 reference',reference:'IFC data schema · 2018 edition superseded by 2024',url:'https://www.iso.org/standard/70303.html',
    scope:'The template exporter writes conceptual IFC4 massing in metres. Agree a target schema and exchange requirements first.',
    limitations:'No claim of schema or model-view conformance. The file omits survey control, the edited building and detailed assemblies.',
    evidence:'Validate the exported file independently. Open it in the receiving application and compare origin, units, extents and entity counts.',
    stages:[design,engineering,permit,closeout],implementation:['engine/geometry.blood','engine/model.blood','drawings/bim.js','work-cli.mjs'],tests:['regression.mjs','cli.test.mjs']
  },
  {
    id:'DXF-R12',title:'CAD drawing exchange',kind:'Exchange',authority:'Autodesk',
    edition:'AutoCAD DXF reference · R12 target',reference:'Header group codes · AC1009',url:'https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-A85E8E67-27CD-4C59-BE61-4DC9FADBE74A.htm',
    scope:'Write R12 linework in model inches. Explicitly set inches in the receiving application.',
    limitations:'No associative dimensions, survey control, or guaranteed rendering across CAD products.',
    evidence:'Import into the actual CAD system. Verify a known dimension, origin, layers, linework and intended level against the same revision.',
    stages:[design,engineering,permit,closeout],implementation:['drawings/cad.js','drawings/model-cad.js','drawings/r12.js'],tests:['drawings-quality.test.mjs','cli.test.mjs']
  },
  {
    id:'ISO-19650-2',title:'Design coordination and revision control',kind:'Process',authority:'ISO',
    edition:'ISO 19650-2:2018',reference:'Information management during asset delivery',url:'https://www.iso.org/standard/19650-2',
    scope:'Identify the owner, revision and evidence for information delivered through design, construction and inspection. Internal geometry checks flag coordination issues.',
    limitations:'Geometry tests are product rules. ISO does not prescribe these clash thresholds. A saved snapshot is not an issued or signed drawing.',
    evidence:'Agree roles, naming, deliverables, suitability status and review responsibilities. Retain the authorized information outside the preliminary model.',
    stages:[brief,...lifecycle],implementation:['engine/model.blood','engine/records.blood','domain/model.js','domain/stages.js','domain/field.js'],tests:['model.test.mjs','field.test.mjs']
  },
  {
    id:'ISO-19650-4',title:'Exchange and change review',kind:'Process',authority:'ISO',
    edition:'ISO 19650-4:2022',reference:'Information exchange',url:'https://www.iso.org/standard/19650-4',
    scope:'Keep the current revision and source with outgoing review packets. Recheck incoming proposals and superseded drawings.',
    limitations:'A matching hash checks identity of the recorded input. It cannot sign, authenticate, approve or establish the suitability of an exchange.',
    evidence:'Confirm recipient, intended use, revisions, completeness, confidentiality and acceptance criteria. Record the human decision.',
    stages:[brief,design,engineering,permit,construction,inspection,closeout],implementation:['domain/proposals.js','domain/fieldArchive.js','drawings/review.js'],tests:['coordination.test.mjs','field.test.mjs']
  },
  {
    id:'ISO-19650-3',title:'Handover to operations',kind:'Process',authority:'ISO',
    edition:'ISO 19650-3:2020',reference:'Information management during asset operation',url:'https://www.iso.org/standard/19650-3',
    scope:'Organize as-built references, inspection closures, occupancy evidence and owner turnover records.',
    limitations:'A completed log cannot verify installed conditions, approval authenticity or the owner’s acceptance.',
    evidence:'Reconcile as-built information in the field. Transfer signed originals, manuals, warranties, commissioning results and unresolved maintenance issues to the owner.',
    stages:[inspection,closeout],implementation:['engine/measurement.blood','engine/records.blood','domain/asbuilt.js','domain/field.js','drawings/handover.js'],tests:logTests
  },
  {
    id:'IEEE-29148',title:'Requirements and evidence traceability',kind:'Process',authority:'ISO, IEC and IEEE',
    edition:'ISO/IEC/IEEE 29148:2018',reference:'Systems and software requirements engineering',url:'https://www.iso.org/standard/72089.html',
    scope:'Connect a stated need to its source, decision, implementation, tests and remaining evidence. Use this register to review assumptions with an agent.',
    limitations:'This is a traceability practice. No certification, automatic adoption update or contractual acceptance is implied.',
    evidence:'Record scope, reviewer, authoritative source and acceptance method. Reassess affected records after each change.',
    stages:phases,implementation:product,tests:trace
  }
];

// Only named families may receive references. Unknown checks must remain visible
// for triage even when the original numerical result happens to be a pass.
const methods=new Map([
  ['beams',['AWC-DA6','ASCE-7','ASTM-D1586','IEEE-754']],
  ['thermal',['ACCA-J','IN-TRADES','IEEE-754']],
  ['power',['IN-TRADES','IEEE-754']],
  ['water',['IN-TRADES','IEEE-754']],
  ['boundary',['IN-SURVEY','NIST-FOOT','RFC-7946']],
  ['easements',['IN-SURVEY','NIST-FOOT']],
  ['grades',['IN-SURVEY','NIST-FOOT','IEEE-754']],
  ['utilities',['IN-TRADES','NIST-FOOT']],
  ['drainage',['FHWA-HDS2','IEEE-754']],
  ['disturbance',['IN-CSGP']]
]);
const packets=new Map([[citySource,['NOB-PERMIT']],[countySource,['HAM-PERMIT']]]);
const families=[
  [/^(?:IN-1[67]|FIELD-[RTD]|CODE-[A-Z0-9_-]+-(?:rise|tread|uniformity))$/,['IN-STAIRS','IRC-2018','IEEE-754']],
  [/^(?:IN-311|ROOF-Z|R30[45]-[a-z]+|R310-B[23]|R311-REVIEW|CODE-(?:[A-Z0-9_-]+-(?:total|width|rail)|(?:ROOM|ESC)-[A-Z0-9_-]+|USES|EXIT|VERTICAL|exitWidth|exitHeight|hall|(?:head|rail|nosing|stairClear|railOne|railTwo)\.[A-Z0-9_-]+))$/,['IRC-2018','IEEE-754']],
  [/^(?:SCOPE|CODE-(?:SCOPE|STORIES|PACKET))$/,['IN-IRC','IEEE-29148']],
  [/^(?:BLD-(?:0[1-9]|1[0-2])|GEO-01|OVERLAP-[A-Z0-9_-]+|CUSTOM)$/,['ISO-19650-2','ISO-129-1']],
  [/^(?:SUR-07|SITE-(?:left|right|front|rear|EVIDENCE|OFFSET)|GEO-0[23])$/,['IN-SURVEY','NIST-FOOT','RFC-7946']],
  [/^CIV-39$/,['IN-GRADE','IRC-2018']],
  [/^CIV$/,['FHWA-HDS2','IN-TRADES','IN-CSGP']],
  [/^STR$/,['ASCE-7','AWC-DA6','ASTM-D1586']],
  [/^MEP$/,['ACCA-J','IN-TRADES']],
  [/^DOCS$/,['ISO-129-1','ISO-19650-4','DXF-R12','ISO-16739-1']],
  [/^LOG-(?:SETS|HOLDS|CURRENT|OUTSTANDING|REVIEW|PERMIT|INSPECTION)$/,['ISO-19650-2','ISO-19650-4']],
  [/^(?:OCC|LOG-(?:ASBUILT|OCCUPANCY|HANDOVER))$/,['ISO-19650-3','ISO-19650-4']]
];

export function standardsFor({id,key,url}){
  if(id.startsWith('ENG-'))return methods.get(key)??[];
  if(id.startsWith('CODE-DOC-'))return packets.get(url)??[];
  return families.find(([pattern])=>pattern.test(id))?.[1]??[];
}

// No user-entered notes, drawing data, engineering case names or attachment
// references are copied here. Identifiers and results still merit private handling.
export function standardsReview({checks,code,design,policy}){
  const findings=checks.map(c=>{
    const sources=standardsFor(c);
    const local=code.jurisdiction==='City of Noblesville'?'NOB-INSPECT':'HAM-PERMIT';
    const office=packets.has(code.office)&&/^LOG-(?:INSPECTION|OCCUPANCY)$|^OCC$/.test(c.id);
    return {id:c.id,state:c.state,sources:office?[...sources,local]:[...sources]};
  });
  return {
    version:standardsVersion,reviewedOn,design,policy,approval:false,allowedToBuild:false,
    jurisdiction:code.jurisdiction,asOf:code.asOf,profileInScope:code.scope,
    notice:'References explain the comparison or the required review. Confirm every applicable edition, exception and approval independently.',
    sources:standards,findings,
    unmapped:findings.filter(f=>!f.sources.length).map(f=>f.id)
  };
}
