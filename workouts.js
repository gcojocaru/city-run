// Guided workouts: sessions laid out in metres at the run's effort levels, each aimed at one part of the body that
// trains (runner-body.js), with the share of each step run at its target and a verdict at the end. The reasoning and
// sources are in docs/runner-physiology.md.
import { EFFORTS, effortSpeed } from './run-session.js';

const reps = (n, steps) => Array.from({ length:n }, () => steps).flat();
// Each step is [metres, effort level]: 0 Easy, 1 Steady, 2 Push, 3 Sprint (EFFORTS).
export const WORKOUTS = [
  { id:'easy', name:'Easy run', builds:'fitness, gently', about:'3 km at Easy: aerobic base and recovery',
    steps:[[3000,0]] },
  { id:'tempo', name:'Tempo', builds:'critical pace', about:'1 km Easy, 2 km at Steady, 500 m Easy',
    steps:[[1000,0],[2000,1],[500,0]] },
  { id:'intervals', name:'Intervals', builds:'your reserve (D′)', about:'800 m Easy, 5 × 400 m at Push with 200 m Easy between, 400 m Easy',
    steps:[[800,0],...reps(5,[[400,2],[200,0]]).slice(0,-1),[400,0]] },
  { id:'long', name:'Long run', builds:'fitness and endurance', about:'8 km at Easy: the week\'s long run',
    steps:[[8000,0]] },
  { id:'progression', name:'Progression', builds:'critical pace, finishing fast', about:'2 km Easy, 2 km at Steady, 1 km at Push, 500 m Easy',
    steps:[[2000,0],[2000,1],[1000,2],[500,0]] },
  { id:'strides', name:'Strides', builds:'top speed', about:'1 km Easy, 6 × 100 m Sprint with 200 m Easy between, 400 m Easy',
    steps:[[1000,0],...reps(6,[[100,3],[200,0]]).slice(0,-1),[400,0]] },
];
// Seconds into a step before it is judged: the time to change pace.
export const GRACE = 4;
// How far the pace may stray from the target, as a share of it.
export const BAND = 0.06;

// The workout as steps along the course, with the rep each hard one is.
export function workoutPlan(w) {
  let at = 0, rep = 0;
  const hard = w.steps.filter(([,level]) => level>0).length;
  const steps = w.steps.map(([metres,level]) => {
    const step = { from:at, to:at+metres, metres, level, rep: level>0 && hard>1 ? ++rep : 0, of: hard>1 ? hard : 0 };
    at += metres; return step;
  });
  return { workout:w, steps, goal:at };
}

export const stepAt = (plan, d) => {
  const i = plan.steps.findIndex(s => d < s.to);
  return i<0 ? plan.steps.length-1 : i;
};

// A session for today, as a coach would pick it: rest when very tired, short and sharp in the last days before the
// goal race, easy when tired, else the week's rhythm (speed on Tuesday, tempo on Thursday, long on Sunday, easy days
// between). `form` is runner-body.js form's word, `weekday` 0 Sunday … 6 Saturday, `raceIn` the days to the goal race
// (null with none) and `long` a half or full marathon goal. → { id: a WORKOUTS id or 'rest', why }.
const WEEK = [['long','Sunday: the long run'],['easy','Monday: easy after the weekend'],['intervals','Tuesday: speed'],
  ['easy','Wednesday: easy between the hard days'],['tempo','Thursday: tempo'],['strides','Friday: light and quick before the weekend'],
  ['easy','Saturday: easy']];
export function suggest({ form, weekday, raceIn = null, long = false }) {
  if (form === 'Very tired') return { id:'rest', why:'Very tired: rest and let the fatigue fall' };
  if (raceIn !== null && raceIn >= 0 && raceIn <= 3)
    return { id:'strides', why:raceIn ? raceIn+(raceIn>1 ? ' days' : ' day')+' to your race: short and sharp, stay fresh' : 'Race day: keep it short and sharp' };
  if (form === 'Tired') return { id:'easy', why:'Tired: keep it easy today' };
  const [id, why] = WEEK[weekday];
  return id === 'long' && raceIn !== null && !long ? { id:'progression', why:'Sunday: a progression run, for a short race' } : { id, why };
}

// About how long a plan takes: each step's metres at its effort's flat speed (hills and the first seconds of each
// change of pace add a little).
export const planTime = (plan, body) => plan.steps.reduce((t, s) => t + s.metres/effortSpeed(body, s.level), 0);

// The effort the plan asks for at a distance: what auto pace runs, and a skipped workout.
export const planEffort = (plan, d) => plan.steps[stepAt(plan, d)].level;

// The target is the effort's flat pace: hills change the speed but not the work, so the run's flat-equivalent
// speed (run.flat) is what is judged.
export const target = (plan, i, body) => effortSpeed(body, plan.steps[i].level);

export const newLog = plan => ({ step:0, since:0, on:plan.steps.map(() => 0), judged:plan.steps.map(() => 0), streak:0, longest:0 });

// After each advanceRun: count the time at the target in the step the runner is in, and how long the runner has
// held it without a break (`streak`, from the step's start; `longest` over the workout).
export function logWorkout(log, plan, run, dt) {
  const i = stepAt(plan, run.distance);
  if (i !== log.step) { log.step = i; log.since = 0; log.streak = 0; }
  log.since += dt;
  if (log.since <= GRACE || !(dt > 0)) return;
  const goal = target(plan, i, run.body), flat = run.flat ?? run.speed;
  log.judged[i] += dt;
  if (Math.abs(flat/goal-1) <= BAND) { log.on[i] += dt; log.streak += dt; log.longest = Math.max(log.longest, log.streak); }
  else log.streak = 0;
}

// Where the pace sits against the step's target, for the HUD's gauge: `at` from 0 (GAUGE slower) through ½ (on it)
// to 1 (GAUGE faster), and `state` 'on' within BAND, else 'slow' or 'fast'. Judged on the flat-equivalent speed.
export const GAUGE = 0.2;
export function gauge(flat, goal) {
  const r = flat/goal-1;
  return { at:Math.max(0, Math.min(1, 0.5+r/(2*GAUGE))), state:Math.abs(r) <= BAND ? 'on' : r < 0 ? 'slow' : 'fast' };
}

// Hard steps count double: they are what the workout is for.
export function verdict(log, plan) {
  let on = 0, all = 0, worst = null;
  plan.steps.forEach((s, i) => {
    const k = s.level>0 ? 2 : 1, t = log.judged[i];
    on += k*log.on[i]; all += k*t;
    const share = t ? log.on[i]/t : 1;
    if (t && (!worst || share < worst.share)) worst = { share, level:s.level };
  });
  const share = all ? on/all : 0;
  const word = share >= 0.85 ? 'Nailed it' : share >= 0.65 ? 'On target' : 'Off target';
  const tip = share < 0.85 && worst && worst.share < 0.65 ?
    (worst.level ? 'Hold '+EFFORTS[worst.level].name+' through each hard step.' : 'Ease off to Easy between the hard steps.') : '';
  return { share, word, tip };
}

// What the HUD says about the step the runner is in: "Rep 2 of 5 · 400 m Push" and the next step.
export function stepLabel(plan, i) {
  const s = plan.steps[i], next = plan.steps[i+1];
  const name = s => s.metres+' m '+EFFORTS[s.level].name;
  return { now:(s.rep ? 'Rep '+s.rep+' of '+s.of+' · ' : '')+name(s), next: next ? 'Next: '+name(next) : 'Last step' };
}
