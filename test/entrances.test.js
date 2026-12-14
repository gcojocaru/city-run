import test from 'node:test';
import assert from 'node:assert/strict';
import { displayFrames, entranceParts, doorBays } from '../entrances.js';
import { FACADE, WINDOW, houseFront, regionOf } from '../building-fronts.js';

const wall = { a: [2, 5], dx: 1, dz: 0, nx: 0, nz: -1, ground: 4, height: 6, length: 10 };
const entrance = (height, dist = 5, doors = [5]) => entranceParts(wall, doors, 5, height,
  () => ({ ae: dist, de: dist, drv: { r: { walk: true } } }), 1);
const steps = plan => plan.boxes.filter(b => b.kind === 'step');

test('level and uphill entrances meet the higher jamb and have no raised steps', () => {
  for (const height of [() => 4, x => 4.5 + 0.1 * (x - 7)]) {
    const door = entrance(height);
    assert.ok(Math.abs(door.bottom + 4 - height(7.55)) < 0.02);
    assert.equal(steps(door).length, 0);
    assert.equal(door.boxes.filter(b => b.kind === 'jamb').length, 2);
    assert.ok(door.boxes.every(b => b.z < 5 && Math.abs(b.x - 7) < 0.7));
  }
});

test('downhill steps reach from the threshold into the ground without blocking the walking line', () => {
  const flight = entrance(() => 3.45);
  const tops = flight.boxes.filter(b => b.kind === 'nosing').map(b => b.y + b.h);
  assert.equal(tops.length, 4);
  assert.ok(Math.abs(tops[0] - flight.bottom) < 1e-7);
  for (const [i, top] of tops.entries()) {
    const rise = top - (tops[i+1] ?? -0.55);
    assert.ok(rise > 0 && rise <= 0.181);
  }
  assert.ok(steps(flight).every(b => b.y < -0.55 && b.h > 0));
  const narrow = entrance(() => 3.45, 1.8);
  assert.equal(steps(narrow).length, 1);
  assert.ok(narrow.boxes.every(b => 5 - b.z + b.d/2 < 0.6));
  assert.equal(steps(entrance(() => 3, 1.4)).length, 0);
  assert.ok(entrance(() => 3.7, 5, [5, 6.12]).boxes.every(b => b.w < 1.12));
});

test('only the window bays crossed by a door get filled in', () => {
  assert.deepEqual(doorBays(9, 3, WINDOW.house, [4.5]), [[3, 6]]);
  assert.deepEqual(doorBays(9, 3, WINDOW.house, [3]), []);
  assert.deepEqual(doorBays(9, 3, WINDOW.house, [1, 1.9, 7.5]), [[0, 3], [6, 9]]);
  assert.deepEqual(doorBays(9, 3, null, [4.5]), []);
});

test('wood siding, regional house fronts and wider casements respect tagged masonry', () => {
  const us = regionOf('US'), fr = regionOf('FR');
  assert.equal(houseFront({ 'building:material': 'wood' }, fr, 0.9), FACADE.clapboard);
  assert.equal(houseFront({ 'building:material': 'stone' }, us, 0.1), FACADE.house);
  assert.equal(houseFront({}, us, 0.1), FACADE.clapboard);
  assert.equal(houseFront({}, fr, 0.1), FACADE.house);
  assert.equal(houseFront({}, fr, 0.88), FACADE.casement);
});

test('shop frames project beyond glass and leave the door opening clear', () => {
  const wall = {a:[10,0],dx:0,dz:1,nx:-1,nz:0};
  const {boxes} = displayFrames(wall,[[0.1,2.42],[3.58,5.9]],[3],3,2);
  assert.equal(boxes.filter(p=>p.kind==='sill').length,2);
  assert.ok(boxes.every(p=>p.x<10 && p.d>0.038 && p.y+p.h<=2.75));
  assert.ok(boxes.every(p=>p.y>2.1 || Math.abs(p.z-3)-p.w/2>=0.47));
});
