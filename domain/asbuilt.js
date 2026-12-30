import { modelLabels, modelTypes, validateModel } from './model.js';
import { appendField } from './field.js';

// Only linear measurements use inches. Pitch is a ratio. Risers and
// quantities are integer counts and have their own review procedures.
export function dimensionOptions(model) {
  validateModel(model);
  return Object.entries(modelTypes).flatMap(([collection,fields]) => {
    const keys = Object.keys(fields).filter(k => fields[k].type === 'number' && k !== 'pitch');
    return model[collection].map(row => ({
      id:row.id, collection, label:modelLabels[collection],
      name:row.name || [row.type,row.level].filter(Boolean).join(' · '),
      dimensions:keys.map(key => ({key,label:fields[key].label,value:row[key]}))
    }));
  });
}

// Compare decimals as entered, without a floating-point tolerance allowance.
// Use a common power of ten for the model's serialized number and both readings.
function exactDifference(target, observed, tolerance) {
  const parts = [target, observed, tolerance].map(n => {
    const [mantissa,exp='0'] = String(n).toLowerCase().split('e');
    const [whole,frac=''] = mantissa.split('.');
    return {coefficient:BigInt(whole+frac), power:Number(exp)-frac.length};
  });
  const power = Math.min(0,...parts.map(p=>p.power));
  const [base,value,limit] = parts.map(p=>p.coefficient*10n**BigInt(p.power-power));
  const change = value-base;
  const digits = String(change<0n ? -change : change).padStart(1-power,'0');
  const amount = power ? (digits.slice(0,power)+'.'+digits.slice(power)).replace(/0+$/,'').replace(/\.$/,'') : digits;
  return {difference:(change>0n?'+':change<0n?'-':'')+amount, outside:change>limit || change< -limit};
}
const decimal = input => {
  if (!['string','number'].includes(typeof input)) return null;
  const raw=String(input).trim();
  if (!/^[+-]?(?:\d{1,7}(?:\.\d{1,6})?|\.\d{1,6})$/.test(raw)) return null;
  const n=Number(raw);
  return Math.abs(n)<=1000000?n:null;
};
export function compareDimension(model, input) {
  const item=dimensionOptions(model).find(c=>c.id===input.id);
  const dim=item?.dimensions.find(d=>d.key===input.key);
  const unmeasured=reason=>({state:'unmeasured',reason,approval:false});
  if (!dim) return unmeasured('Choose a component and a linear dimension.');
  if (!Number.isFinite(dim.value)) return unmeasured('This dimension has no value in the current building.');
  const observed=decimal(input.observed), tolerance=decimal(input.tolerance);
  if (observed===null || tolerance===null || tolerance<0) return unmeasured('Enter both readings in decimal inches, with a nonnegative tolerance and up to six decimal places.');
  if (observed<0 && !['x','y','z','base'].includes(dim.key)) return unmeasured('This dimension cannot be negative.');
  const {difference,outside}=exactDifference(dim.value,observed,tolerance);
  return {state:outside?'outside':'within',id:item.id,collection:item.collection,key:dim.key,
    label:dim.label,target:dim.value,observed,tolerance,difference,approval:false};
}
export function appendAsBuilt(model,field,hash,input) {
  const result=compareDimension(model,input);
  if (result.state==='unmeasured') throw Error(result.reason);
  if (![input.by,input.reference].every(s=>typeof s==='string'&&s.trim()&&!/[\r\n]/.test(s))) throw Error('Provide the measurer and an external reference.');
  if (!input.date) throw Error('Enter the measurement date.');
  const issue=result.state==='outside';
  const title=result.id+' · '+result.label+(issue?' discrepancy':' as-built review');
  const note=[
    result.collection+'.'+result.id+'.'+result.key+' · '+result.label,
    'Model '+result.target+' in · Observed '+result.observed+' in · Difference '+result.difference+' in',
    (issue?'Outside':'Within')+' entered tolerance ±'+result.tolerance+' in. Review required. No acceptance recorded.',
    'Measured by '+input.by.trim()+' on '+input.date,
    'Design '+hash
  ].join('\n');
  return appendField(field,hash,{kind:issue?'issue':'asbuilt',status:'open',title,note,
    owner:input.by.trim(),reference:input.reference.trim(),date:input.date});
}
