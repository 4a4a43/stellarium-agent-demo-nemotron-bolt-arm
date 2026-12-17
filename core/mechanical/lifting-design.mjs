import {calculateHoist,HOIST_DEFAULTS} from './hoist.mjs';

export const LIFTING_PROMPT='Lift 3 kg through 1.2 meters in under 8 seconds. Compare three designs and recommend one.';
export const LIFTING_MOTORS=Object.freeze([
 Object.freeze({id:'compact',name:'Compact motor',stallTorque:0.6,noLoadRpm:240}),
 Object.freeze({id:'torque',name:'Torque motor',stallTorque:1.2,noLoadRpm:300}),
 Object.freeze({id:'speed',name:'Speed motor',stallTorque:0.8,noLoadRpm:480})
]);
export const LIFTING_GOAL=Object.freeze({mass:3,targetHeight:1.2,maxSeconds:8,efficiency:0.85});
export const LIFTING_LIMITS='Idealized steady-state teaching model; instantaneous acceleration, ideal holding brake and noiseless height sensor. No inertia, overshoot, electrical consumption, heat or structural safety analysis. Motor catalog is synthetic. Recommendation is fastest among tested designs, not a global optimum or hardware specification.';

export function testLiftingDesign(input){
 const goal=LIFTING_GOAL;
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['motorId','ratio','drumRadiusCm'].includes(k)))throw Error('Use only motorId, ratio and drumRadiusCm.');
 const motor=LIFTING_MOTORS.find(m=>m.id===input.motorId);
 if(!motor)throw Error('Choose a motor from the supplied catalog.');
 if(!Number.isFinite(input.drumRadiusCm)||input.drumRadiusCm<2||input.drumRadiusCm>8||!Number.isInteger(input.drumRadiusCm*2))throw Error('Drum radius must be 2–8 cm in 0.5 cm steps.');
 const parameters={...HOIST_DEFAULTS,stallTorque:motor.stallTorque,noLoadRpm:motor.noLoadRpm,ratio:input.ratio,drumRadius:input.drumRadiusCm/100,mass:goal.mass,targetHeight:goal.targetHeight,efficiency:goal.efficiency};
 const m=calculateHoist(parameters);
 return {motorId:motor.id,motorName:motor.name,parameters,stalled:m.stalled,liftSeconds:m.liftSeconds,liftSpeed:m.liftSpeed,loadTorque:m.loadTorque,requiredMotorTorque:m.requiredMotorTorque,torqueUse:m.requiredMotorTorque/m.stallTorque,work:m.work,outputPower:m.outputPower,passes:!m.stalled&&m.liftSeconds<goal.maxSeconds};
}

export function validateLiftingDesigns(designs){
 if(!Array.isArray(designs)||designs.length<3||designs.length>5)throw Error('Compare three to five tested designs before validation.');
 const keys=new Set();
 for(const [index,d]of designs.entries()){
  const p=d.parameters,checked=testLiftingDesign({motorId:d.motorId,ratio:p?.ratio,drumRadiusCm:Math.round(p?.drumRadius*200)/2});
  const key=JSON.stringify([d.motorId,p.ratio,p.drumRadius]);
  if(keys.has(key)||d.id!=='D'+(index+1))throw Error('Design identities must be distinct and ordered.');keys.add(key);
  if(JSON.stringify({...checked,id:d.id})!==JSON.stringify(d))throw Error('Test results changed; run and validate again.');
  // Independent force/speed/power residuals, not model-authored arithmetic.
  const m=calculateHoist(p),omega=m.outputRpm*Math.PI/30;
  if(Math.abs(m.loadTorque-3*9.80665*p.drumRadius)>1e-10||Math.abs(m.liftSpeed-omega*p.drumRadius)>1e-10||Math.abs(m.outputPower-m.motorMechanicalPower*p.efficiency)>1e-10||(!m.stalled&&Math.abs(m.outputPower*m.liftSeconds-3*9.80665*1.2)>1e-9))throw Error('Mechanical balance validation failed.');
 }
 const ranked=[...designs].sort((a,b)=>Number(b.passes)-Number(a.passes)||(a.liftSeconds??Infinity)-(b.liftSeconds??Infinity)||a.torqueUse-b.torqueUse||a.id.localeCompare(b.id));
 return {validated:true,recommendedId:ranked[0].id,goalMet:ranked[0].passes,tested:designs.length,rule:'Fastest design meeting the deadline among those tested; otherwise fastest moving design, or lowest torque utilization if all stall.'};
}
