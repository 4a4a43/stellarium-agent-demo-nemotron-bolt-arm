// Presentation locations only, never physical spacecraft or astronomy facts.
// Supported user-catalog bodies let unmodified Stellarium animate its observer
// between fixed viewpoints without injecting input or modifying its binaries.
export const MARS_CAMERA_ELEVATIONS=Object.freeze([15,45,70,88]);
export const DEFAULT_MARS_CAMERA=Object.freeze({azimuth:0,elevation:1,fov:5});
export const MARS_INSPECTION_TARGETS=Object.freeze(['Earth','Mars']);
export const MARS_INSPECTION_MIN_FOV_DEG=.00001;
export const MARS_CINEMATIC=Object.freeze({earthHoldMs:2500,pullbackMs:12000,reframeMs:2500,marsCenterMs:2500,flightSeconds:45});
export function marsPlanetFraming(info){
 const diameter=info?.['size-dd'];
 if(!Number.isFinite(diameter)||diameter<=0||diameter>180)throw Error('Native planet angular diameter is unavailable.');
 return Math.max(MARS_INSPECTION_MIN_FOV_DEG,Math.min(20,diameter*1.8));
}
export function marsCameraName(azimuth,elevation){
 if(!Number.isInteger(azimuth)||azimuth<0||azimuth>7||!Number.isInteger(elevation)||elevation<0||elevation>3)throw Error('Choose a bounded mission camera angle.');
 return 'RTX presentation camera '+azimuth+'-'+elevation;
}
export function validateMarsCamera(body){
 marsCameraName(body.azimuth,body.elevation);
 if(!Number.isFinite(body.fov)||body.fov<1.5||body.fov>20||body.animate!==undefined&&typeof body.animate!=='boolean')throw Error('Invalid mission camera framing.');
 return {azimuth:body.azimuth,elevation:body.elevation,fov:body.fov};
}
export function marsCameraCatalog(epoch){
 if(!Number.isFinite(epoch)||epoch<2461041.5||epoch>2464693)throw Error('Invalid mission camera epoch.');
 const sections=[];
 for(let azimuth=0;azimuth<8;azimuth++)for(let elevation=0;elevation<4;elevation++){
  const values={name:marsCameraName(azimuth,elevation),parent:'Sun',type:'artificial',hidden:true,halo:false,radius:.001,orbit_Epoch:epoch,orbit_SemiMajorAxis:30,orbit_Eccentricity:0,orbit_Inclination:MARS_CAMERA_ELEVATIONS[elevation],orbit_AscendingNode:azimuth*45-90,orbit_ArgOfPericenter:90,orbit_MeanAnomaly:0,orbit_MeanMotion:1e-12,orbit_good:0};
  sections.push('[rtx_mars_camera_'+azimuth+'_'+elevation+']\n; Virtual presentation viewpoint, not a physical object.\n'+Object.entries(values).map(([k,v])=>k+' = '+v).join('\n'));
 }
 return sections.join('\n\n')+'\n';
}
