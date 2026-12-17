// User-selected default for agent zoom-out commands. Mouse-wheel zoom is separate.
export const WIDE_WEST_VIEW=Object.freeze({fov:120,azimuthDeg:270,altitudeDeg:20});
// Stellarium 26.3 StelMovementMgr default: five arcseconds (degrees rounded).
// Keep manual zoom aligned with the native floor, not the agent's framing bounds.
export const NATIVE_MIN_FOV_DEG=0.001389;
export function requestsZoomOut(prompt=''){
  return /\bzoom\s+(?:all\s+the\s+way\s+)?out\b/i.test(prompt)&&!/\b(?:don't|do not|never|without)\s+(?:zoom|zooming)\b/i.test(prompt);
}
export function isWideWestView(status,view){
  let v;try{v=JSON.parse(view.altAz);}catch{return false;}
  if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)||Math.hypot(...v)<.5)return false;
  // Stellarium AltAz: +x south, +y east, +z zenith. West points toward -y.
  const alt=WIDE_WEST_VIEW.altitudeDeg*Math.PI/180,expected=[0,-Math.cos(alt),Math.sin(alt)];
  const error=Math.acos(Math.max(-1,Math.min(1,v.reduce((sum,x,i)=>sum+x*expected[i],0)/Math.hypot(...v))))*180/Math.PI;
  return Math.abs(status.view?.fov-WIDE_WEST_VIEW.fov)<.05&&error<.2;
}
