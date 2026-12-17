import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {withMarsCatalog} from '../core/stellarium-agent/mars-in-place-catalog.mjs';

async function fixture(t){
 const d=await mkdtemp(join(tmpdir(),'mars-catalog-')); t.after(()=>rm(d,{recursive:true,force:true}));
 const catalog=join(d,'ssystem_minor.ini'), backup=join(d,'catalog.mars-recovery');
 const original=Buffer.from('\ufeff[example]\r\nname = Example\r\n'), staged=Buffer.from('[example]\n[rtx_mars_transfer]\nname = Ship\n');
 await writeFile(catalog,original); const reads=[];
 const options={catalog,backup,original,staged,reload:async()=>{reads.push(await readFile(catalog));}};
 return {catalog,backup,original,staged,reads,options};
}

test('uses temporary catalog during mission and reloads exact original bytes at exit',async t=>{
 const x=await fixture(t);
 assert.equal(await withMarsCatalog(x.options,async()=>{assert.deepEqual(await readFile(x.catalog),x.staged);return 'arrived';}),'arrived');
 assert.deepEqual(x.reads,[x.staged,x.original]); assert.deepEqual(await readFile(x.catalog),x.original);
 await assert.rejects(readFile(x.backup),{code:'ENOENT'});
});

test('a rejected mission rolls back and retains the original failure',async t=>{
 const x=await fixture(t); const failure=new Error('interrupted during mission');
 await assert.rejects(withMarsCatalog(x.options,async()=>{throw failure;}),e=>e===failure);
 assert.deepEqual(x.reads,[x.staged,x.original]); assert.deepEqual(await readFile(x.catalog),x.original);
 await assert.rejects(readFile(x.backup),{code:'ENOENT'});
});

test('never replaces a catalog changed by another writer; leaves recovery backup',async t=>{
 const x=await fixture(t); const other=Buffer.from('other writer');
 await assert.rejects(withMarsCatalog(x.options,async()=>{await writeFile(x.catalog,other);}),/changed during/);
 assert.deepEqual(await readFile(x.catalog),other); assert.deepEqual(await readFile(x.backup),x.original); assert.equal(x.reads.length,1);
});

test('retains backup when restore reload fails even if original disk bytes were restored',async t=>{
 const x=await fixture(t); const reload=x.options.reload; let calls=0;
 await assert.rejects(withMarsCatalog({...x.options,reload:async()=>{await reload();if(++calls===2)throw Error('restore reload failed');}},async()=>{}),/restore reload failed/);
 assert.deepEqual(await readFile(x.catalog),x.original); assert.deepEqual(await readFile(x.backup),x.original);
});

test('refuses stale or externally modified catalog before staging',async t=>{
 const x=await fixture(t); const other=Buffer.from('changed before staging'); await writeFile(x.catalog,other);
 await assert.rejects(withMarsCatalog(x.options,async()=>assert.fail('must not run')),/changed before/);
 assert.deepEqual(await readFile(x.catalog),other); assert.equal(x.reads.length,0);
});

test('second mission cannot claim a catalog that has a recovery marker',async t=>{
 const x=await fixture(t); await writeFile(x.backup,x.original);
 await assert.rejects(withMarsCatalog(x.options,async()=>assert.fail('must not run')),{code:'EEXIST'});
 assert.deepEqual(await readFile(x.catalog),x.original); assert.equal(x.reads.length,0);
});
