import test from 'node:test';
import assert from 'node:assert/strict';
import { RUNNER, newRun, toggleRun, advanceRun, effortSpeed, runOut } from '../run-session.js';
import { WORKOUTS, workoutPlan, stepAt, target, newLog, logWorkout, verdict, stepLabel, GRACE, planEffort, gauge, GAUGE, BAND, planTime, suggest } from '../workouts.js';

const flat = () => 0;
const byId = id => workoutPlan(WORKOUTS.find(w => w.id===id));

test('plans lay the steps end to end, numbering the hard reps', () => {
  for (const w of WORKOUTS) {
    const plan = workoutPlan(w);
    assert.equal(plan.goal, w.steps.reduce((a, [m]) => a+m, 0));
    plan.steps.forEach((s, i) => assert.equal(s.from, i ? plan.steps[i-1].to : 0));
    assert.equal(plan.steps.at(-1).level, 0, w.id+' ends easy');
  }
  const intervals = byId('intervals');
  assert.equal(intervals.goal, 800+5*400+4*200+400);
  assert.deepEqual(intervals.steps.filter(s => s.level).map(s => s.rep), [1,2,3,4,5]);
  assert.equal(stepAt(intervals, 0), 0);
  assert.equal(stepAt(intervals, 800), 1);
  assert.equal(stepAt(intervals, 1e9), intervals.steps.length-1);
  assert.deepEqual(stepLabel(intervals, 3), { now:'Rep 2 of 5 · 400 m Push', next:'Next: 200 m Easy' });
  assert.equal(stepLabel(byId('tempo'), 1).now, '2000 m Steady');
  assert.equal(target(intervals, 1, RUNNER), effortSpeed(RUNNER, 2));
});

// Runs a plan, choosing each step's effort through `pick`, and returns the verdict.
function runPlan(plan, pick, slope = flat) {
  const run = newRun(plan.goal), log = newLog(plan); toggleRun(run);
  runOut(run, slope, r => pick(planEffort(plan, r.distance)), (r, dt) => logWorkout(log, plan, r, dt));
  return verdict(log, plan);
}

test('following each step at its effort nails the workout, also over hills', () => {
  for (const w of WORKOUTS) {
    const v = runPlan(workoutPlan(w), level => level);
    assert.equal(v.word, 'Nailed it', w.id); assert.ok(v.share > 0.95, w.id+' '+v.share);
  }
  const hills = d => 0.04*Math.sin(d/60);
  assert.equal(runPlan(byId('tempo'), level => level, hills).word, 'Nailed it');
});

test('running it all at one pace misses the hard steps and says so', () => {
  const lazy = runPlan(byId('intervals'), () => 0);
  assert.equal(lazy.word, 'Off target');
  assert.match(lazy.tip, /Hold Push/);
  const keen = runPlan(byId('tempo'), () => 1);
  assert.notEqual(keen.word, 'Nailed it');
  assert.match(keen.tip, /Ease off/);
});

test('the first seconds of a step are not judged', () => {
  const plan = byId('easy'), run = newRun(plan.goal), log = newLog(plan); toggleRun(run);
  advanceRun(run, GRACE-1, flat); logWorkout(log, plan, run, GRACE-1);
  assert.equal(log.judged[0], 0);
  assert.equal(verdict(log, plan).share, 0);
});

test('the plan gives the effort of the step the runner is in', () => {
  const plan = byId('progression');
  assert.deepEqual([0, 2000, 4000, 4999, 5000, 1e9].map(d => planEffort(plan, d)), [0, 1, 2, 2, 0, 0]);
});

test('running a run out at once matches running it frame by frame, and stops at the clock limit', () => {
  const slow = newRun(1000), fast = newRun(1000); toggleRun(slow); toggleRun(fast);
  slow.effort = fast.effort = 1;
  while (slow.phase==='running') advanceRun(slow, 1/60, flat);
  let seen = 0; runOut(fast, flat, undefined, (r, dt) => { seen += dt; });
  assert.equal(fast.phase, 'finished'); assert.ok(Math.abs(fast.time-slow.time) < 0.05, fast.time+' '+slow.time);
  assert.ok(Math.abs(seen-fast.time) < 1e-9);
  const stuck = newRun(1e9); toggleRun(stuck); runOut(stuck, flat, undefined, undefined, 60);
  assert.equal(stuck.phase, 'running'); assert.ok(stuck.time >= 60 && stuck.time < 60.5);
});

test('the gauge puts the target in the middle and says which way the pace is off', () => {
  assert.deepEqual(gauge(4, 4), { at:0.5, state:'on' });
  assert.equal(gauge(4*(1+BAND/2), 4).state, 'on');
  assert.equal(gauge(4*(1-2*BAND), 4).state, 'slow');
  assert.equal(gauge(4*(1+2*BAND), 4).state, 'fast');
  assert.ok(gauge(4*(1+GAUGE), 4).at > 0.999); assert.equal(gauge(0, 4).at, 0); assert.equal(gauge(40, 4).at, 1);
});

test('a streak counts the unbroken time on target, starts again each step, and the longest is kept', () => {
  const plan = byId('tempo'), run = newRun(plan.goal), log = newLog(plan); toggleRun(run);
  runOut(run, flat, r => planEffort(plan, r.distance), (r, dt) => logWorkout(log, plan, r, dt));
  const steady = plan.steps[1], expect = steady.metres/effortSpeed(RUNNER, 1);
  assert.ok(log.longest > 0.9*expect && log.longest <= expect, log.longest+' of '+expect);
  const lazy = newRun(plan.goal), slack = newLog(plan); toggleRun(lazy);
  runOut(lazy, flat, () => 0, (r, dt) => logWorkout(slack, plan, r, dt));
  assert.ok(slack.longest < log.longest);
  assert.ok(slack.streak > 0, 'easy again on the last step');
});

test('a plan\'s time estimate is close to running it on the flat', () => {
  for (const w of WORKOUTS) {
    const plan = workoutPlan(w), run = newRun(plan.goal); toggleRun(run);
    runOut(run, flat, r => planEffort(plan, r.distance));
    const guess = planTime(plan, RUNNER);
    assert.ok(Math.abs(guess/run.time-1) < 0.03, w.id+' '+guess+' vs '+run.time);
  }
});

test('today\'s suggestion rests the very tired, sharpens before the race, eases the tired, else follows the week', () => {
  const week = [0,1,2,3,4,5,6].map(weekday => suggest({ form:'Ready', weekday }).id);
  assert.deepEqual(week, ['long','easy','intervals','easy','tempo','strides','easy']);
  for (const id of week) assert.ok(WORKOUTS.some(w => w.id === id), id);
  assert.equal(suggest({ form:'Very tired', weekday:2, raceIn:1 }).id, 'rest');
  assert.equal(suggest({ form:'Tired', weekday:2, raceIn:2 }).id, 'strides');
  assert.match(suggest({ form:'Fresh', weekday:4, raceIn:2 }).why, /2 days to your race/);
  assert.match(suggest({ form:'Fresh', weekday:4, raceIn:0 }).why, /Race day/);
  assert.equal(suggest({ form:'Tired', weekday:2 }).id, 'easy');
  assert.equal(suggest({ form:'Fresh', weekday:2, raceIn:10 }).id, 'intervals');
  assert.equal(suggest({ form:'Ready', weekday:0, raceIn:20 }).id, 'progression');
  assert.equal(suggest({ form:'Ready', weekday:0, raceIn:20, long:true }).id, 'long');
});
