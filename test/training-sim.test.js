import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateDay, simulateDays, trained, SIM_PLACE } from '../training-sim.js';
import { newProfile, rest } from '../runner-body.js';
import { newGear, shoeKm, loadShare, SHOES } from '../gear.js';
import { newSeason, weekday } from '../season.js';
import { RUNNER } from '../run-session.js';
import { WORKOUTS, workoutPlan } from '../workouts.js';

const TUE = (() => { let d = 20000; while (weekday(d) !== 2) d++; return d; })();
const start = (day, goal = null) => ({ profile:newProfile(), gear:newGear(), season:{ ...newSeason(day), goal } });

test('a simulated day runs the planned session in full, trains it, wears the shoes and ends the day', () => {
  const d = simulateDay(start(TUE), RUNNER), goal = workoutPlan(WORKOUTS.find(w => w.id === 'intervals')).goal;
  assert.equal(d.session.id, 'intervals'); assert.equal(d.run.phase, 'finished'); assert.equal(d.run.distance, goal);
  assert.deepEqual({ ...d.profile.runs[0], load:0, time:0 }, { day:TUE, place:SIM_PLACE, goal, time:0, load:0, workout:'intervals' });
  assert.ok(d.profile.ctl > 0 && d.profile.atl > d.profile.ctl);
  assert.ok(Math.abs(shoeKm(d.gear) - goal/1000) < 1e-9);
  assert.equal(d.season.day, TUE+1);
  // Auto pace on the flat holds the plan's paces.
  assert.equal(d.verdict.word, 'Nailed it');
});

test('a planned rest day only ends the day', () => {
  // A Monday after Sunday's long run: a new runner rests on Mondays.
  const s = start(TUE-1); s.profile = { ...s.profile, runs:[{ day:TUE-2, place:'', goal:8000, time:3000, load:60, workout:'long' }] };
  const d = simulateDay(s, RUNNER);
  assert.equal(d.session.id, 'rest'); assert.equal(d.run, null);
  assert.equal(d.profile, s.profile); assert.equal(d.season.day, TUE);
});

test('worn-out shoes add to the load, as on the run page', () => {
  const run = { goal:1000, time:300, load:50, hard:0, sprint:0 }, worn = { ...newGear(), pairs:{ novablast6:SHOES.novablast6.life*2 } };
  assert.ok(loadShare(worn) > 1);
  assert.equal(trained(newProfile(), run, 5, worn).runs[0].load, 50*loadShare(worn));
});

test('simulated weeks build fitness and stop on race day', () => {
  const race = { day:TUE+30, distance:'5k', metres:5000, name:'Test 5K' };
  const { state, days } = simulateDays(start(TUE, race), RUNNER, 60);
  assert.equal(days.length, 30); assert.equal(state.season.day, race.day);
  assert.ok(days.some(d => !d.run) && days.filter(d => d.run).length >= 15);
  assert.ok(rest(state.profile, race.day).ctl > 5);
  // The form rules ease tired days, so the runner never ends very tired.
  assert.ok(days.every(d => d.session.id !== 'rest' || !/Very tired/.test(d.session.why)));
});

test('simulated days run in each day\'s air: a hot week trains with more load and slower runs', () => {
  const hot = simulateDays(start(TUE), RUNNER, 3, () => ({ temp:32, humidity:60 })), cool = simulateDays(start(TUE), RUNNER, 3);
  const [h, c] = [hot, cool].map(s => s.days.find(d => d.run).run);
  assert.equal(h.goal, c.goal); assert.ok(h.time > c.time && h.load > c.load);
});
