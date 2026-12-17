import test from 'node:test';
import assert from 'node:assert/strict';
import {toolStep,outcome,reportConclusion} from '../public/investigation-journal.js';
test('reuse verified scenario teaching and limits once, not report boilerplate',()=>{
 const r={validation:{valid:true},scenario:{id:'reveal',explanations:['Science.'],limitations:['Limit.','Science.']},answer:{paragraphs:['Replay instructions.','Science.']}};
 assert.equal(reportConclusion(r),'Science. Limit.');r.validation.valid=false;assert.equal(reportConclusion(r),'');
});
test('project only authored actions, never tool arguments or output',()=>{
 assert.equal(toolStep('__proto__','ok'),null);
 assert.equal(toolStep('<think>','started'),null);
 assert.match(toolStep('validate_scenario','ok'),/Verified/);
});
for(const [key,n,pattern] of [['reveal',3,/3 scenes played/],['future-sky',80000,/80,000 years/],['star_cluster',10000,/10,000 years/],['mars-transfer',210,/210 days/],['sunrise-year',78.4,/78.4°/],['gravitational_lensing',.24,/0.24°/]])test(key+' endpoint',()=>assert.match(outcome(key,n),pattern));
