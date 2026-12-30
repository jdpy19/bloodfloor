import {blood,text,outText,render} from './blood.js';
import {modelLabels,modelTypes,validateModel} from './model.js';
import {appendField} from './field.js';

// BF-FIELD. Blood selects the measurable fields. Keep the model's label
// and field order so existing measurements continue to address the same key.
export function dimensionOptions(model) {
  validateModel(model);
  const groups=Object.entries(modelTypes).map(([kind,fields])=>[
    kind,modelLabels[kind],Object.entries(fields).map(([key,field])=>[key,field.label]),model[kind]
  ]);
  const data=JSON.stringify(groups,(_,v)=>Object.is(v,-0)?[0]:v);
  return JSON.parse(text(data,(p,n)=>render((o,m)=>blood().field_options(p,n,o,m))));
}

const states=['within','outside'];
const reasons=['Choose a component and a linear dimension.','This dimension has no value in the current building.',
  'Enter both readings in decimal inches, with a nonnegative tolerance and up to six decimal places.','This dimension cannot be negative.'];
const scalar=v=>['string','number'].includes(typeof v)?String(v).trim():'';
export function measurement(model,input){
  const choices=dimensionOptions(model);
  return {choices,comparison:compareSelected(choices,input)};
}
export function compareDimension(model,input) {
  return compareSelected(dimensionOptions(model),input);
}
function compareSelected(choices,input){
  const item=choices.find(c=>c.id===input.id);
  const dim=item?.dimensions.find(d=>d.key===input.key);
  const observed=scalar(input.observed),tolerance=scalar(input.tolerance);
  const [code,difference]=text(dim?.key??'',(k,l)=>text(String(dim?.value??''),(a,n)=>
    text(observed,(b,m)=>text(tolerance,(c,j)=>outText(344,(o,z)=>blood().field_compare(k,l,a,n,b,m,c,j,o,z))))));
  const approval=!!blood().rule_release();
  if(!states[code])return {state:'unmeasured',reason:reasons[code-2],approval};
  return {state:states[code],id:item.id,collection:item.collection,key:dim.key,label:dim.label,
    target:dim.value,observed:Number(observed),tolerance:Number(tolerance),difference,approval};
}
const label=v=>typeof v==='string'&&v.trim()?v:'';
export function appendAsBuilt(model,field,hash,input) {
  const result=compareDimension(model,input);
  if(result.reason)throw Error(result.reason);
  const [error,ticket]=text(label(input.by),(a,n)=>text(label(input.reference),(b,m)=>
    outText(16,(o,z)=>blood().field_ticket(states.indexOf(result.state),a,n,b,m,!!input.date,o,z))));
  if(error)throw Error([null,'Provide the measurer and an external reference.','Enter the measurement date.'][error]);
  const data=JSON.stringify({result,ticket,owner:input.by.trim(),reference:input.reference.trim(),date:input.date,hash});
  const patch=JSON.parse(text(data,(p,n)=>render((o,m)=>blood().field_note(p,n,o,m),1024)));
  return appendField(field,hash,patch);
}
