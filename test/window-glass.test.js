import test from 'node:test';
import assert from 'node:assert/strict';
import { windowGlass, applyGlass } from '../window-glass.js';

test('windows wait for six distinct faces, never sampling during a capture', () => {
  const glass = windowGlass(), cube = {}, { streetCube, streetEye } = glass.uniforms;
  for (const face of [3, 4, 5, 0, 1, 1, 2]) {
    glass.begin();
    assert.equal(streetCube.value, null);
    assert.equal(streetEye.value[3], 0);
    glass.finish(cube, face, { x: 25, y: 4, z: 0 });
    assert.equal(streetCube.value, face === 2 ? cube : null);
  }
  assert.deepEqual([...streetEye.value], [25, 4, 0, 1]);
  glass.begin();
  assert.equal(streetCube.value, null);
  glass.finish(cube, 3, { x: 26, y: 4, z: 0 });
  assert.equal(streetCube.value, cube);
});

test('teleports and new regions cannot reuse stale street views', () => {
  const glass = windowGlass(), cube = {};
  for (let face = 0; face < 6; face++) glass.finish(cube, face, { x: 0, y: 0, z: 0 });
  assert.equal(glass.uniforms.streetCube.value, cube);
  for (const g of [glass, windowGlass()]) {
    for (let face = 0; face < 6; face++) {
      g.begin(); g.finish(cube, face, { x: 130, y: 7, z: -30 });
      assert.equal(g.uniforms.streetCube.value, face === 5 ? cube : null);
    }
  }
});

test('the reflection uses the existing glass mask and keeps material output and fog intact', () => {
  const glass = windowGlass(), shader = { uniforms: {}, fragmentShader: '#include <common>\n#include <opaque_fragment>\n#include <fog_fragment>' };
  applyGlass(shader, glass);
  assert.equal(shader.uniforms.streetCube, glass.uniforms.streetCube);
  assert.match(shader.fragmentShader, /if \(fGlass .*textureCube.*#include <opaque_fragment>.*#include <fog_fragment>/s);
});
