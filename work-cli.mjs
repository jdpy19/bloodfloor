// Shared command dispatch for the dependency-free kit. Reduced agent packets
// are sufficient for geometry and proposals. Other disciplines need originals.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { starter, validate, propose, delta, basis, policy, tasks } from './domain/project.js';
import { standardsReview } from './domain/standards.js';
import { verifier } from './domain/verify.js';
import { blood, text, vector, outText, render as renderText } from './domain/blood.js';
import { showcase, svgFile } from './drawings/deliver.js';
import { dxf } from './drawings/cad.js';
import { ifc } from './drawings/bim.js';
import { canonical, coord, currentModel, withCoord } from './domain/contract.js';
import { checkProject, publicReview } from './domain/review.js';
import { previewProposal, matchesRevision } from './domain/proposals.js';
import { documentSet } from './drawings/documents.js';
import { modelDxf } from './drawings/model-cad.js';
import { gallery } from './drawings/gallery.js';
import { fieldHandover } from './domain/field.js';

export const commands = outText(512,blood().cli_commands)[1].split('\n');
const usage=full=>renderText((p,n)=>blood().cli_help(full,p,n),4096);
export const workHelp=usage(false);
const help=usage(true);

export function restoreAgent(input, d) {
  const packet={custom:input.custom,present:!!input.building};
  if(input.custom!==true&&input.building!==undefined){
    packet.building=canonical(input.building);
    packet.template=canonical(currentModel(d));
  }
  const action=text(JSON.stringify(packet),blood().cli_agent);
  requireValue(action>=0,['','Invalid custom model flag','Missing edited building. Download current Agent input.',
    'Agent building disagrees with template. Download current Agent input.'][-action]);
  return action ? validate(withCoord(d,{model:input.building})) : d;
}

function envelope(edit,id,legacy=false) {
  const shape=blood().cli_edit(Object.hasOwn(edit,'changes'),Object.hasOwn(edit,'objects'),
    Object.keys(edit).length,legacy,matchesRevision(edit,id));
  requireValue(shape>=0,['','Use either changes or objects',
    'Stale or malformed proposal. Check project, base and design against the current draft.',
    'Stale or malformed proposal. Check project, base and design against current Agent input.'][-shape]);
  if (shape===0) return {...id,changes:edit};
  if (shape===1) return {...id,...edit};
  return shape===4 ? edit.changes : edit;
}

// BF-AGENT. The host resolves streams and renders the selected payload.
// Blood controls command scope, conflict filters, gates and exit disposition.
const route=(action,n,agent=false)=>text(action,(p,m)=>blood().cli_route(p,m,n,agent));
function decision(kind,agent,strict,checks,metadata){
  const packet=JSON.stringify({checks,...metadata});
  return text(packet,(p,n)=>JSON.parse(renderText((q,m)=>blood().cli_report(kind,agent,strict,p,n,q,m))));
}
function json(data) {
  return JSON.stringify(data, null, 2) + '\n';
}
export async function coordinate(command, { d, id, agent }, verify, strict, edit) {
  const kind=route(command,-1,agent);
  requireValue(kind>=0,'Use a private backup for this command. Agent input omits project evidence and criteria.');
  requireValue(kind,'Unknown command');
  const report = checkProject(d, id.design, verify);
  const { checks, policy, note } = report;
  if (kind===8) {
    const proposal = envelope(edit, id);
    // The studio's canonical digest includes data withheld from Agent input.
    // Validate the envelope first, preview a local copy, then return the
    // original identity for authoritative re-evaluation in the studio.
    const local = agent ? { ...proposal, design: await basis(d) } : proposal;
    const preview = await previewProposal(d, id.project, id.base, local, verify);
    const {blocked,diagnostics}=decision(kind,agent,strict,preview.result.checks,{
      diff:preview.changes,effects:preview.effects,before:report.summary,after:preview.result.summary
    });
    return {out:json(canonical(proposal)),diagnostics:json(diagnostics),blocked};
  }
  const refs=kind===1 ? standardsReview(report) : null;
  const model=currentModel(d);
  const {blocked,data,name,scope,released}=decision(kind,agent,strict,checks,{
    unmapped:!!refs?.unmapped.length,policy,note,gates:report.gates,name:d.name,model:report.model,
    modelVersion:model.version,custom:!!d.work?.model,jurisdiction:report.code.jurisdiction,code:report.code,eng:report.eng
  });
  if (refs) return {out:json({...id,...refs}),blocked};
  if (kind===11) return {out:json({...id,scope,...publicReview(report),released}),blocked};
  if (kind===9) return {out:documentSet(model,{name,revision:'draft',hash:id.design}),blocked};
  if (kind===12) return {out:fieldHandover(coord(d).field,id.design),blocked};
  if (kind===13 || kind===14) return {out:(kind===13?modelDxf:gallery)(model),blocked};
  return {out:json({...id,...data}),blocked};
}

function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}
function readJSON(arg, stdin) {
  const text = arg.trimStart().startsWith('{') ? arg : arg === '-' ? stdin() : readFileSync(arg, 'utf8');
  // A native parse error may include part of the private project in stderr.
  let value;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw Error('Invalid JSON. Expected a JSON object.');
  }
  requireValue(value && typeof value === 'object' && !Array.isArray(value), 'Expected a JSON object');
  return value;
}

async function source(input, options) {
  // BF-AGENT. Check scope before accepting a reduced building packet.
  requireValue(input.kind!=='development','Open a house in the development and export that house for this command.');
  const agent = Object.hasOwn(input, 'model');
  // BF-AGENT. A reduced input omits the house pin. Recheck mapped offices
  // in the private project when applying a proposed edit.
  const office = input.jurisdiction ?? 'Unconfirmed';
  let d = validate(agent ? {
    ...starter('Fieldwork draft', false), p: input.model,
    jurisdiction: typeof office === 'string' && text(office, blood().rule_office) === 3 ? 'Unconfirmed' : office
  } : input);
  if (agent) d = restoreAgent(input, d);
  // Only the originating studio knows the private design metadata behind an Agent input hash.
  const project = agent ? input.project : options.project ?? 'sample';
  const base = agent ? input.base : Number(options.base ?? 0);
  const design = agent ? input.design : await basis(d);
  const issue=text(JSON.stringify([project,base,design,!agent||input.policy===policy,options.project,options.base]),blood().cli_identity);
  requireValue(!issue,['','Invalid project ID','Invalid base revision','Invalid design digest',
    'Different check policy. Download current Agent input.','Project or base revision mismatch'][issue]);
  return { d, agent, id: { project, base, design } };
}

function render(kind, d, sheet) {
  if (kind===22) return showcase(d, 'draft');
  if (kind===24) return dxf(d.p);
  if (kind===25) return ifc(d.p);
  const {index,choices}=text(sheet,(p,n)=>JSON.parse(renderText((o,k)=>blood().cli_sheet(p,n,o,k),128)));
  requireValue(index>=0,'Choose a sheet ID from '+choices);
  return svgFile(d,'draft',index);
}

async function dispatch(argv, stdin) {
  const { values, positionals: [command, ...args] } = parseArgs({
    args: argv, allowPositionals: true, options: {
      strict: {type: 'boolean'}, project: {type: 'string'}, base: {type: 'string'},
      help: {type: 'boolean', short: 'h'}
    }
  });
  const flags=[+!!values.help,+(values.project!==undefined),+(values.base!==undefined),+!!values.strict,
    args.filter(v=>v==='-').length];
  const {kind,index,error}=text(command??'',(p,n)=>text(args[0]?.slice(0,24)??'',(q,m)=>vector(flags,(a,b)=>
    JSON.parse(renderText((o,k)=>blood().cli_request(p,n,q,m,args.length,a,b,o,k),128)))));
  if(kind===30)return {out:help+'\n'};
  if(kind===31)return {out:json(starter())};
  requireValue(kind>0,error||help);
  const [file,other]=args.slice(index);
  const input=await source(readJSON(file,stdin),values),{d,agent,id}=input;
  const plan=JSON.parse(renderText((o,k)=>blood().cli_mode(kind,!!d.work,!!d.work?.model,o,k),128));
  requireValue(plan.allowed,'Template export is disabled for edited buildings. Use drawings generate.');
  const verify=verifier();
  if(plan.command)return coordinate(plan.command,input,verify,!!values.strict,plan.edit?readJSON(other,stdin):null);
  const report=plan.coordinated?publicReview(checkProject(d,id.design,verify)):verify(d,id.design);
  if (kind===20) {
    const {blocked,evidence}=decision(kind,agent,values.strict,report.checks,{tasks,records:d.records,design:id.design});
    return {out:json({...id,...report,evidence}),blocked};
  }
  requireValue(report.lot.valid, 'Invalid parcel geometry. Run verify for details.');
  if (kind===21) {
    const changes = envelope(readJSON(other, stdin),id,true);
    const next = propose(d, changes);
    const diff = delta(d, next);
    requireValue(diff.length, 'Proposal makes no changes');
    const after = verify(next,await basis(next));
    const {blocked,diagnostics}=decision(kind,agent,values.strict,after.checks,{diff,before:report,after});
    return {out:json({...id,changes}),diagnostics:json(diagnostics),blocked};
  }
  return {out:render(kind,d,other),blocked:decision(kind,agent,values.strict,report.checks).blocked};
}

// Keep stream I/O in the executable. The dispatcher can run independently in
// an agent process without mutating global argv, exit status or output streams.
export async function runCli(argv, stdin) {
  try {
    const result = await dispatch(argv, stdin);
    return { stdout: result.out, stderr: result.diagnostics ?? '', status: result.blocked ? 1 : 0 };
  } catch (error) {
    return { stdout: '', stderr: 'Fieldwork: ' + error.message + '\n', status: 2 };
  }
}
