import {NATIVE_MIN_FOV_DEG} from '../stellarium-agent/camera.mjs';
import {dramaticReveal,isDefaultReveal} from '../stellarium-agent/reveal-transition.mjs';
import {requestsZoomOut,WIDE_WEST_VIEW,isWideWestView} from '../stellarium-agent/camera.mjs';
import {VIEW_CONTROLS,VIEW_GUIDE,viewRequests,resolvedViewOnly,isViewHelp,displayRequestsWithPrerequisites} from '../stellarium-agent/view-intent.mjs';
import {stellariumAdapter} from '../stellarium-agent/adapter.mjs';
import {CONTROL_SPECS,validateArguments,objectSchema,textSchema,controlEqual} from '../stellarium-agent/control-schema.mjs';
import {validateCelestialRequest,assertObserver,targetMeasurement} from '../stellarium-agent/science.mjs';
import {planQuestion} from '../stellarium-agent/questions.mjs';
import {createCelestialTools} from './stellarium-agent-tools.mjs';
import {needsObjectPlan,resolveResearchPlan,groupFraming} from '../stellarium-agent/planning.mjs';
import {studyKind,samplingSpec,collectStudy,studyDigest} from '../stellarium-agent/studies.mjs';
import {researchGoals,closeUpFraming} from '../stellarium-agent/research-goals.mjs';
import {discoveryTarget,discoveryTargetsIn} from '../stellarium-agent/discovery-catalog.mjs';
export function usesPlanetariumTools(prompt){return viewRequests(prompt||'').length>0||needsObjectPlan(prompt||'')||studyKind(prompt||'')||researchGoals(prompt).properties||researchGoals(prompt).closeUp||/\b(ground|atmosphere|fog|constellation|grid|settings?|controls?|landscape|projection|culture|labels?|orbits?|trails?|zoom|field.of.view|fov|pollution|twinkl|hide|disable|enable|turn|toggle|time|date|latitude|longitude|observer|location|catalog|catalogs|catalogue|catalogues|dataset|database|installed|search|messier|caldwell)\b/i.test(prompt||'')||planQuestion(prompt).kind==='unsupported';}
const friendly={...Object.fromEntries(VIEW_CONTROLS.map(([id,label])=>[id,label])),'LandscapeMgr.landscapeDisplayed':'ground, terrain','LandscapeMgr.atmosphereDisplayed':'atmosphere','LandscapeMgr.fogDisplayed':'fog','ConstellationMgr.linesDisplayed':'constellation lines visibility','ConstellationMgr.linesColor':'constellation line color RGB (red=[1,0,0], green=[0,1,0], blue=[0,0,1])','ConstellationMgr.namesDisplayed':'constellation names','ConstellationMgr.artDisplayed':'constellation art','GridLinesMgr.azimuthalGridDisplayed':'altitude azimuth grid','GridLinesMgr.equatorGridDisplayed':'equatorial grid','SolarSystem.labelsDisplayed':'planet and moon labels','SolarSystem.labelsAmount':'planet/moon label density (0–10)','SolarSystem.flagOrbits':'planet orbits','StarMgr.flagLabelsDisplayed':'star labels','StelApp.nightMode':'night mode, night vision','StelCore.currentProjectionTypeKey':'sky projection','StelCore.flipHorz':'horizontal image flip','StelCore.flipVert':'vertical image flip'};
export function requestedSwitches(prompt){
  const switches=viewRequests(prompt);
  const colors={red:[1,0,0],green:[0,1,0],blue:[0,0,1],white:[1,1,1],black:[0,0,0],yellow:[1,1,0],cyan:[0,1,1],magenta:[1,0,1]};
  const color=/\b(red|green|blue|white|black|yellow|cyan|magenta)\b/i.exec(prompt);
  if(color&&/\bconstellation\w*\b/i.test(prompt)&&/\bline\w*\b/i.test(prompt))switches.push({id:'ConstellationMgr.linesColor',value:colors[color[1].toLowerCase()]});
  if(/\bprojection\b/i.test(prompt)&&/\b(set|change|switch|use)\b/i.test(prompt)){
    const projection=/\bfisheye\b/i.test(prompt)?'ProjectionFisheye':/\bstereographic\b/i.test(prompt)?'ProjectionStereographic':/\bperspective\b/i.test(prompt)?'ProjectionPerspective':null;
    if(projection)switches.push({id:'StelCore.currentProjectionTypeKey',value:projection});
  }
  return switches;
}
const def=(name,description,properties={},required)=>({type:'function',function:{name,description,parameters:objectSchema(properties,required)}});
const number=(minimum,maximum)=>({type:'number',minimum,maximum});
const catalogFacts=info=>Object.fromEntries(Object.entries(info).filter(([k,v])=>k.length<100&&(typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean'||typeof v==='string'&&v.length<=500)).slice(0,120));
export function createPlanetariumTools(request,{native=stellariumAdapter(),signal}={}){
  let context=validateCelestialRequest(request);const helpOnly=isViewHelp(request.prompt),goals=researchGoals(request.prompt),studyType=studyKind(request.prompt),requiresPlan=Boolean(studyType)||needsObjectPlan(request.prompt),requested=requestedSwitches(request.prompt),state={complete:false,result:null,validated:false},changes=new Map(),records=new Map(),queries=[],discoveries=[];
  const wideWestRequested=requestsZoomOut(request.prompt)&&!requiresPlan;let wideWestApplied=false;
  const sampling=studyType?samplingSpec(studyType,request.prompt):null;let viewFov=null;let plan=null,study=null,studyHash=null,group=null,framed=false;const locationIds=new Set();let locationSelected=false,locationClarification=null,locationSearchCount=0;const namedLocationRequested=!/\b(latitude|longitude)\b/i.test(request.prompt)&&(/\b(observer|location|city|region)\b/i.test(request.prompt)&&/\b(to|from|in)\b/i.test(request.prompt)||/\b(take me to|travel to|visit)\b/i.test(request.prompt));const explicitUtc=request.prompt.match(/\b(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?Z)\b/)?.[1]?.replace(/(T\d{2}:\d{2})Z$/,'$1:00Z');const focused=new Map();let configured=false,focus=null,actions=0,listedTypes=false;const helper=createCelestialTools({...request,prompt:'Find three interesting targets.'},{native,signal});
  const definitions=[
    def('read_state','FIRST: establish selected observer and frozen UTC time, read the actual native state and common available controls.'),
    def('zoom_out_west','For an agent zoom-out request: use the viewer maximum 120-degree field of view, face west (270 degrees), and center 20 degrees above the horizon. Preserve observer/time and display layers. No arguments.'),
    def('apply_requested_settings','Apply the explicit requestedControls plan returned by read_state, with native readback for every value. No arguments or guessed control IDs. Use for drawings, boundaries, zodiac, ground, grids, named colors/projections. Perform any remaining operations afterward.'),
    def('resolve_targets','Resolve every object name against installed catalogs, expand requested parent/moon relationships and return a checked research plan. For an ambiguous name, publish clarification guidance; never substitute a guess.',{names:{type:'array',items:textSchema,minItems:1,maxItems:6}}),
    def('inspect_targets','After resolve_targets: inspect ALL resolved members and prepare native properties. Returns compact numerical evidence; no subset may be skipped.'),
    def('frame_targets','After inspect_targets: frame all planned members together, or use angular-size close-up for a single target. Enable native labels for a group and preserve time/location.'),
    def('run_stem_investigation','For a recognized STEM mission: collect bounded actual native ephemeris samples, compute the scientific result, restore observer/time, and retain the evidence. Call once, then frame_targets, validate_planetarium and create_report.'),
    def('discover_settings','Find available typed offline settings by keyword (ground, atmosphere, grid, labels, etc). Empty query lists common controls. Returns installed IDs, values and limits.',{query:{type:'string',maxLength:120},offset:{type:'integer',minimum:0,maximum:10000}},['query']),
    def('set_setting','Set one discovered setting to an explicit value, never toggle blindly. Native readback must match. Boolean values are true/false.',{id:textSchema,value:{anyOf:[{type:'boolean'},number(-2147483647,2147483647),{type:'string',maxLength:120},{type:'array',items:number(0,1),minItems:3,maxItems:3}]}}),
    def('search_catalog','Search ALL installed Stellarium catalogs, not a curated target list. Returns native name matches, up to the native search limit. Use inspect_object for exact HIP, NGC, Messier or object names.',{query:textSchema}),
    def('inspect_object','Read an exact installed object name/catalog identifier. Returns only native catalog/ephemeris facts. No remote SIMBAD lookup.',{name:textSchema}),
    def('focus_object','Center an inspected object. For requested zoom/rings/close-up OMIT fov to use measured angular-size framing. Explicit fov must satisfy the requested close-up. Does not automatically hide ground.',{name:textSchema,fov:number(NATIVE_MIN_FOV_DEG,120)},['name']),
    def('browse_catalog','Discover local object categories, or page through a selected category. Omit type to list categories; returned pages have 30 names.',{type:{type:'string',maxLength:80},offset:{type:'integer',minimum:0,maximum:10000000}},[]),
    def('search_locations','Find named cities/regions in the installed Stellarium location database. No web geocoding or guessed coordinates. Use a returned exact ID with set_named_location.',{query:textSchema}),
    def('explain_location_choices','When a native city lookup has multiple matches or none: publish the actual matches and request an exact installed name. Preserve observer; do not invent coordinates.'),
    def('set_named_location','Set an Earth observer using an exact installed ID returned by search_locations this run. Preserve selected UTC; native coordinates are authoritative.',{id:textSchema}),
    def('set_time','Only when the user explicitly requests a time/date change: set frozen UTC ISO date/time, 2000–2100.',{utc:textSchema}),
    def('set_location','Only when the user explicitly requests an observer change: set named Earth coordinates, degrees and meters.',{name:textSchema,latitude:number(-90,90),longitude:number(-180,180),altitude:number(-500,10000)}),
    def('validate_planetarium','After all requested changes/queries: verify actual settings, object evidence, observer/time and focus/FOV. Required before reporting.'),
    def('create_report','Publish only tool-confirmed changes and catalog facts. Also publishes explicit no-match results or discovered capabilities. Finish the run.')
  ];
  const invalidate=()=>{state.validated=false;state.result=null;actions++;};
  async function execute(name,args={}){
    const definition=definitions.find(d=>d.function.name===name);if(!definition||state.complete)throw Error('Unknown tool or investigation complete.');validateArguments(args,definition.function.parameters);signal?.throwIfAborted();
    if(helpOnly&&!['read_state','discover_settings','validate_planetarium','create_report'].includes(name))throw Error('This is a display-help question. No display or catalog navigation changes are permitted.');
    if(name!=='read_state'&&!configured)throw Error('Call read_state first.');let output,detail;
    if(name==='read_state'){
      if(configured)throw Error('State already initialized; continue the requested operations.');await helper.execute('set_observer');configured=true;
      const discoveryRequests=discoveryTargetsIn(request.prompt);
      if(discoveryRequests.length&&!helpOnly){
        discoveries.push({bundledTargets:discoveryRequests.map(d=>({name:d.name,source:d.source,limitations:d.limitations})),retrieval:'Bundled offline provenance; no runtime source requests.'});
        if(discoveryRequests.some(d=>d.name==='TOI-561')){
          const props=await native.properties(signal);
          for(const [id,value] of [['Exoplanets.showExoplanets',true],['Exoplanets.flagHabitableMode',false]]){
            if(props[id]?.value!==value){invalidate();const c=await native.setProperty(id,value,signal);changes.set(id,{...c,reason:'Make the explicitly requested installed TOI-561 host-system entry searchable.'});}
          }
        }
      }
      let selectedObject=null;
      const selectedZoom=goals.closeUp&&!goals.targets.length&&(/\b(?:on|into)\s+(?:it|this|that|the selected object|the current object)\b|\b(?:selected|current)\s+(?:object|planet|target)\b/i.test(request.prompt)||/^(?:please\s+)?zoom\s+(?:all\s+the\s+way\s+)?in(?:\s+(?:all\s+the\s+way|further|more|fully))?[.!?\s]*$/i.test(request.prompt));
      if(selectedZoom){invalidate();const selected=native.selected?await native.selected(signal):null;const name=selected?.info?.name||selected?.name;if(selected?.selected&&typeof name==='string'){selectedObject={name};goals.targets.push(name);}else plan={objects:[],unresolved:[{query:'selected object',status:'not-found',matches:[]}],relationships:[],limitations:['Select or name a celestial object before requesting its close-up.'],requirements:['Select or name a celestial object before zooming.']};}
      const properties=await native.properties(signal);output={wideWestRequested,namedLocationRequested,explicitUtc,requiresPlan,studyType,sampling,selectedObject,researchGoals:goals,completionRule:'If requiresPlan, first resolve_targets (names only). Then inspect_targets, optional run_stem_investigation when studyType is set, frame_targets, validate_planetarium, create_report. Inspect every named target. For requested properties, native formatted details are collected by inspect_object and opened in the viewer on publication. For requested find/show/zoom, call focus_object. For close-ups OMIT fov for angular-size framing. Validation rejects skipped parts.',helpOnly,requestedControls:requested,commandGuide:VIEW_GUIDE,context,controls:Object.keys(friendly).filter(id=>properties[id]?.isWritable&&CONTROL_SPECS[id]).map(id=>({id,meaning:friendly[id],value:properties[id].value})),availableControlCount:Object.keys(CONTROL_SPECS).filter(id=>properties[id]?.isWritable).length,catalog:'All locally installed names/identifiers; search_catalog, inspect_object, browse_catalog. No network catalog.',next:'Perform the user-requested operations, validate_planetarium, create_report. Do not make unrelated changes.'};detail='Read native observing context and installed control capabilities.';
    }else if(name==='zoom_out_west'){
      if(!wideWestRequested)throw Error('A zoom-out view was not requested.');invalidate();wideWestApplied=false;await native.wideWest(signal);wideWestApplied=true;viewFov=null;focus=null;output={...WIDE_WEST_VIEW,next:'validate_planetarium, then create_report'};detail='Zoomed out to 120° and pointed west, centered 20° above the horizon.';
    }else if(name==='apply_requested_settings'){
      const pending=displayRequestsWithPrerequisites(requested.filter(r=>Object.hasOwn(r,'value')),await native.properties(signal));if(!pending.length)throw Error('No explicit display-setting values were resolved; discover settings for a more precise request.');
      if(pending.every(r=>changes.has(r.id)&&controlEqual(changes.get(r.id).value,r.value)))throw Error('The requested settings were already applied. Continue with remaining operations or validate_planetarium, then create_report.');
      if(isDefaultReveal(request.prompt))await dramaticReveal(native,signal,async(id,value,cleanup)=>{
        if(!cleanup)return execute('set_setting',{id,value});
        const result=await native.setProperty(id,value,AbortSignal.timeout(2000));changes.set(id,{...result,before:changes.get(id)?.before??result.before});
      });
      for(const item of pending)if(!changes.has(item.id)||!controlEqual(changes.get(item.id).value,item.value))await execute('set_setting',item);
      if(!requiresPlan&&pending.some(r=>r.id==='ConstellationMgr.artDisplayed'&&r.value===true)){const s=await native.status(signal);if(s.view.fov<35){invalidate();viewFov=60;await native.setFov(viewFov,signal);}}
      output={changes:[...changes.values()],...(viewFov?{fieldOfViewDeg:viewFov,reason:'Widened the close-up so constellation artwork can be seen.'}:{}),next:'Finish other requested operations, then validate_planetarium and create_report.'};detail='Applied every explicitly resolved view setting and checked native readback.';
    }else if(name==='resolve_targets'){
      invalidate();const studyNames=studyType==='night-plan'?['M31','M42','M45','M13','M27','M57']:studyType==='mars-retrograde'?['Mars']:studyType==='jupiter-periods'?['Jupiter','Io','Europa','Ganymede','Callisto']:args.names;
      plan=await resolveResearchPlan(studyNames,studyType?studyNames.join(' '):request.prompt,native,signal);goals.targets=plan.objects.map(o=>o.name);goals.properties=true;goals.locate=true;records.clear();focused.clear();group=null;framed=false;focus=null;study=null;studyHash=null;output={...plan,next:plan.unresolved.length?'validate_planetarium then create_report with clarification guidance.':'inspect_targets'};detail='Resolved local catalog identities and '+plan.relationships.length+' parent/moon relationships.';
    }else if(name==='inspect_targets'){
      if(!plan||plan.unresolved.length)throw Error('Resolve an unambiguous research plan first.');for(const o of plan.objects)await execute('inspect_object',{name:o.name});output={inspected:[...records.keys()],next:studyType?'run_stem_investigation':'frame_targets'};detail='Inspected every planned member and prepared native properties.';
    }else if(name==='frame_targets'){
      framed=false;group=null;
      if(!plan||plan.unresolved.length||plan.objects.some(o=>!records.has(o.name)))throw Error('Inspect every resolved target first.');
      const chosen=study?.kind==='night-plan'?study.recommended.slice(0,1).map(c=>records.get(plan.objects.find(o=>o.requestedAs===c.name||o.name===c.name)?.name)):plan.objects.map(o=>records.get(o.name));
      if(chosen.length===1){await execute('focus_object',{name:chosen[0].name});group={members:[chosen[0].name],fov:focus.fov};}
      else if(chosen.length){group=groupFraming(chosen);invalidate();focus={...await native.catalogFocus(group.name,group.fov,signal),group};for(const member of chosen)focused.set(member.name,focus);{for(const [id,value] of [['SolarSystem.labelsDisplayed',true],['SolarSystem.labelsAmount',10]])if(CONTROL_SPECS[id]){const c=await native.setProperty(id,value,signal);changes.set(id,{...c,before:changes.get(id)?.before??c.before});}}}
      else{group={members:[],reason:'No sampled target met the observing constraints.'};invalidate();}
      if(chosen[0]?.measurement?.altitudeDeg<0){for(const id of ['LandscapeMgr.landscapeDisplayed','LandscapeMgr.atmosphereDisplayed'])if(!requested.some(r=>r.id===id&&r.value===true)){const c=await native.setProperty(id,false,signal);changes.set(id,{...c,before:changes.get(id)?.before??c.before,reason:'Idealized inspection of a below-horizon target; observer/time preserved.'});}}
      framed=true;output={focus,group,next:'validate_planetarium'};detail='Prepared the measured group view; visibility and source resolution remain explicit.';
    }else if(name==='run_stem_investigation'){
      if(!studyType||!plan||plan.objects.some(o=>!records.has(o.name)))throw Error('Resolve and inspect the recognized study targets first.');if(study)throw Error('Sampling already complete. Frame, validate and publish.');invalidate();study=await collectStudy(studyType,context,native,signal,sampling);studyHash=studyDigest(study);
      output={kind:study.kind,samples:study.sampleCount,start:study.startUtc,end:study.endUtc,summary:study.explanation,next:'frame_targets, validate_planetarium, create_report'};detail='Collected '+study.sampleCount+' native epochs, computed evidence, and restored '+context.utc+'.';
    }else if(name==='discover_settings'){
      invalidate();const metadata=await native.properties(signal),tokens=args.query.toLowerCase().split(/\W+/).filter(Boolean),all=Object.entries(CONTROL_SPECS).filter(([id])=>metadata[id]?.isWritable&&(!tokens.length||tokens.some(t=>(id+' '+(friendly[id]||'')).toLowerCase().includes(t)))).sort(([a],[b])=>Number(Boolean(friendly[b]))-Number(Boolean(friendly[a]))||a.localeCompare(b));const offset=args.offset||0;
      const matches=[];for(const [id,schema] of all.slice(offset,offset+16)){const entry={id,meaning:friendly[id]||id,value:metadata[id].value,schema};if(schema.choices)entry.options=await native.choices(schema.choices,signal);matches.push(entry);}
      output={total:all.length,matches,nextOffset:offset+16<all.length?offset+16:null};discoveries.push({query:args.query,total:all.length,ids:matches.map(m=>m.id)});detail=`Discovered ${all.length} matching installed controls; returned ${matches.length}.`;
    }else if(name==='set_setting'){
      if(requested.some(r=>r.id==='ConstellationMgr.linesColor')&&args.id==='ConstellationMgr.linesDisplayed'&&!requested.some(r=>r.id===args.id&&Object.hasOwn(r,'value'))&&!/\b(show|enable|display)\b.*\bconstellation/i.test(request.prompt))throw Error('The question requests line COLOR, not line visibility. Set ConstellationMgr.linesColor to the requested RGB array.');
      if(requested.length&&['LandscapeMgr.landscapeDisplayed','LandscapeMgr.atmosphereDisplayed','LandscapeMgr.fogDisplayed','StelApp.nightMode'].includes(args.id)&&!requested.some(r=>r.id===args.id))throw Error('That display switch was not requested. Requested switches: '+JSON.stringify(requested));
      invalidate();const result=await native.setProperty(args.id,args.value,signal);changes.set(args.id,{...result,before:changes.get(args.id)?.before??result.before});for(const related of result.relatedChanges||[])changes.set(related.id,related);output={...result,next:'Apply any remaining requested settings, then validate_planetarium and create_report.'};detail=`${args.id}: ${JSON.stringify(result.before)} → ${JSON.stringify(result.value)} (native readback).`+(result.relatedChanges?.length?' Landscape-driven observer relocation disabled to preserve the selected observer.':'');
    }else if(name==='search_catalog'){
      invalidate();const matches=await native.searchCatalog(args.query,signal);queries.push({query:args.query,matches});output={query:args.query,matches,scope:'Installed catalogs only; native autocomplete caps results. Exact names/identifiers may be inspected directly.'};detail=`Searched local catalogs for “${args.query}”: ${matches.length} matches.`;
    }else if(name==='inspect_object'){
      invalidate();const info=await native.catalogInfo(args.name,signal);if(info.found===false)throw Error('Object not found in installed catalogs.');
      // Keep every bounded scalar catalog field, retaining native field names
      // and explicit native units. HTML and nested data are not executable UI.
      const facts=catalogFacts(info);
      let measurement=null;try{measurement=targetMeasurement(args.name,info,context);}catch(e){if(Number.isFinite(info['altitude-geometric']))throw e;}
      const presentation=goals.properties?{selected:true,name:info['localized-name']||info.name||args.name,info:facts,html:await native.catalogHtml(args.name,signal),catalogNotice:discoveryTarget(args.name)?.limitations,context:{utc:context.utc}}:null;
      records.set(args.name,{name:args.name,facts,measurement,...(presentation?{presentation}:{})});output={name:args.name,facts,measurement,...(goals.closeUp?{recommendedFraming:closeUpFraming(facts,goals.zoomMode)}:{}),propertiesReady:Boolean(presentation)};detail=`Read installed catalog/ephemeris data for ${args.name}.`;
    }else if(name==='focus_object'){
      if(!records.has(args.name))throw Error('Inspect that exact object name before focusing it.');invalidate();const framing=(goals.closeUp||requiresPlan)?closeUpFraming(records.get(args.name).facts,goals.zoomMode):null;focus={...await native.catalogFocus(args.name,args.fov??framing?.fov??25,signal),...(framing?{framing}:{})};focused.set(args.name,focus);output={...focus,remaining:'Complete all requested objects and settings, then validate_planetarium and create_report.'};detail=`Centered ${args.name}; requested field of view ${focus.fov}°.`;
    }else if(name==='browse_catalog'){
      invalidate();if(args.type)output=await native.catalogPage(args.type,args.offset??0,signal);else{const types=await native.catalogTypes(signal);output={types:types.map(t=>({key:t.key,name:t.name})),total:types.length,listingComplete:true,nextRequiredTool:'validate_planetarium',instruction:'All category names have now been returned. Do not repeat this listing. Validate and publish unless the user requested objects within a category.'};listedTypes=true;}discoveries.push({catalogType:args.type||'all categories',data:output});detail=args.type?`Read ${output.names.length} of ${output.total} installed ${args.type} catalog entries.`:'Read installed catalog categories.';
    }else if(name==='search_locations'){
      if(locationSearchCount>=3)throw Error('Location search budget reached. Use explain_location_choices.');invalidate();locationSearchCount++;locationClarification=null;output=await native.searchLocations(args.query,signal);locationIds.clear();for(const id of output.ids)locationIds.add(id);discoveries.push({locationQuery:args.query,...output});detail='Looked up '+output.total+' matching installed observer locations.';
    }else if(name==='explain_location_choices'){
      if(!locationSearchCount||locationIds.size===1)throw Error('First search the installed location database; select a unique result when available.');invalidate();locationClarification={matches:[...locationIds]};output={...locationClarification,observerPreserved:true,next:'validate_planetarium then create_report'};detail='Prepared installed location choices without guessing an observer.';
    }else if(name==='set_named_location'){
      if(!/\b(observer|location|region|city|from|move|travel|visit|take me)\b/i.test(request.prompt))throw Error('An observer/location change was not requested.');if(locationIds.size!==1||!locationIds.has(args.id))throw Error('Choose a unique exact ID returned by search_locations this run; ambiguous cities need another search or clarification.');invalidate();
      try{await native.selectLocation(args.id,signal);const selected=(await native.status(signal)).location;if(selected?.planet!=='Earth')throw Error('Only Earth observers are qualified.');context=validateCelestialRequest({...context,site:'custom',observer:{name:args.id,latitude:selected.latitude,longitude:selected.longitude,altitude:selected.altitude}});}
      catch(e){await native.location(context.observer);throw e;}
      await native.time(context.julianDay,signal);assertObserver(context,await native.status(signal));records.clear();focused.clear();group=null;framed=false;study=null;studyHash=null;focus=null;locationSelected=true;output={context,source:'Installed Stellarium location database'};detail='Moved the observer to '+args.id+' using native coordinates; UTC preserved.';
    }else if(name==='set_time'){
      if(!/\b(time|date|utc|tomorrow|yesterday|today|tonight|year|hour|minute)\b|\d{4}-\d{2}-\d{2}/i.test(request.prompt))throw Error('The question did not explicitly request a time change.');
      const next=validateCelestialRequest({...context,utc:args.utc,observer:context.observer});invalidate();await native.time(next.julianDay,signal);context=next;records.clear();focused.clear();group=null;framed=false;study=null;studyHash=null;focus=null;output={context};detail=`Set UTC time to ${context.utc}; previous object measurements invalidated.`;
    }else if(name==='set_location'){
      if(!/\b(latitude|longitude)\b/i.test(request.prompt))throw Error('The question did not explicitly request an observer change.');
      const next=validateCelestialRequest({...context,site:'custom',observer:args});invalidate();await native.location(next.observer,signal);context=next;records.clear();focused.clear();group=null;focus=null;output={context};detail=`Set Earth observer ${args.name} at ${args.latitude}°, ${args.longitude}°, ${args.altitude} m; previous measurements invalidated.`;
    }else if(name==='validate_planetarium'){
      state.validated=false;
      if(namedLocationRequested&&!locationSelected&&!locationClarification)throw Error('The requested named observer is incomplete. Search the installed location database and select a returned exact ID.');
      if(explicitUtc&&context.utc!==explicitUtc)throw Error('Requested UTC is incomplete. Call set_time with '+explicitUtc+'.');
      if(wideWestRequested){if(!wideWestApplied)throw Error('Call zoom_out_west before reporting.');let settled=false;for(let i=0;i<25;i++){if(isWideWestView(await native.status(signal),await native.horizontalView(signal))){settled=true;break;}await new Promise(r=>setTimeout(r,80));}if(!settled)throw Error('The western wide view did not settle or changed after validation.');}
      if(viewFov!==null){let settled=false;for(let i=0;i<25;i++){if(Math.abs((await native.status(signal)).view.fov-viewFov)<.05){settled=true;break;}await new Promise(r=>setTimeout(r,80));}if(!settled)throw Error('The artwork field of view did not settle.');}
      if(!actions)throw Error('First perform the requested operation or catalog query.');
      if(requiresPlan&&!plan)throw Error('Resolve the research plan before reporting.');
      if(plan?.unresolved.length){state.validated=true;output={valid:true,unresolved:plan.unresolved};detail='Validated explicit clarification/no-match result.';return {output,trace:['validate planetarium',detail]};}
      if(studyType&&(!study||studyDigest(study)!==studyHash))throw Error('The requested sampling study is incomplete or changed.');
      if(plan&&!framed)throw Error('Call frame_targets to finish the planned view.');
      if((goals.properties||goals.closeUp)&&!records.size&&!queries.some(q=>q.matches.length===0))throw Error('Incomplete research request: search_catalog and inspect_object for the requested object before publishing.');assertObserver(context,await native.status(signal));
      for(const target of goals.targets){
        const record=[...records.values()].find(r=>[r.name,r.facts.name,r.facts['localized-name']].some(n=>n?.toLowerCase()===target.toLowerCase()||(n&&planQuestion(n).ids.includes(target))));
        if(!record)throw Error('Incomplete research request: inspect_object for '+target+' before reporting.');
        if(goals.properties&&!record.presentation)throw Error('Incomplete research request: native properties were not prepared for '+target+'.');
        const view=focused.get(record.name);if(goals.locate&&!view&&!(studyType==='night-plan'&&study&&group))throw Error('Incomplete research request: focus_object for '+record.name+' before reporting.');
        const recommended=closeUpFraming(record.facts,goals.zoomMode).fov;
        if(goals.closeUp&&(!group||group.members.length===1)&&(!view||Math.abs(view.fov-recommended)>Math.max(1e-9,recommended*.01)))throw Error('Incomplete close-up: call focus_object for '+record.name+' with fov omitted (recommended '+recommended+' degrees).');
      }
      const properties=await native.properties(signal);state.renderState={ground:properties['LandscapeMgr.landscapeDisplayed']?.value,atmosphere:properties['LandscapeMgr.atmosphereDisplayed']?.value,fog:properties['LandscapeMgr.fogDisplayed']?.value};for(const change of changes.values()){
        let actual=properties[change.id]?.value;if(Array.isArray(change.value)&&typeof actual==='string')actual=JSON.parse(actual);
        if(!controlEqual(change.value,actual))throw Error('A setting changed after readback: '+change.id);
      }
      for(const desired of requested)if(Object.hasOwn(desired,'value')&&!controlEqual(desired.value,properties[desired.id]?.value))throw Error('A requested control is still incomplete: '+desired.id+' must be '+JSON.stringify(desired.value)+'. Use set_setting for this exact property, then validate again.');
      for(const record of records.values()){
        const fresh=await native.catalogInfo(record.name,signal);for(const key of Object.keys(record.facts)){
          // Native central meridian and subobserver latitude vary with rotation, not catalog identity.
          if(['central_l','central_b','ambientLum','ambientInt','altitude','azimuth','vmage','airmass','rise','set','transit','rise-dhr','set-dhr','transit-dhr'].includes(key))continue;
          const old=record.facts[key],value=fresh[key];if(typeof old==='number'&&typeof value==='number'){if(Math.abs(old-value)>1e-5*Math.max(1,Math.abs(old)))throw Error('Catalog evidence changed for '+record.name+': '+key);}else if(old!==value)throw Error('Catalog evidence changed for '+record.name+': '+key);
        }
      }
      if(focus){for(let i=0;i<25;i++){
        const s=await native.status(signal),facts=records.get(focus.name)?.facts;let centered=true;
        if(native.view&&Number.isFinite(facts?.raJ2000)&&Number.isFinite(facts?.decJ2000)){
          const direction=JSON.parse((await native.view(signal)).j2000),ra=facts.raJ2000*Math.PI/180,dec=facts.decJ2000*Math.PI/180,desired=[Math.cos(dec)*Math.cos(ra),Math.cos(dec)*Math.sin(ra),Math.sin(dec)];
          centered=Array.isArray(direction)&&direction.length===3&&direction.every(Number.isFinite)&&Math.acos(Math.max(-1,Math.min(1,direction.reduce((sum,x,k)=>sum+x*desired[k],0)/Math.hypot(...direction))))*180/Math.PI<.2;
        }
        if(Math.abs(s.view.fov-focus.fov)<Math.min(.02,focus.fov*.01)&&centered)break;if(i===24)throw Error('Native focus direction or field of view did not settle.');await new Promise(r=>setTimeout(r,80));
      }}
      state.validated=true;output={valid:true,scope:'Native settings, catalog readback and observing-context consistency; not independent scientific review.'};detail=output.scope;
    }else{
      if(!state.validated)throw Error('Call validate_planetarium after the final operation.');await execute('validate_planetarium',{});assertObserver(context,await native.status(signal));
      const paragraphs=isDefaultReveal(request.prompt)?['The galactic grid was revealed first, followed by the atmosphere fading away and then the ground. The final display settings were verified in Stellarium.']:[...changes.values()].filter(c=>!controlEqual(c.before,c.value)).map(c=>`${friendly[c.id]||c.id}: ${JSON.stringify(c.before)} → ${JSON.stringify(c.value)} (verified in Stellarium).`);
      if(locationClarification)paragraphs.push(locationClarification.matches.length?'The observer has not moved: choose an exact installed location: '+locationClarification.matches.join('; ')+'.':'No matching installed location was found. The observer has not moved; try the city name alone or give explicit latitude and longitude.');
      if(plan?.unresolved.length)for(const item of plan.unresolved)paragraphs.push(item.query+': '+(item.status==='ambiguous'?'ambiguous; choose an exact identifier from '+item.matches.join(', '):'not found in installed catalogs. Try another name or identifier.'));
      if(/\b(?:coordinates?)\s+grids?\b/i.test(request.prompt)&&requested.some(r=>r.id==='GridLinesMgr.equatorGridDisplayed'))paragraphs.push('Coordinate grid uses equatorial right ascension / declination (RA/Dec). Ask for the horizontal grid to use altitude / azimuth instead.');
      if(wideWestApplied)paragraphs.push('Zoomed all the way out to the viewer’s maximum 120° field of view, facing west (azimuth 270°), centered 20° above the horizon.');
      if(viewFov)paragraphs.push('Widened the sky view to '+viewFov+'° so constellation artwork is visible.');if(requested.some(r=>r.id==='ConstellationMgr.zodiacDisplayed'))paragraphs.push('Zodiac coordinate divisions, constellation artwork, connecting lines and constellation boundaries are separate layers. Zodiac divisions depend on the installed sky culture.');
      if(plan?.limitations.length)paragraphs.push(...plan.limitations);
      if(plan?.relationships.length)paragraphs.push('Bundled catalog relationships: '+plan.relationships.map(r=>r.child+' orbits '+r.parent).join('; ')+'.');
      if(study)paragraphs.push(study.explanation);if(group?.members.length>1)paragraphs.push('Group view: '+group.members.join(', ')+'. Labels identify catalog positions; a faint or tiny moon can remain unresolved or obscured by its parent’s glare.');
      for(const record of records.values()){
        const m=record.measurement;paragraphs.push(m?`${m.name}: ${m.type}, geometric altitude ${m.altitudeDeg.toFixed(1)}°, azimuth ${m.azimuthDeg.toFixed(1)}° north through east${m.distanceLy!==null?`, catalog distance ${m.distanceLy.toFixed(2)} light-years`:''}.`:`Read ${record.name}; see the native catalog fields below.`);
        const discovery=discoveryTarget(record.name);if(discovery)paragraphs.push(discovery.name+': '+discovery.limitations+' Reference: '+discovery.source);
        if(m?.altitudeDeg<0)paragraphs.push(`${m.name} is below the geometric horizon. Hiding terrain reveals its simulated direction; it does not make it observable from the selected site.`);
      }
      if(focus){paragraphs.push('Centered '+focus.name+' at a verified '+focus.fov.toFixed(3)+'° field of view.'+(focus.framing?' '+focus.framing.reason:''));if(goals.closeUp&&/Saturn/i.test(focus.name))paragraphs.push('The rings shown are Stellarium’s rendered model at the selected simulation date. Their apparent opening changes with viewing geometry; zooming does not change that geometry or represent a new telescope observation.');}
      if(goals.properties&&records.size)paragraphs.push('Native object properties are displayed in the viewer information pane; expand the grouped sections for physical properties, coordinates and timing.');
      for(const q of queries)paragraphs.push(`Local search “${q.query}”: ${q.matches.length?q.matches.join(', '):'no matching names returned. Try an exact catalog identifier or another spelling'}.`);
      if(/\b(age|old|composition|elements?|molecules?|habitable|life)\b/i.test(request.prompt)&&records.size)paragraphs.push('This tool publishes installed catalog fields, not an estimate from the rendered image. Ages, chemical composition and habitability are not established by these display/position measurements; a requested property absent from the native fields remains unavailable.');
      if(helpOnly)paragraphs.push('This was a display-help question. No display settings or camera changes were applied.','Example commands: '+VIEW_GUIDE.examples.join(' '));
      if(!paragraphs.length)paragraphs.push('Available controls/catalog categories were read. No display changes were requested or applied.');
      for(const record of records.values())if(record.presentation){const info=await native.catalogInfo(record.name,signal);record.facts=catalogFacts(info);record.presentation={...record.presentation,info,html:await native.catalogHtml(record.name,signal)};}
      state.result={kind:'celestial',mission:'planetarium-control',outcome:'planetarium-control',context,question:{kind:'planetarium',question:request.prompt},targets:[...records.values()].flatMap(r=>r.measurement?[r.measurement]:[]),catalogRecords:[...records.values()],changes:[...changes.values()],discoveries,queries,focus,cameraView:wideWestApplied?{...WIDE_WEST_VIEW}:null,researchPlan:plan,study,group,researchGoals:goals,presentation:goals.properties?(records.get(focus?.name)||[...records.values()].at(-1))?.presentation:null,renderState:state.renderState,answer:{title:plan?.unresolved.length?'Choose an exact object name':changes.size||wideWestApplied?'Your planetarium, updated':records.size?'Your catalog investigation':'Local Stellarium capabilities',paragraphs,sources:[]},sunAltitudeDeg:null,rule:'Verified native state and installed catalog evidence.',validation:{valid:true,scope:'Native readback consistency',independentScientificReview:false},notice:'All operations use local Stellarium. Display settings can make the sky idealized; ground/atmosphere off does not change geometric observability. Controls cover exposed offline rendering properties, not network, script, filesystem, process or security operations.'};state.complete=true;output={complete:true};detail='Published verified native settings and local catalog evidence.';
    }
    return {output,trace:[name.replaceAll('_',' '),detail]};
  }
  return {state,get effects(){return [...changes.values()];},mode:'planetarium-control',get definitions(){
    if(helpOnly)return definitions.filter(d=>d.function.name===(!configured?'read_state':state.validated?'create_report':discoveries.length?'validate_planetarium':'discover_settings'));
    if(configured&&!state.validated&&requested.some(r=>Object.hasOwn(r,'value')&&(!changes.has(r.id)||!controlEqual(changes.get(r.id).value,r.value))))return definitions.filter(d=>d.function.name==='apply_requested_settings');
    if(configured&&!state.validated&&explicitUtc&&context.utc!==explicitUtc)return definitions.filter(d=>d.function.name==='set_time').map(d=>({...d,function:{...d.function,parameters:objectSchema({utc:{...textSchema,enum:[explicitUtc]}})}}));
    if(configured&&!state.validated&&namedLocationRequested&&!locationSelected&&!locationClarification){const names=locationIds.size===1?['set_named_location']:locationSearchCount>=3?['explain_location_choices']:locationSearchCount?['search_locations','explain_location_choices']:['search_locations'];return definitions.filter(d=>names.includes(d.function.name)).map(d=>d.function.name==='set_named_location'?{...d,function:{...d.function,parameters:objectSchema({id:{...textSchema,enum:[...locationIds]}})}}:d);}
    if(configured&&!state.validated&&wideWestRequested)return definitions.filter(d=>d.function.name===(wideWestApplied?'validate_planetarium':'zoom_out_west'));
    if(configured&&!state.validated&&!requiresPlan&&!namedLocationRequested&&!explicitUtc&&!wideWestRequested&&resolvedViewOnly(request.prompt))return definitions.filter(d=>d.function.name==='validate_planetarium');
    if(configured&&requiresPlan&&!plan)return definitions.filter(d=>d.function.name==='resolve_targets');
    if(configured&&plan&&!state.validated){const pending=plan.unresolved.length?['validate_planetarium']:plan.objects.some(o=>!records.has(o.name))?['inspect_targets']:studyType&&!study?['run_stem_investigation']:!framed?['frame_targets']:requested.some(r=>Object.hasOwn(r,'value')&&!changes.has(r.id))?['set_setting','discover_settings']:['validate_planetarium'];return definitions.filter(d=>pending.includes(d.function.name));}
    return definitions.filter(d=>!configured?d.function.name==='read_state':state.validated?d.function.name==='create_report':d.function.name!=='read_state'&&d.function.name!=='create_report'&&d.function.name!=='apply_requested_settings'&&(d.function.name!=='set_named_location'||locationIds.size>0&&!locationSelected)&&(requiresPlan||!['resolve_targets','inspect_targets','frame_targets','run_stem_investigation'].includes(d.function.name))).map(d=>{
    if(d.function.name==='focus_object'&&goals.closeUp)return {...d,function:{...d.function,description:'Frame an inspected object for the requested close-up. Supply ONLY name; the tool calculates the field of view from native angular size. Stars remain unresolved points.',parameters:objectSchema({name:textSchema})}};
    if(d.function.name==='browse_catalog'&&listedTypes)return {...d,function:{...d.function,description:'Category names already returned. Only browse a specific category if requested; otherwise validate_planetarium now.',parameters:objectSchema(d.function.parameters.properties,['type'])}};
    return d;
  });},execute};
}
