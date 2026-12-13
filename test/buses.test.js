import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareRoads } from '../road-layout.js';
import { laneGraph } from '../traffic.js';
import { roadRules } from '../road-signs.js';
import { busRoutes, busLines, createBuses, BUS } from '../buses.js';
import { pointAt } from '../geom.js';

const region = { lat: 0, lon: 0 }, node = (id, x, z) => ({ type: 'node', id, lat: -z / 110574, lon: x / 111320 });
const street = (g, nodes) => ({ g, nodes, hw: 3.5, walk: true, name: '', t: { highway: 'residential' }, type: 'residential', drive: true });
function grid(n = 3, gap = 200) { // n × n two-way streets gap m apart
  const id = (i, j) => i * 100 + j, at = k => (k - (n - 1) / 2) * gap, roads = [];
  for (let j = 0; j < n; j++) roads.push(street([...Array(n)].map((_, i) => [at(i), at(j)]), [...Array(n)].map((_, i) => id(i, j))));
  for (let i = 0; i < n; i++) roads.push(street([...Array(n)].map((_, j) => [at(i), at(j)]), [...Array(n)].map((_, j) => id(i, j))));
  const { junctions } = prepareRoads(roads, 'right');
  return laneGraph(roads, junctions, 500);
}
const route = (id, refs, tags = {}) => ({ type: 'relation', id, tags: { type: 'route', route: 'bus', ref: '38', ...tags }, members: refs.map(([ref, role]) => ({ type: 'node', ref, role })) });

test('a bus line\'s stops come in order, a stop and its platform once, only inside the area', () => {
  const els = [node(1, -150, 4), node(2, -150, 9), node(3, -20, 4), node(4, 150, 4), node(5, 900, 4), route(10, [[1, 'stop'], [2, 'platform'], [3, 'platform'], [4, 'platform'], [5, 'platform']], { colour: '#123456' }),
    route(11, [[1, 'stop'], [2, 'platform'], [3, 'platform'], [4, 'platform']]), route(12, [[4, 'platform']])];
  const r = busRoutes(els, region, 500);
  assert.equal(r.length, 1, 'the same stops twice count once, a single stop is no line');
  assert.equal(r[0].ref, '38'); assert.equal(r[0].colour, '#123456');
  assert.deepEqual(r[0].stops.map(p => Math.round(p[0])), [-150, -20, 150]);
});

test('a line runs by road from stop to stop, in the kerbside lane', () => {
  const graph = grid(), lines = busLines([{ ref: '38', colour: null, stops: [[-150, -4], [-20, -4], [150, -4]] }], graph);
  assert.equal(lines.length, 1);
  const [l] = lines;
  assert.ok(Math.abs(l.L - 300) < 30, 'about 300 m: ' + l.L);
  assert.equal(l.stops.length, 3); assert.equal(l.stops[0], 0); assert.equal(l.stops.at(-1), l.L);
  assert.ok(l.g.every(p => Math.abs(p[1]) < 4), 'along the street, on its side of the road');
});

test('buses call at their stops, keep behind what\'s ahead, and come back on the timetable', () => {
  const graph = grid(), lines = busLines([{ ref: '1', colour: null, stops: [[-180, -4], [0, -4], [180, -4]] }], graph);
  const B = createBuses(lines, { every: 60 }), ln = lines[0];
  assert.ok(B.buses.length >= 0);
  B.buses.length = 0;
  let waited = 0;
  for (let i = 0; i < 2000; i++) { B.step(0.05, null, [], []); const b = B.buses.find(b => b.line === 0); if (b?.wait > 0 && Math.abs(b.s - ln.stops[1]) < 1) waited++; }
  assert.ok(waited > 50, 'it stood at the middle stop');
  B.buses.length = 0; for (let i = 0; i < 1400; i++) B.step(0.05, null, [], []); // (the next one sets off a minute later)
  const b = B.buses[0]; assert.ok(b, 'a bus on the line');
  const [px, pz] = pointAt(ln.g, ln.cum, b.s + 15), player = { x: px, z: pz, h: b.h, v: 0 };
  for (let i = 0; i < 400; i++) { B.step(0.05, player, [], []); const nose = Math.hypot(b.x + Math.cos(b.h) * BUS.len / 2 - px, b.z - Math.sin(b.h) * BUS.len / 2 - pz); assert.ok(nose > 2.5, 'kept its distance: ' + nose); }
});

// a main road east-west and a side street meeting it from the south at x = 0 (z > 0 is south), with its traffic signs
function tee(style) {
  const roads = [street([[-300, 0], [0, 0], [300, 0]], [1, 2, 3]), street([[0, 0], [0, 150]], [2, 4])];
  roads[0].t = { highway: 'primary' }; roads[0].type = 'primary';
  const { junctions } = prepareRoads(roads, 'right'), rules = roadRules(roads, junctions, { style });
  return laneGraph(roads, junctions, 500, null, rules.lines);
}
// a bus up the side street and right along the main road; others(t): the traffic → how it went at the junction
function sideStreet(style, others = () => [], people = () => []) {
  const graph = tee(style), lines = busLines([{ ref: '2', colour: null, stops: [[2, 130], [150, 2]] }], graph);
  const B = createBuses(lines, { every: 1000, signs: graph.signs }), [line] = graph.signs, at = b => (b.x + Math.cos(b.h) * BUS.len / 2 - line.cx) * line.ux + (b.z - Math.sin(b.h) * BUS.len / 2 - line.cz) * line.uz;
  let held = 0, over = null, closest = Infinity;
  for (let i = 0; i < 1200; i++) {
    const t = i * 0.05; B.step(0.05, null, [], [], people(t), others(t));
    const b = B.buses[0]; if (!b) continue;
    if (b.v < 0.3 && at(b) > -3 && at(b) < 0) held += 0.05;
    if (over === null && at(b) > 0) over = t;
    for (const o of others(t)) closest = Math.min(closest, Math.hypot(o.x - b.x, o.z - b.z));
  }
  return { line, held, over, closest };
}

test('at a stop sign a bus halts at the line, then goes; at a give-way line with nothing coming it drives on', () => {
  const stop = sideStreet('na'), give = sideStreet('eu');
  assert.equal(stop.line.kind, 'stop'); assert.equal(give.line.kind, 'give_way');
  assert.ok(stop.held >= 0.6 && stop.over !== null, 'halted ' + stop.held.toFixed(2) + ' s, over the line at ' + stop.over);
  assert.ok(give.held < 0.1 && give.over !== null, 'no wait at an empty junction: ' + give.held.toFixed(2) + ' s');
});

test('at a give-way line a bus waits for the main road\'s car, then goes', () => {
  const free = sideStreet('eu'), arrive = free.over + 2, car = t => [{ x: 11 * (t - arrive), z: 1.6, h: 0, v: 11 }]; // eastbound, reaching the junction 2 s after the bus would have gone
  const r = sideStreet('eu', car);
  assert.ok(r.held > 0.3 && r.over > arrive, 'it waited ' + r.held.toFixed(1) + ' s and went at ' + r.over?.toFixed(1) + ' s');
  assert.ok(r.closest > 4, 'and never got near the car: ' + r.closest.toFixed(1));
});

test('a bus stops for people on a crossing and held at a zebra, but not for a zebra it can\'t stop for', () => {
  const graph = grid(), lines = busLines([{ ref: '1', colour: null, stops: [[-180, -4], [0, -4], [180, -4]] }], graph), ln = lines[0];
  const B = createBuses(lines, { every: 1000 }); B.buses.length = 0; B.step(0.05, null, [], []);
  const b = B.buses[0], body = (ahead, hold) => { const [x, z] = pointAt(ln.g, ln.cum, b.s + ahead); return [{ x, z, h: 0, v: 0, r: 1.5, hold }]; };
  for (let i = 0; i < 200; i++) B.step(0.05, null, [], []); // (up to speed)
  const s0 = b.s; for (let i = 0; i < 200; i++) B.step(0.05, null, [], [], body(12 - (b.s - s0), false)); // someone on a crossing 12 m ahead
  assert.ok(b.v < 0.1 && b.s - s0 < 12 - 1.5 - 1.5 + 0.1, 'stopped short of them: ' + (b.s - s0).toFixed(1));
  const s1 = b.s; for (let i = 0; i < 200; i++) B.step(0.05, null, [], [], body(30 - (b.s - s1), true));
  assert.ok(b.v < 0.1 && b.s - s1 < 30 - 3 + 0.1, 'stopped for the zebra: ' + (b.s - s1).toFixed(1));
  for (let i = 0; i < 200; i++) B.step(0.05, null, [], []); // (moving again)
  const v = b.v, s2 = b.s; B.step(0.05, null, [], [], body(5, true));
  assert.ok(v > 5 && b.v > v - 1 && b.s > s2, 'too close to a zebra at ' + v.toFixed(1) + ' m/s: on through');
});
