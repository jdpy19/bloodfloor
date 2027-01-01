'use client';
import {ArrowRight,ChevronRight,FolderOpen,House,Map,Plus,Undo2,Redo2,Save,History,Download} from 'lucide-react';
import {bakerJamesFarm,farmBoundary,farmDrives,farmHomes} from '../domain/bakerJamesFarm.js';
import {farmHouses} from '../domain/farmHouses.js';
import {TerrainLayer} from './terrain.jsx';
import './projects.css';

// BF-DEVELOPMENT. Use the same site coordinates for the project cover and
// the interactive plan. The house marks are navigation aids, not footprints.
function FarmCover({plan}){
  return <svg className="farmCover" viewBox="-750 -1315 2050 1710" aria-hidden="true">
    <defs><pattern id="farmGrid" width="100" height="100" patternUnits="userSpaceOnUse">
      <path d="M0 100V0H100" fill="none" stroke="#bfcebd" strokeWidth="2"/>
    </pattern></defs>
    <rect x="-3000" y="-2400" width="6000" height="4100" fill="url(#farmGrid)"/>
    <polygon points={farmBoundary.join(' ')} stroke="#4c705f" strokeWidth="6" fill="#f9f8ef"/>
    <TerrainLayer/>
    {plan.features.map(({id,kind,points})=>kind==='lot'||kind==='retention'?
      <polygon key={id} points={points.join(' ')} stroke={kind==='lot'?'#61836b':'#6a999d'}
        strokeWidth="4" fillOpacity={kind==='lot' ? .14 : .9} fill={kind==='retention'?'#abd8db':id==='F'?'#b5cfac':'#d8e5c6'}/>:
      kind==='road'&&<g key={id} fill="none" strokeLinejoin="round" strokeLinecap="round">
        <polyline points={points.join(' ')} stroke="#748379" strokeWidth="28"/>
        <polyline points={points.join(' ')} stroke="#fff" strokeWidth="4" strokeDasharray="18 18"/>
      </g>)}
    {Object.entries(farmDrives).map(([id,path])=><polyline key={id} points={path.join(' ')} stroke="#7b907f" strokeWidth="9" fill="none"/>)}
    {Object.entries(farmHomes).map(([id,[x,y]])=><g key={id} transform={'translate('+x+' '+y+')'}>
      <circle r="48" fill="#124f3f" stroke="#fff" strokeWidth="6"/>
      <text y="15" textAnchor="middle" fill="white" fontSize="43" fontWeight="700">{id}</text>
    </g>)}
  </svg>;
}

export function rootProjects(rows){
  const children=new Set(rows.flatMap(r=>r.children||[]));
  return rows.filter(r=>!children.has(r.project));
}

export function Projects({rows,busy,choose,newHouse,newPlan,demo,startDesign}){
  const farm=bakerJamesFarm();
  const roots=rootProjects(rows);
  // A visit to the earlier all-farmhouse demo must not replace or hide it.
  const illustrated=new Set(rows.filter(row=>row.concept&&row.modeled).map(row=>row.project));
  const copy=roots.find(r=>r.kind==='development'&&r.title===farm.name&&r.children.some(id=>illustrated.has(id)));
  return <main className="app portfolio" inert={busy}>
    <header className="topbar"><div className="brand"><img src="/favicon.svg" alt=""/>Bloodfloor</div></header>
    <div className="portfolioBody">
      <h1>Projects</h1>
      <div className="projectChoices">
        <button className="farmChoice" onClick={()=>copy?choose(copy.project):demo()}>
          <FarmCover plan={farm}/>
          <span className="farmCaption">
            <span className="caps">Development demo · Option 1</span>
            <strong>Baker James Farm</strong>
            <span>Review the seven lots, sewer loop and terrain. Select a lot to check the proposed house against its site.</span>
            <span className="primary">{copy?'Resume development':'Open demo'} <ArrowRight/></span>
            <small>{copy?'Opens your saved project.':'Creates a development and seven sample houses.'}</small>
          </span>
        </button>
        <div className="projectStarts">
          <button onClick={newHouse}><House/><span><strong>Standalone house</strong>Design a single home on its own lot.</span><Plus/></button>
          <button onClick={newPlan}><Map/><span><strong>New development</strong>Plan a site, then add a house to each lot.</span><Plus/></button>
        </div>
      </div>
      {copy&&<button className="textlink freshStudy" onClick={demo}><Plus/>Start a fresh Option 1 study</button>}
      {!!roots.length&&<section className="projectList"><h2>Saved projects</h2>
        {roots.map(row=><button key={row.project} onClick={()=>choose(row.project)}>
          {row.kind==='development'?<Map/>:<House/>}<span><strong>{row.title}</strong>
          <small>{row===copy&&'Detailed plans · '}{row.kind==='development'?'Development · '+row.children.length+' linked':'Standalone house'} · Revision {row.rev}</small></span><ChevronRight/>
        </button>)}
      </section>}
      <section className="houseLibrary" aria-label="Baker James Farm home designs">
        <div><h2>Home designs</h2><a href="https://bakerjamesfarm.com/developer/homes/" target="_blank" rel="noreferrer">Baker James Farm originals <ArrowRight/></a></div>
        <p>Start a standalone study from an exterior watercolor. The proposed dimensions below exclude the porch. Use the ground floor plan for overall depth.</p>
        <div className="houseGrid">
          {farmHouses.map(c=><button key={c.id} onClick={()=>startDesign(c)}>
            <img src={c.image} alt={c.alt} width="768" height="512"/>
            <span><strong>{c.name}</strong><small>{c.dimensions.width/12} × {c.dimensions.depth/12} ft</small></span>
            <small>{c.material}</small>
          </button>)}
        </div>
      </section>
      {busy&&<p role="status">Opening project…</p>}
    </div>
  </main>;
}

export function PlanBar({leave,busy,dirty,rev,undo,redo,save,history,backup,inputs}){
  return <header className="topbar planBar" inert={busy}>
    <button onClick={leave}><FolderOpen/>All projects</button>
    <span className="planStatus">{dirty?'Unsaved changes':rev?'Revision '+rev:'Preview'}</span>
    {inputs}
    <div className="topActions">
      <button className="icon" aria-label="Undo" disabled={!undo} onClick={undo}><Undo2/></button>
      <button className="icon" aria-label="Redo" disabled={!redo} onClick={redo}><Redo2/></button>
      <button className="icon" aria-label="History" title="Revision history" onClick={history}><History/></button>
      <button className="icon" aria-label="Download development" title="Download development" onClick={backup}><Download/></button>
      <button className="primary save" aria-label="Save revision" onClick={save}><Save/>Save<span> revision</span></button>
    </div>
  </header>;
}
