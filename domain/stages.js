import {blood,vector} from './blood.js';
import {recordState,recordStates} from './project.js';
const indianaRules = 'https://www.in.gov/dhs/boards-and-commissions/fpbsc-rules/';
const indianaAmendments = 'https://clarkcounty.in.gov/images/2026/Planning/2020-Indiana-Residential-Code-Final-Rule.pdf';
const countyPermit = 'https://www.hamiltoncounty.in.gov/DocumentCenter/View/17693/Building-Permit-PDF';
const cityGuide = 'https://www.noblesville.in.gov/DocumentCenter/View/346/One-and-Two-Family-Residential-New-Construction-PDF';

export const stages = [
  {
    name: 'Project brief',
    summary: 'Agree on what to build, who decides and how much to spend.',
    tasks: [
      {
        id: 'brief', title: 'Set the brief', role: 'Owner',
        detail: 'List the intended use, occupants, essential rooms and future needs so the designer can test each option against your priorities.'
      },
      {
        id: 'reference', title: 'Gather references', role: 'Owner',
        detail: 'Save annotated photos, sketches and any existing plans, marking what to keep, change or verify on site.'
      },
      {
        id: 'scope', title: 'Agree on scope and cost', role: 'Owner',
        detail: 'Record inclusions, exclusions, the budget reserve, target dates and who can authorize changes to keep bids comparable.'
      }
    ]
  },
  {
    name: 'Survey & site',
    summary: 'Confirm the parcel and reviewing offices before placing the house.',
    tasks: [
      {
        id: 'boundary', title: 'Verify boundaries', role: 'Surveyor',
        detail: 'Match a current survey to the deed and recorded easements so the design uses verified property lines.'
      },
      {
        id: 'zoning', title: 'Confirm jurisdiction and zoning', role: 'Planner',
        detail: 'Ask the planning office to confirm whether Noblesville, Hamilton County or another jurisdiction reviews the parcel and document use, setback and height limits.',
        source: 'Hamilton County · Planning jurisdictions', url: 'https://www.hamiltoncounty.in.gov/DocumentCenter/View/1450/County-Jurisdictional-Map-PDF'
      },
      {
        id: 'utilities', title: 'Check water and wastewater', role: 'Owner',
        detail: 'Get written service availability or collect well and septic feasibility records, including soil findings, to reserve enough space on the lot.',
        source: 'Hamilton County · On-site sewage guide', url: 'https://www.hamiltoncounty.in.gov/DocumentCenter/View/438'
      },
      {
        id: 'siteplan', title: 'Map the building site', role: 'Surveyor',
        detail: 'Draw the footprint, setbacks, drives, easements, utilities and drainage to scale so the reviewing office can verify the proposed location.',
        source: 'Hamilton County · Site plan checklist, if applicable', url: countyPermit
      }
    ]
  },
  {
    name: 'Schematic design',
    summary: 'Test the layout and identify decisions that affect the structure.',
    tasks: [
      {
        id: 'layout', title: 'Choose a floor plan', role: 'Designer',
        detail: 'Save a dimensioned plan with room uses, furniture and door swings to check everyday circulation and clearances.'
      },
      {
        id: 'drawings', title: 'Coordinate views', role: 'Designer',
        detail: 'Date the floor plans, elevations and sections together so floor heights, windows and roof lines agree across drawings.'
      },
      {
        id: 'access', title: 'Trace exit routes', role: 'Designer',
        detail: 'Mark exits, bedroom escape openings, stairs, landings and headroom on the drawings to identify issues for code review.',
        source: 'Indiana residential code · R310–R311, if applicable', url: indianaRules
      }
    ]
  },
  {
    name: 'Engineering',
    summary: 'Resolve loads, drainage, building systems and energy details.',
    tasks: [
      {
        id: 'structure', title: 'Document the load path', role: 'Structural engineer',
        detail: 'Collect the design loads, foundation details, framing plans and relevant calculations to show how the building transfers loads to the soil.'
      },
      {
        id: 'civil', title: 'Plan grading and drainage', role: 'Civil engineer',
        detail: 'Save grading and runoff plans with a stormwater permit assessment that considers both the lot and any larger development.',
        source: 'Indiana IDEM · Stormwater permit coverage', url: 'https://www.in.gov/idem/stormwater/construction-land-disturbance-permitting/applicability-of-the-csgp/'
      },
      {
        id: 'mep', title: 'Coordinate building systems', role: 'Trade leads',
        detail: 'Overlay HVAC equipment and duct routes, plumbing, electrical service and penetrations on the framing plan to catch conflicts before installation.'
      },
      {
        id: 'energy', title: 'Record energy specifications', role: 'Designer',
        detail: 'Keep the chosen compliance method, insulation values, window ratings and air sealing verification plan to guide purchasing and inspection.',
        source: 'Indiana amendments · 675 IAC 14-4.4-91 to -95', url: indianaAmendments
      }
    ]
  },
  {
    name: 'Permitting',
    summary: 'Track each application separately from the approval it needs.',
    tasks: [
      {
        id: 'application', title: 'File the application', role: 'Permit applicant',
        detail: 'Use the confirmed local checklist and keep a copy of every submitted drawing, receipt and tracking number so you can answer review comments.',
        source: 'Hamilton County · Building permit packet, if applicable', url: countyPermit
      },
      {
        id: 'release', title: 'Check state review', role: 'Designer',
        detail: 'Record the building classification and whether Indiana design release applies, keeping any release and conditions with the reviewed plans.',
        source: 'Indiana DHS · Class 1 building plan review', url: 'https://www.in.gov/dhs/building-plan-review/'
      },
      {
        id: 'permit', title: 'Collect issued permits', role: 'Builder',
        detail: 'Match permits to approved drawing revisions and log conditions, expiration dates and required inspections before the covered work starts.',
        source: 'Noblesville · New home guide, sections 1–2', url: cityGuide
      }
    ]
  },
  {
    name: 'Construction',
    summary: 'Capture what crews install and track inspections as work proceeds.',
    tasks: [
      {
        id: 'sitework', title: 'Record site conditions', role: 'Site supervisor',
        detail: 'Keep dated photos of stakes, drainage controls and existing street conditions so the team can verify the starting layout and any prior damage.'
      },
      {
        id: 'foundation', title: 'Verify the foundation', role: 'Builder',
        detail: 'Save footing and foundation measurements, photos and required inspection approvals before concrete or backfill hides the work.',
        source: 'Noblesville · New home guide, section 2', url: cityGuide
      },
      {
        id: 'framing', title: 'Check framing and openings', role: 'Framing lead',
        detail: 'Photograph beams, connections and rough openings against the latest drawings to resolve discrepancies before finishes go in.'
      },
      {
        id: 'changes', title: 'Log field changes', role: 'Builder',
        detail: 'Keep each change order with its cost, schedule impact, marked drawing and necessary approvals so crews work from the same revision.'
      }
    ]
  },
  {
    name: 'Inspections',
    summary: 'Follow the permit schedule and clear each required inspection before proceeding.',
    tasks: [
      {
        id: 'rough', title: 'Clear rough inspections', role: 'Builder',
        detail: 'Record required framing and trade approvals with photos of concealed routes before closing walls and ceilings.',
        source: 'Noblesville · New home guide, section 2', url: cityGuide
      },
      {
        id: 'final', title: 'Record final inspections', role: 'Builder',
        detail: 'Collect building, trade and site inspection reports as applicable so you can distinguish approvals from outstanding items.',
        source: 'Noblesville · New home guide, section 2(j)', url: cityGuide
      },
      {
        id: 'corrections', title: 'Close every correction', role: 'Builder',
        detail: 'Pair each inspection notice with the repair record and any required reinspection approval to show exactly when the item cleared.'
      }
    ]
  },
  {
    name: 'Closeout',
    summary: 'Verify occupancy permission and hand over the records needed to maintain the home.',
    tasks: [
      {
        id: 'asbuilt', title: 'Save as-built records', role: 'Builder',
        detail: 'Mark final dimensions, buried services, shutoffs and approved changes on the drawings so future repairs start with reliable locations.'
      },
      {
        id: 'occupancy', title: 'Verify occupancy approval', role: 'Owner',
        detail: 'Before moving in, obtain the approval required by the local office and record any temporary conditions and deadlines.',
        source: 'Noblesville · Occupancy, section 2(j)', url: cityGuide
      },
      {
        id: 'turnover', title: 'Complete the handover', role: 'Owner',
        detail: 'Collect keys, warranty contacts, equipment manuals, maintenance dates and the signed punch list so remaining work has an owner.'
      }
    ]
  }
];

// Review evidence separately from code checks. Neither confers authority to build.
export function progress(data, hash, report) {
  const states=stages.map((stage,i)=>{
    const entries=stage.tasks.map(({id,title,role})=>({id,title,role,state:recordState(data,id,hash)}));
    return {stage:i,name:stage.name,entries,recorded:entries.filter(t=>t.state==='recorded').length};
  });
  const all=states.flatMap(s=>s.entries.map(t=>({...t,stage:s.stage})));
  const blocked=all.filter(t=>t.state==='blocked'),stale=all.filter(t=>t.state==='outdated');
  const outstanding=all.filter(t=>t.state!=='recorded');
  const next=vector(all.map(t=>recordStates.indexOf(t.state)),(p,n)=>blood().record_next(p,n));
  return {approval:!!blood().rule_release(),states,blocked,stale,outstanding:outstanding.length,
    next:all[next]??null,
    failed:report.checks.filter(c=>c.state==='fail').map(c=>c.id),
    pending:report.checks.filter(c=>!['fail','pass'].includes(c.state)).map(c=>c.id)};
}
