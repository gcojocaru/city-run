import test from 'node:test';
import assert from 'node:assert/strict';
import { groundDetail } from '../ground-detail.js';
import { laneLayout } from '../road-layout.js';
import { mappedSurface } from '../road-surfaces.js';
import { QUALITY } from '../quality.js';

const street = (tag, extra = {}) => {
  const road = { hw: 4, t: { lanes: '2' }, walk: true, surface: mappedSurface(tag),
    markSections: [[[-80, 0], [-5, 0]], [[5, 0], [110, 0]]], ...extra };
  road.lanes = laneLayout(road, 'right');
  return road;
};
function fixture(features, density = 8) {
  const { n, data, follow } = groundDetail({ blds: [], plants: [], trees: [], lamps: [], objects: [], feet: [], roads: [], ...features }, density);
  let origin = follow(0, 0);
  function move(x, z) {
    const next = follow(x, z);
    if (next) origin = next;
    return !!next;
  }
  function read(x, z, channel = 0) {
    const i = Math.floor((x - origin[0]) * density), j = Math.floor((z - origin[1]) * density);
    return data[4 * (j * n + i) + channel];
  }
  return { move, read, data };
}

test('paired wear follows lane centres, including asymmetric parking, and stops at junction gaps', () => {
  const road = street('asphalt', { park: { sides: [true, false], w: 2 } });
  const { read } = fixture({ roads: [road] });
  const { shift, width } = road.lanes;
  assert.equal(shift, 1);
  for (const z of [shift - width / 2, shift + width / 2]) {
    assert.equal(read(12, z, 1), 0);
    for (const offset of [-0.77, 0.77]) {
      assert.ok(read(-12, z + offset, 1) > 200);
      assert.equal(read(0, z + offset, 1), 0);
    }
  }
  assert.equal(read(-14, -3, 1), 0);
  assert.ok(read(10, -4, 2) > 200 && read(10, 4, 2) > 200);
  assert.equal(read(0, 4, 2), 0);
});

test('bends turn both tyre paths, while gravel and cobbles only get curb shade', () => {
  const { read } = fixture({ roads: [street('asphalt', { markSections: [[[0, 0], [20, 0], [20, 20]]] })] });
  assert.ok(read(10, 1, 1) > 180 && read(19, 14, 1) > 180);
  for (const surface of ['gravel', 'sett']) {
    const view = fixture({ roads: [street(surface)] });
    assert.ok(view.read(10, 4) > 0);
    assert.equal(view.read(10, 4, 2), 0);
    assert.equal(view.read(10, 1, 1), 0);
  }
});

test('wall bases, steps, foliage and lamps cast local shade but elevated objects leave the ground clear', () => {
  const ring = [[0, 0], [9, 0], [9, 10], [0, 10]];
  const { read } = fixture({
    blds: [{ ring, holes: [] }, { ring: ring.map(([x, z]) => [x + 20, z]), holes: [], minH: 3 }],
    trees: [[-5, 8, 1]], plants: [{ x: -10, z: 8, width: 1.1 }],
    lamps: [[-14, 8], [-18, 8, 0, 0, Infinity], [-22, 8, 0, 0, undefined, true]],
    feet: [{ kind: 'step', x: 4, z: -1, w: 1.5, d: 0.32, ux: 1, uz: 0 },
      { kind: 'outlet', x: 8, z: -0.2, nx: 0, nz: -1 }]
  });
  assert.ok(read(0, 4) > read(-0.35, 4) && read(-0.35, 4) > read(-1, 4));
  assert.ok(read(4.6, -1) > 220 && read(8, -0.5, 3) > 200);
  assert.equal(read(4.6, -1, 3), 0);
  assert.equal(read(20, 4), 0);
  for (const x of [-5, -10, -14]) assert.ok(read(x, 8) > 130);
  for (const x of [-18, -22]) assert.equal(read(x, 8), 0);
});

test('all tiers keep the same world samples across camera moves, with a bounded texture', () => {
  for (const { streetDensity } of QUALITY) {
    const { data, move, read } = fixture({ roads: [street()] }, streetDensity);
    assert.ok(data.byteLength <= 4 * 1024 ** 2);
    const initial = data.slice();
    assert.equal(move(13.7, 4), false);
    const sample = read(16, 1.18, 1);
    assert.ok(sample > 100);
    assert.ok(move(18.3, -17.4));
    assert.equal(read(16, 1.18, 1), sample);
    assert.ok(move(-600, 380));
    assert.ok(data.every(v => v === 0));
    assert.ok(move(0.1, 0));
    assert.deepEqual(data, initial);
  }
});

test('incremental uploads agree with a fresh raster in every direction of travel', () => {
  const features = { roads: [street('asphalt', { markSections: [[[-100, -55], [101, 77]]] })],
    trees: [[-60, -58, 1], [67, 56, 1], [22, 10, 2]] };
  const kept = fixture(features, 6), fresh = fixture(features, 6);
  for (const p of [[16, 0], [16, 17], [-1, 36], [-18, 12], [0, -7], [-42, -7], [68, -120]]) {
    kept.move(...p); fresh.move(600, 600); fresh.move(...p);
    assert.ok(kept.data.every((v, i) => Math.abs(v - fresh.data[i]) <= 1), p.join(','));
  }
});
