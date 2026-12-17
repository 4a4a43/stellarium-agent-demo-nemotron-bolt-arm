// ICRS/J2000 to Galactic rotation. The fixed Big Dipper view is far from its equator.
const galactic=v=>[
 -.0548755604*v[0]-.8734370902*v[1]-.4838350155*v[2],
 .4941094279*v[0]-.4448296300*v[1]+.7469822445*v[2],
 -.8676661490*v[0]-.1980763734*v[1]+.4559837762*v[2]
];
// J2000 unit normal to the present Dubhe–Megrez rim plane (Dubhe × Megrez).
// Keep it fixed across epochs: proper motion should change the pattern, not the camera.
export const DIPPER_UP=Object.freeze([.725190963,-.524143553,.446510474]);
function mountAngle(d,up){
 const u=galactic(up);
 // Subtract a multiple of the view ray to get an equivalent screen up in Galactic XY.
 const x=u[0]-d[0]*u[2]/d[2],y=u[1]-d[1]*u[2]/d[2];
 if(Math.hypot(x,y)<1e-6)throw Error('Stellar camera up-vector is parallel to the view.');
 return Math.atan2(y,x);
}
function polarDirection(direction){
 const d=galactic(direction);
 if(Math.abs(d[2])<.2)throw Error('Stellar rotation requires the fixed polar comparison view.');
 return d;
}
export const futureFrameAzimuth=direction=>-mountAngle(polarDirection(direction),DIPPER_UP)*180/Math.PI;
export function futureRollAngles(direction,up){
 if([direction,up].some(v=>!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)||Math.abs(Math.hypot(...v)-1)>1e-5))throw Error('Invalid stellar camera orientation.');
 const d=polarDirection(direction),start=mountAngle(d,up),end=mountAngle(d,DIPPER_UP);
 return {startDeg:start*180/Math.PI,deltaDeg:Math.atan2(Math.sin(end-start),Math.cos(end-start))*180/Math.PI};
}
