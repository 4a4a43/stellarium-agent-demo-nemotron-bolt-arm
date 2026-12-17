import test from 'node:test';
import assert from 'node:assert/strict';
import {buildScenario} from '../core/stellarium-agent/scenarios.mjs';

// Interrupt the first native solver write, not the final displayed scene.
test('sunrise acquires a horizontal camera before the first probe and unwinds a failed prepare',async()=>{
 const site={planet:'Earth',latitude:37,longitude:-122,altitude:25,name:'Local'},props={'StelMovementMgr.equatorialMount':{isWritable:true,value:true},'StelMovementMgr.tracking':{value:true}};
 for(const k of ['Oculars.enableCCD','Oculars.enableOcular','Satellites.flagOrbitLines','Satellites.flagHintsVisible','GridLinesMgr.horizonLineDisplayed','GridLinesMgr.gridlinesDisplayed'])props[k]={isWritable:true,value:false};
 let fixed=false,atProbe,live=false,restored=false;
 const native={plugins:async()=>({}),status:async()=>({location:site,time:{jday:2461000,isTimeNow:true,timerate:1/86400},view:{fov:43}}),properties:async()=>props,view:async()=>({j2000:'[1,0,0]'}),horizontalView:async()=>({altAz:'[0,1,0]'}),selected:async()=>({selected:true,info:{name:'HIP 91262'}}),setProperty:async(k,v)=>{props[k].value=v;},scenarioLocation:async()=>{},catalogInfo:async()=>({}),ensureSunriseDrawable:async()=>{},sunriseCamera:async()=>{fixed=true;},scenarioTime:async t=>{if(t!==2461000){atProbe=fixed;throw Error('interrupted');}},restoreScenarioDirection:async()=>{},setFov:async()=>{},computerTime:async()=>{live=true;},restoreSunriseSelection:async(name,tracking)=>{restored=name==='HIP 91262'&&tracking;}};
 await assert.rejects(buildScenario('sunrise-year',{utc:'2026-12-03',observer:site},native),/interrupted/);
 assert.equal(atProbe,true,'first measurement must not inherit tracking/equatorial pointing');assert.equal(live,true);assert.equal(restored,true);
});
