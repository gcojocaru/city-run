import test from 'node:test';
import assert from 'node:assert/strict';
import { RUNNER, newRun, toggleRun, advanceRun, effortSpeed } from '../run-session.js';
import { WORKOUTS, workoutPlan, stepAt, target, newLog, logWorkout, verdict, stepLabel, GRACE } from '../workouts.js';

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
  while (run.phase==='running') {
    run.effort = pick(plan.steps[stepAt(plan, run.distance)].level);
    const before = run.time; advanceRun(run, 0.25, slope); logWorkout(log, plan, run, run.time-before);
  }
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
