export const MARS_PROMPT='Find how soon we could leave Earth on a modeled flight path to Mars after today. Show the earliest sampled departure with a checked intercept and animate the journey. Explain why we must aim for where Mars will be when we arrive.';
export const MARS_LAST_START_DATE='2032-01-01';
export function marsLaunchAnchor(date,now){
 const today=now.slice(0,10);
 if(date===undefined)return now;
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00.000Z'))||new Date(date+'T00:00:00.000Z').toISOString().slice(0,10)!==date||date<today||date>MARS_LAST_START_DATE)throw Error('Choose an earliest launch date from today through '+MARS_LAST_START_DATE+' (UTC), within the bundled planetary data.');
 return date===today?now:date+'T00:00:00.000Z';
}
export const isMarsEditPrompt=prompt=>/\b(?:faster|fastest|slower|shorter|shortest|longer|landing|capture|gravity.assist)\b|\b(?:change|set|increase|decrease)\b.*\b(?:route|flight|launch|departure|arrival|speed|engine|thrust|fuel)\b/i.test(prompt);
export function isMarsMissionPrompt(prompt){
 if(typeof prompt!=='string'||/^\s*(?:why|what|how|when|where|does|is|are)\b/i.test(prompt)||/^\s*(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?(?:explain|describe|tell me why)\b/i.test(prompt))return false;
 if(/\bretrograde\b|\bsky\s+(?:track|trajectory|motion)\b|\bapparent\s+motion\b/i.test(prompt))return false;
 return /\bmars\b/i.test(prompt)&&/\b(?:find|plan|plot|simulate|animate|calculate|show)\b/i.test(prompt)&&/\b(?:flight[\s-]*path|trajectory|transfer|journey|travel|trip|route|launch\s+(?:window|opportunity))\b/i.test(prompt);
}
export function assertMarsMissionPrompt(prompt){
 if(!isMarsMissionPrompt(prompt))throw Error('Choose Next Stop: Mars or ask to plan a flight path to Mars.');
 if(isMarsEditPrompt(prompt)||/\b(?:19|20|21)\d{2}\b|\b\d+(?:\.\d+)?\s*(?:days?|months?|years?)\b|\b(?:land(?:ing)?|capture|gravity.assist|return.trip)\b/i.test(prompt))throw Error('This mission uses the computer clock, a fixed three-year departure search and 150–330-day flights, choosing the first validated sampled departure, then the lowest combined excess speed that day. Custom dates, durations, objectives, landing, capture and gravity assists are not implemented. Your sky was preserved.');
}
