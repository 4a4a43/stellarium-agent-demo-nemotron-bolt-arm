export function optics({focalLengthMm,eyepieceMm=10,apparentFieldDeg=50,sensorWidthMm=23.5,sensorHeightMm=15.7,apertureMm=150}){
  if(![focalLengthMm,eyepieceMm,apparentFieldDeg,sensorWidthMm,sensorHeightMm,apertureMm].every(x=>Number.isFinite(x)&&x>0))throw Error('Optical dimensions must be positive finite values.');
  const magnification=focalLengthMm/eyepieceMm;
  return {focalLengthMm,eyepieceMm,apertureMm,magnification,exitPupilMm:apertureMm/magnification,approximateEyepieceFieldDeg:apparentFieldDeg/magnification,sensorWidthMm,sensorHeightMm,sensorFieldWidthDeg:2*Math.atan(sensorWidthMm/(2*focalLengthMm))*180/Math.PI,sensorFieldHeightDeg:2*Math.atan(sensorHeightMm/(2*focalLengthMm))*180/Math.PI};
}
export function irradiation(star,planet){
  const {effectiveTemp:T,sradius:R}=star,a=planet.semiAxis;
  if(![T,R,a].every(x=>Number.isFinite(x)&&x>0))return null;
  const luminositySolar=R**2*(T/5772)**4,fluxEarth=luminositySolar/a**2,equilibriumTemperatureK=278.3*fluxEarth**.25*.7**.25;
  return {luminositySolar,fluxEarth,equilibriumTemperatureK,assumptions:'Blackbody approximation; 0.3 Bond albedo; uniform heat redistribution. Not surface temperature, water detection or habitability proof.'};
}
export function tleEpochJulian(line){
  if(typeof line!=='string'||line.length<32)throw Error('Missing bundled TLE epoch.');const year=Number(line.slice(18,20)),day=Number(line.slice(20,32));
  const full=year<57?2000+year:1900+year,days=(Date.UTC(full+1,0,1)-Date.UTC(full,0,1))/86400000;
  if(!/^\d{5}\.\d{8}$/.test(line.slice(18,32))||day<1||day>=days+1)throw Error('Invalid TLE epoch.');
  return Date.UTC(full,0,1)/86400000+2440587.5+day-1;
}

export function opticallyQualified(sample){return Number.isFinite(sample.altitudeDeg)&&sample.altitudeDeg>=10&&Number.isFinite(sample.sunAltitudeDeg)&&sample.sunAltitudeDeg<=-6&&sample.visibility==='The satellite is sunlit and the observer is in the dark';}
