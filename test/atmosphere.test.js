import test from 'node:test';
import assert from 'node:assert/strict';
import { airRange, installAir } from '../atmosphere.js';
import { ShaderChunk } from '../vendor/three-0.184.0/build/three.module.js';

test('atmospheric visibility closes with weather and shortens at low sun', () => {
  const noon = airRange(65, false, 0), dusk = airRange(0, false, 0), night = airRange(-16, true, 0);
  assert.ok(noon.far > dusk.far && dusk.far > night.far);
  assert.ok(noon.near > 8 && noon.near < 30);
  for (const dark of [false, true]) {
    let last = Infinity;
    for (const haze of [0, 0.3, 0.5, 0.8, 1]) {
      const { near, far } = airRange(18, dark, haze);
      assert.ok(near >= 4 && near < far && far < last);
      last = far;
    }
    assert.equal(last, 140);
  }
});

test('the atmosphere matches the vendored fog hooks and installs just once', () => {
  const chunks = { ...ShaderChunk };
  installAir(chunks);
  const saved = { ...chunks };
  installAir(chunks);
  assert.deepEqual(chunks, saved);
  assert.match(chunks.fog_pars_fragment, /float streetHaze\(/);
  assert.match(chunks.fog_vertex, /vAirOffset = mvPosition/);
  assert.match(chunks.fog_fragment, /fogFactor = streetHaze\(\)/);
  assert.match(chunks.fog_fragment, /FOG_EXP2/);
  const changed = { fog_pars_fragment: '', fog_fragment: 'unknown' };
  installAir(changed);
  assert.equal(changed.fog_vertex, undefined);
});

test('clear air is a define, only for the tiers that ask for it', () => {
  const plain = { ...ShaderChunk }, clear = { ...ShaderChunk };
  installAir(plain); installAir(clear, true);
  assert.doesNotMatch(plain.fog_pars_fragment, /#define CLEAR_AIR/);
  assert.match(clear.fog_pars_fragment, /#define CLEAR_AIR[\s\S]*float streetHaze\(/);
});
