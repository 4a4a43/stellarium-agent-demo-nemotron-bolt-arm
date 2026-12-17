import specs from './control-specs.json' with {type:'json'};
export const CONTROL_SPECS=specs;
export function controlEqual(expected,actual){
  if(Array.isArray(expected)){if(typeof actual==='string'){try{actual=JSON.parse(actual);}catch{return false;}}return Array.isArray(actual)&&expected.length===actual.length&&expected.every((v,i)=>controlEqual(v,actual[i]));}
  return typeof expected==='number'?Number.isFinite(actual)&&Math.abs(actual-expected)<=1e-5*Math.max(1,Math.abs(expected)):actual===expected;
}
export function validateArguments(value,schema){
  if(schema.anyOf){if(!schema.anyOf.some(s=>{try{validateArguments(value,s);return true;}catch{return false;}}))throw Error('Value does not match an allowed type.');return;}
  if(schema.enum&&!schema.enum.includes(value))throw Error('Choose an installed option.');
  if(schema.type==='object'){
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Expected an arguments object.');
    if(Object.keys(value).some(k=>!Object.hasOwn(schema.properties,k))||(schema.required||[]).some(k=>!Object.hasOwn(value,k)))throw Error('Unexpected or missing tool arguments.');
    for(const [k,v] of Object.entries(value))validateArguments(v,schema.properties[k]);
  }else if(schema.type==='string'){
    if(typeof value!=='string'||value.length<(schema.minLength??0)||value.length>(schema.maxLength??120)||/[\x00-\x1f\x7f]/.test(value))throw Error('Invalid bounded text argument.');
  }else if(schema.type==='boolean'){if(typeof value!=='boolean')throw Error('Expected true or false.');}
  else if(schema.type==='array'){
    if(!Array.isArray(value)||value.length<(schema.minItems??0)||value.length>(schema.maxItems??16))throw Error('Invalid array length.');for(const v of value)validateArguments(v,schema.items);
  }else if(schema.type==='number'||schema.type==='integer'){
    if(!Number.isFinite(value)||(schema.type==='integer'&&!Number.isInteger(value))||value<(schema.minimum??-Infinity)||value>(schema.maximum??Infinity))throw Error('Numeric value is outside the control limits.');
  }else throw Error('Unsupported tool schema.');
}
export const objectSchema=(properties={},required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
export const textSchema={type:'string',minLength:1,maxLength:120};
