import test from 'node:test';
import assert from 'node:assert/strict';
import { planned, todays, planDays, raceTime, goalPace, readTime, sessionName, REST_FIT } from '../race-plan.js';
import { weekday } from '../season.js';
import { RUNNER } from '../run-session.js';

// A Sunday, and the week after it.
const SUN = (() => { let d = 20000; while (weekday(d)) d++; return d; })();
const week = (fit, race = null, from = SUN) => [0,1,2,3,4,5,6].map(i => planned(from+i, race, fit).id);

test('the week: hard days Tuesday and Thursday, the long run on Sunday, rest days by fitness', () => {
  assert.deepEqual(week(50), ['long','easy','intervals','easy','tempo','strides','easy']);
  assert.deepEqual(week(0), ['long','rest','intervals','easy','tempo','rest','easy']);
  assert.deepEqual(week((REST_FIT[0]+REST_FIT[1])/2), ['long','rest','intervals','easy','tempo','strides','easy']);
  assert.match(planned(SUN+2, null, 50).why, /^Tuesday/);
  assert.equal(sessionName('rest'), 'Rest day'); assert.equal(sessionName('intervals'), 'Intervals');
});

test('toward a race: a progression for a short race, lighter fourth weeks and race week, a taper', () => {
  const race = d => ({ day:SUN+d, distance:'10k' });
  // Nine weeks out: a normal week, with a progression in place of the long run (8 weeks out is a lighter one).
  assert.deepEqual(week(50, race(63)), ['progression','easy','intervals','easy','tempo','strides','easy']);
  assert.equal(planned(SUN, { day:SUN+63, distance:'half' }, 50).id, 'long');
  // 22 to 28 days out is a lighter week: no hard sessions.
  assert.deepEqual(week(50, race(28)), ['easy','easy','easy','easy','easy','strides','easy']);
  // Race week: the hard days stay but no long run; then easy, strides, rest and race day.
  assert.deepEqual(week(50, race(7)).slice(0,4), ['easy','easy','intervals','easy']);
  assert.deepEqual([3,2,1,0].map(r => planned(SUN+7-r, race(7), 50).id), ['easy','strides','rest','strides']);
  assert.match(planned(SUN+7, race(7), 50).why, /Race day/);
});

test('today moves a missed key session onto an easy day, unless it was run since', () => {
  const tue = SUN+2, wed = SUN+3, sat = SUN+6;
  const before = [{ day:SUN-3, workout:'' }];
  assert.equal(todays(wed, null, 50, 'Ready', before).id, 'intervals');
  assert.match(todays(wed, null, 50, 'Ready', before).why, /Moved from Tuesday/);
  // A runner who hasn't run yet has missed nothing.
  assert.equal(todays(wed, null, 50, 'Ready', []).id, 'easy');
  assert.equal(todays(wed, null, 50, 'Ready', [{ day:tue, workout:'intervals' }]).id, 'easy');
  // A free run on Tuesday isn't the intervals: still moved.
  assert.equal(todays(wed, null, 50, 'Ready', [{ day:tue, workout:'' }]).id, 'intervals');
  // Saturday picks up Thursday's tempo, unless Friday ran it; Friday's strides aren't key.
  assert.equal(todays(sat, null, 50, 'Ready', [...before, { day:SUN+5, workout:'strides' }]).id, 'tempo');
  assert.equal(todays(sat, null, 50, 'Ready', [{ day:SUN+5, workout:'tempo' }]).id, 'easy');
  // Nothing moves into race week.
  assert.equal(todays(wed, { day:wed+5, distance:'5k' }, 50, 'Ready', before).id, 'easy');
});

test('form has the last word: tired is easy, very tired is rest', () => {
  assert.equal(todays(SUN+2, null, 50, 'Tired').id, 'easy');
  assert.equal(todays(SUN+3, null, 50, 'Tired').id, 'easy');
  assert.equal(todays(SUN+3, null, 50, 'Very tired').id, 'rest');
  // Tired moves nothing: Wednesday stays easy and a low-fitness Friday a rest day, though a key session was missed.
  assert.equal(todays(SUN+3, null, 50, 'Tired').why, 'Wednesday: easy between the hard days');
  assert.equal(todays(SUN+5, null, 0, 'Tired').id, 'rest');
  assert.equal(todays(SUN+5, null, 0, 'Fresh', [{ day:SUN+4, workout:'tempo' }]).id, 'rest');
  assert.equal(todays(SUN+5, null, 0, 'Fresh', [{ day:SUN, workout:'' }]).id, 'tempo');
});

test('the calendar marks past days against the plan and stops on race day', () => {
  const race = { day:SUN+9, distance:'5k' }, runs = [{ day:SUN, workout:'progression' }, { day:SUN+1, workout:'easy' }, { day:SUN+2, workout:'' }];
  const days = planDays(SUN, SUN+20, SUN+4, race, 0, 'Ready', runs);
  assert.equal(days.length, 10); assert.equal(days.at(-1).state, 'race');
  assert.deepEqual(days.slice(0,5).map(d => d.state), ['done','other','other','missed','today']);
  assert.equal(days[4].id, 'tempo'); assert.equal(days[5].state, 'ahead');
});

test('the race time is the steady pace that empties the reserve on the line', () => {
  assert.equal(raceTime(RUNNER, 5000), (5000-RUNNER.dPrime)/RUNNER.cs);
  assert.ok(raceTime({ ...RUNNER, fresh:0.6 }, 5000) > raceTime(RUNNER, 5000));
  assert.equal(raceTime(RUNNER, 100), 100/RUNNER.vmax);
  assert.ok(Math.abs(goalPace(RUNNER, 10000, raceTime(RUNNER, 10000)) - 1000/RUNNER.cs) < 1e-9);
});

test('goal times are read as typed, within sensible paces', () => {
  assert.equal(readTime('22:30', 5000), 1350); assert.equal(readTime(' 45 ', 10000), 2700);
  assert.equal(readTime('1:45:00', 21097.5), 6300); assert.equal(readTime('3:59:59', 42195), 14399);
  for (const bad of ['', 'abc', '22:75', '9:00', '1:70:00', '5:00:00']) assert.equal(readTime(bad, 5000), null, bad);
});
