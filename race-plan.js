// The training plan: a session for every game day up to the goal race (season.js), from the week's rhythm, the runner's
// fitness and the days left, and today's session adjusted to the runs actually done and the runner's form. The race
// time the body can run now (critical speed and D′, the same model the run uses) against the goal time the player sets.
// The reasoning is in docs/runner-physiology.md#the-race-plan.
import { WORKOUTS } from './workouts.js';
import { weekday } from './season.js';

const NAMES = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
// The week: [session, why] by weekday. 'rest*' days are easy runs for a fit runner and rest for a less fit one.
const WEEK = [['long','the long run'],['rest*','after the weekend'],['intervals','speed'],['easy','easy between the hard days'],
  ['tempo','tempo'],['rest*','before the weekend'],['easy','easy']];
// Fitness (runner-body.js ctl) under which Monday, then Friday too, is a rest day.
export const REST_FIT = [35, 15];
export const KEY = new Set(['intervals', 'tempo', 'long', 'progression']);
export const sessionName = id => id === 'rest' ? 'Rest day' : WORKOUTS.find(w => w.id === id)?.name || id;

// The plan's session on day `d`, whatever the runner's form: { id, why } (id a WORKOUTS id or 'rest').
// race: the goal race ({ day, distance }) or null; fit: fitness, the 42-day load.
export function planned(d, race, fit = 0) {
  const r = race ? race.day-d : null, wd = weekday(d);
  if (r === 0) return { id:'strides', why:'Race day: short and sharp' };
  if (r === 1) return { id:'rest', why:'The day before the race: rest' };
  if (r === 2) return { id:'strides', why:'2 days to the race: short and sharp, stay fresh' };
  if (r === 3) return { id:'easy', why:'3 days to the race: easy' };
  let [id, why] = WEEK[wd];
  if (id === 'rest*') id = fit < REST_FIT[wd === 1 ? 0 : 1] ? 'rest' : wd === 1 ? 'easy' : 'strides';
  if (id === 'strides') why = 'light and quick before the weekend';
  if (id === 'long' && race && !['half','marathon'].includes(race.distance)) [id, why] = ['progression','a progression run, for a short race'];
  // Every fourth week back from the race is lighter, and so is the race week: easy runs in place of the long one.
  const light = r !== null && (r <= 7 || Math.floor((r-1)/7)%4 === 3);
  if (light && (id === 'long' || id === 'progression')) [id, why] = ['easy', r <= 7 ? 'race week: no long run' : 'a lighter week'];
  if (light && r > 7 && (id === 'intervals' || id === 'tempo')) [id, why] = ['easy', 'a lighter week'];
  return { id, why:NAMES[wd]+': '+why };
}

// What was run on each day: runs ({ day, workout }) → Map day → Set of workout ids ('' for a free run).
const ranOn = runs => { const m = new Map(); for (const r of runs) (m.get(r.day) || m.set(r.day, new Set()).get(r.day)).add(r.workout || ''); return m; };
// How a past day went against the plan: 'done' (the session run), 'other' (a run, not that one), 'missed', 'rest'.
const how = (p, ran) => ran ? (ran.has(p.id) ? 'done' : 'other') : p.id === 'rest' ? 'rest' : 'missed';

// Today's session: the plan's, with a key session missed in the last two days (after the first run) moved onto an easy or rest day (not in
// race week), then the form: Very tired is a rest day; Tired moves nothing and makes a key session easy. → { id, why }.
export function todays(d, race, fit, form, runs = []) {
  const ran = ranOn(runs), r = race ? race.day-d : null;
  const base = planned(d, race, fit);
  if (form === 'Very tired') return { id:'rest', why:'Very tired: rest and let the fatigue fall' };
  if (form === 'Tired') return KEY.has(base.id) ? { id:'easy', why:'Tired: keep it easy today' } : base;
  let s = base;
  if (!KEY.has(s.id) && (r === null || r > 7)) for (const back of [1, 2]) {
    const p = planned(d-back, race, fit);
    // Not a session from before the runner's first run, and not one run that day.
    if (!KEY.has(p.id) || !runs.some(x => x.day <= d-back) || how(p, ran.get(d-back)) === 'done') continue;
    let since = false; for (let k = d-back+1; k < d; k++) since ||= !!ran.get(k)?.has(p.id);
    if (!since) { s = { id:p.id, why:'Moved from '+NAMES[weekday(d-back)]+': you didn\'t run it' }; break; }
  }
  return s;
}

// The plan from day `from` to `to` for the calendar: [{ day, id, why, state }], state 'done', 'other', 'missed' or
// 'rest' before today, 'today', 'ahead' after, 'race' on race day (a goal race's day ends the plan).
export function planDays(from, to, today, race, fit, form, runs = []) {
  const ran = ranOn(runs), out = [];
  for (let d = from; d <= Math.min(to, race ? race.day : to); d++) {
    const p = d === today ? todays(d, race, fit, form, runs) : planned(d, race, fit);
    out.push({ day:d, ...p, state:race && d === race.day ? 'race' : d < today ? how(p, ran.get(d)) : d === today ? 'today' : 'ahead' });
  }
  return out;
}

// The best time the body can run `metres` in now, on the flat: at a steady speed that empties the reserve (D′) on
// the line, so t = (metres − D′)/cs, never faster than vmax. The same model as the run (run-session.js).
export const raceTime = (body, metres) => Math.max(metres/body.vmax, (metres-(body.fresh ?? 1)*body.dPrime)/body.cs);
// The critical pace (seconds a km) the goal time needs, with today's D′.
export const goalPace = (body, metres, time) => 1000*time/Math.max(1, metres-(body.fresh ?? 1)*body.dPrime);

// A goal time as typed: "mm:ss" or "h:mm:ss" (or whole minutes) → seconds, or null. Between 2:00 and 15:00 a km.
export function readTime(text, metres) {
  const m = String(text).trim().match(/^(?:(\d{1,2}):)?(\d{1,3})(?::(\d\d))?$/);
  if (!m) return null;
  const [h, mm, ss] = m[3] === undefined && m[1] === undefined ? [0, +m[2], 0] : m[3] === undefined ? [0, +m[1], +m[2]] : [+m[1], +m[2], +m[3]];
  if (ss > 59 || (h && mm > 59)) return null;
  const t = 3600*h+60*mm+ss;
  return t >= 0.12*metres && t <= 0.9*metres ? t : null;
}
