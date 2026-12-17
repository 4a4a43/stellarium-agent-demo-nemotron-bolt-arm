import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {framePacket,streamFrames} from '../core/stellarium-agent/stream.mjs';
import {createFrameParser} from '../public/stellarium-agent-stream.js';
const bytes=Buffer.alloc(120);bytes[0]=255;bytes[1]=216;bytes[118]=255;bytes[119]=217;
test('local stream parser reassembles split headers and payloads across multiple frames',()=>{
  const received=[],parser=createFrameParser(f=>received.push(f)),packet=Buffer.concat([framePacket({bytes,at:1000},1),framePacket({bytes,at:2000},2)]);
  for(let i=0;i<packet.length;i+=7)parser.push(packet.subarray(i,i+7));parser.finish();
  assert.deepEqual(received.map(f=>[f.sequence,f.at]),[[1,1000],[2,2000]]);assert.deepEqual(Buffer.from(received[0].bytes),bytes);
});
test('local stream rejects oversized lengths, corrupt images and truncated disconnects',()=>{
  const huge=Buffer.alloc(16);huge.writeUInt32LE(8_000_001);assert.throws(()=>createFrameParser(()=>{}).push(huge),/Invalid/);
  const corrupt=framePacket({bytes:Buffer.alloc(120),at:1000},1);assert.throws(()=>createFrameParser(()=>{}).push(corrupt),/JPEG/);
  const parser=createFrameParser(()=>{});parser.push(framePacket({bytes,at:1000},1).subarray(0,30));assert.throws(()=>parser.finish(),/mid-frame/);
});
test('stream stops capturing on pause and releases native preview rate',async()=>{
  const res=new EventEmitter();let writes=0,released=0,prepared=0,ended=0;
  res.write=(packet,cb)=>{writes++;cb();};res.end=()=>{ended++;};
  await streamFrames(res,{capture:async()=>({bytes,at:Date.now()}),allowed:()=>writes<2,prepare:async()=>{prepared++;},release:async()=>{released++;}});
  assert.equal(writes,2);assert.equal(released,1);assert.equal(prepared,1);assert.equal(ended,1);assert.equal(res.listenerCount('close'),0);
});
test('failed frame capture releases native resources without publishing success',async()=>{
  const res=new EventEmitter();let released=false;res.end=()=>{};res.write=()=>assert.fail('failed capture must not write');
  await assert.rejects(streamFrames(res,{capture:async()=>{throw Error('native unavailable');},allowed:()=>true,prepare:async()=>{},release:async()=>{released=true;}}),/native unavailable/);assert.ok(released);
});
