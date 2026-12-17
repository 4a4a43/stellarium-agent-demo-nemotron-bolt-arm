import {loadRealObservations, REAL_COMPARISON} from '../astronomy/real-observations.mjs';
import {searchRealTransits, validateRealTransits} from '../astronomy/real-transits.mjs';

const steps = [
  ['inspect_real_observations', 'Inspect the bundled real photometry, dates, uncertainty and processing.'],
  ['search_real_transits', 'Search the observed flux for repeated dips without catalog ephemerides.'],
  ['validate_real_transits', 'Recompute the fit and check individual events, secondary dips and alternating depths. Inconclusive and negative findings are valid.'],
  ['create_report', 'Publish measured evidence, then reveal the independent catalog comparison.']
];

export function createRealPhotometryTools(request, {signal} = {}) {
  const state = {complete: false, result: null};
  let stage = 0, observations, analysis;

  return {
    mode: 'real-photometry',
    state,
    get definitions() {
      return steps.slice(stage, stage + 1).map(([name, description]) => ({
        type: 'function',
        function: {
          name, description,
          parameters: {type: 'object', properties: {}, additionalProperties: false}
        }
      }));
    },
    async execute(name, args = {}) {
      if (!args || typeof args !== 'object' || Array.isArray(args) ||
          Object.keys(args).length || name !== steps[stage]?.[0]) {
        throw Error('Follow the exposed real-observation tools in order, with no arguments.');
      }
      signal?.throwIfAborted();
      let output, detail;

      if (stage === 0) {
        observations = loadRealObservations(request.observationId);
        output = {
          synthetic: false,
          samples: observations.points.length,
          spanDays: observations.summary.spanDays,
          timeSystem: observations.manifest.timeSystem,
          processing: observations.manifest.processing,
          sha256: observations.sha256
        };
        detail = 'Loaded real Kepler measurements and reported flux errors; catalog periods are withheld from the search.';
      }
      if (stage === 1) {
        analysis = await searchRealTransits(observations.points, observations.errors, {signal});
        output = {
          periodDays: analysis.period,
          durationHours: analysis.duration * 24,
          depthPpm: analysis.depth * 1e6,
          requiresValidation: true
        };
        detail = `Searched 2–20 days without a supplied planet period. Strongest trial: ${analysis.period.toFixed(4)} days.`;
      }
      if (stage === 2) {
        analysis = validateRealTransits(observations.points, observations.errors, analysis);
        output = {outcome: analysis.outcome, checks: analysis.checks, flags: analysis.flags, validated: true};
        detail = `Recomputed the fit: ${analysis.checks.supportedEvents} supported dips; ${analysis.outcome}.`;
      }
      if (stage === 3) {
        analysis = validateRealTransits(observations.points, observations.errors, analysis);
        state.result = {
          kind: 'real-photometry',
          id: observations.id,
          manifest: observations.manifest,
          summary: observations.summary,
          analysis,
          comparison: {
            ...REAL_COMPARISON,
            periodDifferenceDays: analysis.period - REAL_COMPARISON.publishedPeriodDays,
            consistentPeriod: Math.abs(analysis.period - REAL_COMPARISON.publishedPeriodDays) < .05 &&
              analysis.outcome === 'repeating transit-like dips'
          }
        };
        state.complete = true;
        output = {complete: true, validated: true};
        detail = 'Published measured evidence and a separately attributed catalog comparison. This is not new planet confirmation.';
      }
      stage++;
      return {output, trace: [steps[stage - 1][0].replaceAll('_', ' '), detail]};
    }
  };
}
