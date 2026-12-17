import {isViewRequest,resolvedViewOnly,isViewHelp} from './view-intent.mjs';
import {requestsZoomOut} from './camera.mjs';
import {planQuestion} from './questions.mjs';
import {solarCatalog,moonsOf,resolveCatalog,groupFraming} from './catalog.mjs';
export function needsObjectPlan(prompt){
  if(resolvedViewOnly(prompt)||isViewHelp(prompt))return false;
  if(planQuestion(prompt).kind==='overview')return false;
  if(planQuestion(prompt).ids.length)return true;
  if(requestsZoomOut(prompt))return false;
  // A display clause must not hide a separate catalog request, e.g.
  // “Show Betelgeuse and hide the ground”. Check each clause independently.
  const clauses=prompt.split(/\s+(?:and|with)\s+|[;!?]/i).filter(s=>s.trim());
  if(clauses.length>1&&clauses.some(needsObjectPlan))return true;
  const controls=/ground|atmosphere|fog|constellation|grid|landscape|projection|night.mode|labels|settings|catalog categor|catalogue categor|observer|location|region|city|travel|visit|take me|latitude|longitude|UTC|set.*time|set.*date/i.test(prompt);
  return !controls&&!isViewRequest(prompt)&&/\b(show|find|locate|display|inspect|compare|about|zoom|moons?|satellites?|properties)\b|\b(?:go|got|navigate)\s+to\b|\bpoint\s+(?:at|to)\b/i.test(prompt);
}
export async function resolveResearchPlan(names,prompt,native,signal){
  const mentioned=solarCatalog.bodies.filter(b=>new RegExp('\\b'+b.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','i').test(prompt)).map(b=>b.name);
  const required=[...new Set([...planQuestion(prompt).ids,...mentioned])];
  // Models sometimes repeat a relationship as if it were an additional name.
  // Normalize only an explicitly requested, known parent; keep unknown queries.
  if(/\b(moons?|satellites?)\b/i.test(prompt))names=[...new Set(names.map(name=>{
    const parent=/^(.+?)(?:['’]s|\s+and\s+its)\s+(?:moons?|satellites?)$/i.exec(name)?.[1]||/^(?:moons?|satellites?)\s+of\s+(.+)$/i.exec(name)?.[1];
    const known=parent&&required.find(n=>n.toLowerCase()===parent.trim().toLowerCase());return known||name;
  }))];
  if(required.some(name=>!names.some(n=>n.toLowerCase()===name.toLowerCase()||planQuestion(n).ids.includes(name))))throw Error('Resolve every explicitly named target. Required names: '+required.join(', '));
  const resolved=[];for(const name of names)resolved.push(await resolveCatalog(native,name,signal));
  const unresolved=resolved.filter(r=>!r.name),objects=resolved.filter(r=>r.name).map(r=>({name:r.name,label:r.label,requestedAs:r.query})),relationships=[],limitations=[];
  if(!unresolved.length&&/\b(?:its|their)\s+(?:parent(?: planet)?|planet)\b|parent planet/i.test(prompt)){
    for(const child of [...objects]){const b=solarCatalog.bodies.find(b=>b.name===child.name&&b.type==='moon');if(!b){limitations.push('No bundled moon-to-parent relationship is available for '+child.label+'.');continue;}
      relationships.push({parent:b.parent,child:b.name,source:solarCatalog.source});
      if(b.parent==='Earth'){limitations.push('Earth is the observing planet. The Moon–Earth relationship is catalog evidence; an external view of Earth is not implemented by this Earth-based viewer.');continue;}
      if(!objects.some(o=>o.name===b.parent)){const parent=await resolveCatalog(native,b.parent,signal);if(!parent.name)throw Error('The catalog parent is unavailable in native Stellarium.');objects.unshift({name:parent.name,label:parent.label});}
    }
  }
  if(!unresolved.length&&/\b(moons?|satellites?)\b/i.test(prompt)){
    for(const parent of [...objects]){
      let moons=moonsOf(parent.name);if(/galilean|four (?:largest|major)/i.test(prompt)&&parent.name==='Jupiter')moons=moons.filter(m=>['Io','Europa','Ganymede','Callisto'].includes(m.name));
      for(const moon of moons){if(!objects.some(o=>o.name===moon.name))objects.push({name:moon.name,label:moon.name,parent:parent.name});relationships.push({parent:parent.name,child:moon.name,source:solarCatalog.source});}
    }
  }
  for(const child of objects){const b=solarCatalog.bodies.find(b=>b.name===child.name);if(b&&objects.some(o=>o.name===b.parent)&&!relationships.some(r=>r.child===child.name))relationships.push({parent:b.parent,child:child.name,source:solarCatalog.source});}
  if(objects.length>24)throw Error('This request expands to '+objects.length+' objects; choose a subset of at most 24 (for Jupiter try its four Galilean moons).');
  return {objects,unresolved,relationships,limitations,requirements:unresolved.length?['Explain unresolved or ambiguous names without substituting another object.']:['Inspect every resolved object.','Frame the requested object or group.','Display native properties.','Validate all required members before publishing.']};
}
export {groupFraming};
