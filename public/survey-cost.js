import {createLocalCost} from './local-cost.js';

export const createSurveyCost=()=>createLocalCost({prefix:'survey',scope:'screening run',readyText:'Screen the survey to measure the agent’s token use. Estimates cover this screening run only; candidate follow-ups are separate.'});
