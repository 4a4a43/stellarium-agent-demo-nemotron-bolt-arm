// Original short educational summaries; source links are attribution only.
// No runtime fetch, downloads, embeddings, or external assets.
import {introExplanations} from './intro-astronomy.mjs';
import {objectFacts,earthMoonReference} from './object-facts.mjs';
const reviewedOn='2026-10-26';
const source=(title,url)=>({title,url,reviewedOn});
const guide=source('Stellarium 26.3-1 User Guide · navigation and view controls','https://stellarium.org/guide/');
export const explanations=[
 {id:'mars-transfer',title:'Why a Mars mission aims ahead',match:/\bmars\b|\baim(?:ing)? ahead\b|\bmoving target\b/i,requires:/\b(?:flight|trajectory|transfer|journey|travel|trip|launch window|aim\w*|ahead|straight)\b/i,
  paragraphs:['Earth and Mars keep moving around the Sun during a spacecraft’s flight. A transfer must reach Mars’s predicted position at the same time as Mars. A line toward the planet’s present position does not solve that timing problem.','The ideal circular, coplanar Hohmann comparison takes about 259 days. Actual dated transfer candidates differ because the planets have noncircular, inclined orbits and because the search constrains departure dates and flight durations. In Next Stop: Mars, the score is the sum of departure and arrival excess speeds; it is not spacecraft fuel mass, a complete burn budget or proof of a global optimum.'],
  sources:[{title:'NASA/JPL · Calculating Mars launch windows',url:'https://www.jpl.nasa.gov/edu/resources/lesson-plan/lets-go-to-mars-calculating-launch-windows/',reviewedOn:'2026-11-02'}]},
 {id:'mars-red',title:'Why Mars looks red',match:/\bmars\b/i,requires:/\b(?:red\w*|colou?rs?|rust\w*)\b/i,
  paragraphs:['Mars gets its reddish appearance from oxidized iron minerals in its rocks and dust—similar to rust. Dust spread across the surface and suspended in its thin atmosphere helps give the planet its overall color. Up close, Mars also has brown, gold and tan terrain.','Stellarium illustrates the planet using a rendered model. Its display color is not a new chemical measurement; the explanation comes from planetary science.'],
  sources:[source('NASA Science · Mars Facts','https://science.nasa.gov/mars/facts/')]},
 {id:'saturn-rings',title:'What Saturn’s rings are made of',match:/\bsaturn\b/i,requires:/\brings?\b/i,
  paragraphs:['Saturn’s rings consist of many separate pieces of ice and rock, with dust and other material mixed in. They form a broad collection of orbiting particles rather than one solid disk. Their origin remains an active research question.','The ring view in Stellarium is a simulation. Use a close-up to explore their apparent shape; changing zoom does not collect new composition evidence.'],
  sources:[source('NASA Science · Saturn Facts','https://science.nasa.gov/saturn/facts/')]},
 {id:'moon-phases',title:'Why the Moon changes shape',match:/\b(?:moon|lunar)\b/i,requires:/\b(?:phases?|shape|crescent|wax\w*|wan\w*|sunlit|illuminat\w*)\b/i,
  paragraphs:['Moonlight is reflected sunlight. As the Moon orbits Earth, we see different amounts of its sunlit half. This changing geometry produces the phases; Earth’s shadow causes lunar eclipses, not the ordinary monthly phases.','Stellarium can illustrate the geometry for a chosen simulation date. This explanation does not calculate the phase or eclipse circumstances for the current view.'],
  sources:[source('NASA Science · Moon Phases','https://science.nasa.gov/moon/moon-phases/')]},
 {id:'star-twinkle',title:'Why stars twinkle',match:/\btwinkl\w*|\bscintillation\b/i,
  paragraphs:['Moving pockets of air in Earth’s atmosphere bend starlight by changing amounts. For a distant, nearly pointlike star, this makes its apparent brightness fluctuate. Stars near the horizon are viewed through more atmosphere and often twinkle more strongly.','A rendered twinkling effect is illustrative; it does not measure turbulence or predict local observing conditions.'],
  sources:[source('NASA StarChild · Why do stars twinkle?','https://starchild.gsfc.nasa.gov/docs/StarChild/questions/question26.html')]},
 {id:'star-light',title:'How stars produce light',match:/\b(?:stars?|sun)\b/i,requires:/\b(?:shin\w*|light|energy|fusion|glow\w*|burn\w*|oxygen)\b/i,
  paragraphs:['Stars are hot, self-gravitating balls of gas. During the main part of a star’s life, nuclear fusion converts hydrogen into helium in its core and releases energy. This is not chemical burning that requires oxygen. The star radiates energy into space, including the visible light we see.','This explains the mechanism generally. A particular star’s age, internal state or chemical abundance cannot be measured from its rendered appearance alone.'],
  sources:[source('NASA Science · Stars','https://science.nasa.gov/universe/stars/')]},
 {id:'coordinates',title:'Reading the celestial coordinate grids',match:/\b(?:coordinates?|grids?|azimuth|altitude|right ascension|declination)\b/i,
  paragraphs:['Altitude measures angle above the observer’s horizon; azimuth measures compass direction, with north at 0° and east at 90°. This horizontal grid depends on observing location and time.','An equatorial grid uses right ascension and declination, aligned with Earth’s rotation axis. J2000 and equator-of-date are different reference frames. Grid lines are mathematical guides, not physical structures in space.'],sources:[guide]},
 {id:'idealized-sky',title:'What hiding ground and atmosphere means',match:/\b(?:atmosphere|ground|horizon|daylight)\b/i,
  paragraphs:['Stellarium’s ground and atmosphere switches change its visualization. Hiding terrain can expose simulated directions below the horizon; hiding the atmosphere reveals objects otherwise obscured by the bright daytime sky.','These switches do not change the observer’s location, Earth’s opacity or actual daylight. An object shown below the geometric horizon is not observable from that site.'],sources:[guide]},
 {id:'constellations',title:'What constellation overlays represent',match:/\b(?:constellations?|sky cultures?|zodiac)\b/i,
  paragraphs:['Constellation lines, artwork, names and boundaries are separate overlays. They help organize directions on the sky; the drawing does not imply that all its stars are nearby in three-dimensional space.','Sky cultures can use different names, patterns and traditions. The selected culture determines which installed representations Stellarium shows.'],sources:[guide]},
 ...introExplanations,...objectFacts
];

export function lookupExplanations(prompt,selectedName=''){
 let text=prompt.normalize('NFKC').replace(/[’‘]/g,"'");
 if(/\bred planet\b/i.test(text))text+=' Mars red';
 const pronoun=/\b(?:it|this (?:object|planet|star|moon|galaxy|nebula)|that (?:object|planet|star|moon|galaxy|nebula))\b/gi;
 if(/^(Mars|Phobos|Saturn|Moon|Luna|Venus|Mercury|Earth|Jupiter|Uranus|Neptune|Pluto|Sun|Sirius|Betelgeuse|Rigel|Vega|Andromeda(?: Galaxy)?|M\s*31|NGC\s*224|Horsehead(?: Nebula)?|Barnard\s*33|B\s*33)$/i.test(selectedName))text=text.replace(pronoun,selectedName);
 // Require the educational topic, not merely an object name: unrelated
 // questions about Mars must not receive its color explanation.
 const matches=explanations.filter(e=>{
  if(!e.match.test(text)||e.requires&&!e.requires.test(text)||e.exclude?.test(text))return false;
  if((e.id.startsWith('moon-')||e.id==='earth-moon-facts')&&!earthMoonReference(text))return false;
  if(e.id==='mars-facts'&&/\bphobos\b/i.test(text)&&!/\b(?:mars\s*(?:and|,)\s*phobos|phobos\s*(?:and|,)\s*mars)\b/i.test(text))return false;
  // A question about a real planetary atmosphere must not receive the
  // unrelated explanation of Stellarium's idealized display switches.
  if(e.id==='idealized-sky'&&/\b(?:venus|mercury|mars|neptune|uranus|toi[\s-]*561\s*b)\b|\b(?:webb|jwst)\b(?=.*\blava[ -]world\b)/i.test(text)&&!/\b(?:stellarium|hide|hiding|remove|removing|switch|turn|display|off)\b/i.test(text))return false;
  return true;
 });
 const facts=matches.filter(e=>e.objectFacts&&!e.focusedTopics?.some(id=>matches.some(m=>m.id===id)));
 return [...facts,...matches.filter(e=>!e.objectFacts&&!(e.id==='galaxies'&&facts.some(f=>f.id==='andromeda-facts'))&&!(e.id==='pluto'&&facts.some(f=>f.id==='rubin-ed138')))].slice(0,3);
}
