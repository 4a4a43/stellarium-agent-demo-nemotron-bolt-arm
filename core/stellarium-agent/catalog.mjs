import data from '../../datasets/stellarium-agent/solar-system.json' with {type:'json'};
import {validateCatalogName} from './adapter.mjs';
import {discoveryTarget} from './discovery-catalog.mjs';
export const solarCatalog=data;
export const solarBody=name=>data.bodies.find(b=>b.name.toLowerCase()===name.toLowerCase());
export function moonsOf(name){return data.bodies.filter(b=>b.parent.toLowerCase()===name.toLowerCase()&&b.type==='moon');}
export async function resolveCatalog(native,query,signal){
  query=validateCatalogName(query);
  // In this installed catalog the same display name also resolves to IC 434.
  // Keep the dark nebula's identifier through inspection, focus and validation.
  if(/^(?:the )?(?:horsehead(?: nebula)?|barnard\s*33|b\s*33)$/i.test(query)){
    const id='B 33',info=await native.catalogInfo(id,signal);
    if(!/\bB\s*33\b/i.test(info.designations||'')||info.type!=='dark nebula')throw Error('Cannot verify the installed Barnard 33 dark nebula.');
    return {query,name:id,label:info['localized-name']||info.name||id,info};
  }
  query=discoveryTarget(query)?.name||query;
  try{const info=await native.catalogInfo(query,signal);if(info.found!==false&&info.name)return {query,name:info.name,label:info['localized-name']||info.name,info};}catch(e){if(!/404/.test(e.message))throw e;}
  const matches=await native.searchCatalog(query,signal);
  if(matches.length===1){const info=await native.catalogInfo(matches[0],signal);return {query,name:info.name||matches[0],label:info['localized-name']||info.name||matches[0],info};}
  return {query,name:null,matches,status:matches.length?'ambiguous':'not-found'};
}
export function groupFraming(records){
  if(!records.length||records.length>24)throw Error('A group must contain 1–24 inspected objects.');
  const primary=records[0],ra=primary.facts.raJ2000*Math.PI/180,dec=primary.facts.decJ2000*Math.PI/180;
  if(!Number.isFinite(ra)||!Number.isFinite(dec))throw Error('Group framing requires native J2000 coordinates.');
  let radius=0;
  for(const r of records){const a=r.facts.raJ2000*Math.PI/180,d=r.facts.decJ2000*Math.PI/180;if(!Number.isFinite(a)||!Number.isFinite(d))throw Error('Missing group coordinates.');const separation=Math.acos(Math.max(-1,Math.min(1,Math.sin(dec)*Math.sin(d)+Math.cos(dec)*Math.cos(d)*Math.cos(a-ra))))*180/Math.PI;radius=Math.max(radius,separation+(r.facts['size-dd']||0)/2);}
  const requested=Math.max(.1,radius*3.2);
  if(requested>120)throw Error('These objects span too much sky for one qualified group view. Inspect them separately.');
  return {name:primary.name,fov:requested,members:records.map(r=>r.name),radiusDeg:radius,reason:'Centered on the primary object; field includes the measured J2000 separation and native angular extents with margin. Labels do not guarantee physical detectability.'};
}
