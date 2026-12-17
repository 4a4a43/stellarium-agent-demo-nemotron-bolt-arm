// Manual native navigation and selection only; no model calls.
export function initMarsSurface({image,enabled,gesture,reset,picked}){
 let pointer=null;
 const geometry=()=>{const r=image.getBoundingClientRect(),height=Math.min(r.height,r.width*image.naturalHeight/image.naturalWidth),width=height*image.naturalWidth/image.naturalHeight;return {left:r.left+(r.width-width)/2,top:r.top+(r.height-height)/2,width,height};};
 const inside=e=>{const r=geometry();return e.clientX>=r.left&&e.clientX<=r.left+r.width&&e.clientY>=r.top&&e.clientY<=r.top+r.height;};
 const clear=()=>{if(pointer&&image.hasPointerCapture(pointer.id))image.releasePointerCapture(pointer.id);pointer=null;image.classList.remove('dragging');};
 image.draggable=false;image.addEventListener('dragstart',e=>e.preventDefault());
 image.addEventListener('pointerdown',e=>{if(!enabled()||!inside(e)||e.button!==0||pointer)return;e.preventDefault();pointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,dragged:false};image.setPointerCapture(e.pointerId);image.focus({preventScroll:true});});
 image.addEventListener('pointermove',e=>{if(!pointer||pointer.id!==e.pointerId)return;if(!enabled()){clear();return;}if(!pointer.dragged){if(Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY)<5)return;pointer.dragged=true;}const height=Math.max(100,geometry().height),dx=(e.clientX-pointer.x)/height,dy=(e.clientY-pointer.y)/height;pointer.x=e.clientX;pointer.y=e.clientY;image.classList.add('dragging');gesture({dx,dy,zoom:0});});
 image.addEventListener('pointerup',e=>{const click=pointer?.id===e.pointerId&&!pointer.dragged&&enabled()&&inside(e);clear();if(click){const r=geometry();picked?.({x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height,width:image.naturalWidth,height:image.naturalHeight,at:Number(image.dataset.captureAt)});}});
 for(const type of ['pointercancel','lostpointercapture'])image.addEventListener(type,clear);
 image.addEventListener('wheel',e=>{if(!enabled()||!inside(e))return;e.preventDefault();gesture({dx:0,dy:0,zoom:Math.max(-.3,Math.min(.3,e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?geometry().height:1)*.0015))});},{passive:false});
 image.addEventListener('keydown',e=>{if(!enabled())return;const commands={ArrowLeft:{dx:.12,dy:0,zoom:0},ArrowRight:{dx:-.12,dy:0,zoom:0},ArrowUp:{dx:0,dy:.12,zoom:0},ArrowDown:{dx:0,dy:-.12,zoom:0},'+':{dx:0,dy:0,zoom:-.25},'=':{dx:0,dy:0,zoom:-.25},'-':{dx:0,dy:0,zoom:.25}};if(commands[e.key]){e.preventDefault();gesture(commands[e.key]);}else if(e.key==='Home'){e.preventDefault();reset();}});
 window.addEventListener('blur',clear);document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});return {clear};
}
