import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, ShaderChunk, ShaderLib } from '../vendor/three-0.184.0/build/three.module.js';
import { eyeRim, faceU, shadeSkin } from '../runner-skin.js';

test('skin hooks the vendored direct lighting only on the selected material', () => {
  const skin = shadeSkin(new MeshStandardMaterial()), shirt = new MeshStandardMaterial();
  const original = ShaderLib.standard.fragmentShader;
  const shader = { fragmentShader:original };
  skin.onBeforeCompile(shader);
  assert.notEqual(skin.customProgramCacheKey(),shirt.customProgramCacheKey());
  assert.match(ShaderChunk.lights_physical_pars_fragment, /#define RE_Direct\s+RE_Direct_Physical/);
  assert.match(ShaderChunk.lights_physical_pars_fragment, /material\.diffuseContribution/);
  assert.match(shader.fragmentShader, /RE_Direct_Physical\(source,/);
  assert.match(shader.fragmentShader, /#define RE_Direct RE_Direct_Skin[\s\S]*#include <lights_fragment_begin>/);
  const untouched = { fragmentShader:original };
  shirt.onBeforeCompile(untouched);
  assert.equal(untouched.fragmentShader,original);
});

test('face paint aligns at the nose and wraps around the scalp without crossing the eyes', () => {
  assert.equal(faceU(0,77,0.5),0.5);
  for (const width of [0,23,64,77]) {
    const left = faceU(-width,width,0), right = faceU(width,width,1);
    let previous = right;
    for (let i=1;i<=24;i++) {
      const u = faceU(width*Math.cos(Math.PI*i/24),width,1+i/24);
      assert.ok(u>=previous && u<=1+left);
      previous = u;
    }
    assert.equal(previous,1+left);
  }
});

test('a blink closes both lids on one curve without moving the eye corners', () => {
  for (const effort of [0,0.5,1]) for (let i=0;i<=32;i++) {
    const t = i/32, open = eyeRim(t,0,effort);
    let last = open;
    for (let frame=1;frame<=20;frame++) {
      const next = eyeRim(t,frame/20,effort);
      assert.equal(next.x,open.x);
      assert.ok(next.upper<=last.upper && next.lower>=last.lower);
      assert.ok(next.upper>=next.lower);
      if (i===0 || i===32) assert.deepEqual(next,open);
      last = next;
    }
    assert.equal(last.upper,last.lower);
  }
});

test('the eyes narrow with effort while the iris centre stays exposed', () => {
  let previous = Infinity;
  for (let i=0;i<=20;i++) {
    const {upper,lower} = eyeRim(0.5,0,i/20);
    assert.ok(upper>0.65 && lower<0.65);
    assert.ok(upper-lower<previous);
    previous = upper-lower;
  }
  assert.ok(previous>7 && previous<8);
});
