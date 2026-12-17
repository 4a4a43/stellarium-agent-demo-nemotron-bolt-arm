import targets from '../../datasets/stellarium-agent/discovery-targets.json' with {type:'json'};
export const discoveryTargets=targets;
export function discoveryTarget(name){
 if(/^(?:2026\s*)?ed\s*138$/i.test(name.trim()))return targets.ed138;
 if(/^toi[\s-]*561(?:\s*b)?$/i.test(name.trim()))return targets.toi561;
 return null;
}
export function discoveryTargetsIn(prompt){
 return [
  /\b(?:2026\s*)?ed\s*138\b/i.test(prompt)?targets.ed138:null,
  /\btoi[\s-]*561(?:\s*b)?\b/i.test(prompt)?targets.toi561:null
 ].filter(Boolean);
}
// Fixed, bundled development-reviewed data only. No model arguments, scripts,
// downloads or import controls are exposed through this catalog supplement.
export function minorCatalogWithDiscoveries(existing){
 const d=targets.ed138;
 const values={iau_designation:d.name,orbit_Epoch:d.epochJdTT,orbit_SemiMajorAxis:d.semiMajorAxisAu,orbit_Eccentricity:d.eccentricity,orbit_Inclination:d.inclinationDeg,orbit_AscendingNode:d.ascendingNodeDeg,orbit_ArgOfPericenter:d.argumentOfPerihelionDeg,orbit_MeanAnomaly:d.meanAnomalyDeg,orbit_MeanMotion:d.meanMotionDegPerDay,absolute_magnitude:d.absoluteMagnitudeH,slope_parameter:d.slopeParameterG,ref:d.reference,type:'cubewano'};
 const section='[rtx_2026_ed138]\n'+Object.entries(values).map(([key,value])=>key+' = '+value).join('\n')+'\n';
 const cleaned=existing.replace(/^\[rtx_2026_ed138\][\s\S]*?(?=^\[|(?![\s\S]))/m,'').trimEnd();
 return cleaned+'\n\n'+section;
}
