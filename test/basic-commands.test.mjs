import test from 'node:test';import assert from 'node:assert/strict';
import {basicCommands} from '../public/basic-commands.js';
import {viewRequests} from '../core/stellarium-agent/view-intent.mjs';
const expected=[
  "Show the galactic grid, remove the atmosphere, and get rid of the ground.",
  "turn on the constellation lines, boundaries, and labels.",
  "Turn on the constellations and the constellation boundaries.",
  "Turn on the celestial artwork.",
  "Turn off the celestial artwork including its boundaries and labels and then turn on the zodiac.",
  "Ok, turn the zodiac and constellation lines off and let's go to Mars, and zoom in.",
  "Tell me about Mars.",
  "Can you tell me why Mars is red?",
  "Can you zoom in on Phobos?",
  "Give me facts about Phobos.",
  "Now, lets go to Saturn, then zoom in.",
  "Now let's go to the Andromeda galaxy and zoom in.",
  "Tell me about the Andromeda Galaxy.",
  "Show me the Horsehead Nebula and zoom in.",
  "Tell me about the Horsehead Nebula.",
  "Go to the moon, then zoom in.",
  "Give me facts about our Moon.",
  "Reset view."
];
test('preserve the exact command drafts and order',()=>assert.deepEqual(basicCommands,expected));
test('resolve coordinated switches including inherited constellation labels',()=>{
 const flags=i=>Object.fromEntries(viewRequests(expected[i]).map(r=>[r.id,r.value]));
 const c='ConstellationMgr.';assert.deepEqual(flags(1),{[c+'linesDisplayed']:true,[c+'boundariesDisplayed']:true,[c+'namesDisplayed']:true});assert.deepEqual(flags(2),{[c+'linesDisplayed']:true,[c+'boundariesDisplayed']:true});assert.deepEqual(flags(4),{[c+'artDisplayed']:false,[c+'boundariesDisplayed']:false,[c+'namesDisplayed']:false,[c+'zodiacDisplayed']:true});assert.deepEqual(flags(5),{[c+'linesDisplayed']:false,[c+'zodiacDisplayed']:false});
});
