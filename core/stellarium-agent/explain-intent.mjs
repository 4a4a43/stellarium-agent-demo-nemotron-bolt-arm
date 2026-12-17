import {isViewHelp,viewRequests} from './view-intent.mjs';

// Questions never acquire scene-edit permission. Explicit mixed action requests
// retain the ordinary bounded control path.
export function isExplainQuestion(prompt=''){
  const text=prompt.trim();
  if(isViewHelp(text)&&/\b(?:turn|switch|enable|disable|show|hide|display|set|on|off|visible|invisible|hidden|faint)\b/i.test(text))return false;
  if(/^(?:please\s+)?(?:can|could|would|will)\s+you\s+(?:please\s+)?(?:show|find|zoom|center|centre|navigate|turn|hide|enable|disable|remove|set|go|take)\b/i.test(text))return false;
  if(/\b(?:tonight|observing plan|above (?:the )?horizon|where (?:is|are))\b/i.test(text))return false;
  if(/\b(?:mars|saturn|jupiter|venus|mercury|uranus|neptune|moon|sun|sirius|betelgeuse|m\s*\d+|ngc\s*\d+|hip\s*\d+)\b/i.test(text)&&/\b(?:how far|how bright|distance|magnitude|properties|coordinates|azimuth|altitude)\b/i.test(text))return false;
  const factHeading=/^(?:mars|phobos|saturn|andromeda(?: galaxy)?|m\s*31|ngc\s*224|horsehead(?: nebula)?|barnard\s*33|b\s*33|(?:2026\s*)?ed\s*138|toi[\s-]*561\s*b|(?:our |the )?moon)\s+facts[.!?]?$/i.test(text);
  if(!factHeading&&!/^(?:please\s+)?(?:why|how|what|who|explain|describe|does|do|is|are|was|were|can|could|would|will)\b|^(?:please\s+)?(?:tell me about|facts? (?:about|on)|(?:give|share|list)\s+(?:me\s+)?(?:some\s+)?(?:scientific\s+)?facts?)\b/i.test(text))return false;
  if(viewRequests(text).some(r=>Object.hasOwn(r,'value')))return false;
  return !/\b(?:and then|then|and|also)\s+(?:please\s+)?(?:show|find|zoom|center|centre|navigate|turn|hide|enable|disable|remove|set|go)\b/i.test(text);
}
