export const REAL_TIME_RATE=1/86400;
export function computerClock(now=Date.now()){
  if(!Number.isFinite(now)||now<Date.UTC(2000,0,1)||now>=Date.UTC(2101,0,1))throw Error('Computer clock must be within the supported years 2000–2100.');
  return {utc:new Date(now).toISOString().replace(/\.\d{3}Z$/,'Z'),julianDay:now/86400000+2440587.5,timerate:REAL_TIME_RATE};
}
export function validateClockRequest(body){
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['mode','utc'].includes(k))||!['live','simulation'].includes(body.mode))throw Error('Choose live computer time or a fixed simulation time.');
  if(body.mode==='live'){if(body.utc!==undefined)throw Error('Live time comes only from the computer clock.');return {mode:'live'};}
  if(typeof body.utc!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(body.utc)||!Number.isFinite(Date.parse(body.utc))||new Date(body.utc).toISOString().replace('.000Z','Z')!==body.utc||body.utc<'2000-01-01'||body.utc>='2101-01-01')throw Error('Choose a valid UTC simulation time from 2000 through 2100.');
  return {mode:'simulation',utc:body.utc};
}
