// Host-owned catalog generation for an isolated native-rendering proof of concept.
// No scripts, filenames, orbital elements or native endpoints are model inputs.
import {AU_KM,DAY_SECONDS,loadMarsEphemeris} from '../astronomy/mars-ephemeris.mjs';
import {verifyMarsMission} from '../astronomy/mars-transfer.mjs';
import {marsCameraCatalog} from './mars-camera.mjs';
export const MARS_SPACECRAFT='RTX Mars Transfer (simulation)';
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const length=a=>Math.hypot(...a),degrees=x=>(x*180/Math.PI%360+360)%360;

// Cartesian inertial km and km/s -> elliptic classical elements. General
// circular/equatorial conventions are explicit; hyperbolic imports are deferred.
export function ellipticElements(r,v,mu){
 if(![r,v].every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite))||!Number.isFinite(mu)||mu<=0)throw Error('Invalid native orbital state.');
 const radius=length(r),h=cross(r,v),hn=length(h),n=[-h[1],h[0],0],nn=length(n),energy=dot(v,v)/2-mu/radius;
 if(radius<695700||hn<1||energy>=0)throw Error('Native proof requires a non-radial, elliptic solar orbit.');
 const evec=cross(v,h).map((x,i)=>x/mu-r[i]/radius),e=length(evec),a=-mu/(2*energy);
 if(e>=1||!Number.isFinite(a))throw Error('Native proof requires an elliptic solar orbit.');
 const oriented=(from,to)=>Math.atan2(dot(cross(from,to),h)/hn,dot(from,to));
 const node=nn>1e-8?Math.atan2(n[1],n[0]):0;
 // At either equatorial singularity measure longitude in the direction of motion.
 const longitude=v=>Math.atan2(Math.sign(h[2])*v[1],v[0]);
 const omega=e>1e-10?(nn>1e-8?oriented(n,evec):longitude(evec)):0;
 const nu=e>1e-10?oriented(evec,r):(nn>1e-8?oriented(n,r):longitude(r));
 const E=Math.atan2(Math.sqrt(1-e*e)*Math.sin(nu),e+Math.cos(nu));
 return {semiMajorAxisAu:a/AU_KM,eccentricity:e,inclinationDeg:Math.atan2(Math.hypot(h[0],h[1]),h[2])*180/Math.PI,ascendingNodeDeg:degrees(node),argumentOfPerihelionDeg:degrees(omega),meanAnomalyDeg:degrees(E-e*Math.sin(E)),meanMotionDegPerDay:Math.sqrt(mu/a**3)*DAY_SECONDS*180/Math.PI};
}

export function nativeMarsCatalog(existing,mission,{cameras=false}={}){
 verifyMarsMission(mission);
 if(typeof existing!=='string'||existing.length>8_000_000)throw Error('Invalid native base catalog.');
 const first=mission.path[0],elements=ellipticElements(first.spacecraftKm,first.spacecraftVelocityKmS,loadMarsEphemeris().manifest.solarMuKm3S2);
 const values={name:MARS_SPACECRAFT,parent:'Sun',type:'artificial',coord_func:'kepler_orbit',radius:1,albedo:.25,color:'0.4627, 0.7255, 0',halo:true,orbit_Epoch:first.jd,orbit_SemiMajorAxis:elements.semiMajorAxisAu,orbit_Eccentricity:elements.eccentricity,orbit_Inclination:elements.inclinationDeg,orbit_AscendingNode:elements.ascendingNodeDeg,orbit_ArgOfPericenter:elements.argumentOfPerihelionDeg,orbit_MeanAnomaly:elements.meanAnomalyDeg,orbit_MeanMotion:elements.meanMotionDegPerDay,orbit_good:0,orbit_visualization_period:360/elements.meanMotionDegPerDay};
 const base=existing.replace(/^\[rtx_mars_(?:transfer|camera_\d_\d)\][\s\S]*?(?=^\[|(?![\s\S]))/gm,'').trimEnd();
 return {elements,text:base+'\n\n[rtx_mars_transfer]\n; RTX-generated educational transfer. Not an actual mission.\n'+Object.entries(values).map(([key,value])=>key+' = '+value).join('\n')+'\n'+(cameras?'\n'+marsCameraCatalog(first.jd):'')};
}
