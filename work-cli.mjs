// Shared command dispatch for the dependency-free kit. Reduced agent packets
// are sufficient for geometry and proposals. Other disciplines need originals.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { starter, validate, propose, delta, basis, policy, recordState, tasks } from './domain/project.js';
import { standardsReview } from './domain/standards.js';
import { load, verdicts } from './domain/verify.js';
import { blood } from './domain/blood.js';
import { drawings, showcase, svgFile } from './drawings/deliver.js';
import { dxf } from './drawings/cad.js';
import { ifc } from './drawings/bim.js';
import { canonical, coord, currentModel, withCoord } from './domain/contract.js';
import { checkProject, counts, publicReview } from './domain/review.js';
import { previewProposal } from './domain/proposals.js';
import { documentSet } from './drawings/documents.js';
import { modelDxf } from './drawings/model-cad.js';
import { gallery } from './drawings/gallery.js';
import { fieldHandover } from './domain/field.js';

export const commands = [
  'standards review', 'model validate', 'codes verify', 'structural analyze', 'systems analyze',
  'civil analyze', 'clashes detect', 'proposal create', 'drawings generate',
  'permit review', 'release check', 'field export', 'drawings dxf', 'drawings gallery'
];
export const workHelp = `  node cli.mjs standards review house.json [--strict]
  node cli.mjs model validate house.json
  node cli.mjs codes verify house.json [--strict]
  node cli.mjs structural analyze house.json
  node cli.mjs systems analyze house.json
  node cli.mjs civil analyze house.json
  node cli.mjs clashes detect house.json
  node cli.mjs proposal create agent-input.json '{"objects":[{"collection":"levels","id":"L1","changes":{"name":"Entry"}}]}' > patch.json
  node cli.mjs drawings generate house.json > model.html
  node cli.mjs drawings dxf house.json > model.dxf
  node cli.mjs drawings gallery house.json > gallery.html
  node cli.mjs permit review house.json
  node cli.mjs release check house.json
  node cli.mjs field export house.json > private-field.html

Model, clashes, drawings and proposals also accept reduced Agent input.
For other new commands supply a trusted private project backup.
Agent identity is echoed, not independently verified. Check proposals in Studio.
Proposal input can be parameter edits, {"changes":{...}}, {"objects":[...]},
or a complete proposal with project, base and design. Diff goes to stderr.
JSON checks return 1 for conflicts. --strict returns 1 for any unresolved check
in scope. Release stays nonzero while authorization or records are outstanding.
HTML exports are preliminary. Keep field data private and originals separate.`;

export function restoreAgent(input, d) {
  if (input.custom !== undefined && typeof input.custom !== 'boolean') throw Error('Invalid custom model flag');
  if (input.custom) {
    if (!input.building) throw Error('Missing edited building. Download current Agent input.');
    return validate(withCoord(d, { model: input.building }));
  }
  if (input.building !== undefined &&
      JSON.stringify(canonical(input.building)) !== JSON.stringify(canonical(currentModel(d)))) {
    throw Error('Agent building disagrees with template. Download current Agent input.');
  }
  return d;
}

function envelope(edit, id) {
  const has = key => Object.hasOwn(edit, key);
  if (!has('changes') && !has('objects')) return { ...id, changes: edit };
  if (has('changes') === has('objects')) throw Error('Use either changes or objects');
  if (Object.keys(edit).length === 1) return { ...id, ...edit };
  if (Object.keys(edit).length !== 4 || !Object.keys(id).every(k => edit[k] === id[k])) {
    throw Error('Stale or malformed proposal. Check project, base and design against the current draft.');
  }
  return edit;
}

function failed(checks, strict) {
  return checks.some(c => blood().rule_blocks(verdicts.indexOf(c.state), strict));
}
function json(data) {
  return JSON.stringify(data, null, 2) + '\n';
}
export async function coordinate(command, { d, id, agent }, verify, strict, edit) {
  if (agent && !['model validate','clashes detect','drawings generate','drawings dxf','drawings gallery','proposal create'].includes(command)) {
    throw Error('Use a private backup for this command. Agent input omits project evidence and criteria.');
  }
  const scope = agent ? 'Reduced agent input. Identity supplied by caller. Private records omitted.' : 'Project backup';
  const report = checkProject(d, id.design, verify);
  const { checks, policy, note } = report;
  if (command === 'proposal create') {
    const proposal = envelope(edit, id);
    // The studio's canonical digest includes data withheld from Agent input.
    // Validate the envelope first, preview a local copy, then return the
    // original identity for authoritative re-evaluation in the studio.
    const local = agent ? { ...proposal, design: await basis(d) } : proposal;
    const preview = await previewProposal(d, id.project, id.base, local, verify);
    const diagnostics = {
      scope, diff: preview.changes, effects: preview.effects,
      before: report.summary, after: preview.result.summary, approval: false
    };
    return {
      out: json(canonical(proposal)), diagnostics: json(diagnostics),
      blocked: strict && failed(preview.result.checks, true)
    };
  }
  if (command === 'drawings dxf' || command === 'drawings gallery') {
    return {out: (command==='drawings dxf'?modelDxf:gallery)(currentModel(d)),blocked:strict&&failed(checks,true)};
  }
  if (command === 'drawings generate' || command === 'field export') {
    return {
      out: command === 'drawings generate' ? documentSet(currentModel(d),{name:agent?'Agent preview':d.name,revision:'draft',hash:id.design}) : fieldHandover(coord(d).field, id.design),
      blocked: strict && failed(checks, true)
    };
  }
  if (command === 'standards review') {
    const result=standardsReview(report);
    return {out:json({...id,...result}),blocked:!!result.unmapped.length || failed(checks,strict)};
  }
  if (command === 'release check') {
    // The local CLI never has authority to release a project. Keep this
    // boundary explicit even if upstream reporting gains new states.
    return {
      out: json({ ...id, scope, ...publicReview(report), released: false }),
      blocked: true
    };
  }
  let selected, detail = {};
  switch (command) {
    case 'model validate':
      selected = checks.filter(c => c.area === 'model');
      detail = {
        modelVersion: currentModel(d).version, custom: !!d.work?.model,
        quantities: report.model.quantities, flights: report.model.flights, footprint: report.model.footprint
      };
      break;
    case 'clashes detect':
      selected = checks.filter(c => c.area === 'model' || c.key === 'easements' || c.key === 'boundary');
      detail = { conflicts: selected.filter(c => c.state === 'fail').map(c => c.id) };
      break;
    case 'codes verify':
      selected = checks.filter(c => c.area === 'code' || c.area === 'concept');
      detail = { jurisdiction: d.jurisdiction, inScope: report.code.scope, reviewed: report.code.reviewed };
      break;
    case 'permit review':
      selected = checks.filter(c => c.area === 'code' || c.area === 'plans' || c.area === 'reviews');
      detail = { jurisdiction: d.jurisdiction, gates: report.gates.slice(0, 2) };
      break;
    case 'structural analyze':
    case 'systems analyze':
    case 'civil analyze': {
      const accepts = c => command === 'structural analyze' ? c.key === 'beams'
        : command === 'systems analyze' ? ['thermal','power','water'].includes(c.key)
        : c.area === 'civil';
      selected = checks.filter(accepts);
      const keys = new Set(selected.map(c => c.key));
      detail = { results: Object.fromEntries(Object.entries(report.eng.results).filter(([,r]) => keys.has(r.key))) };
      if (command === 'civil analyze') Object.assign(detail, { site: report.eng.site, totals: report.eng.summary });
      break;
    }
    default: throw Error('Unknown command');
  }
  const pending = strict && detail.gates?.some(g => !blood().rule_ready(g.missing.length,g.blockers.length));
  return {
    out: json({ ...id, command, policy, scope, approval: false, allowedToBuild: false, note,
      summary: counts(selected), checks: selected, ...detail }),
    blocked: failed(selected, strict) || !!pending
  };
}

const help = `Fieldwork · local design review · Node 22+
${workHelp}

Legacy concept commands
  node cli.mjs sample > house.json
  node cli.mjs verify house.json [--strict]
  node cli.mjs propose agent-input.json '{"risers":16}' > patch.json
  node cli.mjs propose house.json changes.json [--project UUID --base N]
  node cli.mjs export html house.json > drawings.html
  node cli.mjs export svg house.json A101 > A101.svg
  node cli.mjs export dxf house.json > plan.dxf
  node cli.mjs export ifc house.json > house.ifc

Supply a project backup or Agent input. Use - for one JSON stream on stdin.
Agent input retains project, revision and draft identity but omits private records.
A raw backup defaults to sample revision 0. Use Agent input to target a saved draft.
Propose accepts parameter changes or a proposal to recheck against the input.
Exit 1 for failed verify checks or any unresolved check with --strict.
Exit 2 for invalid input or a mismatched proposal. No files are changed.`;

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
  const agent = Object.hasOwn(input, 'model');
  let d = validate(agent ? {
    ...starter('Fieldwork draft', false), p: input.model, jurisdiction: input.jurisdiction ?? 'Unconfirmed'
  } : input);
  if (agent) d = restoreAgent(input, d);
  // Only the originating studio knows the private design metadata behind an Agent input hash.
  const project = agent ? input.project : options.project ?? 'sample';
  const base = agent ? input.base : Number(options.base ?? 0);
  const design = agent ? input.design : await basis(d);
  requireValue(typeof project === 'string' && /^(sample|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(project), 'Invalid project ID');
  requireValue(Number.isSafeInteger(base) && base >= 0, 'Invalid base revision');
  requireValue(typeof design === 'string' && /^[0-9a-f]{64}$/.test(design), 'Invalid design digest');
  if (agent) requireValue(input.policy === policy, 'Different check policy. Download current Agent input.');
  if (options.project !== undefined) {
    requireValue(/^\d+$/.test(options.base) && options.project === project && Number(options.base) === base,
      'Project or base revision mismatch');
  }
  return { d, agent, id: { project, base, design } };
}

function changesFor(input, id) {
  if (!Object.hasOwn(input, 'changes')) return input;
  requireValue(Object.keys(input).length === 4 && Object.keys(id).every(k => input[k] === id[k]),
    'Stale or malformed proposal. Check project, base and design against current Agent input.');
  return input.changes;
}

function summary(report) {
  const states = {};
  for (const { id, state } of report.checks) (states[state] ??= []).push(id);
  return { riserInches: report.riser, runInches: report.run, states };
}

function render(format, d, sheet) {
  if (format === 'html') return showcase(d, 'draft');
  if (format === 'dxf') return dxf(d.p);
  if (format === 'ifc') return ifc(d.p);
  const ids = drawings(d.p).map(s => s.id);
  const i = ids.indexOf(sheet.toUpperCase());
  requireValue(i >= 0, 'Choose a sheet ID from ' + ids.join(', '));
  return svgFile(d, 'draft', i);
}

async function dispatch(argv, stdin) {
  const { values, positionals: [command, ...args] } = parseArgs({
    args: argv, allowPositionals: true, options: {
      strict: {type: 'boolean'}, project: {type: 'string'}, base: {type: 'string'},
      help: {type: 'boolean', short: 'h'}
    }
  });
  if (values.help || command === 'help') return { out: help + '\n' };
  requireValue((values.project === undefined) === (values.base === undefined), 'Use --project and --base together');
  if (command === 'sample' && !args.length && !Object.keys(values).length) return { out: json(starter()) };
  const action = [command,args[0]].join(' ');
  if (commands.includes(action)) {
    const creating = action === 'proposal create';
    requireValue(args.length === (creating ? 3 : 2), help);
    requireValue(args[1] !== '-' || args[2] !== '-', 'Only one JSON stream may use stdin');
    const input = await source(readJSON(args[1], stdin), values);
    const verify = await load(readFileSync(new URL('./public/fieldwork.wasm', import.meta.url)));
    return coordinate(action, input, verify, !!values.strict, creating ? readJSON(args[2], stdin) : null);
  }
  const format = command === 'export' ? args.shift() : undefined;
  requireValue((command === 'verify' && args.length === 1) ||
    (command === 'propose' && args.length === 2) ||
    (command === 'export' && ['html','svg','dxf','ifc'].includes(format) && args.length === (format === 'svg' ? 2 : 1)), help);
  requireValue(args[0] !== '-' || args[1] !== '-', 'Only one JSON stream may use stdin');
  const { d, agent, id } = await source(readJSON(args[0], stdin), values);
  const verify = await load(readFileSync(new URL('./public/fieldwork.wasm', import.meta.url)));
  if (d.work?.model) {
    requireValue(command !== 'export', 'Template export is disabled for edited buildings. Use drawings generate.');
    if (command === 'propose') {
      return coordinate('proposal create', {d, agent, id}, verify, !!values.strict, readJSON(args[1], stdin));
    }
  }
  const report = d.work && command === 'verify' ? publicReview(checkProject(d,id.design,verify)) : verify(d,id.design);
  if (command === 'verify') {
    const evidence = agent ? null : Object.fromEntries(tasks.map(key => [key, recordState(d, key, id.design)]));
    return { out: json({ ...id, ...report, evidence }), blocked: failed(report.checks, !!values.strict) };
  }
  requireValue(report.lot.valid, 'Invalid parcel geometry. Run verify for details.');
  if (command === 'propose') {
    const changes = changesFor(readJSON(args[1], stdin), id);
    const next = propose(d, changes);
    const diff = delta(d, next);
    requireValue(diff.length, 'Proposal makes no changes');
    const after = verify(next,await basis(next));
    return {
      out: json({ ...id, changes }),
      diagnostics: json({ diff, before: summary(report), after: summary(after) }),
      blocked: values.strict && failed(after.checks, true)
    };
  }
  return { out: render(format, d, args[1]), blocked: values.strict && failed(report.checks, true) };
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
