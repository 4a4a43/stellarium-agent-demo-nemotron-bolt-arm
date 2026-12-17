import {ensureSunriseDrawable} from './picking.mjs';
import {validateViewportSize} from './presentation.mjs';
import {credential,skyPort,ownsSky} from './runtime.mjs';
import {computerClock} from './clock.mjs';
import {WIDE_WEST_VIEW,NATIVE_MIN_FOV_DEG} from './camera.mjs';
import {CONTROL_SPECS,validateArguments,controlEqual} from './control-schema.mjs';
import {discoveryTarget} from './discovery-catalog.mjs';
import {validateFutureFrame} from './future-sky.mjs';
import {validateSunriseFrame} from './sunrise-year.mjs';
import {setTimeout as delay} from 'node:timers/promises';
import {DIPPER_UP,futureFrameAzimuth,futureRollAngles} from './future-sky-camera.mjs';
export function validateCatalogName(name){if(typeof name!=='string'||!name.trim()||name.length>120||/[\x00-\x1f\x7f]/.test(name)||name.includes('://'))throw Error('Use a local catalog name or identifier (up to 120 characters).');return name.trim();}
export const STELLARIUM_ENDPOINT=`http://127.0.0.1:${skyPort}`;
export const TARGETS=['M31','M42','M45','M13','Vega','Deneb','Altair','Sirius','Saturn','Jupiter','Moon'];
export function validateViewGesture(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['dx','dy','zoom'].includes(k)))throw Error('Invalid viewer gesture.');
  const {dx=0,dy=0,zoom=0}=value;
  if(![dx,dy,zoom].every(Number.isFinite)||Math.abs(dx)>2||Math.abs(dy)>2||Math.abs(zoom)>2)throw Error('Viewer gesture exceeds limits.');
  return {dx,dy,zoom};
}
const futurePose=(direction,azimuth)=>'StelMovementMgr.setMountMode(0);StelMovementMgr.lookZenith('+azimuth+');StelMovementMgr.setMountMode(2);StelMovementMgr.setViewDirectionJ2000(core.vec3d('+direction.join(',')+'));';

export function stellariumAdapter({transport=fetch}={}){
  let camera=null,cameraAt=0;
  async function request(path,params={},post=false,signal,textMode=false){
    const repeatable=!post||['main/time','main/view','main/fov','main/window','main/focus','main/move','location/setlocationfields','stelproperty/set'].includes(path);
    for(let attempt=0;attempt<2;attempt++){
      try{return await requestOnce(path,params,post,signal,textMode);}
      catch(error){
        const code=error.cause?.code||error.code;
        if(attempt||!repeatable||signal?.aborted||!(['UND_ERR_SOCKET','ECONNRESET','ECONNREFUSED','UND_ERR_CONNECT_TIMEOUT'].includes(code)||error.name==='TimeoutError'))throw error;
        await new Promise(resolve=>setTimeout(resolve,150));
      }
    }
  }
  async function requestOnce(path,params={},post=false,signal,textMode=false){
    if(process.env.CELESTIAL_REQUIRE_OWNED==='1'&&!ownsSky())throw Error('No ordinary renderer owned by this host.');
    const combined=AbortSignal.any([AbortSignal.timeout(5000),...(signal?[signal]:[])]),query=new URLSearchParams(params);
    // The pinned native HTTP implementation accepts its APIParameters in the
    // query for POST too. This avoids its rejected Node form-body requests.
    const response=await transport(STELLARIUM_ENDPOINT+'/api/'+path+'?'+query,{method:post?'POST':'GET',redirect:'error',signal:combined,headers:{Authorization:'Basic '+Buffer.from(':'+credential()).toString('base64')}});
    if(!response.ok)throw Error(`Stellarium ${path} failed (HTTP ${response.status}).`);
    let raw='',bytes=0;const chunks=[];for await(const b of response.body){bytes+=b.length;if(bytes>(['objects/listobjectsbytype','location/list'].includes(path)?8_000_000:256_000))throw Error('Stellarium response exceeds limit.');chunks.push(Buffer.from(b));}raw=Buffer.concat(chunks).toString('utf8');
    if(!post){if(textMode)return raw;let parsed;try{parsed=JSON.parse(raw);}catch{throw Error('Stellarium returned invalid JSON.');}return parsed;}
    if(raw.trim()!=='ok'&&!(path==='main/focus'&&raw.trim()==='true'))throw Error('Stellarium did not acknowledge the command.');return {ok:true};
  }
  function object(name){if(![...TARGETS,'Sun'].includes(name))throw Error('Object is not in the installed target allowlist.');}
  return {
    ensureSunriseDrawable,
    resizeViewport:async(size,signal)=>{const {width,height}=validateViewportSize(size);await request('main/window',{w:width,h:height},true,signal);return {width,height};},
    status:signal=>request('main/status',{},false,signal),
    computerTime:signal=>{const clock=computerClock();return request('main/time',{time:clock.julianDay,timerate:clock.timerate},true,signal);},
    view:signal=>request('main/view',{coord:'j2000',ref:'off'},false,signal),
    horizontalView:signal=>request('main/view',{coord:'altAz',ref:'off'},false,signal),
    wideWest:async signal=>{
      camera=null;
      await request('main/move',{x:0,y:0},true,signal);
      await request('main/focus',{target:'',mode:'mark'},true,signal);
      await request('main/view',{az:-Math.PI/2,alt:WIDE_WEST_VIEW.altitudeDeg*Math.PI/180,ref:'off'},true,signal);
      await request('main/fov',{fov:WIDE_WEST_VIEW.fov},true,signal);
      return {...WIDE_WEST_VIEW};
    },
    stopTracking:signal=>request('stelproperty/set',{id:'StelMovementMgr.tracking',value:false},true,signal),
    clearSelection:signal=>request('main/focus',{target:'',mode:'mark'},true,signal),
    selected:async signal=>{
      let info;try{info=await request('objects/info',{format:'json'},false,signal);}catch(e){if(e.message.includes('HTTP 404'))return {selected:false};throw e;}
      const name=info['localized-name']||info.name||'Selected celestial object';
      // Query the selection itself: unnamed stars and duplicate catalog aliases
      // must not be resolved again as a different named object.
      const html=await request('objects/info',{format:'html'},false,signal,true);
      const status=await request('main/status',{},false,signal);
      return {selected:true,name:info['localized-name']||name,info,html,catalogNotice:discoveryTarget(info.name||name)?.limitations,context:{utc:status.time?.utc,location:status.location?.name},at:Date.now(),source:'Stellarium 26.3 native object information'};
    },
    properties:signal=>request('stelproperty/list',{},false,signal),
    plugins:signal=>request('main/plugins',{},false,signal),
    choices:(kind,signal)=>{const paths={landscapes:'view/listlandscape',projections:'view/listprojection',cultures:'view/listskyculture'};if(!Object.hasOwn(paths,kind))throw Error('Unknown installed choice type.');return request(paths[kind],{},false,signal);},
    setProperty:async(id,value,signal)=>{
      if(!Object.hasOwn(CONTROL_SPECS,id))throw Error('Setting is not an exposed offline planetarium control.');
      const spec=CONTROL_SPECS[id];validateArguments(value,spec);
      const metadata=await request('stelproperty/list',{},false,signal);if(!metadata[id]?.isWritable)throw Error('This setting is unavailable or read-only in the installed version.');
      if(spec.choices){const choices=await request({landscapes:'view/listlandscape',projections:'view/listprojection',cultures:'view/listskyculture'}[spec.choices],{},false,signal);if(!Object.hasOwn(choices,value))throw Error('Choose an installed option.');}
      const relatedChanges=[];
      if(id==='LandscapeMgr.currentLandscapeID'&&metadata['LandscapeMgr.flagLandscapeSetsLocation']?.value!==false){await request('stelproperty/set',{id:'LandscapeMgr.flagLandscapeSetsLocation',value:false},true,signal);relatedChanges.push({id:'LandscapeMgr.flagLandscapeSetsLocation',before:metadata['LandscapeMgr.flagLandscapeSetsLocation']?.value,value:false,reason:'Keep the explicitly selected observer when changing the landscape.'});}
      await request('stelproperty/set',{id,value:Array.isArray(value)?JSON.stringify(value):value},true,signal);
      for(let attempt=0;attempt<15;attempt++){
        const current=(await request('stelproperty/list',{},false,signal))[id]?.value;
        const actual=Array.isArray(value)&&typeof current==='string'?JSON.parse(current):current;
        const equal=controlEqual(value,actual);
        if(equal)return {id,before:metadata[id].value,value:actual,...(relatedChanges.length?{relatedChanges}:{})};
        await new Promise(r=>setTimeout(r,50));
      }
      throw Error('Native setting readback did not match the requested value.');
    },
    searchCatalog:(query,signal)=>request('objects/find',{str:validateCatalogName(query)},false,signal),
    catalogInfo:(name,signal)=>request('objects/info',{name:validateCatalogName(name),format:'json'},false,signal),
    catalogHtml:(name,signal)=>request('objects/info',{name:validateCatalogName(name),format:'html'},false,signal,true),
    searchLocations:async(query,signal)=>{validateCatalogName(query);const list=await request('location/list',{},false,signal);if(!Array.isArray(list)||!list.every(id=>typeof id==='string'))throw Error('Invalid native location list.');const key=query.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase(),norm=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();const exact=list.filter(id=>norm(id)===key||norm(id.split(',')[0])===key),broad=list.filter(id=>norm(id).includes(key)),cityKey=norm(query.split(',')[0].trim()),matches=exact.length?exact:broad.length?broad:query.includes(',')?list.filter(id=>norm(id.split(',')[0])===cityKey):[];return {query,total:matches.length,ids:matches.filter(id=>id.length<=120).slice(0,10),scope:'Installed location names; choose a returned exact ID. Ambiguous cities need a country or region.'};},
    selectLocation:(id,signal)=>request('location/setlocationfields',{id:validateCatalogName(id)},true,signal),
    catalogTypes:signal=>request('objects/listobjecttypes',{},false,signal),
    catalogPage:async(type,offset=0,signal)=>{
      if(typeof type!=='string'||type.length>80||!Number.isInteger(offset)||offset<0||offset>10_000_000)throw Error('Invalid catalog page.');
      const types=await request('objects/listobjecttypes',{},false,signal);if(!types.some(t=>t.key===type))throw Error('Choose an installed catalog type.');
      const names=await request('objects/listobjectsbytype',{type,english:1},false,signal);if(!Array.isArray(names))throw Error('Invalid catalog response.');return {type,offset,total:names.length,names:names.slice(offset,offset+30),nextOffset:offset+30<names.length?offset+30:null};
    },
    catalogFocus:async(name,fov=25,signal)=>{validateCatalogName(name);if(!Number.isFinite(fov)||fov<NATIVE_MIN_FOV_DEG||fov>120)throw Error('Invalid field of view.');camera=null;await request('objects/info',{name,format:'json'},false,signal);await request('main/focus',{target:name,mode:'center'},true,signal);await request('scripts/direct',{code:'StelMovementMgr.zoomTo('+fov+', 2.0);'},true,signal);await new Promise(resolve=>setTimeout(resolve,2150));signal?.throwIfAborted();return {name,fov};},
    scenarioFocus:async(name,fov,signal)=>{validateCatalogName(name);if(!Number.isFinite(fov)||fov<.005||fov>120)throw Error('Invalid scenario field of view.');await request('objects/info',{name,format:'json'},false,signal);await request('main/focus',{target:name,mode:'center'},true,signal);await request('main/fov',{fov},true,signal);return {name,fov};},
    scenarioFov:(fov,signal)=>{if(!Number.isFinite(fov)||fov<NATIVE_MIN_FOV_DEG||fov>120)throw Error('Invalid saved scenario field of view.');return request('main/fov',{fov},true,signal);},
    setFov:(fov,signal)=>{if(!Number.isFinite(fov)||fov<.1||fov>120)throw Error('Invalid field of view.');return request('main/fov',{fov},true,signal);},
    resetCamera:()=>{camera=null;},
    // Establish vertical up in the local mount before the solver changes dates.
    sunriseCamera:async({azimuthDeg,altitudeDeg,fov},signal)=>{
      if(![azimuthDeg,altitudeDeg,fov].every(Number.isFinite)||azimuthDeg<0||azimuthDeg>180||altitudeDeg!==4||fov<75||fov>120)throw Error('Invalid sunrise horizon camera.');
      camera=null;await request('main/move',{x:0,y:0},true,signal);
      await request('main/focus',{target:'',mode:'mark'},true,signal);
      await request('scripts/direct',{code:'StelMovementMgr.setMountMode(0);StelMovementMgr.setFlagTracking(false);StelMovementMgr.setFlagLockEquPos(false);StelMovementMgr.lookEast(true);'},true,signal);
      await request('main/view',{az:(180-azimuthDeg)*Math.PI/180,alt:altitudeDeg*Math.PI/180,ref:'off'},true,signal);
      await request('main/fov',{fov},true,signal);
    },
    restoreSunriseSelection:(name,tracking)=>request('main/focus',{target:validateCatalogName(name),mode:tracking?'center':'mark'},true),
    levelHorizon:signal=>request('scripts/direct',{code:'(function(){var alt=core.getViewAltitudeAngle();var az=core.getViewAzimuthAngle();core.setMountMode("azimuthal");StelMovementMgr.setFlagTracking(false);core.moveToAltAzi(alt+"d",az+"d",0);})();'},true,signal),
    satelliteRate:active=>{
      if(typeof active!=='boolean')throw Error('Choose play or pause for the prepared ISS pass.');
      camera=null;
      return request('scripts/direct',{code:active?'core.setMountMode("azimuthal");StelMovementMgr.setFlagTracking(false);core.selectObjectByName("ISS (ZARYA)",true);core.setTimeRate(1);':'core.setTimeRate(0);'},true);
    },
    previewRate:active=>request('scripts/direct',{code:active?'core.setMaxFps(60); core.setMinFps(60);':'core.setMinFps(18);'},true),
    gesture:async(value,signal)=>{
      const {dx,dy,zoom}=validateViewGesture(value);
      try{
        if(!camera||performance.now()-cameraAt>300){
          const status=await request('main/status',{},false,signal),view=await request('main/view',{coord:'altAz',ref:'off'},false,signal);
          const fov=status.view?.fov,v=JSON.parse(view.altAz);
          if(!Number.isFinite(fov)||fov<=0||fov>360||!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)||Math.hypot(...v)<.5)throw Error('Invalid native camera state.');
          camera={fov,az:Math.atan2(v[1],v[0]),alt:Math.asin(Math.max(-1,Math.min(1,v[2]/Math.hypot(...v)))),panning:false};
        }
        if(dx||dy){
          if(!camera.panning){await request('main/focus',{target:'',mode:'mark'},true,signal);camera.panning=true;}
          const scale=camera.fov*Math.PI/180;
          camera.az+=dx*scale/Math.max(.1,Math.cos(camera.alt));
          camera.alt=Math.max(-Math.PI/2+.00001,Math.min(Math.PI/2-.00001,camera.alt+dy*scale));
          await request('main/view',{az:camera.az,alt:camera.alt},true,signal);
        }
        if(zoom){camera.fov=Math.max(NATIVE_MIN_FOV_DEG,Math.min(120,camera.fov*Math.exp(zoom)));await request('main/fov',{fov:camera.fov},true,signal);}
        // Retain the intended camera during a gesture burst, so each input can
        // advance the native target without waiting for the 250 ms zoom tween.
        cameraAt=performance.now();return {ok:true};
      }catch(e){camera=null;throw e;}
    },
    info:(name,signal)=>{object(name);return request('objects/info',{name,format:'json'},false,signal);},
    time:async(jd,signal)=>{if(!Number.isFinite(jd)||jd<2451544.5||jd>2488434.5)throw Error('Time is outside 2000–2100.');await request('main/time',{time:jd,timerate:0},true,signal);await new Promise(resolve=>setTimeout(resolve,350));signal?.throwIfAborted();return {ok:true};},
    restoreClusterCamera:async(v,equatorial,{level=false}={})=>{
      if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))throw Error('Invalid original cluster camera.');
      await request('scripts/direct',{code:'core.setMountMode("azimuthal");StelMovementMgr.setFlagTracking(false);'+(level?'StelMovementMgr.lookEast(true);':'StelMovementMgr.lookZenith(180);')} ,true);
      const az=Math.atan2(v[1],v[0]),alt=Math.atan2(v[2],Math.hypot(v[0],v[1]));let correction=0;
      for(let i=0;i<3;i++){
        await request('main/view',{az,alt:alt+correction,ref:'off'},true);await delay(400);
        const ray=JSON.parse((await request('main/view',{coord:'altAz',ref:'off'})).altAz),delta=alt-Math.atan2(ray[2],Math.hypot(ray[0],ray[1]));if(Math.abs(delta)<.0004)break;
        if(i===2||Math.abs(delta)>.1)throw Error('Original Hyades sky altitude did not restore.');correction+=delta;
      }
      if(equatorial)await request('stelproperty/set',{id:'StelMovementMgr.equatorialMount',value:true},true);
    },
    glideToCluster:async(v,fov,up,signal)=>{
      if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)||Math.abs(Math.hypot(...v)-1)>1e-5||!Number.isFinite(fov)||fov<6||fov>35)throw Error('Outside the bounded Hyades glide.');
      const start=JSON.parse((await request('main/view',{coord:'j2000',ref:'off'},false,signal)).j2000),wide=(await request('main/status',{},false,signal)).view.fov;
      const dot=Math.max(-1,Math.min(1,start.reduce((s,x,i)=>s+x*v[i],0))),arc=Math.acos(dot),side=v.map((x,i)=>x-dot*start[i]),norm=Math.hypot(...side);
      const {startDeg}=futureRollAngles(v,up);const began=performance.now();
      for(let i=0;i<=120;i++){
        signal.throwIfAborted();const t=i/120,e=t*t*(3-2*t),ray=v.map((x,j)=>norm<1e-7?x:start[j]*Math.cos(arc*e)+side[j]/norm*Math.sin(arc*e));
        await request('scripts/direct',{code:'StelMovementMgr.setViewDirectionJ2000(core.vec3d('+ray.join(',')+'));StelMovementMgr.zoomTo('+(wide*(fov/wide)**e)+',0);'},true);
        await delay(Math.max(0,began+(i+1)*4000/120-performance.now()),undefined,{signal});
      }
      const rolling=performance.now();for(let i=0;i<=45;i++){
        signal.throwIfAborted();const t=i/45;await request('scripts/direct',{code:futurePose(v,-startDeg*(1-t*t*(3-2*t)))},true);
        await delay(Math.max(0,rolling+(i+1)*1500/45-performance.now()),undefined,{signal});
      }
      const status=await request('main/status',{},false,signal),ray=JSON.parse((await request('main/view',{coord:'j2000',ref:'off'},false,signal)).j2000);
      if(Math.abs(status.view.fov-fov)>.05||Math.hypot(...ray.map((x,i)=>x-v[i]))>.002)throw Error('Hyades camera did not settle.');
    },
    clusterFrame:async(start,jd,v,fov,signal)=>{
      if(!Number.isFinite(start)||start<2451544.5||start>2488434.5||!Number.isFinite(jd)||jd<start||jd>start+190000*365.25||!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)||Math.abs(Math.hypot(...v)-1)>1e-5||!Number.isFinite(fov)||fov<6||fov>35)throw Error('Outside the bounded Hyades comparison.');
      return request('scripts/direct',{code:'core.setTimeRate(0);core.setJDay('+jd+');StelMovementMgr.setFlagTracking(false);'+futurePose(v,0)+'StelMovementMgr.zoomTo('+fov+',0);'},true,signal);
    },
    futureSkyFrame:async(start,jd,direction,fov,signal)=>{
      validateFutureFrame(start,jd,direction,fov);
      return request('scripts/direct',{code:'core.setTimeRate(0);core.setJDay('+jd+');StelMovementMgr.setFlagTracking(false);'+futurePose(direction,futureFrameAzimuth(direction))+'StelMovementMgr.zoomTo('+fov+',0);'},true,signal);
    },
    sunriseFrame:(start,end,jd)=>{
      validateSunriseFrame(start,end,jd);
      return request('scripts/direct',{code:'core.setTimeRate(0);core.setJDay('+jd+');StelMovementMgr.setFlagTracking(false);'},true);
    },
    futureSkyUp:async signal=>{
      await request('scripts/direct',{code:'StelMovementMgr.setMountMode(0);StelMovementMgr.setFlagTracking(false);StelMovementMgr.lookZenith(180);'},true,signal);
      const up=JSON.parse((await request('main/view',{},false,signal)).j2000),length=Math.hypot(...up);
      if(up.length!==3||!up.every(Number.isFinite)||Math.abs(length-1)>1e-5)throw Error('Native stellar camera orientation unavailable.');
      return up.map(x=>x/length);
    },
    glideToFutureSky:async(direction,fov,up,signal)=>{
      validateFutureFrame(2451545,2451545,direction,fov);
      const {startDeg,deltaDeg}=futureRollAngles(direction,up);
      // Native automove holds the current mount's north; its aimUp is overwritten
      // each tick in 26.3. Finish the glide, then ease the actual native roll.
      await request('scripts/direct',{code:'StelMovementMgr.moveToJ2000(core.vec3d('+direction.join(',')+'),core.vec3d('+DIPPER_UP.join(',')+'),3.5);StelMovementMgr.zoomTo('+fov+',3.5);'},true,signal);
      await delay(3700,undefined,{signal});
      const started=performance.now(),duration=2400,steps=72;
      for(let i=0;i<=steps;i++){
        signal?.throwIfAborted();const t=i/steps,eased=t*t*(3-2*t),azimuth=-(startDeg+deltaDeg*eased);
        // All four operations execute together, without presenting the temporary
        // zenith pose. lookZenith sets XY up in AltAz; the mount switch interprets
        // those components in Galactic coordinates before restoring the center.
        await request('scripts/direct',{code:futurePose(direction,azimuth)},true,signal);
        const wait=started+(i+1)*duration/steps-performance.now();if(i<steps&&wait>0)await delay(wait,undefined,{signal});
      }
    },
    scenarioTime:async(jd,signal)=>{
      if(!Number.isFinite(jd)||jd<2086302.5||jd>2488434.5)throw Error('Scenario time is outside 1000–2100.');
      await request('main/time',{time:jd,timerate:0},true,signal);await new Promise(resolve=>setTimeout(resolve,100));signal?.throwIfAborted();return {ok:true};
    },
    scenarioLocation:(site,signal)=>{
      if(!site||Object.keys(site).some(k=>!['planet','name','latitude','longitude','altitude'].includes(k))||typeof site.name!=='string'||site.name.length>100||/[\x00-\x1f\x7f]/.test(site.name)||!['Earth','Mars'].includes(site.planet)||!Number.isFinite(site.latitude)||Math.abs(site.latitude)>90||!Number.isFinite(site.longitude)||Math.abs(site.longitude)>180||!Number.isFinite(site.altitude)||Math.abs(site.altitude)>10000)throw Error('Invalid scenario observer.');
      return request('location/setlocationfields',{...site},true,signal);
    },
    restoreScenarioDirection:async(vector,signal)=>{if(!Array.isArray(vector)||vector.length!==3||!vector.every(Number.isFinite)||Math.hypot(...vector)<.5)throw Error('Invalid saved direction.');camera=null;await request('main/focus',{target:'',mode:'mark'},true,signal);return request('main/view',{j2000:JSON.stringify(vector)},true,signal);},
    scenarioCamera:async(pose,signal)=>{
      if(!Number.isFinite(pose.azimuthDeg)||pose.azimuthDeg<0||pose.azimuthDeg>360||!Number.isFinite(pose.altitudeDeg)||Math.abs(pose.altitudeDeg)>89||!Number.isFinite(pose.fov)||pose.fov<.1||pose.fov>120)throw Error('Invalid scenario camera.');
      camera=null;await request('main/move',{x:0,y:0},true,signal);await request('main/focus',{target:'',mode:'mark'},true,signal);
      await request('main/view',{az:(180-pose.azimuthDeg)*Math.PI/180,alt:pose.altitudeDeg*Math.PI/180,ref:'off'},true,signal);return request('main/fov',{fov:pose.fov},true,signal);
    },
    location:(site,signal)=>{if(!Number.isFinite(site.latitude)||Math.abs(site.latitude)>90||!Number.isFinite(site.longitude)||Math.abs(site.longitude)>180)throw Error('Invalid Earth observer.');return request('location/setlocationfields',{planet:'Earth',latitude:site.latitude,longitude:site.longitude,altitude:site.altitude||0,name:site.name},true,signal);},
    focus:(name,fov=25,signal)=>{object(name);if(!TARGETS.includes(name)||!Number.isFinite(fov)||fov<1||fov>100)throw Error('Invalid target or field of view.');return request('main/focus',{target:name,mode:'center'},true,signal).then(()=>request('main/fov',{fov},true,signal));},
    // Fixed developer-authored capture only; never receives script text or paths.
    capture:signal=>request('scripts/direct',{code:process.env.CELESTIAL_NATIVE_GUI==='1'
      ? 'core.setGuiVisible(true); core.screenshot("celestial-live", false, "", true, "jpg");'
      : 'core.setGuiVisible(false); core.screenshot("celestial-live", false, "", true, "jpg");'},true,signal)
  };
}
