import test from 'node:test';
import assert from 'node:assert/strict';
import { raceField, raceRival, racePick, standing, draftAt, finishOrder, seeded, ordinal, fieldSize, FIELD, FIELDS, FIT, DRAFT } from '../race-day.js';
import { RUNNER, newRun, toggleRun, runOut, advanceRun } from '../run-session.js';
import { raceTime } from '../race-plan.js';
import { newSeason, raceDone } from '../season.js';

const flat = () => 0;

test('the field is the same for the same race, spread round the runner and named once each', () => {
  const a = raceField(RUNNER, 'park:2027-01-23:5k'), b = raceField(RUNNER, 'park:2027-01-23:5k'), c = raceField(RUNNER, 'other');
  assert.equal(a.length, FIELD); assert.deepEqual(a, b); assert.notDeepEqual(a, c);
  assert.equal(new Set(a.map(r => r.name)).size, FIELD);
  const cs = a.map(r => r.body.cs/RUNNER.cs/FIT);
  assert.ok(Math.min(...cs) < 0.95 && Math.max(...cs) > 1.05 && cs.every(x => x > 0.93 && x < 1.07));
  assert.ok(seeded('x')() >= 0 && seeded('x')() < 1);
  // The biggest field: every name and bib different.
  const big = raceField(RUNNER, 'marathon', fieldSize('marathon'));
  assert.equal(big.length, FIELDS.marathon); assert.equal(fieldSize('unknown'), FIELD);
  assert.equal(new Set(big.map(r => r.name.split(' ')[0])).size, big.length);
  assert.equal(new Set(big.map(r => r.number)).size, big.length);
  assert.ok(big.every(r => r.number >= 101 && r.number <= 999));
  assert.deepEqual([1,2,3,4,11,12,13,21,22,101].map(ordinal), ['1st','2nd','3rd','4th','11th','12th','13th','21st','22nd','101st']);
});

test('a rival paces close to the best its body can run, kicking at the end', () => {
  const r = raceRival({ body:RUNNER, bold:0, kick:1, name:'Even' }, 5000, flat), best = raceTime(RUNNER, 5000);
  assert.ok(r.ghost.time >= best && r.ghost.time < 1.04*best, r.ghost.time+' vs '+best);
  // The last 100 m are faster than the race's average: the kick.
  const t = r.ghost.trace, n = t.length, last = 100/(r.ghost.time-t.findIndex(d => d >= 4900));
  assert.ok(last > 5000/r.ghost.time);
  const run = newRun(5000, RUNNER); run.distance = 4990; run.reserve = 50;
  assert.equal(racePick()(run), 3);
});

test('the place counts the rivals ahead at the runner\'s distance, with the nearest gaps', () => {
  const rivals = [['A',1300],['B',1400],['C',1500]].map(([name, time]) => ({ name, ghost:{ time, trace:Array.from({ length:time+1 }, (_, i) => Math.min(5000, 5000*i/time)) } }));
  rivals.forEach(r => r.ghost.trace[r.ghost.time] = 5000);
  const run = { time:700, distance:2400, speed:3.5 };
  const s = standing(rivals, run);
  assert.equal(s.place, 3); assert.equal(s.of, 4);
  assert.equal(s.ahead.name, 'B'); assert.ok(Math.abs(s.ahead.gap-28) < 1e-6);
  assert.equal(s.behind.name, 'C'); assert.ok(Math.abs(s.behind.gap-20) < 1e-6);
  assert.deepEqual(finishOrder(rivals, { time:1450 }).map(r => r.name), ['A','B','You','C']);
});

test('drafting saves cost only just behind a rival, more at speed, and makes the same effort faster', () => {
  const ghost = { time:2000, trace:Array.from({ length:2001 }, (_, i) => i*2.5) };
  const run = { time:400, distance:999, speed:6 };
  assert.ok(Math.abs(draftAt([{ ghost }], run)-DRAFT) < 1e-9);
  assert.equal(draftAt([{ ghost }], { ...run, distance:1001 }), 0);
  assert.equal(draftAt([{ ghost }], { ...run, distance:990 }), 0);
  assert.ok(Math.abs(draftAt([{ ghost }], { ...run, speed:3 })-DRAFT/4) < 1e-9);
  const go = draft => { const r = newRun(1000, RUNNER); toggleRun(r); while (r.phase === 'running') advanceRun(r, 0.25, flat, false, draft); return r.time; };
  assert.ok(go(0.05) < go(0));
});

test('the race goes into the log with its time and place, and the goal race ends', () => {
  const s = { ...newSeason(100), goal:{ key:'k', name:'Park 5K', day:100, distance:'5k', metres:5000 } };
  const after = raceDone(s, 1320.5, 4, 10);
  assert.equal(after.goal, null);
  assert.deepEqual(after.log[0], { ...s.goal, result:1320.5, place:4, of:10 });
  assert.equal(raceDone(after, 1, 1, 1), after);
});

test('rivals race in the day\'s air, as the runner does', () => {
  const rival = { body:RUNNER, bold:0, kick:1, name:'Even' };
  assert.ok(raceRival(rival, 5000, flat, { temp:31, humidity:65 }).ghost.time > raceRival(rival, 5000, flat).ghost.time*1.04);
});
