// BF-ENGINE. Accept only reviewed, unit-specific form cells. A blank is
// unknown. Numerical limits, relationships and calculations stay in Blood.
import {coord,currentModel,withCoord} from './contract.js';
import {patchModel} from './model.js';
import {addEngineeringRow,checkTransfers,loadPath,engineeringDraft,engineeringSchema,validateEngineering} from './engineering.js';

const modelKinds=['members','footings'];
const worksheetKinds=['beams','thermal','power','water','utilities'];
const requireValue=(condition,message)=>{if(!condition)throw Error(message)};
const clean=s=>typeof s==='string'&&s.length<=160&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(s);

function rows(d,kind){
  requireValue(d.kind!=='development','Open a house to enter a schedule.');
  if(modelKinds.includes(kind))return currentModel(d)[kind];
  requireValue(worksheetKinds.includes(kind),'Choose a supported schedule.');
  return coord(d).engineering[kind];
}

// An upstream edit can change a reaction without touching the receiving
// row. Keep the original stamp shape for cases with no transfer. Older
// entries lacking the upstream snapshot will require another comparison.
export function scheduleSnapshot(d,kind,target){
  const list=rows(d,kind),row=list.find(r=>r.id===target);
  if(!row)return null;
  const section=row=>({row,member:row.member?currentModel(d).members.find(m=>m.id===row.member)??null:null});
  const snapshot=section(row);
  if(kind==='beams'&&row.from)snapshot.upstream=loadPath(list,row).slice(1).map(section);
  return structuredClone(snapshot);
}

function checkFields(raw,keys){
  requireValue(raw&&[null,Object.prototype].includes(Object.getPrototypeOf(raw))&&
    Object.keys(raw).every(k=>keys.includes(k)&&clean(raw[k])),
    'Use only the text and dimension fields in the selected schedule.');
}

function decimal(value,label){
  const n=engineeringDraft(value,false);
  // Do not accept OCR exponent substitutions or infer units from text.
  requireValue(Number.isFinite(n)&&!/[Ee]/.test(value),'Enter a decimal value for '+label+' in the stated unit.');
  return n;
}

function size(d,kind,id,changes){
  if(kind==='members'){
    for(const beam of coord(d).engineering.beams){
      if(beam.member!==id)continue;
      requireValue((beam.b===null||beam.b===changes.width)&&(beam.h===null||beam.h===changes.depth),
        'Section conflicts with beam case '+beam.id+'. Reconcile the linked dimensions.');
    }
  }
  return withCoord(d,{model:patchModel(currentModel(d),{collection:kind,id,changes})});
}

function linkBeam(d,{member,b,h}){
  const part=currentModel(d).members.find(m=>m.id===member);
  requireValue(part,'Choose a framing ID in this house.');
  requireValue((b===null)===(h===null),'Enter both actual section dimensions or leave both unknown.');
  if(b===null)return d;
  requireValue((part.width===null||part.width===b)&&(part.depth===null||part.depth===h),
    'The supplied section conflicts with '+member+'. Check the framing schedule.');
  return size(d,'members',member,{width:b,depth:h});
}

function worksheet(d,kind,target,raw,source){
  const fields=engineeringSchema[kind].fields;
  const keys=Object.keys(fields).filter(k=>k!=='source');
  checkFields(raw,keys);
  requireValue(raw.name?.trim(),'Enter the schedule row label.');
  const e=coord(d).engineering;
  const next=target===''?addEngineeringRow(e,kind):e;
  const old=target===''?next[kind].at(-1):next[kind].find(r=>r.id===target);
  requireValue(old,'Choose an existing schedule row or add one.');
  const row={id:old.id,source};
  let entered=false;
  for(const k of keys){
    const field=fields[k],value=raw[k]?.trim()??'';
    // A partial scan must not wipe an old measurement or transfer link.
    // Do not copy undocumented cells under a new source reference either.
    requireValue(value||old[k]==null||old[k]==='','Confirm the saved value for '+field.label+' before replacing this row.');
    if(field.text)row[k]=value;
    else if(!value)row[k]=null;
    else{
      row[k]=decimal(value,field.label);
      entered=true;
    }
  }
  requireValue(entered,'Enter at least one measured or design value.');
  // A revised calculation can confirm the same values on the same row.
  // Still refuse a second copy of that row under another identifier.
  requireValue(!e[kind].some(other=>other.id!==target&&keys.every(k=>row[k]===(other[k]===undefined?'':other[k]))),
    'An identical row is already in the schedule.');
  const engineering=validateEngineering({...next,[kind]:next[kind].map(r=>r===old?row:r)});
  if(kind==='beams')checkTransfers(engineering.beams,row.id);
  const updated=withCoord(d,{engineering});
  return row.member?linkBeam(updated,row):updated;
}

// BF-MODEL. Model dimensions and footing bases above the floor are in
// inches. Do not reuse a surveyed elevation or a nominal trade size here.
export function applySchedule(d,kind,target,raw,source){
  const list=rows(d,kind);
  requireValue(clean(source)&&source.trim(),'Identify the source sheet or calculation.');
  if(!modelKinds.includes(kind))return worksheet(d,kind,target,raw,source.trim());
  const item=list.find(r=>r.id===target);
  requireValue(item,'Choose an existing object from this house.');
  const keys=kind==='members'?['width','depth']:['width','depth','base'];
  checkFields(raw,keys);
  const changes=Object.fromEntries(keys.map(k=>[k,decimal(raw[k]??'',k)]));
  // A source can also document a dimension already in the draft.
  return size(d,kind,target,changes);
}
