import test from 'node:test';
import assert from 'node:assert/strict';
import {buildScenario,applyScenarioScene,restoreScenario} from '../core/stellarium-agent/scenarios.mjs';
import {revealTransition} from '../core/stellarium-agent/reveal-transition.mjs';

const atmosphere='LandscapeMgr.atmosphereDisplayed', ground='LandscapeMgr.landscapeDisplayed';
const grid='GridLinesMgr.galacticGridDisplayed', master='GridLinesMgr.gridlinesDisplayed', color='GridLinesMgr.galacticGridColor';

test('numbered Reveal uses orange without inheriting the profile color, and restores it on handoff',async()=>{
 const originalColor=[.24,.44,.77], values={[atmosphere]:true,[ground]:true,[grid]:false,[master]:false,[color]:originalColor};
 const snapshot=()=>new Proxy({}, {get:(_,key)=>({isWritable:true,value:values[key]??false})});
 const location={name:'San Jose',planet:'Earth',latitude:37,longitude:-122,altitude:25};
 const time={jday:2461390,timerate:0,utc:'2026-12-15T00:00:00Z'};
 const direction={j2000:'[0,1,0]',altAz:'[0,1,0]'}; const stages=[],writes=[];
 const native={plugins:async()=>({}),properties:async()=>snapshot(),status:async()=>({location,time,view:{fov:70}}),view:async()=>direction,horizontalView:async()=>direction,
  setProperty:async(id,value)=>{values[id]=value;writes.push([id,value]);},scenarioLocation:async()=>{},scenarioTime:async()=>{},restoreScenarioDirection:async()=>{},setFov:async()=>{}};
 const plan=await buildScenario('reveal',{observer:location,julianDay:time.jday},native);
 assert.deepEqual(plan.scenes.slice(1).map(s=>s.settings[color]),[[1,.55,.2],[1,.55,.2]]);
 for(let i=0;i<3;i++){
  await applyScenarioScene(plan,i,native); stages.push([values[atmosphere],values[grid],values[ground]]);
  if(i>0)assert.deepEqual(values[color],[1,.55,.2]);
 }
 assert.deepEqual(stages,[[false,false,true],[false,true,true],[false,true,false]]);
 assert.deepEqual(writes.filter(([id,value])=>id===grid&&value===true||[atmosphere,ground].includes(id)&&value===false),[[atmosphere,false],[grid,true],[ground,false]]);
 assert.equal(values[master],true);
 await restoreScenario(plan,native);
 assert.deepEqual(values[color],originalColor);
 assert.deepEqual([values[atmosphere],values[grid],values[ground],values[master]],[true,false,true,false]);
});

test('shared grid fade preserves the Hyades intro color without a Reveal override',async()=>{
 const staged=[1,.55,.12], writes=[];
 const native={properties:async()=>({[grid]:{value:false},[master]:{value:true},[color]:{value:JSON.stringify(staged),isWritable:true}}),
  setProperty:async(id,value)=>writes.push([id,value])};
 await revealTransition(1,native,undefined,{timing:{fadeMs:0,steps:2}});
 assert.deepEqual(writes.at(-1),[color,staged]);
});
