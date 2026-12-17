import { assertBox } from './images.mjs';
export const VISUAL_CLASSES=['spiral-like','smooth/elliptical-like','irregular/interacting-like','diffuse nebulosity','point-source dominated','mixed scene','uncertain'];
export const VISION_LIMITATION='Visual interpretation only; processed colors and resolution can obscure structure.';
export const visionSchema={type:'object',properties:{visualClass:{type:'string',enum:VISUAL_CLASSES},features:{type:'array',maxItems:3,items:{type:'object',properties:{description:{type:'string'},box:{type:'array',items:{type:'integer',minimum:0,maximum:1000},minItems:4,maxItems:4}},required:['description','box'],additionalProperties:false}},limitations:{type:'string',enum:[VISION_LIMITATION]}},required:['visualClass','features','limitations'],additionalProperties:false};
const physical=/\b(age|young|old|years?|redshift|light[ -]?years?|parsecs?|kiloparsecs?|megaparsecs?|solar mass|kelvin|hydrogen|oxygen|helium|carbon|nitrogen|molecul\w*|metallicity|abundance|composition|temperature|distance|rotation|velocity|discovered)\b/i;
function visibleText(text,max){if(typeof text!=='string'||!text.trim()||text.length>max||physical.test(text))throw Error('Vision output must contain bounded visible descriptions, without physical or catalog claims.');}
export function assertVisionResult(r){
  if(!r||!VISUAL_CLASSES.includes(r.visualClass)||!Array.isArray(r.features)||r.features.length>3||Object.keys(r).some(k=>!['visualClass','features','limitations'].includes(k)))throw Error('Invalid vision result schema.');
  if(r.limitations!==VISION_LIMITATION)throw Error('Vision limitation must use the approved visual-interpretation notice.');
  for(const f of r.features){if(!f||Object.keys(f).some(k=>!['description','box'].includes(k)))throw Error('Invalid feature schema.');visibleText(f.description,240);assertBox(f.box);}
  if(r.visualClass==='uncertain'&&r.features.length)throw Error('Uncertain results cannot claim localized features.');
  if(r.visualClass!=='uncertain'&&!r.features.length)throw Error('A visual interpretation needs at least one localized feature.');
  return r;
}
