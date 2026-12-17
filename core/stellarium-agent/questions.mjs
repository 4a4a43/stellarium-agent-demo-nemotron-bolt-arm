import {rankTargets} from './science.mjs';
const aliases={M31:['m31','m 31','andromeda','andromeda galaxy'],M42:['m42','m 42','orion nebula'],M45:['m45','m 45','pleiades'],M13:['m13','m 13','hercules cluster'],Vega:['vega'],Deneb:['deneb'],Altair:['altair'],Sirius:['sirius','dog star'],Saturn:['saturn'],Jupiter:['jupiter'],Moon:['moon','luna']};
export const QUESTION_TARGETS=Object.keys(aliases);
export const QUESTION_HELP='Ask about Sirius, Vega, Deneb, Altair, Saturn, Jupiter, the Moon, Andromeda (M31), Orion Nebula (M42), Pleiades (M45), or M13. Ask for distance, brightness, classification or position; compare up to three objects, or ask for a three-target observing shortlist.';
export function planQuestion(prompt){
  if(prompt===undefined)return {kind:'overview',question:'Find three interesting targets.',ids:[]};
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>4000)throw Error('Enter a research question (up to 4,000 characters).');
  const question=prompt.trim(),text=question.normalize('NFKC').toLowerCase();
  const ids=Object.entries(aliases).map(([id,names])=>({id,index:Math.min(...names.map(name=>{const match=new RegExp('\\b'+name+'\\b').exec(text);return match?match.index:Infinity;}))})).filter(x=>Number.isFinite(x.index)).sort((a,b)=>a.index-b.index).map(x=>x.id);
  if(ids.length>3)return {kind:'unsupported',question,ids:[],reason:'Please compare no more than three supported objects in one question.'};
  if(ids.length&&/\b(except|exclude|instead of|don't|do not)\b/.test(text))return {kind:'unsupported',question,ids:[],reason:'This version cannot safely interpret object exclusions. Ask directly about the objects you want to inspect.'};
  if(ids.length<2&&/\bcompar(?:e|ison)\b/.test(text))return {kind:'unsupported',question,ids:[],reason:'For a comparison, name two or three objects from the supported list.'};
  if(ids.length)return {kind:'objects',question,ids};
  if(!/\b(near|around)\b/.test(text)&&(/\b(find|recommend|list|suggest|identify)\b.*\b(targets?|objects?|stars?|planets?)\b/.test(text)||/\bwhat (?:can|should) (?:i|we) (?:see|observe|look at)\b/.test(text)))return {kind:'overview',question,ids:[]};
  return {kind:'unsupported',question,ids:[],reason:'I could not match this question to a supported object or the observing-shortlist mission. I have not substituted a different investigation.'};
}
const siriusSource={title:'NASA / Hubble: Sirius and its companion',url:'https://science.nasa.gov/asset/hubble/the-dog-star-sirius-and-its-tiny-companion/',retrieved:'2026-10-21'};
const lightYearSource={title:'NASA: What is a light-year?',url:'https://science.nasa.gov/exoplanets/what-is-a-light-year/',retrieved:'2026-10-21'};
export function researchResult(plan,measurements,context){
  const sun=measurements.find(m=>m.id==='Sun');if(!sun)throw Error('Missing Sun measurement.');
  const overview=rankTargets(measurements.filter(m=>m.id!=='Sun'),context.minAltitude,sun.altitudeDeg);
  if(plan.kind==='overview')return {...overview,question:plan};
  if(plan.kind==='unsupported')return {...overview,targets:[],outcome:'unsupported-question',question:plan,rule:'No recommendation or target navigation was substituted for the question.',answer:{title:'Let’s refine your question',paragraphs:[plan.reason,QUESTION_HELP],sources:[]}};
  const targets=plan.ids.map(id=>{const target=measurements.find(m=>m.id===id);if(!target)throw Error('Requested target has no validated measurement.');return target;});
  const paragraphs=[],sources=[];
  for(const t of targets){
    paragraphs.push(`${t.name} is cataloged as ${t.type}. At ${context.utc} from ${context.observer.name}, its geometric altitude is ${t.altitudeDeg.toFixed(1)}° and azimuth is ${t.azimuthDeg.toFixed(1)}° (north through east).`);
    paragraphs.push(t.altitudeDeg<0?`${t.name} is below the geometric horizon at the selected time. Centering its computed direction does not make it observable; terrain may obscure it in the viewer.`:t.altitudeDeg<context.minAltitude?`${t.name} is above the geometric horizon, but below your ${context.minAltitude}° observing threshold.`:`${t.name} meets your ${context.minAltitude}° geometric altitude threshold. This alone does not guarantee it can be seen.`);
    if(t.distanceLy!==null&&t.distanceLy!==undefined){paragraphs.push(`The installed catalog places ${t.name} approximately ${t.distanceLy.toFixed(2)} light-years away. A light-year measures distance, not age.`);sources.push(lightYearSource);}
    else if(t.distanceKm!==null&&t.distanceKm!==undefined)paragraphs.push(`Stellarium gives an observer-to-object distance of approximately ${Math.round(t.distanceKm).toLocaleString('en-US')} km for this simulation time.`);
    else if(/\b(distance|far|away)\b/i.test(plan.question))paragraphs.push(`This installed catalog response does not provide a supported distance for ${t.name}; I have not estimated one from appearance.`);
    if(t.magnitude!==null)paragraphs.push(`Its catalog/ephemeris apparent magnitude is ${t.magnitude.toFixed(2)}; smaller values indicate greater apparent brightness. This is not a luminosity measurement.`);
    if(t.spectralClass)paragraphs.push(`Catalog spectral classification: ${t.spectralClass}.`);
    if(t.id==='Sirius'){paragraphs.push('Published context: Sirius A is the brightest star in Earth’s night sky. Sirius is a binary system; its faint companion, Sirius B, is a white dwarf. The planetarium’s point of light does not resolve both stars by itself.');sources.push(siriusSource);}
  }
  if(!overview.darkEnough)paragraphs.push('The Sun is above −6° geometric altitude. This is a daylight/twilight simulation; a requested object is not being recommended for nighttime observation.');
  if(/\b(age|old|born|form(?:ed|ation)?|temperature|hot|mass|radius|size|made|elements?|composition|molecul\w*|chem\w*|life|habitable|rise|rising|set|setting|when)\b/i.test(plan.question))paragraphs.push('That requested property or prediction is not validated by this question tool. It currently supports catalog classification, available distance, apparent magnitude and position at the selected time; it does not derive ages, chemistry, temperature, dimensions, habitability or rise/set predictions from the sky image.');
  return {...overview,targets,outcome:'object-question',question:plan,rule:'Requested objects are inspected even below the horizon or during daylight; this is not an observing recommendation.',answer:{title:targets.length===1?`About ${targets[0].name}`:'Your object comparison',paragraphs,sources:[...new Map(sources.map(s=>[s.url,s])).values()]}};
}
