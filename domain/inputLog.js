// BF-INPUT. A source record documents a person's comparison. It conveys
// neither authority nor release. A stored attachment is checked separately
// against the owner's bucket. Unattached originals stay with the reviewer.
import {fieldDay,dateOK,validateAttachment} from './field.js';
import {engineeringSchema} from './engineering.js';

export const hasSurvey=d=>!!d.inputs?.some(i=>i.kind==='grades'||i.kind==='boundary');

export const disciplines=Object.freeze({
  boundary:'Surveyed boundary',grades:'Elevation triangles',members:'Framing section',
  footings:'Footing section',beams:'Beam design case',thermal:'Heating design',
  power:'Electrical supply',water:'Plumbing supply',utilities:'Gravity utility'
});
const labels={
  boundary:{grid:['Projected grid and units'],datum:['Vertical datum and benchmark'],east:['Origin easting','ft'],north:['Origin northing','ft'],points:['Easting, northing','ft']},
  grades:{points:['Easting, northing, existing Z, finished Z','ft']},
  members:{width:['Actual width','in'],depth:['Actual depth','in']},
  footings:{width:['Actual width','in'],depth:['Actual depth','in'],base:['Base relative to level','in']}
};
export const inputFields=kind=>Object.hasOwn(labels,kind)?labels[kind]:Object.fromEntries(
  Object.entries(engineeringSchema[kind].fields).filter(([key])=>key!=='source').map(([key,f])=>[key,[f.label,f.unit]]));
const plain=v=>v&&[Object.prototype,null].includes(Object.getPrototypeOf(v))&&typeof v==='object';
const clean=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(s);
const hash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const check=(v,message)=>{if(!v)throw Error(message)};
const keys=['kind','target','document','edition','sheet','page','reviewer','checked','method','digest','file','values','stamp'];
export function validateInputs(d){
  if(!Object.hasOwn(d,'inputs'))return;
  check(Array.isArray(d.inputs)&&d.inputs.length>0&&d.inputs.length<=256,'Keep 1 to 256 source entries.');
  const files=new Set();
  for(const i of d.inputs){
    check(plain(i)&&Object.keys(i).length===keys.length&&keys.every(k=>Object.hasOwn(i,k))&&
      typeof i.kind==='string'&&Object.hasOwn(disciplines,i.kind)&&(d.kind!=='development'||i.kind==='boundary')&&
      clean(i.target,1200)&&i.target.trim()&&hash(i.stamp),'Invalid source record or target.');
    check(clean(i.document,180)&&i.document.trim()&&clean(i.edition,40)&&i.edition.trim()&&clean(i.sheet,40)&&i.sheet.trim()&&
      Number.isInteger(i.page)&&i.page>0&&i.page<=5000,'Enter the source, edition, sheet and page (1–5000).');
    check(clean(i.reviewer,80)&&i.reviewer.trim()&&dateOK(i.checked)&&i.checked<=fieldDay(),
      'Identify the reviewer and use a valid review date through today.');
    check(i.method==='manual'?i.digest===null:['text','ocr'].includes(i.method)&&hash(i.digest),'Check the source method and file fingerprint.');
    if(i.file!==null){
      validateAttachment(i.file);
      check(i.file.digest===i.digest,'The stored original differs from the scanned source.');
      files.add(i.file.id);
    }
    const fields=inputFields(i.kind);
    check(plain(i.values)&&Object.keys(i.values).length>0&&Object.entries(i.values).every(([k,v])=>
      Object.hasOwn(fields,k)&&(k==='points'?typeof v==='string'&&v.length<=30000&&/^[0-9.,+\-\t \r\n]+$/.test(v):clean(v,160))),
    'Check the source fields and units.');
    if(i.kind==='boundary'||i.kind==='grades')
      check(Object.keys(fields).every(k=>i.values[k]?.trim()),'The survey reference needs every control field.');
  }
  check(files.size<=32,'Reuse an original document or keep up to 32 source files.');
}

export function restoreWithInputs(current,earlier){
  return current.inputs?{...earlier,inputs:current.inputs}:earlier;
}
