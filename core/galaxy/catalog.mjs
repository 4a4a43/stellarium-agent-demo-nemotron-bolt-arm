import {readFileSync} from 'node:fs';
import {imageManifest,assertBox,sha256} from './images.mjs';
export function sourceCatalog(id){
  const metadata=imageManifest.images.find(i=>i.id===id);
  if(!metadata)throw Error('Unknown bundled image.');
  if(!metadata.sourceCatalog)return null;
  if(id!=='gi09'||metadata.sourceCatalog.file!=='jades-pilot.json')throw Error('Catalog is not allowlisted.');
  const bytes=readFileSync(new URL('../../datasets/galaxy/jades-pilot.json',import.meta.url));
  if(sha256(bytes)!==metadata.sourceCatalog.sha256)throw Error('Source catalog integrity check failed.');
  const catalog=JSON.parse(bytes);
  if(catalog.imageId!==id||catalog.version!==metadata.sourceCatalog.version||catalog.objects.length>16)throw Error('Catalog association is invalid.');
  for(const o of catalog.objects){
    if(!o.id||!Array.isArray(o.position)||o.position.length!==2||o.position.some(n=>!Number.isFinite(n)||n<0||n>1)||!Number.isFinite(o.spectroscopicRedshift)||o.spectroscopicRedshift<=0||!['A','B'].includes(o.qualityFlag)||!Number.isFinite(o.registrationResidualPixels)||o.registrationResidualPixels>.1)throw Error('Invalid source catalog record.');
  }return catalog;
}
export function catalogTargets(id){const catalog=sourceCatalog(id);return {imageId:id,targets:catalog?.objects.map(o=>({id:o.id,position:o.position}))||[]};}
export function lookupSources(id,box){
  assertBox(box);const catalog=sourceCatalog(id);
  if(!catalog)return {available:false,matches:[],notice:'No spatial source catalog is bundled for this image. Parent-field facts do not identify a selected object.'};
  const matches=catalog.objects.filter(o=>o.position[0]>=box[0]&&o.position[0]<=box[2]&&o.position[1]>=box[1]&&o.position[1]<=box[3]);
  return {available:true,imageId:id,catalogVersion:catalog.version,catalogSha256:imageManifest.images.find(i=>i.id===id).sourceCatalog.sha256,region:[...box],registration:catalog.registration,matches,references:catalog.references,notice:matches.length?'Published catalog targets whose centers fall in this selection. Each value belongs to its marked target; nearby light can be blended or unrelated. This teaching subset is incomplete.':'No bundled target center falls in this selection. This does not mean empty space or no galaxies.',limits:'Redshifts are published spectroscopy, not a visual-model measurement. Redshift is dimensionless and describes wavelength stretching; it is not a galaxy age. Numerical redshift uncertainties, ages, elemental abundances and molecule detections are not supplied by this subset.'};
}
