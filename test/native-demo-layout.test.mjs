import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const helper=fileURLToPath(new URL('../scripts/position-spark-demo.ps1',import.meta.url));
const powershell=(...args)=>execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',helper,...args],{encoding:'utf8',timeout:20000});

test('native demo splits the working area 20/80, including on a monitor left of primary',{skip:process.platform!=='win32'},()=>{
  const out=powershell('-WorkArea','-1920,40,0,1040');
  assert.deepEqual(JSON.parse(out),{left:-1920,top:40,split:-1536,right:0,bottom:1040});
});

test('native demo rejects an empty work area without moving windows',{skip:process.platform!=='win32'},()=>{
  assert.throws(()=>powershell('-WorkArea','0,0,0,1000'),e=>String(e.stderr).includes('Invalid monitor working area'));
});
