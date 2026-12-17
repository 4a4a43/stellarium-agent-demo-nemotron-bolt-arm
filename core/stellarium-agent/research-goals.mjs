import {resolvedViewOnly,isViewHelp} from './view-intent.mjs';
import {requestsZoomOut,NATIVE_MIN_FOV_DEG} from './camera.mjs';
import {planQuestion} from './questions.mjs';
import {discoveryTarget} from './discovery-catalog.mjs';
// Recognized presentation goals supplement the local model; they are completion
// requirements, not scientific answers or a claim of unrestricted NLP.
export function researchGoals(prompt){
  if(resolvedViewOnly(prompt)||isViewHelp(prompt))return {targets:[],properties:false,closeUp:false,locate:false};
  const plan=planQuestion(prompt),text=prompt||'';
  const closeUp=/\b(zoom(?:ed|ing)?|close[ -]?up|rings)\b|\bfill\b.*\b(view|viewport|screen|panel|frame)\b/i.test(text)&&!(requestsZoomOut(text)||/\b(?:don't|do not|without)\s+(?:zoom|zooming)\b/i.test(text));
  const properties=closeUp||/\b(propert(?:y|ies)|specs|characteristics|display (?:its|their|the) (?:details|facts))\b/i.test(text);
  const nativeMaximum=closeUp&&/\b(?:absolute|native|stellarium(?:'s)?)\s+(?:maximum|max)(?:\s+zoom)?\b|\b(?:scroll|mouse[ -]?wheel)\s+(?:zoom\s+)?limit\b/i.test(text);
  const locate=/\b(find|show|display|locate|center|centre|see)\b|\b(?:go|got|navigate)\s+to\b|\bpoint\s+(?:at|to)\b/i.test(text);
  return {targets:properties||closeUp||locate?plan.ids:[],properties,closeUp,locate:locate||closeUp,...(closeUp?{zoomMode:nativeMaximum?'native-maximum':'fill'}:{})};
}
export function closeUpFraming(facts,mode='context'){
  if(!['context','fill','native-maximum'].includes(mode))throw Error('Unknown object framing mode.');
  if(discoveryTarget(facts.name||''))return {fov:1,mode,resolved:false,reason:'Position view only: this catalog addition supplies no measured surface or planetary angular diameter. Display defaults are not physical measurements.'};
  const diameter=facts['size-dd'];
  if(mode==='native-maximum')return {fov:NATIVE_MIN_FOV_DEG,mode,resolved:false,reason:'Explicit native maximum zoom: the same 0.001389° field-of-view floor as the mouse wheel. This can crop extended objects; it does not imply a measured or resolved stellar surface.'};
  if(mode==='fill'){
    if(typeof facts.type==='string'&&/star/i.test(facts.type)&&!/(cluster|nebula|galaxy)/i.test(facts['object-type']||''))return {fov:NATIVE_MIN_FOV_DEG,mode,resolved:false,reason:'Stars remain unresolved point sources. The viewer reaches its native zoom limit, but cannot show a measured stellar surface.'};
    if(!Number.isFinite(diameter)||diameter<=0)return {fov:1,mode,resolved:false,reason:'Native angular diameter is unavailable. A bounded closer view is shown; object size and viewport fill cannot be verified.'};
    const requested=diameter*1.8,fov=Math.max(NATIVE_MIN_FOV_DEG,Math.min(120,requested));
    return {fov,mode,angularDiameterDeg:diameter,approximateDiameterFraction:diameter/fov,limitedByNativeRange:fov!==requested,resolved:true,reason:fov!==requested?'The requested object framing reaches the native field-of-view limit. The object may appear smaller than the reference, or may not fit if it exceeds the widest view.':'Frame approximately 1.8 native angular diameters across: the complete object spans about 56% of the field, matching the reference close-up. Apparent detail and phase come from Stellarium, not a new observation.'};
  }
  if(typeof facts.type==='string'&&/star/i.test(facts.type)&&!/(cluster|nebula|galaxy)/i.test(facts['object-type']||''))return {fov:2,resolved:false,reason:'Stars remain unresolved points in this planetarium view; zooming does not reveal a measured stellar surface.'};
  if(!Number.isFinite(diameter)||diameter<=0)return {fov:1,resolved:false,reason:'No positive native angular diameter is available. This is a bounded closer view, not a guarantee of resolved physical detail.'};
  return {fov:Math.max(.1,Math.min(120,diameter*5)),angularDiameterDeg:diameter,resolved:true,reason:'Frame approximately five native angular diameters across, within the validated 0.1–120° field-of-view limits. Apparent detail depends on native rendering and viewing geometry.'};
}
