import {stellariumAdapter} from '../stellarium-agent/adapter.mjs';
import {DEFAULT_SKY,initializeSky} from '../stellarium-agent/presentation.mjs';
import {validateArguments,objectSchema} from '../stellarium-agent/control-schema.mjs';

export const resetViewRequested=text=>/^\s*(?:please\s+)?reset\s+(?:the\s+)?view[.!?]?\s*$/i.test(text);
export function createResetViewTools(request,{native=stellariumAdapter(),signal}={}){
 const state={complete:false,result:null};let phase=0,context;
 const steps=[['restore_default_view','Restore the normal startup sky, observer, camera and live clock.'],['validate_default_view','Check native selection, camera, layers, observer and clock.'],['create_report','Publish the verified restoration.']].map(([name,description])=>({type:'function',function:{name,description,parameters:objectSchema({})}}));
 return {mode:'reset-view',state,get definitions(){return steps.slice(phase,phase+1);},async execute(name,args){
  signal?.throwIfAborted();if(name!==steps[phase]?.function.name||state.complete)throw Error('Follow the currently exposed reset step.');validateArguments(args,steps[phase].function.parameters);
  let output;
  if(phase===0){await initializeSky(native);output={next:'validate_default_view'};}
  else if(phase===1){
   const status=await native.status(signal),properties=await native.properties(signal),selected=await native.selected(signal),v=JSON.parse((await native.horizontalView(signal)).altAz),alt=DEFAULT_SKY.altitudeDeg*Math.PI/180;
   if(selected.selected||properties['StelMovementMgr.tracking']?.value!==false||Math.abs(status.view.fov-DEFAULT_SKY.fov)>.05||!(Math.hypot(v[0]-Math.cos(alt),v[1],v[2]-Math.sin(alt))<.01))throw Error('Startup camera or selection was not restored.');
   const flags={'LandscapeMgr.atmosphereDisplayed':true,'LandscapeMgr.landscapeDisplayed':true,'GridLinesMgr.galacticGridDisplayed':false,...Object.fromEntries(['art','names','lines','boundaries','zodiac'].map(k=>['ConstellationMgr.'+k+'Displayed',false]))};
   for(const [id,value] of Object.entries(flags))if(properties[id]?.value!==value)throw Error('Reset layer failed readback: '+id);
   if(!(Math.abs(status.location.latitude-37.3382)<.001&&Math.abs(status.location.longitude+121.8863)<.001&&Math.abs(status.time.timerate-1/86400)<1e-10&&Math.abs(Date.parse(status.time.utc)-Date.now())<5000))throw Error('Startup observer or computer clock was not restored.');
   context={site:'san-jose',observer:status.location,utc:status.time.utc};output={fov:status.view.fov,selected:false,flags,utc:context.utc};
  }else{state.result={kind:'celestial',mission:'reset-view',outcome:'restored',context,targets:[],changes:[],answer:{title:'Starting sky restored',paragraphs:['Returned to the south-facing view in San Jose with the computer clock running.'],sources:[]},validation:{valid:true,scope:'Native startup-view readback'},notice:'Checked against local Stellarium.'};state.complete=true;output={complete:true};}
  phase++;return {output,trace:[name.replaceAll('_',' '),steps[phase-1].function.description]};
 }};
}
