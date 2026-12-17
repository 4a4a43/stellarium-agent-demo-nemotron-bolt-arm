// Bundled development-verified pricing reference. Never fetched at runtime.
export const CLOUD_PRICE_REFERENCE=Object.freeze({
  provider:'Anthropic',model:'Claude Sonnet 5.5',currency:'USD',
  inputUsdPerMillion:2,outputUsdPerMillion:10,verifiedOn:'2026-10-29',
  sourceUrl:'https://platform.claude.com/docs/en/about-claude/pricing',
  billing:'Standard global API rates; no cache or batch discounts.'
});

export function estimateCloudCost(metrics,rates=CLOUD_PRICE_REFERENCE,runs=1000){
  if(!Number.isFinite(rates.inputUsdPerMillion)||rates.inputUsdPerMillion<0||rates.inputUsdPerMillion>1000||!Number.isFinite(rates.outputUsdPerMillion)||rates.outputUsdPerMillion<0||rates.outputUsdPerMillion>1000||!Number.isSafeInteger(runs)||runs<1||runs>100000)throw Error('Choose bounded token prices and a projection of 1–100,000 runs.');
  const reference={...CLOUD_PRICE_REFERENCE,inputUsdPerMillion:rates.inputUsdPerMillion,outputUsdPerMillion:rates.outputUsdPerMillion};
  if(reference.inputUsdPerMillion!==CLOUD_PRICE_REFERENCE.inputUsdPerMillion||reference.outputUsdPerMillion!==CLOUD_PRICE_REFERENCE.outputUsdPerMillion)reference.model='Custom rate scenario';
  if(metrics?.tokenUsageComplete!==true||!Number.isSafeInteger(metrics.promptTokens)||metrics.promptTokens<0||!Number.isSafeInteger(metrics.outputTokens)||metrics.outputTokens<0)return {available:false,reason:'Complete local-model token counts are required. Deterministic diagnostics do not measure model usage.',reference};
  const inputUsd=metrics.promptTokens/1e6*reference.inputUsdPerMillion,outputUsd=metrics.outputTokens/1e6*reference.outputUsdPerMillion;
  return {available:true,currency:'USD',localApiFeeUsd:0,inputTokens:metrics.promptTokens,outputTokens:metrics.outputTokens,inputUsd,outputUsd,estimatedCloudApiUsd:inputUsd+outputUsd,projectedRuns:runs,projectedCloudApiUsd:(inputUsd+outputUsd)*runs,reference,
    method:'Local reported token counts summed across agent turns, priced as a proxy for the same tool-based workflow. Scientific tools and playback frames do not multiply the token bill.',
    limitations:'Not a cloud invoice, equivalent-model benchmark or net ROI. Cloud tokenizers differ. Excludes hardware, electricity, cloud tool compute/storage, taxes, subscriptions, caching and batch discounts.'};
}

export function formatUsd(value){
  if(!Number.isFinite(value)||value<0)return '—';
  if(value>0&&value<.0001)return '<$0.0001';
  const digits=value>0&&value<1?4:2;
  return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value);
}
