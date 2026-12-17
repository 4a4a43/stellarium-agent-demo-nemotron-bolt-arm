import assert from 'node:assert/strict';
import test from 'node:test';
import {setImmediate} from 'node:timers/promises';

class Element extends EventTarget {
  children = [];
  classList = {add() {}};
  dataset = {};
  append(...nodes) { this.children.push(...nodes); }
  add(node) { this.append(node); }
  setAttribute() {}
  querySelector(tag) { return this.children.find(node => node.tag === tag); }
}

const snapshot = (elapsedYears, playing) => ({elapsedYears, playing});
test('Hyades releases sky input after playback, comparison, and failed commands', async t => {
  const saved = new Map();
  function install(key, value) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
  }
  t.after(() => {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  });
  const viewport = new Element(), document = new EventTarget();
  document.createElement = tag => Object.assign(new Element(),{tag});
  document.querySelector = () => viewport;
  install('document',document);
  install('window',new EventTarget());
  install('Option',class {});
  install('matchMedia',() => ({matches:true}));
  let poll;
  install('setTimeout',fn => { poll = fn; });
  let respond;
  install('fetch',() => new Promise(resolve => { respond = (body,ok=true) => resolve({ok,json:async()=>body}); }));

  const {renderScenario, scenarioBusy} = await import('../public/stellarium-agent-scenario-player.js');
  const result = renderScenario({id:'star_cluster',title:'Hyades',playbackId:'test',futureSky:{years:190000,startJd:2461379},explanations:[]});
  const controls = result.children.find(node => node.className === 'scenario-controls');
  const [play,,today] = controls.children;
  play.dispatchEvent(new Event('click'));
  assert.equal(scenarioBusy(),true,'input must lock while the play request is pending');
  respond(snapshot(0,true)); await setImmediate();
  assert.equal(scenarioBusy(),true,'input must stay locked during playback');
  const status = poll(); respond(snapshot(190000,false)); await status;
  assert.equal(scenarioBusy(),false,'input must unlock at the completed endpoint');

  today.dispatchEvent(new Event('click'));
  assert.equal(scenarioBusy(),true,'input must lock during a comparison request');
  respond({}); await setImmediate();
  assert.equal(scenarioBusy(),true,'input must stay locked while comparison status is pending');
  respond(snapshot(0,false)); await setImmediate();
  assert.equal(scenarioBusy(),false,'input must unlock once the comparison settles');

  play.dispatchEvent(new Event('click'));
  respond({error:'Test failure'},false); await setImmediate();
  assert.equal(scenarioBusy(),false,'failed commands must release the input lock');
});
