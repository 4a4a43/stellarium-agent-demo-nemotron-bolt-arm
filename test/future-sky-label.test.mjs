import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {FUTURE_SETTINGS} from '../core/stellarium-agent/future-sky.mjs';
import {buildScenario, applyScenarioScene, restoreScenario} from '../core/stellarium-agent/scenarios.mjs';

const culture='StelSkyCultureMgr.currentSkyCultureID';
const names='AsterismMgr.namesDisplayed', isolate='AsterismMgr.isolateAsterismSelected';
const members=[53910,54061,58001,59774,62956,65378,67301];

test('future sky uses the installed seven-star asterism named exactly Big Dipper in English',async t=>{
 if(!existsSync(new URL('../.local/stellarium/win64/',import.meta.url)))return t.skip('Offline Stellarium not provisioned');
 const file=new URL(`../.local/stellarium/win64/app/skycultures/${FUTURE_SETTINGS[culture]}/index.json`,import.meta.url);
 const catalog=JSON.parse(await readFile(file,'utf8'));
 const matches=catalog.asterisms.filter(a=>a.common_name?.english==='Big Dipper');
 assert.equal(matches.length,1);
 assert.deepEqual([...new Set(matches[0].lines.flat())].sort((a,b)=>a-b),members);
});

test('both epochs show the native label; return restores the incoming culture and asterism controls',async()=>{
 const observer={name:'Test',planet:'Earth',latitude:10,longitude:20,altitude:0},start=2461342.5;
 const state={...FUTURE_SETTINGS,[culture]:'modern',[names]:false,[isolate]:true,'AsterismMgr.linesDisplayed':false,'Satellites.flagOrbitLines':false};
 const before={...state};let jd=start,direction=[1,0,0],fov=60;
 const native={plugins:async()=>({}),status:async()=>({location:observer,time:{jday:jd,timerate:0},view:{fov}}),
  properties:async()=>Object.fromEntries(Object.entries(state).map(([k,value])=>[k,{value,isWritable:true}])),setProperty:async(k,v)=>{state[k]=v;},
  view:async()=>({j2000:JSON.stringify(direction)}),futureSkyUp:async()=>[0,0,1],futureSkyFrame:async(_,j,d,f)=>{jd=j;direction=d;fov=f;},
  catalogInfo:async id=>({raJ2000:150+members.indexOf(Number(id.slice(4)))*(3+(jd-start)/365.25/100000),decJ2000:55}),
  scenarioTime:async j=>{jd=j;},scenarioLocation:async()=>{},clearSelection:async()=>{},restoreScenarioDirection:async d=>{direction=d;},setFov:async f=>{fov=f;},levelHorizon:async()=>{}};
 const plan=await buildScenario('future-sky',{observer,julianDay:start},native);
 for(const index of [0,1]){
  await applyScenarioScene(plan,index,native);
  assert.equal(state[culture],'modern_rey');assert.equal(state[names],true);assert.equal(state[isolate],false);
 }
 await restoreScenario(plan,native);assert.deepEqual(state,before);
});
