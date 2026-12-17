import {CONTROL_SPECS} from './control-schema.mjs';
export const DEFAULT_SKY=Object.freeze({azimuthDeg:180,altitudeDeg:12,fov:70});
export function validateViewportSize(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['width','height'].includes(k))||!Number.isInteger(value.width)||!Number.isInteger(value.height)||value.width<320||value.width>2560||value.height<100||value.height>1440||value.width*value.height>3000000)throw Error('Invalid bounded native viewport size.');return {width:value.width,height:value.height};
}
export async function initializeSky(native){
 await native.stopTracking();await native.clearSelection();
 await native.location({name:'San Jose · demonstration site',latitude:37.3382,longitude:-121.8863,altitude:25});
 const p=await native.properties();const settings={'Oculars.enableOcular':false,'Oculars.enableCCD':false,'Oculars.flagHideGridsLines':false,'LandscapeMgr.currentLandscapeID':'guereins','LandscapeMgr.flagLandscapeUseTransparency':false,'LandscapeMgr.landscapeTransparency':0,'LandscapeMgr.landscapeDisplayed':true,'LandscapeMgr.atmosphereDisplayed':true,'LandscapeMgr.fogDisplayed':false,'StelSkyCultureMgr.currentSkyCultureID':'modern','ConstellationMgr.zodiacDisplayed':false,'ConstellationMgr.artDisplayed':false,'ConstellationMgr.linesDisplayed':false,'ConstellationMgr.namesDisplayed':false,'ConstellationMgr.boundariesDisplayed':false,'Exoplanets.showExoplanets':false,'Satellites.flagHintsVisible':false,'Satellites.flagLabelsVisible':false,'Satellites.flagOrbitLines':false,'StelApp.nightMode':false};
 for(const id of Object.keys(p))if(/^GridLinesMgr\..*Displayed$/.test(id))settings[id]=id==='GridLinesMgr.gridlinesDisplayed';
 for(const [id,value]of Object.entries(settings))if(p[id]?.isWritable&&CONTROL_SPECS[id])await native.setProperty(id,value);
 await native.computerTime();await native.scenarioCamera(DEFAULT_SKY);await native.levelHorizon();return {pose:DEFAULT_SKY,mode:'live',native:await native.status()};
}
