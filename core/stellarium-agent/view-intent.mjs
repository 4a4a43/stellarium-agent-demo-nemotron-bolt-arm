// Native property meanings, distinct from celestial object names. These aliases
// only resolve explicit display requests; the full typed registry remains searchable.
export const VIEW_CONTROLS=[
  ['LandscapeMgr.landscapeDisplayed','ground, terrain',/\b(?:ground|terrain)\b/gi],
  ['LandscapeMgr.atmosphereDisplayed','atmosphere',/\batmosphere\b/gi],
  ['LandscapeMgr.fogDisplayed','fog',/\bfog\b/gi],
  ['StelApp.nightMode','night mode, night vision',/\b(?:night[ -]?mode|night vision)\b/gi],
  ['ConstellationMgr.artDisplayed','constellation artwork, drawings, pictures, illustrations, celestial figures',/\b(?:constellation\s+(?:art(?:work)?|pictures?|illustrations?|figures?)|drawings?(?:\s+in\s+the\s+sky)?|celestial\s+(?:art(?:work)?|drawings?|figures?))\b/gi],
  ['ConstellationMgr.boundariesDisplayed','constellation boundaries, borders',/\b(?:constellation\s+)?(?:boundaries|borders)\b/gi],
  ['ConstellationMgr.linesDisplayed','constellation connecting lines, stick figures',/\b(?:constellation\s+(?:connecting\s+)?lines|stick figures)\b/gi],
  ['ConstellationMgr.namesDisplayed','constellation names, constellation labels',/\bconstellation\s+(?:names|labels)\b/gi],
  ['ConstellationMgr.zodiacDisplayed','zodiac coordinate divisions (sky-culture dependent), separate from artwork',/\bzodiac\b(?!al)/gi],
  ['GridLinesMgr.eclipticLineDisplayed','ecliptic line, path of the Sun',/\b(?:ecliptic\s+(?:line|path)|path of the sun)\b/gi],
  ['GridLinesMgr.equatorGridDisplayed','equatorial grid (RA/Dec); default for coordinate grid',/\b(?:(?:equatorial(?:\s+coordinates?)?|(?:celestial\s+)?coordinates?)\s+)?grids?\b/gi],
  ['GridLinesMgr.azimuthalGridDisplayed','altitude azimuth grid, horizontal grid',/\b(?:alt(?:itude)?[ -]az(?:imuth)?|azimuthal|horizontal)(?:\s+coordinates?)?\s+grids?\b/gi],
  ['GridLinesMgr.equatorJ2000GridDisplayed','J2000 equatorial grid',/\b(?:j2000\s+(?:equatorial\s+)?grid|equatorial\s+grid(?:\s+of)?\s*\(?j2000\)?)\b/gi],
  ['GridLinesMgr.eclipticGridDisplayed','ecliptic coordinate grid',/\becliptic(?:\s+coordinates?)?\s+grids?\b/gi],
  ['GridLinesMgr.galacticGridDisplayed','galactic coordinate grid',/\bgalactic(?:\s+coordinates?)?\s+grids?\b/gi],
  ['GridLinesMgr.supergalacticGridDisplayed','supergalactic coordinate grid',/\bsupergalactic(?:\s+coordinates?)?\s+grids?\b/gi],
  ['GridLinesMgr.equatorLineDisplayed','celestial equator line',/\b(?:celestial\s+equator|equatorial\s+line)\b/gi],
  ['GridLinesMgr.meridianLineDisplayed','local meridian line',/\b(?:local\s+)?meridian(?:\s+line)?\b/gi],
  ['GridLinesMgr.horizonLineDisplayed','geometric horizon line',/\b(?:geometric\s+)?horizon\s+line\b/gi],
  ['GridLinesMgr.galacticEquatorLineDisplayed','galactic equator line',/\bgalactic\s+equator(?:\s+line)?\b/gi],
  ['GridLinesMgr.zenithNadirDisplayed','zenith and nadir markers',/\b(?:zenith\s+(?:and\s+)?nadir|zenith|nadir)\s+(?:markers?|points?)\b/gi],
  ['GridLinesMgr.celestialPolesDisplayed','celestial pole markers',/\bcelestial\s+pole\s+(?:markers?|points?)\b/gi],
  ['LandscapeMgr.cardinalPointsDisplayed','cardinal direction labels',/\b(?:cardinal\s+(?:points?|directions?|labels?)|compass\s+(?:points?|labels?))\b/gi],
  ['StarMgr.flagLabelsDisplayed','star names and labels',/\bstars?[’']?s?\s+(?:names?|labels?)\b/gi],
  ['SolarSystem.labelsDisplayed','planet and moon names and labels',/\b(?:planets?|moons?|solar\s+system)[’']?s?\s+(?:names?|labels?)\b/gi],
  ['NebulaMgr.flagHintDisplayed','deep-sky object labels and markers',/\b(?:deep[ -]sky(?:\s+objects?)?|dso|nebula)\s+(?:labels?|markers?|hints?)\b/gi],
  ['NebulaMgr.flagOutlinesDisplayed','deep-sky outlines',/\b(?:deep[ -]sky(?:\s+objects?)?|dso|nebula)\s+outlines?\b/gi],
  ['MilkyWay.flagMilkyWayDisplayed','Milky Way visual layer',/\bmilky\s+way\b/gi],
  ['ZodiacalLight.flagZodiacalLightDisplayed','zodiacal light',/\bzodiacal\s+light\b/gi],
  ['SolarSystem.flagOrbits','planet orbit lines',/\b(?:planet(?:ary)?|solar\s+system)\s+(?:orbit\s+lines?|orbits?)\b/gi],
  ['SolarSystem.flagOrbitsWithMoons','moon orbit lines',/\bmoons?\s+(?:orbit\s+lines?|orbits?)\b/gi],
  ['SolarSystem.trailsDisplayed','planet trails',/\b(?:planet(?:ary)?|solar\s+system)\s+(?:trails?|tracks?)\b/gi],
  ['AsterismMgr.linesDisplayed','asterism lines',/\basterism\s+lines?\b/gi],
  ['AsterismMgr.namesDisplayed','asterism names',/\basterism\s+(?:names?|labels?)\b/gi],
  ['AsterismMgr.rayHelpersDisplayed','navigational ray helpers',/\b(?:navigational\s+)?ray\s+helpers?\b/gi],
  ['StelSkyDrawer.flagStarTwinkle','star twinkling (requires atmosphere)',/\b(?:star\s+)?twinkling\b|\bstar\s+twinkle\b|\bscintillation\b/gi]

];
// Carry the noun across coordinated switch lists, but not into another clause.
const normalize=prompt=>prompt.replace(/\bconstellations\b/gi,'constellation lines').replace(/\b(constellation (?:lines|boundaries)|celestial artwork including its boundaries)(,?\s+(?:and\s+)?boundaries)?(,?\s+and\s+)labels\b/gi,'$1$2$3constellation labels').replace(/’/g,"'").replace(/\b(?:get rid of|take away)\b/gi,'hide').replace(/\bbring back\b/gi,'show').replace(/\b(?:i(?:'d| would) like to see|i want to see)\b/gi,'show');
const direction=word=>/^(?:on|enable|enabled|activate|show|display|restore|reveal|add|visible)$/i.test(word);
export function viewRequests(prompt=''){
  prompt=normalize(prompt);const result=[];
  const questionOnly=/^\s*(?:why\b|what\b|how\b|explain\b|describe\b|(?:can|could|would)\s+you\s+(?:explain|describe|tell)\b)/i.test(prompt);
  const ambiguousChoice=/\b(?:or|either)\b/i.test(prompt);
  const gridMentions=VIEW_CONTROLS.filter(([id])=>id.startsWith('GridLinesMgr.')&&id!=='GridLinesMgr.equatorGridDisplayed').flatMap(([,,pattern])=>[...prompt.matchAll(new RegExp(pattern.source,pattern.flags))]);
  for(const [id,,pattern] of VIEW_CONTROLS){
    const mentions=[...prompt.matchAll(new RegExp(pattern.source,pattern.flags))].filter(m=>id!=='GridLinesMgr.equatorGridDisplayed'||/^equatorial/i.test(m[0])||!/\b(?:horizontal|azimuthal|ecliptic|galactic|altitude azimuth)\s+$/i.test(prompt.slice(0,m.index)));if(!mentions.length)continue;
    const filtered=mentions.filter(m=>id!=='GridLinesMgr.equatorGridDisplayed'||!gridMentions.some(other=>m.index<other.index+other[0].length&&other.index<m.index+m[0].length));if(!filtered.length)continue;
    const mention=filtered.at(-1),before=prompt.slice(0,mention.index),after=prompt.slice(mention.index+mention[0].length).split(/[.;!?]|\b(?:and|then|but)\s+(?:then\s+)?(?:turn|switch|show|hide|display|enable|disable|activate|deactivate|set|remove|restore|reveal|add|make|put)\b/i)[0];
    const verbs=[...before.matchAll(/\b(show|hide|display|enable|disable|activate|deactivate|turn|switch|set|remove|restore|reveal|add|make|put)\b/gi)];
    let value;
    if(verbs.length&&!questionOnly&&!ambiguousChoice){
      const last=verbs.at(-1),prefix=before.slice(last.index),immediate=/\b(show|hide|display|enable|disable|activate|deactivate|remove|restore|reveal|add)\b/i.exec(prefix);
      const suffix=/\b(on|off|enabled|disabled|visible|invisible)\b/i.exec(after),leading=[...prefix.matchAll(/\b(on|off)\b/gi)].at(-1);
      const word=suffix?.[1]||immediate?.[1]||leading?.[1];if(word)value=direction(word);
      if(/\b(?:don't|do not|never)\s*$/i.test(before.slice(0,last.index)))value=value===undefined?undefined:!value;
    }
    const lastExplanation=[...before.matchAll(/\b(?:explain|describe|calculate|compare|tell|why|what|how)\b/gi)].at(-1);
    if(lastExplanation&&lastExplanation.index>(verbs.at(-1)?.index??-1))value=undefined;
    result.push({id,...(value===undefined?{}:{value})});
  }
  return result;
}
export const isViewRequest=prompt=>viewRequests(prompt).length>0;
// Recognize narrow control-help questions without swallowing named-object research.
export function isViewHelp(prompt=''){
  const requests=viewRequests(prompt);
  if(!requests.length||requests.some(r=>Object.hasOwn(r,'value'))||!/^\s*(?:why|what|how|explain|describe|can|could|would)\b/i.test(prompt))return false;
  let remaining=normalize(prompt);for(const [,,pattern]of [...VIEW_CONTROLS].reverse())remaining=remaining.replace(new RegExp(pattern.source,pattern.flags),' ');
  remaining=remaining.replace(/\b(?:why|what|how|explain|describe|do|does|did|can|could|would|you|i|me|the|a|an|to|is|are|was|were|this|these|those|it|its|my|on|off|enabled|disabled|visible|invisible|hidden|faint|show|hide|turn|switch|enable|disable|make|display|please|and|work|works|use)\b/gi,'');
  return !remaining.replace(/[\s.,;:!?"'’()-]/g,'');
}
// Native display dependencies are also bounded, audited settings, never hidden writes.
export function displayRequestsWithPrerequisites(requests,properties){
  const extra=new Map(),explicit=new Set(requests.map(r=>r.id));
  const add=(id,value)=>{if(!explicit.has(id)&&properties[id]?.isWritable&&properties[id].value!==value)extra.set(id,{id,value});};
  for(const r of requests){
    if(r.value!==true)continue;
    if(r.id.startsWith('GridLinesMgr.')&&r.id.endsWith('Displayed')&&r.id!=='GridLinesMgr.gridlinesDisplayed')add('GridLinesMgr.gridlinesDisplayed',true);
    if(r.id==='SolarSystem.flagOrbitsWithMoons')add('SolarSystem.flagOrbits',true);
    if(r.id==='LandscapeMgr.landscapeDisplayed'&&properties['LandscapeMgr.landscapeTransparency']?.value===1)add('LandscapeMgr.flagLandscapeUseTransparency',false);
  }
  return [...extra.values(),...requests];
}
export const VIEW_GUIDE=Object.freeze({
  title:'Stellarium 26.3 User Guide',revision:'26.3-1',sections:['3.2','4.4.1','4.4.2','4.4.3','4.4.4','4.4.5','4.4.6'],
  examples:['Show the galactic grid and hide the ground.','Hide star labels but show planet names.','Show the Milky Way and the ecliptic line.','Make constellation artwork visible.','Show moon orbits.','Bring back the ground.'],
  limits:'Display switches affect rendering, not actual visibility. Sky-culture artwork varies. Dynamic time control and arbitrary AstroCalc tasks require separately implemented tools. No online SIMBAD, surveys, catalog downloads or arbitrary scripts.'
});
// Only close a settings-only plan when every meaningful phrase was recognized.
// Unknown controls or additional research goals must keep their normal tools.
export function resolvedViewOnly(prompt=''){
  const requests=viewRequests(prompt);if(!requests.length||requests.some(r=>!Object.hasOwn(r,'value')))return false;
  let remaining=normalize(prompt);for(const [,,pattern] of [...VIEW_CONTROLS].reverse())remaining=remaining.replace(new RegExp(pattern.source,pattern.flags),' ');
  remaining=remaining.replace(/\b(?:please|can|could|would|you|me|the|a|an|on|off|enabled|disabled|turn|switch|show|hide|display|enable|disable|activate|deactivate|remove|restore|reveal|add|set|and|then|also|with|in|sky|their|to|do|not|don't|never|it|now|for|make|put|visible|invisible|back|my|but)\b/gi,'');
  return !remaining.replace(/[\s.,;:!?"'’()-]/g,'');
}
