// Bounded local scenario presets derived from the owner-provided shared thread.
export const scenarios={
  star_cluster:{title:'Star Cluster Evolution',utc:null,description:'Follow the resolved Hyades in Stellarium. Compare catalog motion with a separate hypothetical gravity experiment.',prompt:'Show me how the stars of the Hyades cluster move relative to one another over time.'},
  'sunrise-year':{
    title:'A Year of Sunrises',utc:null,
    description:'From today, watch sunrise shift along a fixed eastern horizon over one calendar year. Weekly native sunrise solutions with interpolated playback; Earth sites between 60° south and north.',
    prompt:'Show me how the sunrise position changes over the next year, starting today.'
  },
  'future-sky':{
    title:'The Sky in 190,000 Years',utc:null,
    description:'Watch the Big Dipper change over 190,000 Julian years from your computer clock. Native stellar-motion projection, with planets hidden. Includes pause, replay and today/future comparisons.',
    prompt:'Take me 190,000 years into the future and show me how the constellations change.'
  },
  reveal: {
    title:'Reveal the Universe Around Us',
    utc:null,
    description:'Watch three changes in order: hide the atmosphere, add the orange galactic grid above the visible ground, then remove the ground. Uses your selected time and Earth site; an idealized view, not real nighttime.',
    prompt:'Reveal the universe around us: hide the atmosphere, show the orange galactic grid with the ground still visible, then remove the ground.'
  },
  "observatory": {
    "title": "Build a Virtual Observatory",
    "utc": "2026-10-22T04:00",
    "description": "Configure real Oculars telescope views of Saturn with 1200 mm optics and two eyepieces. Compare magnification and field of view.",
    "prompt": "Configure a telescope so I can see Saturn's rings. Compare 20 mm and 10 mm eyepieces on a 1200 mm telescope and explain the magnification, field of view and observing limits."
  },
  "planetary": {
    "title": "Travel Through the Solar System",
    "utc": "2026-10-22T04:00",
    "description": "Move the simulated observer to Mars and inspect Earth from there. Compare two dates and return to your original Earth site.",
    "prompt": "Take me to Mars and show me what Earth looks like from there. Compare its appearance ten days apart and explain the different planetary viewpoint."
  },
  "seasons": {
    "title": "Reveal the Hidden Geometry of the Sky",
    "utc": "2026-03-20T20:00",
    "description": "Compare the Sun at four seasonal dates with equatorial and ecliptic overlays. Dates are teaching samples, not exact equinox/solstice predictions.",
    "prompt": "Show me why the Sun's path changes throughout the year. Compare four seasonal dates with coordinate grids, the celestial equator and the ecliptic."
  },
  "cultures": {
    "title": "Compare Cultural Interpretations of the Sky",
    "utc": "2026-10-22T04:00",
    "description": "Compare installed Modern, Egyptian Dendera and Chinese sky cultures while keeping the same time, location and viewpoint.",
    "prompt": "Show me how different civilizations interpreted the same stars. Compare Modern, Egyptian Dendera and Chinese sky cultures at a fixed viewpoint."
  },
  "pollution": {
    "title": "Explore Light Pollution",
    "utc": "2026-07-15T06:00",
    "description": "Compare illustrative city and darker-sky luminance settings with the atmosphere retained. These are simulations, not forecasts or calibrated photographs.",
    "prompt": "Show me what the Milky Way would look like without city lights. Compare a city-sky and darker-sky rendering while keeping the same viewpoint and atmosphere."
  },
  "exoplanets": {
    "title": "Activate the Exoplanet Explorer",
    "utc": "2026-10-22T04:00",
    "description": "Enable the installed exoplanet map and compare nearby catalog systems. Inspect Proxima b with explicit catalog provenance and habitability limits.",
    "prompt": "Show me nearby stars that have cataloged exoplanets, and investigate Proxima b as a possible liquid-water candidate. Compare stellar temperature, orbital period and an idealized irradiation estimate without claiming water or life."
  },
  "satellite": {
    "title": "Track the International Space Station",
    "utc": "2026-06-24T04:00",
    "description": "Search a bounded day around the bundled June 2026 orbital-elements epoch and replay an ISS pass continuously at 1× simulated speed. Pass search can take about two minutes. This is a dated offline demonstration, not a current pass forecast.",
    "prompt": "Find the International Space Station, show me its next sampled visible pass relative to the bundled orbital-elements epoch, and explain why it moves so quickly. Use the dated offline snapshot and state prediction limits."
  },
  "supernova": {
    "title": "Reconstruct the 1054 Supernova",
    "utc": "2026-10-22T04:00",
    "description": "Use the installed Historical Supernovae reconstruction, compare modeled fading, then inspect the Crab Nebula today. Historical brightness is approximate.",
    "prompt": "Take me back to 1054 and show me the supernova that created the Crab Nebula. Compare the historical reconstruction and modeled fading with the remnant today."
  },
  "photography": {
    "title": "Create an Astrophotography Mission",
    "utc": "2026-10-22T04:00",
    "description": "Frame M31 with a 23.5 × 15.7 mm APS-C sensor at 600 mm, calculate coverage, then compare a wider 400 mm configuration.",
    "prompt": "Help me photograph the Andromeda Galaxy using a 600 mm telescope and an APS-C camera. Calculate the sensor field of view, check whether the galaxy fits, and compare a 400 mm alternative using actual native camera frames."
  }
};
export function scenarioId(request){if(request.scenario!==undefined){if(!Object.hasOwn(scenarios,request.scenario))throw Error("Choose an installed STEM scenario.");return request.scenario;}if(/\b(?:show|watch|run|simulate|animate)\b/i.test(request.prompt||'')&&/\b(?:sunrise|sun rises?)\b/i.test(request.prompt||'')&&/\byear\b/i.test(request.prompt||''))return 'sunrise-year';if(/\b190[ ,]?000\s+years?\b/i.test(request.prompt||'')&&/\b(?:future|forward|advance)\b/i.test(request.prompt||'')&&/\b(?:take|travel|show|sky|constellation|advance)\b/i.test(request.prompt||''))return 'future-sky';if(request.prompt==='Reveal the universe around us.')return 'reveal';return Object.entries(scenarios).find(([,s])=>s.prompt===request.prompt)?.[0]||null;}
