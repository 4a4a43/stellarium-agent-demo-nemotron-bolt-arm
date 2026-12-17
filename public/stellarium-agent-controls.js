import {createObjectHover} from './stellarium-agent-hover.js';
// Experiment overlays own their gestures; leave default actions and sibling listeners intact.
const stopAtStage=event=>event.stopPropagation();
export function isolateStageGestures(stage){
  for(const type of ['pointerdown','pointerup','click','dblclick','wheel'])stage.addEventListener(type,stopAtStage);
}
// Manual camera controls only; observing context and validated reports stay intact.
export function initSkyControls({enabled,changed,error,picked}){
  const image=document.getElementById('celestial-frame');
  const hover=createObjectHover(image);
  let pointer=null,pending={dx:0,dy:0,zoom:0},sending=false,timer,lastSentAt=0;
  const allowed=()=>enabled()&&!image.hidden&&image.naturalHeight>0;
  const clear=()=>{pending={dx:0,dy:0,zoom:0};clearTimeout(timer);timer=null;if(pointer!==null&&image.hasPointerCapture(pointer.id))image.releasePointerCapture(pointer.id);pointer=null;image.classList.remove('dragging');hover.clear();};
  // Throttle, rather than debounce: a continuous drag must send while moving.
  const queue=()=>{if(!timer&&!sending)timer=setTimeout(()=>{timer=null;flush();},Math.max(0,16-(performance.now()-lastSentAt)));};
  async function flush(){
    if(sending)return;if(!allowed()){clear();return;}
    const gesture=pending;if(!Object.values(gesture).some(Boolean))return;
    pending={dx:0,dy:0,zoom:0};sending=true;lastSentAt=performance.now();
    try{const r=await fetch('/api/celestial/view',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(gesture)});if(!r.ok){const d=await r.json();throw Error(d.error||'Sky navigation failed.');}changed();}
    catch(e){clear();error(e.message);}
    finally{sending=false;if(Object.values(pending).some(Boolean))queue();}
  }
  const bound=n=>Math.max(-2,Math.min(2,n));
  // Account for contain-fit letterboxing when the preview reaches its height cap.
  const geometry=()=>{const r=image.getBoundingClientRect(),height=Math.min(r.height,r.width*image.naturalHeight/image.naturalWidth),width=height*image.naturalWidth/image.naturalHeight;return {height,left:r.left+(r.width-width)/2,right:r.left+(r.width+width)/2,top:r.top+(r.height-height)/2,bottom:r.top+(r.height+height)/2};};
  const inside=e=>{const r=geometry();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;};
  image.draggable=false;
  image.addEventListener('pointermove',e=>{if(!pointer&&allowed())hover.update(e,geometry);else hover.clear();});
  image.addEventListener('pointerleave',hover.clear);
  image.addEventListener('dragstart',e=>e.preventDefault());
  image.addEventListener('wheel',e=>{if(!allowed()||!inside(e))return;e.preventDefault();hover.clear();const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?geometry().height:1);pending.zoom=bound(pending.zoom+Math.max(-.4,Math.min(.4,pixels*.0015)));queue();},{passive:false});
  image.addEventListener('pointerdown',e=>{if(e.button!==0||pointer||!allowed()||!inside(e))return;e.preventDefault();pointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,dragged:false};image.setPointerCapture(e.pointerId);});
  image.addEventListener('pointermove',e=>{if(!pointer||pointer.id!==e.pointerId)return;if(!allowed()){clear();return;}if(!pointer.dragged){if(Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY)<5)return;pointer.dragged=true;image.classList.add('dragging');}const h=geometry().height;pending.dx=bound(pending.dx+(e.clientX-pointer.x)/h);pending.dy=bound(pending.dy+(e.clientY-pointer.y)/h);pointer.x=e.clientX;pointer.y=e.clientY;queue();});
  const finish=e=>{if(pointer?.id!==e.pointerId)return;const click=e.type==='pointerup'&&!pointer.dragged&&allowed()&&inside(e);pointer=null;image.classList.remove('dragging');if(image.hasPointerCapture(e.pointerId))image.releasePointerCapture(e.pointerId);if(click){const r=geometry();picked?.({x:(e.clientX-r.left)/(r.right-r.left),y:(e.clientY-r.top)/r.height,width:image.naturalWidth,height:image.naturalHeight,at:Number(image.dataset.captureAt)});}else queue();};
  for(const name of ['pointerup','pointercancel','lostpointercapture'])image.addEventListener(name,finish);
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
  return {pause:clear};
}
