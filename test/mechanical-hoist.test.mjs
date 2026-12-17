import {test} from 'node:test';import assert from 'node:assert/strict';
import {calculateHoist,HOIST_DEFAULTS} from '../core/mechanical/hoist.mjs';
test('hoist balances load torque, gear speed and mechanical energy',()=>{
 const m=calculateHoist(HOIST_DEFAULTS);
 assert.equal(m.driverTeeth,20);assert.equal(m.drivenTeeth,60);assert.equal(m.stalled,false);
 assert.ok(Math.abs(m.loadTorque-0.784532)<1e-10);
 assert.ok(Math.abs(m.outputRpm*m.ratio-m.motorRpm)<1e-10);
 assert.ok(Math.abs(m.outputPower-m.motorMechanicalPower*m.efficiency)<1e-10);
 assert.ok(Math.abs(m.outputPower*m.liftSeconds-m.mass*m.gravity*m.targetHeight)<1e-10);
});
test('an overloaded or exactly balanced motor cannot lift; brake holds the load',()=>{
 const m=calculateHoist({...HOIST_DEFAULTS,mass:8});assert.equal(m.stalled,true);assert.equal(m.liftSpeed,0);assert.equal(m.liftSeconds,null);assert.equal(m.outputPower,0);
 const balanced=calculateHoist({...HOIST_DEFAULTS,mass:1,drumRadius:0.04,ratio:2,efficiency:1,stallTorque:9.80665*.04/2});assert.equal(balanced.stalled,true);
});
test('increased reduction can rescue a stalled design without creating energy',()=>{
 const direct=calculateHoist({...HOIST_DEFAULTS,mass:3.5,ratio:2}),reduced=calculateHoist({...HOIST_DEFAULTS,mass:3.5,ratio:5});
 assert.equal(direct.stalled,true);assert.equal(reduced.stalled,false);assert.equal(direct.work,reduced.work);assert.ok(reduced.stallLiftForce>direct.stallLiftForce);
});
test('teaching model rejects incomplete, nonfinite and unsupported inputs',()=>{
 for(const input of [{},{...HOIST_DEFAULTS,mass:NaN},{...HOIST_DEFAULTS,ratio:2.5},{...HOIST_DEFAULTS,efficiency:1.1},{...HOIST_DEFAULTS,targetHeight:0},{...HOIST_DEFAULTS,shell:'run'}])assert.throws(()=>calculateHoist(input));
});
