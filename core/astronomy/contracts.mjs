export const OUTCOMES = Object.freeze(['transit candidate','likely eclipsing binary','no convincing transit','inconclusive']);
export function assertTransitResult(result) {
  if(!result || result.schemaVersion!==1 || !OUTCOMES.includes(result.outcome))throw new Error('Invalid transit result contract or outcome.');
  if(result.units?.period!=='day'||result.units?.duration!=='day'||result.units?.depth!=='normalized flux')throw new Error('Invalid transit result units.');
  for(const key of ['period','epoch','duration','depth','baseline','score','snr','secondaryDepth'])if(!Number.isFinite(result[key]))throw new Error(`Invalid transit result number: ${key}`);
  if(result.period<1.5||result.period>8.1||result.duration<.025||result.duration>.6||result.score<0||result.snr<0)throw new Error('Transit result lies outside its supported search profile.');
  const detected=['transit candidate','likely eclipsing binary'].includes(result.outcome);
  if(result.detected!==detected||result.binaryFlag!==(result.outcome==='likely eclipsing binary'))throw new Error('Transit result flags do not match its evidence outcome.');
  if(result.outcome!=='transit candidate'&&result.radiusEarth!==null)throw new Error('A companion radius may only be estimated for a transit candidate.');
  if(result.outcome==='transit candidate'&&(!Number.isFinite(result.radiusEarth)||result.radiusEarth<=0))throw new Error('Invalid candidate radius estimate.');
  if(!Number.isInteger(result.events)||result.events<0||result.validation?.reportEligible!==true||result.validation.outcome!==result.outcome)throw new Error('Transit result requires consistent validation evidence.');
  return result;
}
