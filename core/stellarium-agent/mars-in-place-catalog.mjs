import {open,readFile,rename,unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';

async function writeNew(path,bytes){
 const f=await open(path,'wx');
 try {await f.writeFile(bytes);await f.sync();} finally {await f.close();}
}

async function replace(path,bytes){
 const temporary=path+'.mars-'+randomUUID();
 try {await writeNew(temporary,bytes);await rename(temporary,path);}
 finally {await unlink(temporary).catch(e=>{if(e.code!=='ENOENT')throw e;});}
}

// The caller owns the live renderer lock and supplies a bounded reload that
// remains usable after the mission signal aborts. A surviving backup blocks
// subsequent claims until the catalog/renderer can be recovered explicitly.
export async function withMarsCatalog({catalog,backup,original,staged,reload},mission){
 catalog=resolve(catalog);backup=resolve(backup);
 if(catalog===backup||!Buffer.isBuffer(original)||!Buffer.isBuffer(staged)||original.equals(staged))throw Error('Invalid temporary Mars catalog.');
 if(!(await readFile(catalog)).equals(original))throw Error('Catalog changed before Mars staging.');
 await writeNew(backup,original);
 try {
  if(!(await readFile(catalog)).equals(original))throw Error('Catalog changed before Mars staging.');
  await replace(catalog,staged);
 }catch(e){await unlink(backup);throw e;}
 let value,failed=false,failure;
 try {await reload();value=await mission();}
 catch(e){failed=true;failure=e;}
 try {
  if(!(await readFile(catalog)).equals(staged))throw Error('Catalog changed during Mars playback; recovery backup retained.');
  await replace(catalog,original);await reload();
  if(!(await readFile(catalog)).equals(original))throw Error('Restored Mars catalog did not match original bytes.');
  await unlink(backup);
 }catch(e){if(failed)throw new AggregateError([failure,e],'Mars mission failed and catalog restoration failed.');throw e;}
 if(failed)throw failure;
 return value;
}
