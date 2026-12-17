import {LIFTING_GOAL,LIFTING_MOTORS,LIFTING_LIMITS,LIFTING_PROMPT,testLiftingDesign,validateLiftingDesigns} from '../mechanical/lifting-design.mjs';

const empty={type:'object',properties:{},additionalProperties:false};
const designSchema={type:'object',properties:{motorId:{type:'string',enum:LIFTING_MOTORS.map(m=>m.id)},ratio:{type:'integer',minimum:2,maximum:5},drumRadiusCm:{type:'number',minimum:2,maximum:8,multipleOf:0.5}},required:['motorId','ratio','drumRadiusCm'],additionalProperties:false};
export function createMechanicalTools(request){
 if(request.scenario!=='lifting-machine'||request.prompt!==LIFTING_PROMPT)throw Error('Choose the Design a lifting machine scenario. Its fixed brief is authoritative.');
 const state={complete:false,result:null},designs=[];let stage='brief',validation=null;
 const tools=()=>stage==='brief'?[['read_design_brief','Read the fixed lifting goal, synthetic motor catalog, equations and limits.',empty]]
  :stage==='test'?[['test_design','Choose and simulate a motor not yet tested, with your chosen gear ratio and drum radius. Compare all three motors before reviewing.',{...designSchema,properties:{...designSchema.properties,motorId:{type:'string',enum:LIFTING_MOTORS.filter(m=>!designs.some(d=>d.motorId===m.id)).map(m=>m.id)}}}]]
  :stage==='review'?[['review_designs','Compare the first three measured designs before deciding whether to revise.',empty]]
  :stage==='decide'?[...(designs.length<5?[['revise_design','Test an additional distinct design to improve the measured result, up to five total.',designSchema]]:[]),['validate_designs','Finish testing, independently check all designs and select the fastest passing tested design. A failed goal is a valid result.',empty]]
  :stage==='report'?[['create_report','Publish the validated design comparison and its scientific limits.',empty]]:[];
 return {mode:'mechanical-design',state,get definitions(){return tools().map(([name,description,parameters])=>({type:'function',function:{name,description,parameters}}));},async execute(name,args={}){
  const definition=tools().find(t=>t[0]===name);if(!definition)throw Error('Follow the currently available mechanical tools.');
  if(!args||typeof args!=='object'||Array.isArray(args)||definition[2]===empty&&Object.keys(args).length)throw Error('This tool takes no arguments.');
  let output,detail;
  if(name==='read_design_brief'){
   output={goal:LIFTING_GOAL,motors:LIFTING_MOTORS,designSpace:{ratio:'integer 2–5',drumRadiusCm:'2–8 in 0.5 cm steps'},equations:'Required motor torque = m g r / (ratio × efficiency); loaded rpm = no-load rpm × (1 − required torque / stall torque); lift speed = rpm / ratio × 2πr / 60; time = height / speed. At or above stall torque no lift occurs. g = 9.80665 m/s².',instructions:'Choose three distinct designs to compare. Review their measured results. Optionally revise up to twice, then validate and create_report. Do not repeat a tested design.',limits:LIFTING_LIMITS};stage='test';detail='Read the 3 kg / 1.2 m / under 8 s challenge and three synthetic motors.';
  }else if(name==='test_design'||name==='revise_design'){
   const design=testLiftingDesign(args);
   if(name==='test_design'&&designs.some(d=>d.motorId===design.motorId))throw Error('Compare a different motor first. Remaining motors: '+LIFTING_MOTORS.filter(m=>!designs.some(d=>d.motorId===m.id)).map(m=>m.id).join(', '));
   if(designs.some(d=>d.motorId===design.motorId&&d.parameters.ratio===design.parameters.ratio&&d.parameters.drumRadius===design.parameters.drumRadius))throw Error('That exact design was already tested. Choose a different combination.');
   design.id='D'+(designs.length+1);designs.push(design);validation=null;
   output={design,testsRemaining:5-designs.length,testedCombinations:designs.map(d=>({motorId:d.motorId,ratio:d.parameters.ratio,drumRadiusCm:Number((d.parameters.drumRadius*100).toFixed(1))})),next:name==='test_design'&&designs.length<3?'Test an untested motor: '+LIFTING_MOTORS.filter(m=>!designs.some(d=>d.motorId===m.id)).map(m=>m.id).join(', '):designs.length===3?'Call review_designs next.':'Choose another distinct revision, or validate_designs to finish.'};detail=`${design.id}: ${design.motorName}, ${args.ratio}:1, ${args.drumRadiusCm} cm drum · ${design.stalled?'stalled':design.liftSeconds.toFixed(2)+' s'} · ${design.passes?'meets goal':'misses goal'}.`;
   if(designs.length===3)stage='review';
  }else if(name==='review_designs'){
   output={designs,passing:designs.filter(d=>d.passes).length,instructions:'Compare loaded speed, torque utilization and deadline. You may test up to two new combinations with revise_design, then validate. Smaller drums or stronger motors can rescue stalled designs; reduction also changes loaded speed. Avoid claiming a global optimum.'};stage='decide';detail='Compared the first three measured designs. Revision remains available.';
  }else if(name==='validate_designs'){
   validation=validateLiftingDesigns(designs);output=validation;stage='report';detail='Recomputed every result and checked force, speed and mechanical power/work balance.';
  }else{
   // Revalidate at publication so any later mutation invalidates report eligibility.
   validation=validateLiftingDesigns(designs);
   const best=designs.find(d=>d.id===validation.recommendedId);
   state.result={kind:'mechanical-design',title:'Design a lifting machine',goal:LIFTING_GOAL,designs,validation,recommendedId:best.id,limits:LIFTING_LIMITS,
    summary:best.passes?`${best.id} meets the challenge in ${best.liftSeconds.toFixed(2)} s. It is the fastest passing design among the ${designs.length} tested.`:best.stalled?'None of the tested designs lifts the load. These results do not establish that the full catalog is infeasible.':`None of the tested designs meets the under-8-second goal. ${best.id} is the fastest tested moving design at ${best.liftSeconds.toFixed(2)} s. Other combinations may work.`,
    explanation:`${best.motorName}; ${best.parameters.ratio}:1 reduction; ${(best.parameters.drumRadius*100).toFixed(1)} cm drum. Required motor torque is ${best.requiredMotorTorque.toFixed(3)} N·m (${(best.torqueUse*100).toFixed(1)}% of stall torque). Required work to reach the target is ${best.work.toFixed(2)} J for every design; changing the gears does not reduce mgh. ${best.stalled?'This design stalls, so it delivers no lifting work.':'The virtual sensor stops the lift at 1.2 m.'} Mechanical work is not electrical consumption.`};
   state.complete=true;stage='done';output={complete:true,validated:true,recommendedId:best.id};detail='Published the validated comparison. Any tested design can be loaded into the visual bench.';
  }
  return {output,trace:[name.replaceAll('_',' '),detail]};
 }};
}
