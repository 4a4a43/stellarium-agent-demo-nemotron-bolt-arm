import {createGalaxyAnimation} from './galaxy-animation.js';
import {mountDetail,addSourceEvidence} from './galaxy-detail.js';
const $=id=>document.getElementById(id);
let catalog=[],tileCleanup=[];
const targets=new Map();
const regions=new Map(),zooms=new Map();let changed=()=>{},animation;
export function resetGalaxyAnimation(){animation?.reset();}
export const selectedRegions=()=>Object.fromEntries(selectedImages().map(id=>[id,[...(regions.get(id)||[0,0,1,1])]]));
const node=(tag,text,className)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;};
export const selectedImages=()=>[$('image-one').value,$('image-two').value].filter(Boolean);
export async function initGalaxy(onChange){
  changed=()=>{if($('status').textContent==='RUNNING')return;onChange();showGallery();};
  animation=createGalaxyAnimation($('galaxy-animation'));
  const response=await fetch('/api/galaxy/catalog');if(!response.ok)throw Error('The local image catalog could not be loaded.');
  catalog=(await response.json()).images;
  for(const info of catalog.filter(i=>i.sourceCatalog)){
    const r=await fetch(`/api/galaxy/targets/${info.id}`);if(!r.ok)throw Error('The bundled source catalog could not be verified.');targets.set(info.id,(await r.json()).targets);
  }
  for(const selector of [$('image-one'),$('image-two')]){
    for(const i of catalog){const option=node('option',`${i.telescope} · ${i.title}`);option.value=i.id;selector.append(option);}
    selector.addEventListener('change',()=>{if($('image-one').value===$('image-two').value)$('image-two').value='';changed();});
  }
  $('image-one').value='gi09';$('image-two').value='';
  $('galaxy-mode').addEventListener('change',()=>{const pair=$('galaxy-mode').value==='compare';$('comparison-controls').hidden=!pair;$('image-two').value=pair?($('image-one').value==='gi04'?'gi01':'gi04'):'';changed();});
  $('guided-question').addEventListener('change',()=>{$('prompt').value=$('guided-question').value;});
  new ResizeObserver(()=>{$('image-gallery').querySelectorAll('.image-frame').forEach(frame=>focusRegion(frame.dataset.imageId,frame));}).observe($('image-gallery'));
  showGallery();
}
function regionTools(id,info,frame){
  const tools=node('div',undefined,'region-tools'),zoomLabel=node('label','ZOOM'),zoom=node('input');zoom.type='range';zoom.min='1';zoom.max=info.detail?'16':'4';zoom.step='.25';zoom.value=String(zooms.get(id)||1);zoom.setAttribute('aria-label',`Display zoom ${id}`);zoomLabel.append(zoom);frame.style.width=`${Number(zoom.value)*100}%`;
  zoom.addEventListener('input',()=>{zooms.set(id,Number(zoom.value));frame.style.width=`${Number(zoom.value)*100}%`;requestAnimationFrame(()=>focusRegion(id,frame));});tools.append(zoomLabel);
  const preset=node('select');preset.setAttribute('aria-label',`Region preset ${id}`);
  const choices=[['Full image',[0,0,1,1]],['Center',[.3,.3,.7,.7]],['Upper left',[0,0,.4,.4]],['Upper right',[.6,0,1,.4]],['Lower left',[0,.6,.4,1]],['Lower right',[.6,.6,1,1]]];
  for(const [index,target] of (targets.get(id)||[]).entries())choices.push([`Catalog target ${index+1}`,targetBox(target.position)]);
  for(const [label] of choices)preset.append(node('option',label));
  preset.value=choices.find(c=>JSON.stringify(c[1])===JSON.stringify(regions.get(id)||[0,0,1,1]))?.[0]||'Full image';
  const custom=node('option','Custom selection');custom.disabled=true;preset.append(custom);if(regions.has(id)&&!choices.some(c=>JSON.stringify(c[1])===JSON.stringify(regions.get(id))))preset.value='Custom selection';
  preset.addEventListener('change',()=>{if($('status').textContent==='RUNNING')return;regions.set(id,choices.find(c=>c[0]===preset.value)[1]);changed();});tools.append(preset);
  const choose=node('button','Draw a region','region-select-button');choose.type='button';choose.setAttribute('aria-pressed','false');tools.append(choose);
  let selecting=false,origin=null;
  choose.addEventListener('click',()=>{if($('status').textContent==='RUNNING')return;selecting=!selecting;choose.textContent=selecting?'Drag over the image…':'Draw a region';choose.setAttribute('aria-pressed',String(selecting));frame.classList.toggle('selecting',selecting);});
  const overlay=node('div',undefined,'selected-region');frame.append(overlay);
  function show(box){const [a,b,c,d]=box;overlay.style.left=`${a*100}%`;overlay.style.top=`${b*100}%`;overlay.style.width=`${(c-a)*100}%`;overlay.style.height=`${(d-b)*100}%`;overlay.hidden=box.every((v,i)=>v===[0,0,1,1][i]);}show(regions.get(id)||[0,0,1,1]);
  const point=e=>{const r=frame.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))];};
  const box=(a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];
  frame.addEventListener('pointerdown',e=>{if(!selecting||$('status').textContent==='RUNNING')return;e.preventDefault();origin=point(e);frame.setPointerCapture(e.pointerId);});
  frame.addEventListener('pointermove',e=>{if(origin)show(box(origin,point(e)));});
  frame.addEventListener('pointerup',e=>{if(!origin)return;const selection=box(origin,point(e));origin=null;frame.releasePointerCapture(e.pointerId);const dims=info.detail||info.derivative;if((selection[2]-selection[0])*dims.width<32||(selection[3]-selection[1])*dims.height<32){show(regions.get(id)||[0,0,1,1]);choose.textContent='Select a larger area (32 px minimum)';return;}regions.set(id,selection);changed();});
  frame.addEventListener('pointercancel',()=>{origin=null;show(regions.get(id)||[0,0,1,1]);});
  const b=regions.get(id)||[0,0,1,1],dims=info.detail||info.derivative;tools.append(node('p',b.every((v,i)=>v===[0,0,1,1][i])?'Agent target: full image':`Agent target: selected region · about ${Math.round((b[2]-b[0])*dims.width)} × ${Math.round((b[3]-b[1])*dims.height)} source pixels`,'region-readout'));
  return tools;
}
function focusRegion(id,frame){
  const viewport=frame.parentElement,box=regions.get(id)||[0,0,1,1];
  viewport.scrollLeft=(box[0]+box[2])/2*frame.clientWidth-viewport.clientWidth/2;
  viewport.scrollTop=(box[1]+box[3])/2*frame.clientHeight-viewport.clientHeight/2;
}
export function showGallery(result=null){
  tileCleanup.forEach(fn=>fn());tileCleanup=[];
  resetGalaxyAnimation();$('galaxy-learning').replaceChildren();$('galaxy-learning').hidden=!result;
  const gallery=$('image-gallery');gallery.replaceChildren();
  for(const id of selectedImages()){
    const info=catalog.find(i=>i.id===id);if(!info)continue;
    const report=result?.images.find(i=>i.id===id),figure=node('figure',undefined,'image-card');
    figure.append(node('div',`${info.telescope.toUpperCase()} / ${id.toUpperCase()}`, 'image-label'));
    const frame=node('div',undefined,'image-frame'),img=node('img');frame.dataset.imageId=id;
    img.src=`/api/images/${id}.jpg`;img.alt=`Bundled ${info.telescope} observation ${id}; visual interpretation appears after investigation.`;img.width=info.derivative.width;img.height=info.derivative.height;
    img.draggable=false;frame.append(img);const viewport=node('div',undefined,'image-viewport');viewport.append(frame);figure.append(viewport,regionTools(id,info,frame));img.addEventListener('load',()=>focusRegion(id,frame));
    tileCleanup.push(mountDetail(frame,viewport,info));
    const caption=node('figcaption');caption.append(node('p',`${info.telescope} · ${info.instrument} · Published observation`,'image-context'),node('p',`Credit: ${info.credit}`,'image-credit'),node('p','Resized display JPEG. Published mapped colors; no calibrated photometry.','image-processing'));
    if(info.detail)caption.append(node('p',`${info.detail.width.toLocaleString()} × ${info.detail.height.toLocaleString()} source pixels · Local detail tiles · Select a smaller region for finer AI inspection.`,'detail-label'));
    for(const [label,url] of [['Source archive',info.sourcePage],[info.sourceCatalog?'Science data usage terms':'Usage terms · CC BY 4.0',info.usageUrl]]){const a=node('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';caption.append(a,node('span',' · '));}figure.append(caption);
    if(report){
      const evidence=node('div',undefined,'image-evidence'),first=report.inspections[0],context=report.contextualInterpretation;
      if(context){
        const known=node('section',undefined,'published-image-context');known.append(node('small','PUBLISHED IMAGE CONTEXT'),node('h3',context.title),node('p',context.publishedContext));
        if(context.sourceUrl){const link=node('a','Source: official image description ↗');link.href=context.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';known.append(link);}
        known.append(node('p',context.selectedRegionStatus,'image-context'));evidence.append(known);
      }
      evidence.append(node('small','LOCAL PIXEL INTERPRETATION · TENTATIVE'),node('h3',first.visualClass));
      evidence.append(node('p','Select an interpretation to highlight its visible clue. Source context helps explain possibilities; it does not identify every object in the box.','image-processing'));
      let number=0;
      for(const [inspectionIndex,inspection] of report.inspections.entries()){
        evidence.append(node('p',`Inspected region: ${inspection.region.map(v=>(v*100).toFixed(1)+'%').join(' / ')} of original image bounds.`,'image-context'));
        for(const [featureIndex,feature] of inspection.features.entries()){
          number++;const overlay=node('div',String(number),'feature-region');
          const [left,top,right,bottom]=feature.box;overlay.style.left=`${left*100}%`;overlay.style.top=`${top*100}%`;overlay.style.width=`${(right-left)*100}%`;overlay.style.height=`${(bottom-top)*100}%`;overlay.hidden=true;frame.append(overlay);
          const explanation=context?.features.find(f=>f.inspectionIndex===inspectionIndex&&f.featureIndex===featureIndex);
          const button=node('button',`${number}. ${explanation?.title||feature.description}`,'feature-button');button.type='button';button.setAttribute('aria-pressed','false');
          button.addEventListener('click',()=>{const active=button.getAttribute('aria-pressed')!=='true';frame.querySelectorAll('.feature-region').forEach(o=>o.hidden=true);evidence.querySelectorAll('.feature-button').forEach(b=>b.setAttribute('aria-pressed','false'));overlay.hidden=!active;button.setAttribute('aria-pressed',String(active));});evidence.append(button);
          if(explanation){
            const guide=node('div',undefined,'feature-explanation');guide.dataset.cue=explanation.cue;
            guide.append(node('small',explanation.evidence),node('p',`Visible clue: ${feature.description}`,'feature-observation'),node('p',explanation.interpretation,'feature-meaning'),node('p',`Other possibilities: ${explanation.alternatives}`,'image-processing'),node('p',`How to check: ${explanation.check}`,'image-context'));evidence.append(guide);
          }
        }
        evidence.append(node('p',inspection.limitations,'image-processing'));
      }
      if(context){const background=node('section',undefined,'sky-background-guide');background.append(node('h4','Does the dark background mean empty space?'),node('p',context.background),node('p',context.scope,'image-processing'));evidence.append(background);}
      evidence.append(node('p',`Measured display contrast: ${report.measurement.displayContrast.toFixed(1)} / 255 levels. Not a physical brightness measurement.`,'image-context'));
      const details=node('details'),summary=node('summary','Reveal source catalog facts');details.append(summary,node('h3',info.title),node('p',info.catalogFact),node('p',`Attributed to the source archive (${info.archiveId}). These facts describe the parent image or named target; they do not identify an arbitrary selected object. Facts were withheld from pixel analysis.`,'image-processing'));evidence.append(details);figure.append(evidence);
    }
    if(report?.sourceEvidence)addSourceEvidence(figure,frame,info,report.sourceEvidence,position=>{if($('status').textContent==='RUNNING')return;regions.set(id,targetBox(position));zooms.set(id,4);changed();});
    gallery.append(figure);
  }
  if(result?.learning){
    const learning=$('galaxy-learning');learning.append(node('div','YOUR QUESTION / FOLLOW THE EVIDENCE','eyebrow'),node('h3',result.learning.question));
    for(const a of result.learning.answers){const card=node('article',undefined,'learning-answer');card.dataset.topic=a.topic;card.append(node('small',a.evidence),node('h4',a.title),node('p',a.text),node('p',`Next evidence: ${a.needed}`,'image-context'));const link=node('a','Science reference ↗');link.href=a.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';card.append(link);learning.append(card);}
    learning.append(node('p',result.learning.notice,'image-processing'));animation.show(result);
  }
  $('image-empty').hidden=Boolean(result);$('save-evidence').hidden=!result;
  $('save-evidence').onclick=()=>{if(!result)return;const blob=new Blob([JSON.stringify(result,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=node('a');link.href=url;link.download='cosmic-explorer-image-evidence.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
}
function targetBox([x,y]){const half=.06;return [Math.max(0,x-half),Math.max(0,y-half),Math.min(1,x+half),Math.min(1,y+half)];}
