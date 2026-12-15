import test from 'node:test';
import assert from 'node:assert/strict';
import { VIEWS, readView, nextView, shotOf, lively, newOrbit, drag, zoom, settle, orbited, inTheWay, visibleField, newDirector, direct, HOLD, PITCH, CUT, FINAL, START, HOLD_SHOT } from '../run-camera.js';

test('C cycles every view and comes back; an unknown stored view is the chase', () => {
  let v = 'chase'; const seen = [];
  for (let i = 0; i < VIEWS.length; i++) { seen.push(v); v = nextView(v); }
  assert.equal(v, 'chase'); assert.deepEqual(seen, VIEWS);
  assert.equal(readView('nope'), 'chase'); assert.equal(readView('tv'), 'tv');
  assert.ok(shotOf('chase', 2).eye[0] > shotOf('chase', 0).eye[0]);
  assert.ok(shotOf('front').eye[0] < 0, 'the front view stands ahead');
});

test('the chase pulls back and widens with speed, draws in when spent, and leaves other shots alone', () => {
  const base = shotOf('chase'), slow = lively(base, 'chase', 3, 0, 0), fast = lively(base, 'chase', 7, 0, 0), spent = lively(base, 'chase', 3, 0, 1);
  assert.equal(slow.eye[0], base.eye[0]); assert.equal(slow.fov, base.fov);
  assert.ok(Math.abs(fast.eye[0]-1.25*base.eye[0]) < 1e-9 && fast.fov === base.fov+9);
  assert.ok(spent.eye[0] < base.eye[0]);
  assert.deepEqual(lively(shotOf('side'), 'side', 7, 0.3, 1), shotOf('side'));
});

test('dragging turns the eye round the runner, keeps its distance, and eases back once let go', () => {
  const o = drag(newOrbit(), Math.PI/2, 5), shot = shotOf('chase');
  assert.equal(o.pitch, PITCH[1]);
  const turned = orbited(shot, 'chase', { ...o, pitch:0 });
  assert.ok(Math.abs(Math.hypot(turned.eye[0], turned.eye[1])-shot.eye[0]) < 1e-9);
  assert.ok(Math.abs(turned.eye[1]-shot.eye[0]) < 1e-9, 'a quarter turn puts it alongside');
  zoom(o, 10); assert.equal(o.zoom, 2.5);
  settle(o, HOLD/2); assert.equal(o.yaw, Math.PI/2, 'held while the player may still be looking');
  for (let i = 0; i < 400; i++) settle(o, 1/60);
  assert.ok(Math.abs(o.yaw) < 0.01 && Math.abs(o.zoom-1) < 0.01 && Math.abs(o.pitch) < 0.01);
  assert.deepEqual(orbited(shotOf('top'), 'top', { yaw:1, pitch:0, zoom:2 }).eye, [0.01, 0, 26]);
});

test('a runner between the player and the eye is in the way; one beside or beyond is not', () => {
  const chase = shotOf('chase'), front = shotOf('front');
  assert.ok(inTheWay(chase, -2, 0)); assert.ok(!inTheWay(chase, -2, 1.5)); assert.ok(!inTheWay(chase, 2, 0)); assert.ok(!inTheWay(chase, -9, 0)); assert.ok(inTheWay(chase, -6, 0), 'by the lens');
  assert.ok(inTheWay(front, 3, 0.3)); assert.ok(!inTheWay(front, -3, 0));
  const side = shotOf('side'); assert.ok(inTheWay(side, 0, side.eye[1]-1), 'right by the lens'); assert.ok(!inTheWay(shotOf('top'), 1, 1), 'the top view hides none for being near');
});

test('the director: the start from the front, alongside on a pass, behind for the finish, cuts in between', () => {
  const dir = newDirector(), run = { phase:'ready', time:0, distance:0, goal:5000 };
  assert.equal(direct(dir, run, 1, 0), 'front');
  Object.assign(run, { phase:'running', time:START+1, distance:40 });
  const shots = new Set();
  for (let t = 0; t < 6*CUT; t += 0.5) shots.add(direct(dir, run, 1, 0.5));
  assert.ok(shots.size >= 3, [...shots].join());
  Object.assign(dir, { shot:'chase', held:HOLD_SHOT, place:5 }); assert.equal(direct(dir, run, 4, 0), 'side');
  run.distance = run.goal-FINAL+1; assert.equal(direct(dir, run, 0, 0.1), 'chase');
});

test('rivals and pack runners sharing a spot are drawn separately once they spread out', () => {
  const field = [0.75,-0.75,0.75].map(side=>({ side, distance:0 }));
  const crowd = [{ side:0.8,distance:-0.2 },{ side:1.5,distance:-0.3 },{ side:1.6,distance:-0.5 }];
  const line = visibleField(field,crowd,0,14);
  assert.deepEqual([...line.near],[0,1]);
  assert.deepEqual(line.pack,[crowd[1]]);
  field[0].distance = 1;
  field[2].distance = 2;
  crowd[2].distance = -1.2;
  const race = visibleField(field,crowd,0,14);
  assert.deepEqual([...race.near],[1,0,2]);
  assert.deepEqual(race.pack,crowd);
  assert.deepEqual([...visibleField(field,crowd,0,2).near],[1,0]);
  assert.equal(visibleField(field,crowd,100,14).near.size,0);
});
