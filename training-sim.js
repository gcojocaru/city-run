// Training without the run on screen: a finished run trained into the body (as the run page does it), and whole game
// days simulated from the Season page: today's session from the plan (race-plan.js), run at once on the flat at each
// step's effort as auto pace would, then trained, the shoes worn and the day ended.
import { todays } from './race-plan.js';
import { WORKOUTS, workoutPlan, planEffort, newLog, logWorkout, verdict } from './workouts.js';
import { newRun, toggleRun, runOut } from './run-session.js';
import { rest, addRun, bodyOf, form } from './runner-body.js';
import { gearBody, loadShare, addDistance } from './gear.js';
import { endDay } from './season.js';

// Where a simulated run is logged.
export const SIM_PLACE = 'Simulated';

// A finished run's load into the profile on `day`, more of it in worn-out shoes (gear.js loadShare).
export const trained = (profile, run, day, gear, place = '', workout = '') =>
  addRun(rest(profile, day), { ...run, load:run.load*loadShare(gear) }, day, place, workout);

// One game day: { profile, gear, season } → the same after it, with the `session` ({ id, why }), the `run` (null on a
// rest day) and the workout's `verdict`. `base` is the untrained body (runner-card.js cardBody); `air` the day's
// { temp, humidity } (climate.js dayWeather), or null for cool air.
export function simulateDay({ profile, gear, season }, base, air = null) {
  const day = season.day, s = todays(day, season.goal, rest(profile, day).ctl, form(profile, day), profile.runs);
  const w = WORKOUTS.find(x => x.id === s.id);
  if (!w) return { profile, gear, season:endDay(season), day, session:s, run:null, verdict:null };
  const plan = workoutPlan(w), log = newLog(plan), run = newRun(plan.goal, gearBody(bodyOf(profile, day, base), gear), air);
  toggleRun(run);
  runOut(run, () => 0, r => planEffort(plan, r.distance), (r, dt) => logWorkout(log, plan, r, dt));
  return { profile:trained(profile, run, day, gear, SIM_PLACE, w.id), gear:addDistance(gear, run.distance),
    season:endDay(season), day, session:s, run, verdict:verdict(log, plan) };
}

// Up to `n` days, stopping on the goal race's day (the race is run, not simulated). → { state, days }: the last state
// and each day's { day, session, run, verdict }. `airOf(day)`: the air each day is run in.
export function simulateDays(state, base, n, airOf = () => null) {
  const days = [];
  for (let i = 0; i < n && !(state.season.goal && state.season.day >= state.season.goal.day); i++) {
    const d = simulateDay(state, base, airOf(state.season.day));
    state = { profile:d.profile, gear:d.gear, season:d.season };
    days.push({ day:d.day, session:d.session, run:d.run, verdict:d.verdict });
  }
  return { state, days };
}
