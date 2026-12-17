import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import jpeg from '../../vendor/jpeg-js/index.cjs';

export const imageManifest = JSON.parse(readFileSync(new URL('../../datasets/galaxy/manifest.json',import.meta.url),'utf8'));
export const IMAGE_IDS = imageManifest.images.map(i=>i.id);
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export function validateImageSelection(ids) {
  if(!Array.isArray(ids)||ids.length<1||ids.length>2||new Set(ids).size!==ids.length||ids.some(id=>!IMAGE_IDS.includes(id)))throw Error('Choose one or two distinct bundled image IDs.');
}
export function validateRegions(ids,regions={}){
  validateImageSelection(ids);
  if(!regions||typeof regions!=='object'||Array.isArray(regions)||Object.keys(regions).some(id=>!ids.includes(id)))throw Error('Regions must refer only to selected images.');
  for(const [id,box] of Object.entries(regions)){
    assertBox(box);const info=imageManifest.images.find(i=>i.id===id),d=info.detail||info.derivative;
    if((box[2]-box[0])*d.width<32||(box[3]-box[1])*d.height<32)throw Error('Selected region must span at least 32 pixels per dimension.');
  }
  return Object.fromEntries(ids.map(id=>[id,[...(regions[id]||[0,0,1,1])]]));
}
export function loadImage(id) {
  if(!IMAGE_IDS.includes(id))throw Error('Image ID is not in the bundled gallery.');
  const metadata=imageManifest.images.find(i=>i.id===id);
  const bytes=readFileSync(new URL(`../../datasets/galaxy/images/${id}.jpg`,import.meta.url));
  if(bytes.length!==metadata.derivative.bytes||sha256(bytes)!==metadata.derivative.sha256)throw Error(`Image integrity check failed: ${id}`);
  const pixels=decodeImage(bytes);
  if(pixels.width!==metadata.derivative.width||pixels.height!==metadata.derivative.height)throw Error('Image dimensions do not match the manifest.');
  return {id,metadata,bytes,pixels};
}
export function decodeImage(bytes){
  if(bytes.length>2_000_000)throw Error('Image exceeds the 2 MB limit.');
  return jpeg.decode(bytes,{useTArray:true,maxResolutionInMP:3,maxMemoryUsageInMB:96});
}
export function loadTile(id,level,x,y){
  const detail=imageManifest.images.find(i=>i.id===id)?.detail,l=detail?.levels.find(l=>l.level===level);
  const tile=l?.tiles.find(t=>t.x===x&&t.y===y);
  if(!tile)throw Error('Tile is not in the bundled manifest.');
  const bytes=readFileSync(new URL(`../../datasets/galaxy/tiles/${id}/${level}/${x}-${y}.jpg`,import.meta.url));
  if(bytes.length!==tile.bytes||sha256(bytes)!==tile.sha256)throw Error('Tile integrity check failed.');
  return {bytes,level:l,tile};
}
export function inspectRegion(image,box){
  assertBox(box);
  if(!image.metadata.detail)return box.every((v,i)=>v===[0,0,1,1][i])?{bytes:image.bytes,pixels:image.pixels,box,pixelRectangle:{left:0,top:0,width:image.pixels.width,height:image.pixels.height}}:cropImage(image,box);
  const detail=image.metadata.detail;
  // Bound assembly BEFORE allocating or decoding tiles. Zoomed selections use
  // the finest available level that fits the existing inference pixel budget.
  const candidates=detail.levels.filter(l=>Math.ceil(box[2]*l.width)-Math.floor(box[0]*l.width)<=1600&&Math.ceil(box[3]*l.height)-Math.floor(box[1]*l.height)<=1600);
  const level=candidates.at(-1)||detail.levels[0],left=Math.floor(box[0]*level.width),top=Math.floor(box[1]*level.height),right=Math.ceil(box[2]*level.width),bottom=Math.ceil(box[3]*level.height),width=right-left,height=bottom-top;
  if(width<16||height<16||width*height>2_560_000)throw Error('Choose a larger or narrower region for local inspection.');
  const data=Buffer.alloc(width*height*4),parents=[];
  for(let ty=Math.floor(top/512);ty<=Math.floor((bottom-1)/512);ty++)for(let tx=Math.floor(left/512);tx<=Math.floor((right-1)/512);tx++){
    const {bytes,tile}=loadTile(image.id,level.level,tx,ty),p=decodeImage(bytes);parents.push(tile.sha256);
    const x0=Math.max(left,tx*512),x1=Math.min(right,tx*512+p.width),y0=Math.max(top,ty*512),y1=Math.min(bottom,ty*512+p.height);
    for(let y=y0;y<y1;y++)data.set(p.data.subarray(((y-ty*512)*p.width+x0-tx*512)*4,((y-ty*512)*p.width+x1-tx*512)*4),((y-top)*width+x0-left)*4);
  }
  const bytes=jpeg.encode({width,height,data},90).data,pixels=decodeImage(bytes);
  return {bytes,pixels,box:[left/level.width,top/level.height,right/level.width,bottom/level.height],pixelRectangle:{left,top,width,height},sha256:sha256(bytes),detailProvenance:{level:level.level,levelWidth:level.width,levelHeight:level.height,nativeWidth:detail.width,nativeHeight:detail.height,tileSha256:parents}};
}
export function assertBox(box){
  if(!Array.isArray(box)||box.length!==4||box.some(v=>!Number.isFinite(v)||v<0||v>1)||box[2]<=box[0]||box[3]<=box[1])throw Error('Region must be normalized [left, top, right, bottom] within the image.');
}
export function cropImage(image,box){
  assertBox(box);
  const {width,height,data}=image.pixels;
  const left=Math.floor(box[0]*width),top=Math.floor(box[1]*height),right=Math.ceil(box[2]*width),bottom=Math.ceil(box[3]*height);
  const w=right-left,h=bottom-top;
  if(w<32||h<32)throw Error('Crop must span at least 32 pixels per dimension.');
  const cropped=Buffer.alloc(w*h*4);
  for(let y=0;y<h;y++)cropped.set(data.subarray(((y+top)*width+left)*4,((y+top)*width+right)*4),y*w*4);
  const bytes=jpeg.encode({width:w,height:h,data:cropped},90).data;
  return {bytes,pixels:decodeImage(bytes),box:[left/width,top/height,right/width,bottom/height],pixelRectangle:{left,top,width:w,height:h},sha256:sha256(bytes)};
}
export function measurePixels({width,height,data}){
  let sum=0,squares=0;
  for(let i=0;i<data.length;i+=4){const y=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];sum+=y;squares+=y*y;}
  const n=width*height,mean=sum/n,contrast=Math.sqrt(Math.max(0,squares/n-mean*mean));
  return {width,height,meanDisplayLuminance:mean,displayContrast:contrast,units:'sRGB-weighted display levels 0–255; not calibrated flux',insufficient:contrast<2};
}
