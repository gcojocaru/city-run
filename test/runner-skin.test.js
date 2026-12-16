import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, ShaderChunk, ShaderLib } from '../vendor/three-0.184.0/build/three.module.js';
import { faceU, shadeSkin } from '../runner-skin.js';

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
