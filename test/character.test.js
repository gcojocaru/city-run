import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readCharacter,updateCharacter,serializeCharacter,parseCharacter,
  FACE_PRESETS,SHAPE_LIMITS,COMPLEXIONS } from '../character.js';
import { advanceMotion,motionFrame,strideRate } from '../cadence.js';
import { newCard } from '../runner-card.js';
import { files } from '../tools/character-sdk.mjs';

test('the portable appearance drops all game state and model hooks',()=>{
  const card = { ...newCard(),name:'Ari',number:733,brand:'adidas',beard:'trimmed',
    skin:'#BA10AA',scale:9,watch:'gps',decorateChest:()=>{},shape:{ arms:11 },face:{ preset:'round' } };
  const value = readCharacter(card);
  assert.equal(value.version,1);
  assert.equal(value.skin,'#ba10aa');
  assert.equal(value.face.jaw,FACE_PRESETS.round.jaw);
  assert.equal(value.shape.arms,11);
  assert.equal(value.beard,'trimmed');
  for (const key of ['v','age','name','level','number','brand','watch','scale','decorateChest'])
    assert.ok(!Object.hasOwn(value,key),key);
  assert.deepEqual(parseCharacter(serializeCharacter(card)),value);
});

test('normalization accepts custom colours, clamps sliders and rejects invalid choices',()=>{
  const raw = { iris:'constructor',beardColour:'#0abcdd',hair:'url(x)',height:300,build:[],cap:'false',
    face:{ length:201 },complexion:{ pores:-10 },shape:{ shoulders:999,arms:NaN } };
  const v = readCharacter(raw);
  assert.equal(v.hair,readCharacter().hair);
  assert.equal(v.build,'classic');
  assert.equal(v.iris,'brown');
  assert.equal(v.cap,false);
  assert.equal(v.height,210);
  assert.equal(v.beardColour,raw.beardColour);
  assert.equal(v.shape.shoulders,SHAPE_LIMITS.shoulders);
  assert.equal(v.shape.arms,0);
  assert.equal(v.face.length,100);
  assert.equal(v.complexion.pores,0);
  assert.deepEqual(readCharacter(v),v);
});

test('patches keep sibling edits and a new preset resets only the sculpt',()=>{
  const first = readCharacter({ face:{ preset:'heart',brow:48 },shape:{ hips:4 },complexion:COMPLEXIONS.smooth });
  const second = updateCharacter(first,{ face:{ jaw:19 },shape:{ waist:7 },complexion:{ lines:55 } });
  assert.equal(second.shape.hips,4);
  assert.equal(second.face.brow,48);
  assert.equal(second.complexion.pores,COMPLEXIONS.smooth.pores);
  assert.equal(first.face.jaw,FACE_PRESETS.heart.jaw);
  const third = updateCharacter(second,{ face:{ preset:'square',length:17 } });
  assert.equal(third.face.brow,FACE_PRESETS.square.brow);
  assert.equal(third.face.length,17);
  assert.equal(third.complexion.lines,55);
  third.shape.hips = 0;
  assert.equal(first.shape.hips,4);
  assert.equal(second.shape.hips,4);
  assert.equal(readCharacter().shape.hips,0);
});

test('only supported documents load, and unexpected versions cannot be silently rewritten',()=>{
  for (const text of ['[]','null','{}','bad','{"version":"1"}','{"version":2}']) {
    assert.throws(()=>parseCharacter(text));
  }
  assert.throws(()=>updateCharacter({},{version:2}),RangeError);
  assert.throws(()=>serializeCharacter({version:0}),RangeError);
  assert.throws(()=>readCharacter([]),TypeError);
});

test('standalone demo and SDK close over only the packaged modules and Three.js',()=>{
  const pending = new Set(['character-demo.js']);
  for (const file of pending) {
    assert.ok(files.includes(file),file);
    const code = readFileSync(new URL('../'+file,import.meta.url),'utf8');
    assert.doesNotMatch(code,/\b(?:localStorage|sessionStorage|fetch|indexedDB)\b/);
    for (const [,dependency] of code.matchAll(/(?:from\s+|import\()['"]([^'"]+)['"]/g)) {
      if (dependency.startsWith('./')) pending.add(dependency.slice(2));
      else assert.ok(['three','three/addons/exporters/GLTFExporter.js'].includes(dependency),dependency);
    }
  }
  assert.deepEqual(new Set(files),new Set([...pending,'Character.html']));
  for (const file of ['runner-card.js','runner-page.js','run-session.js','world-kit.js','gear.js','kit-art.js'])
    assert.ok(!pending.has(file));
});

test('changing pace preserves phase, including after an absolute replay sample',()=>{
  const first = motionFrame({ speed:2.6,seconds:64,phase:1.98,fatigue:0.2 });
  const second = advanceMotion(first,0.05,{speed:6.5});
  assert.equal(second.phase,(first.phase+0.05*strideRate(6.5))%2);
  assert.equal(second.seconds,64.05);
  assert.equal(second.fatigue,first.fatigue);
  assert.equal(first.phase,1.98);
  const stopped = advanceMotion(second,1,{speed:0});
  assert.equal(stopped.phase,second.phase);
  assert.deepEqual(motionFrame(stopped),stopped);
  assert.deepEqual(advanceMotion(stopped,-1),stopped);
  assert.deepEqual(advanceMotion(stopped,NaN),stopped);
});

test('motion samples clamp non-finite inputs and integrate constant speeds consistently',()=>{
  assert.deepEqual(motionFrame({speed:NaN,seconds:Infinity,phase:NaN,fatigue:-2}),motionFrame());
  assert.equal(motionFrame({speed:500}).speed,10);
  assert.equal(motionFrame({moisture:2}).moisture,1);
  let state = motionFrame({ speed:3.1 });
  for (let i=0;i<100;i++) state = advanceMotion(state,0.1);
  const sample = motionFrame({ seconds:10,speed:3.1 });
  assert.ok(Math.abs(state.phase-sample.phase)<1e-10);
});

test('definition is optional in version 1 and survives an editable JSON round trip',()=>{
  const original = parseCharacter('{"version":1,"shape":{"hips":5}}');
  assert.equal(original.shape.definition,0);
  const edited = updateCharacter(original,{ shape:{ definition:-150 } });
  assert.equal(edited.shape.definition,-100);
  assert.equal(edited.shape.hips,5);
  assert.deepEqual(parseCharacter(serializeCharacter(edited)),edited);
});

test('expression weights stay in motion snapshots and can return to automatic focus',()=>{
  const frame = motionFrame({ speed:3,smile:0.65,focus:0 });
  const next = advanceMotion(frame,0.12,{ speed:6 });
  assert.equal(next.smile,0.65);
  assert.equal(next.focus,0);
  assert.deepEqual(motionFrame(next),next);
  const auto = advanceMotion(next,0.1,{ focus:undefined,smile:1.1 });
  assert.equal(auto.focus,undefined);
  assert.equal(auto.smile,1);
  assert.equal(motionFrame({ focus:3 }).focus,1);
  assert.equal(motionFrame({ smile:NaN }).smile,0);
  assert.equal(motionFrame({ smile:-1 }).smile,0);
  assert.equal(Object.hasOwn(readCharacter(frame),'smile'),false);
});
