import {loadSurveyTarget} from '../astronomy/survey.mjs';
import { planTransfer, simulateTransfer, validateTransfer } from '../../science.mjs';
import { loadObservations } from '../astronomy/datasets.mjs';
import { searchTransits, validateTransits } from '../astronomy/transits.mjs';
import { assertTransitResult } from '../astronomy/contracts.mjs';

function definition(name, description, properties = {}) {
  return { type: 'function', function: { name, description, parameters: { type: 'object', properties, additionalProperties: false } } };
}
export function createScienceTools(request) {
  const state = { result: null, validated: false, complete: false };
  const astronomy = request.demo === 'astronomy';
  const definitions = astronomy ? [
    definition('inspect_observations', 'Load and inspect the observation set selected in the controls. Must precede search_transits.'),
    definition('search_transits', 'Search the loaded light curve for periodic dips. Call after inspect_observations.'),
    definition('validate_transits', 'Check repeated dips, secondary eclipses, alternating depths, variability and aliases. Negative or inconclusive findings are valid completed scientific results.'),
    definition('create_report', 'Publish the measured result only after validate_transits. This completes the investigation.')
  ] : [
    definition('calculate_transfer', 'Compute analytical Hohmann burns for the altitudes selected in the controls. Must precede simulation.'),
    definition('simulate_transfer', 'Integrate the planned transfer numerically. Repeating with higher resolution invalidates prior validation. Use 2 or 4 if validation fails.', { resolution: { type: 'integer', enum: [1, 2, 4], description: 'Integration refinement factor; default 1.' } }),
    definition('validate_transfer', 'Check the numerical arrival radius, speed, and final circular orbit after both burns. Must follow simulation.'),
    definition('create_report', 'Publish only after validate_transfer passes. This completes the mission.')
  ];
  const allowed = new Set(definitions.map(d => d.function.name));
  function execute(name, args = {}) {
    if (!allowed.has(name)) throw new Error(`Unknown tool ${name}. Use only the supplied tools.`);
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Tool arguments must be an object.');
    const keys = Object.keys(args);
    if (keys.some(k => name !== 'simulate_transfer' || k !== 'resolution')) throw new Error('Unexpected tool arguments. Experiment controls are authoritative.');
    let output, title, detail;
    if(name!=='create_report')state.complete=false;
    if (name === 'inspect_observations') {
      const observations=request.dataset==='survey'?loadSurveyTarget(request.seed,request.surveyTarget):loadObservations(request.dataset,request.sample,request.seed);
      state.points = observations.points; state.manifest=observations.manifest; state.result = null; state.validated = false;
      output = { dataset: request.dataset, sample:request.sample??0, synthetic: true, ...observations.summary,sha256:state.manifest.sha256,generatorVersion:state.manifest.generatorVersion };
      title = 'Inspect observations'; detail = `${request.dataset==='surprise'?'Random sample':`Sample ${(request.sample??0)+1}`}: loaded ${output.samples} synthetic flux samples spanning ${output.spanDays.toFixed(1)} days.`;
    } else if (name === 'search_transits') {
      if (!state.points) throw new Error('Call inspect_observations first.');
      state.result = { ...searchTransits(state.points), points: state.points, dataset: request.dataset,manifest:state.manifest }; state.validated = false;
      const r = state.result;
      output = { trialPeriodDays: r.period, depthFraction: r.depth / r.baseline, fittedDepthNormalizedFlux:r.depth, baselineNormalizedFlux:r.baseline, heuristicScore: r.snr,requiresValidation:true,scienceVersion:r.scienceVersion,searchProfile:r.searchProfile.id };
      title = 'Search transit periods'; detail = `Searched 2,201 coarse periods and refined period, phase, and duration. Best trial ${r.period.toFixed(5)} days; fitted depth ${(r.depth / r.baseline * 100).toFixed(3)}%.`;
    } else if (name === 'validate_transits') {
      if (!state.result) throw new Error('Call search_transits first.');
      state.result=validateTransits(state.points,state.result);
      const r = state.result; state.validated = true;
      output = { detected: r.detected, likelyBinary: r.binaryFlag, secondaryDepthFraction: r.secondaryDepth, outcome:r.outcome,flags:r.validation.flags,checks:r.validation.checks,caveat:'Synthetic data; heuristic threshold, no calibrated false-alarm probability. A candidate is not a confirmed planet.' };
      title = 'Validate transit evidence'; detail = `${r.events} sampled events; heuristic score ${r.snr.toFixed(1)}. ${output.outcome}.`;
    } else if (name === 'calculate_transfer') {
      state.plan = planTransfer(request.initial, request.target); state.result = null; state.validated = false;
      output = { ...state.plan, distanceUnit: 'km', speedUnit: 'km/s', timeUnit: 's', strategy: 'Hohmann baseline; global optimality not evaluated' };
      title = 'Calculate transfer burns'; detail = `${request.initial} → ${request.target} km; burns ${(output.burn1 * 1000).toFixed(2)} and ${(output.burn2 * 1000).toFixed(2)} m/s. Coast ${(output.seconds / 60).toFixed(2)} min.`;
    } else if (name === 'simulate_transfer') {
      if (!state.plan) throw new Error('Call calculate_transfer first.');
      state.result = simulateTransfer(state.plan, args.resolution ?? 1); state.validated = false;
      const r = state.result;
      output = { steps: r.steps, resolution: r.resolution, radiusErrorKm: r.radiusError, speedErrorKmS: r.arrivalSpeedError, finalSemiMajorKm: r.finalSemiMajor, finalEccentricity: r.finalEccentricity, requiresValidation: true };
      title = 'Simulate transfer coast'; detail = `${r.steps} Runge–Kutta steps; arrival radius error ${(r.radiusError * 1000).toExponential(2)} m.`;
    } else if (name === 'validate_transfer') {
      if (!state.result) throw new Error('Call simulate_transfer first.');
      state.result = validateTransfer(state.result); state.validated = true;
      output = { verified: state.result.verified, action: state.result.verified ? 'create_report' : 'simulate_transfer at higher resolution, then validate again', tolerances: { arrivalRadiusKm: 1e-5, arrivalSpeedKmS: 1e-8, finalSemiMajorKm: 1e-4, finalEccentricity: 1e-6 } };
      title = 'Validate final orbit'; detail = `Arrival speed error ${(state.result.arrivalSpeedError * 1000).toExponential(2)} m/s; final eccentricity ${state.result.finalEccentricity.toExponential(2)}. ${output.verified ? 'Verification passed.' : 'Refine simulation before reporting success.'}`;
    } else {
      if (!state.validated || !state.result) throw new Error('Run scientific analysis and validation before create_report.');
      if (astronomy) assertTransitResult(state.result);
      if (!astronomy && !state.result.verified) throw new Error('Orbit validation failed. Refine simulation and validate again.');
      state.complete = true; output = { complete: true, validated: true };
      title = 'Publish validated result'; detail = 'Plots and measurements come from the scientific tools. The model cannot replace measured values.';
    }
    return { output, trace: [title, detail] };
  }
  return { definitions, state, execute };
}
