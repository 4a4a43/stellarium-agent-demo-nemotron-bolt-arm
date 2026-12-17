import test from 'node:test';
import assert from 'node:assert/strict';
import {stellariumAdapter} from '../core/stellarium-agent/adapter.mjs';
import {futureRollAngles} from '../core/stellarium-agent/future-sky-camera.mjs';

// Recorded native J2000 degrees and fixed comparison center, review 2026-11-19.
const stars={Dubhe:[165.92657,61.74659],Merak:[165.45869,56.37884],Phecda:[178.45438,53.69157],Megrez:[183.85216,57.02942],Alioth:[193.50186,55.95706],Mizar:[200.97540,54.92299],Alkaid:[206.87653,49.31163]};
const center=[-.5479717228305072,-.07840750220606583,.832814057623892],rad=Math.PI/180;
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),unit=a=>a.map(x=>x/Math.hypot(...a));
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
function verifyProjection(azimuth){
 // lookZenith(azi) supplies (cos(-azi),sin(-azi),0) in the new mount.
 const l=-azimuth*rad,c=Math.cos(l),s=Math.sin(l);
 const nominalUp=[-.0548755604*c+.4941094279*s,-.8734370902*c-.4448296300*s,-.4838350155*c+.7469822445*s];
 const right=unit(cross(center,nominalUp)),up=cross(right,center);
 const xy=Object.fromEntries(Object.entries(stars).map(([name,[ra,dec]])=>{
  const a=ra*rad,d=dec*rad,v=[Math.cos(d)*Math.cos(a),Math.cos(d)*Math.sin(a),Math.sin(d)];
  return [name,[dot(v,right)/dot(v,center),dot(v,up)/dot(v,center)]];
 }));
 const {Alkaid:A,Mizar:Z,Alioth:H,Megrez:M,Dubhe:D,Merak:B,Phecda:P}=xy;
 assert.ok(A[0]<Z[0]&&Z[0]<H[0]&&H[0]<M[0]&&M[0]<D[0],'handle extends left');
 assert.ok(Math.min(D[1],M[1])>Math.max(B[1],P[1]),'bowl opens up');
 assert.ok(Math.abs(D[1]-M[1])<.01,'rim nearly level');
}
test('glide endpoint projects the present Big Dipper handle-left, bowl-up',()=>{
 const {startDeg,deltaDeg}=futureRollAngles(center,[0,0,1]);
 verifyProjection(-(startDeg+deltaDeg));
});
test('direct scene and playback frames apply the same roll without relying on the glide',async()=>{
 const calls=[],native=stellariumAdapter({transport:async url=>{calls.push(new URL(url));return new Response('ok');}});
 const start=2461342.5;
 for(const jd of [start,start+34698750,start+69397500]){
  await native.futureSkyFrame(start,jd,center,54.6565);
  const call=calls.at(-1),code=call.searchParams.get('code');
  assert.equal(call.pathname,'/api/scripts/direct');
  const roll=code.match(/setMountMode\(0\);StelMovementMgr.lookZenith\(([^)]+)\);StelMovementMgr.setMountMode\(2\);StelMovementMgr.setViewDirectionJ2000/);
  assert.ok(roll,'frame must set its own native up before restoring center');
  verifyProjection(Number(roll[1]));
 }
 assert.equal(calls.length,3);
});
