import {test} from 'node:test';
import assert from 'node:assert/strict';
import {transitModel,transitPosition,observationModel,observedFluxAt,binaryPosition} from '../public/transit-player.js';
const fixture=()=>({outcome:'transit candidate',period:5,duration:.2,epoch:1,depth:.01,baseline:1,radiusEarth:10.9076,points:[[0,1],[1,.99],[11,.99],[15,1]],validation:{reportEligible:true,eventEvidence:[{cycle:0,supported:true},{cycle:1,supported:false},{cycle:2,supported:true}]}});
test('transit illustration derives its radius ratio and timing from the measured result',()=>{
  const model=transitModel(fixture());assert.equal(model.radiusRatio,.1);assert.deepEqual(model.centers,[1,11]);
  assert.equal(model.windowDays,.8);assert.equal(model.period,5);
  const middle=transitPosition(model,1,100);assert.ok(Math.abs(middle.x)<1e-9);assert.equal(middle.planetRadius,10);assert.equal(middle.inTransit,true);
  assert.ok(Math.abs(transitPosition(model,.9,100).x+110)<1e-9);assert.ok(Math.abs(transitPosition(model,1.1,100).x-110)<1e-9);
  assert.ok(Math.abs(transitPosition(model,6,100).x)<1e-9);
});
test('binary illustration follows measured event depths without deriving stellar radii or a physical orbital period',()=>{
  const data={...fixture(),outcome:'likely eclipsing binary'};
  data.validation.eventEvidence=[{cycle:0,supported:true,depth:.03},{cycle:1,supported:true,depth:.016},{cycle:2,supported:false,depth:.001}];
  const model=observationModel(data);assert.equal(model.kind,'binary');assert.equal(model.period,5);assert.deepEqual(model.centers,[1,6]);
  assert.equal(binaryPosition(model,0,1).depth,.03);assert.equal(binaryPosition(model,1,6).depth,.016);
  assert.equal(binaryPosition(model,1,6).inEclipse,true);assert.equal(binaryPosition(model,1,7).inEclipse,false);
  assert.equal(model.radiusRatio,undefined);assert.equal(model.radiusEarth,undefined);
});
test('quiet and uncertain illustrations ignore rejected trial fits and leave unobserved flux unknown',()=>{
  for(const [outcome,kind] of [['no convincing transit','quiet'],['inconclusive','uncertain']]){
    const data={...fixture(),outcome,period:NaN,epoch:NaN,depth:NaN,duration:NaN,points:[[0,1],[.1,.999],[.2,1.001],[2,1]],quality:{medianFlux:1,cadenceDays:.1}};
    const model=observationModel(data);assert.equal(model.kind,kind);assert.equal(model.period,null);assert.equal(model.duration,null);assert.equal(model.radiusRatio,undefined);
    assert.equal(observedFluxAt(model,.11),.999);assert.equal(observedFluxAt(model,1),null);assert.equal(observedFluxAt(model,2.1),null);
    if(kind==='uncertain')assert.ok(model.centers[0]+model.windowDays/2>model.last);
  }
  assert.equal(observationModel({...fixture(),validation:{reportEligible:false}}),null);
});
test('radius scaling respects normalized flux rather than assuming baseline exactly one',()=>{
  const data=fixture();data.baseline=1.02;data.depth=.0102;assert.ok(Math.abs(transitModel(data).radiusRatio-.1)<1e-12);
});
test('a planet illustration requires a validated candidate with a supported observed event',()=>{
  for(const outcome of ['no convincing transit','likely eclipsing binary','inconclusive'])assert.equal(transitModel({...fixture(),outcome}),null);
  assert.equal(transitModel({...fixture(),validation:{reportEligible:false}}),null);
  assert.throws(()=>transitModel({...fixture(),duration:6}));assert.throws(()=>transitModel({...fixture(),depth:-.1}));
  assert.throws(()=>transitModel({...fixture(),validation:{reportEligible:true,eventEvidence:[]}}));
});
