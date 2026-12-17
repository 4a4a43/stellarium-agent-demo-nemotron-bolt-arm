import { validateImageSelection, validateRegions, loadImage, inspectRegion, measurePixels, sha256 } from '../galaxy/images.mjs';
import {lookupSources} from '../galaxy/catalog.mjs';
import {galaxyLearning} from '../galaxy/learning.mjs';
import {contextualizeImage} from '../galaxy/context.mjs';
import { assertVisionResult, VISION_LIMITATION } from '../galaxy/contracts.mjs';
import { visionClient } from '../inference/vision.mjs';
const definition=(name,description)=>({type:'function',function:{name,description,parameters:{type:'object',properties:{},additionalProperties:false}}});
export function createGalaxyTools(request,{vision=visionClient(),signal}={}){
  validateImageSelection(request.imageIds);
  const regions=validateRegions(request.imageIds,request.regions);
  const state={result:null,validated:false,complete:false,visionCalls:0},images=[];
  const definitions=[
    definition('load_images','First: verify the selected bundled images. No catalog names or captions are returned.'),
    definition('inspect_pixels','After load_images, inspect the actual pixels in each selected region with local vision. Mandatory before measurements or comparison.'),
    definition('inspect_center_crops','Optional: after inspect_pixels, examine a central 60% crop of each image for extra visible detail. At most once; invalidates validation.'),
    definition('measure_images','After inspect_pixels, calculate display-image contrast. Required before validation.'),
    definition('lookup_source_catalog','After inspect_pixels and measure_images, retrieve published targets inside the selected region. Required when load_images reports catalogAvailable. Positions and spectroscopic redshifts come from bundled data, not pixel inference.'),
    definition('compare_images','Compare inspected visual evidence. Required for a pair; with one selected image explain that an inter-image comparison is unavailable.'),
    definition('validate_image_evidence','After inspection, measurement and (for a pair) comparison: validate schemas, hashes and feature regions. Does not prove semantic accuracy.'),
    definition('create_report','After validate_image_evidence: publish visible features and tentative interpretations, then attach attributed catalog facts. Completes the investigation.')
  ].filter(d=>d.function.name!=='lookup_source_catalog'||request.imageIds.includes('gi09'));
  function invalidate(){state.validated=false;state.result=null;state.comparison=null;state.measured=false;state.catalogs=null;}
  async function inspect(image,region){
    if(state.visionCalls>=4)throw Error('Vision subcall budget exhausted.');
    signal?.throwIfAborted();state.visionCalls++;
    const measurement=measurePixels(region.pixels),reply=await vision({bytes:region.bytes,signal});
    assertVisionResult(reply.result);
    if(reply.provenance?.inputSha256!==sha256(region.bytes))throw Error('Vision input hash does not match inspected pixels.');
    const result=measurement.insufficient?{visualClass:'uncertain',features:[],limitations:VISION_LIMITATION}:reply.result;
    return {...result,features:result.features.map(f=>({...f,box:[region.box[0]+f.box[0]*(region.box[2]-region.box[0]),region.box[1]+f.box[1]*(region.box[3]-region.box[1]),region.box[0]+f.box[2]*(region.box[2]-region.box[0]),region.box[1]+f.box[3]*(region.box[3]-region.box[1])]})),region:region.box,pixelRectangle:region.pixelRectangle,detailProvenance:region.detailProvenance,provenance:reply.provenance,metrics:reply.metrics,quality:measurement,rawVisualClass:reply.result.visualClass};
  }
  async function execute(name,args={}){
    if(!definitions.some(d=>d.function.name===name))throw Error('Unknown image tool.');
    if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length)throw Error('Image tools take empty arguments; selected controls are authoritative.');
    if(state.complete)throw Error('Investigation already complete. Start a new run.');
    let output,detail;
    if(name==='load_images'){
      if(images.length)throw Error('Images already loaded.');
      for(const id of request.imageIds)images.push({...loadImage(id),selectedRegion:regions[id],inspections:[]});
      invalidate();output=images.map(i=>({id:i.id,sha256:i.metadata.derivative.sha256,width:i.pixels.width,height:i.pixels.height,selectedRegion:i.selectedRegion,catalogAvailable:Boolean(i.metadata.sourceCatalog)}));
      detail=`Verified ${images.length} local JPEG asset(s). Object names and captions withheld from vision.`;
    }else if(name==='inspect_pixels'||name==='inspect_center_crops'){
      if(!images.length)throw Error('Call load_images first.');
      const crop=name==='inspect_center_crops';
      if(crop&&images.some(i=>!i.inspections.length)||images.every(i=>i.inspections.length>=(crop?2:1)))throw Error('Inspect full pixels first; each full view and center crop can run only once.');
      invalidate();
      for(const image of images){
        if(image.inspections.length>=(crop?2:1))continue;
        const b=image.selectedRegion,box=crop?[b[0]+(b[2]-b[0])*.2,b[1]+(b[3]-b[1])*.2,b[0]+(b[2]-b[0])*.8,b[1]+(b[3]-b[1])*.8]:b;
        const region=inspectRegion(image,box);
        image.inspections.push(await inspect(image,region));
      }
      output=images.map(i=>({id:i.id,inspections:i.inspections}));
      detail=`Local Qwen3-VL inspected ${crop?'central subregions':'selected image regions'}; ${state.visionCalls}/4 vision calls used.`;
    }else if(name==='measure_images'){
      if(!images.length||images.some(i=>!i.inspections.length))throw Error('Call inspect_pixels first.');
      invalidate();for(const image of images)image.measurement=image.inspections[0].quality;
      state.measured=true;output=images.map(i=>({id:i.id,...i.measurement}));
      detail='Computed display contrast in 0–255 pixel levels. This is not calibrated astronomical brightness.';
    }else if(name==='lookup_source_catalog'){
      if(!images.length||images.some(i=>!i.inspections.length)||!state.measured)throw Error('Inspect and measure pixels before retrieving source facts.');
      state.validated=false;state.result=null;state.catalogs=images.map(i=>({id:i.id,...lookupSources(i.id,i.selectedRegion)}));
      output=state.catalogs;detail='Retrieved registered published target records from verified local catalogs; no physical quantities inferred from colors.';
    }else if(name==='compare_images'){
      if(!images.length||images.some(i=>!i.inspections.length))throw Error('Call inspect_pixels before comparing images.');
      state.validated=false;state.result=null;
      state.comparison={classes:images.map(i=>({id:i.id,visualClass:i.inspections[0].visualClass})),note:images.length===1?'One observation selected. A comparison between observations is unavailable; explore this view or select a second image.':images[0].inspections[0].visualClass===images[1].inspections[0].visualClass?'These views share a coarse visual category. Compare their highlighted textures and shapes.':'These views have different coarse visual interpretations. Compare the highlighted structures; color and brightness are processed display properties.'};
      output=state.comparison;detail=output.note;
    }else if(name==='validate_image_evidence'){
      if(!images.length||images.some(i=>!i.inspections.length))throw Error('Call inspect_pixels before validation.');
      if(!state.measured)throw Error('Call measure_images after the latest inspection or crop, then validate again.');
      if(images.length===2&&!state.comparison)throw Error('Call compare_images before validating a pair.');
      if(images.some(i=>i.metadata.sourceCatalog)&&!state.catalogs)throw Error('Call lookup_source_catalog after measurements and crops before validation.');
      for(const image of images){
        const verified=loadImage(image.id);
        if(sha256(verified.bytes)!==sha256(image.bytes))throw Error('Image changed during analysis.');
        if(state.catalogs){const current=lookupSources(image.id,image.selectedRegion),saved=state.catalogs.find(c=>c.id===image.id);if(saved.catalogSha256!==current.catalogSha256||JSON.stringify(saved.matches)!==JSON.stringify(current.matches))throw Error('Catalog changed during analysis.');}
        for(const inspection of image.inspections)assertVisionResult({visualClass:inspection.visualClass,features:inspection.features,limitations:inspection.limitations});
      }
      state.validated=true;output={valid:true,scope:'Schema, region ranges and pixel provenance only; semantic correctness needs reference evaluation and human review.'};detail=output.scope;
    }else{
      if(!state.validated)throw Error('Run validate_image_evidence before publishing.');
      state.result={kind:'galaxy',images:images.map(i=>({id:i.id,metadata:i.metadata,selectedRegion:i.selectedRegion,inspections:i.inspections,measurement:i.measurement,sourceEvidence:state.catalogs?.find(c=>c.id===i.id),contextualInterpretation:contextualizeImage(i)})),comparison:state.comparison,learning:galaxyLearning(request.prompt,images),validation:{valid:true,semanticReview:false},visionCalls:state.visionCalls};
      state.complete=true;output={complete:true,validated:true};detail='Published tentative visual evidence separately from source catalog facts. No physical quantities inferred.';
    }
    return {output,trace:[name.replaceAll('_',' '),detail]};
  }
  return {definitions,state,execute};
}
