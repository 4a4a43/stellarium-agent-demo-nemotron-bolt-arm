// Teaching model: steady-state linear torque/speed motor, ideal brake and sensor.
// No acceleration, electrical power, inertia, cable layering or structural analysis.
export const HOIST_DEFAULTS=Object.freeze({stallTorque:0.6,noLoadRpm:240,ratio:3,efficiency:0.85,mass:2,drumRadius:0.04,targetHeight:1.2});
export function calculateHoist(input){
 const bounds={stallTorque:[0.05,2],noLoadRpm:[30,600],ratio:[2,5],efficiency:[0.5,1],mass:[0.5,8],drumRadius:[0.02,0.08],targetHeight:[0.2,1.8]};
 if(!input||Object.keys(input).some(k=>!Object.hasOwn(bounds,k)))throw Error('Use the labeled bench inputs.');
 for(const [key,[min,max]]of Object.entries(bounds))if(!Number.isFinite(input[key])||input[key]<min||input[key]>max)throw Error('Input outside the teaching model range: '+key);
 if(!Number.isInteger(input.ratio))throw Error('Choose a whole-number gear ratio.');
 const {stallTorque,noLoadRpm,ratio,efficiency,mass,drumRadius,targetHeight}=input;
 const gravity=9.80665,weight=mass*gravity,loadTorque=weight*drumRadius;
 const requiredMotorTorque=loadTorque/(ratio*efficiency);
 const stalled=requiredMotorTorque>=stallTorque;
 const motorRpm=stalled?0:noLoadRpm*(1-requiredMotorTorque/stallTorque);
 const outputRpm=motorRpm/ratio,liftSpeed=outputRpm*2*Math.PI/60*drumRadius;
 return {...input,gravity,weight,loadTorque,requiredMotorTorque,motorRpm,outputRpm,liftSpeed,stalled,
  driverTeeth:20,drivenTeeth:20*ratio,stallLiftForce:stallTorque*ratio*efficiency/drumRadius,
  liftSeconds:stalled?null:targetHeight/liftSpeed,work:weight*targetHeight,outputPower:weight*liftSpeed,
  motorMechanicalPower:requiredMotorTorque*motorRpm*2*Math.PI/60};
}
