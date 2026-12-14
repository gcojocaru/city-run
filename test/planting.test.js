import test from 'node:test';
import assert from 'node:assert/strict';
import { planLandscape, planPlanting } from '../planting.js';
import { QUALITY } from '../quality.js';

const open = { half: 100, roadAt: () => ({ ae: 50, de: 50 }), nearRail: () => false,
  hit: () => false, inBuilding: () => false, areaAt: () => null };
const square = (a,b) => [[a,a], [a,b], [b,b], [b,a], [a,a]];
const garden = { kind: 'park', t: { leisure: 'garden' }, id: 45, outer: square(0,30) };
const bed = { ...garden, t: { landuse: 'flowerbed' }, outer: square(2,9), holes: [square(5,7)] };
const hedge = { g: [[0,0], [20,0]], height: 1.4 };

test('hedges, seasonal beds and park borders are repeatable and budgeted by quality', () => {
  const [low, med, high] = QUALITY;
  assert.equal(low.planting, 0);
  assert.ok(high.planting > med.planting && med.planting > 0);
  const plan = limit => planPlanting([hedge], [garden, bed], open, limit);
  assert.deepEqual(plan(low.planting), []);
  const plants = plan(high.planting);
  assert.deepEqual(plants, plan(high.planting));
  assert.deepEqual(plan(7), plants.slice(0, 7));
  assert.deepEqual(new Set(plants.map(p => p.kind)), new Set(['hedge','shrub','flowers']));
  for (const p of plants.filter(p => p.kind === 'hedge')) {
    assert.ok(p.x >= 0 && p.x <= 20 && p.z === 0);
    assert.ok(p.h > 1.4 && p.h < 1.6);
  }
});

test('beds stay inside the region and outside polygon holes, paths, pavements, pitches and buildings', () => {
  const plan = opts => planPlanting([], [bed], { ...open, ...opts }, 500);
  const plants = plan({});
  assert.ok(plants.length > 0);
  for (const p of plants) {
    assert.ok(p.x > 2 && p.z > 2 && p.x < 9 && p.z < 9);
    assert.ok(p.x <= 5 || p.x >= 7 || p.z <= 5 || p.z >= 7);
  }
  for (const blocker of [
    { roadAt: () => ({ ae: 0.1, de: 10 }) },
    { roadAt: () => ({ ae: 1.7, de: 1.7, drv: { r: { walk: true } } }) },
    { areaAt: (x,z,kinds) => kinds.includes('pitch') ? 'pitch' : null },
    { nearRail: () => true }, { inBuilding: () => true }, { hit: () => true }
  ]) assert.deepEqual(plan(blocker), []);
  assert.deepEqual(planPlanting([], [{...bed, outer: square(500,600)}], open, 500), []);
});

test('house borders run along the outside of the wall with an open approach to the door', () => {
  const wall = { a: [4, 1], dx: 0, dz: 1, nx: -1, nz: 0, length: 12 };
  const yards = [{ wall, id: 1, doors: [6] }];
  const points = planPlanting([], [], { ...open, yards }, 50);
  assert.ok(points.length > 0);
  for (const p of points) {
    assert.ok(p.x < 4 && p.x > 3 && p.z > 1 && p.z < 13);
    assert.ok(Math.abs(p.z - 7) > 1.54);
  }
});

test('park edges grow on either ring winding and keep the middle open', () => {
  for (const outer of [garden.outer, garden.outer.slice().reverse()]) {
    const plants = planPlanting([], [{ ...garden, t: { leisure: 'park' }, outer }], open, 100);
    assert.ok(plants.length > 0);
    for (const { x, z } of plants) assert.ok(Math.min(x, z, 30-x, 30-z) < 1.7);
  }
});

const landscape = { ...open, rise: () => 0, height: (x, z) => 0.07 * x - 0.04 * z,
  roadAt: (x, z) => ({ ae: z, de: z, drv: { r: { walk: true, t: {} } } }) };
const streetTree = (x, z) => [x, z, 1, 0, 1, 0];

test('grates meet sloping pavement, fit behind the kerb and never overlap', () => {
  const trees = [streetTree(0, 1.1), streetTree(1, 1.1), streetTree(4, 0.92), streetTree(7, 0.33), streetTree(9, 2)];
  const { pits, grass } = planLandscape(trees, [], landscape, 10);
  assert.deepEqual(pits.map(p => p.x), [0, 4]);
  assert.equal(grass.length, 0);
  for (const p of pits) {
    assert.ok(p.z > p.width / 2 && p.z + p.width / 2 < 2.2);
    assert.ok(Math.abs(p.dx - 0.07) < 1e-6 && Math.abs(p.dz + 0.04) < 1e-6);
  }
});

test('openings skip curb drops, obstacles, bridges, narrow paths and Low graphics', () => {
  const testPit = (opts, limit = 4) => planLandscape([streetTree(0, 1)], [], { ...landscape, ...opts }, limit).pits.length;
  assert.equal(testPit({}, 0), 0);
  for (const opts of [{ height: x => x < 0 ? 0 : 0.14 }, { hit: () => true }, { inBuilding: () => true },
    { roadAt: () => ({ ae: 1, de: 1, drv: { r: { walk: true, t: { bridge: 'yes' } } } }) },
    { roadAt: () => ({ ae: -0.5, de: 1, drv: { r: { walk: true, t: {} } } }) }]) {
    assert.equal(testPit(opts), 0);
  }
});

test('grass stays on soft ground and leaves approaches to doors and grates clear', () => {
  const yards = [{ wall: { a: [0, 2.5], dx: 1, dz: 0, nx: 0, nz: 1, length: 25 }, id: 44, doors: [3, 12] }];
  const trees = [streetTree(5, 1), streetTree(10, 6)];
  const plan = (opts, limit = 60) => planLandscape(trees, [], { ...landscape, yards, ...opts }, limit);
  const a = plan({});
  assert.deepEqual(a, plan({}));
  assert.ok(a.grass.length >= 7 && plan({}, 4).grass.length <= 4);
  for (const p of a.grass) {
    assert.ok(p.z - p.width / 2 > 2.2);
    if (p.z < 4) assert.ok(yards[0].doors.every(d => Math.abs(p.x - d) >= 1.28));
  }
  for (const opts of [{ areaAt: () => 'paving' }, { rise: () => 0.13 }, { nearRail: () => true }])
    assert.equal(plan(opts).grass.length, 0);
});
