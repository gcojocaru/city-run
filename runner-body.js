// A body that trains. Each finished run adds its training load (Banister's TRIMP) to a fitness and a fatigue
// average by day (42- and 7-day time constants; the game days of season.js), and to two narrower ones: metres run above critical
// speed (which grows D′) and seconds sprinting (which grows top speed). Fitness lifts the body above the starting
// runner with diminishing returns, and as the averages decay after a break the gains fade with them (about a third
// of them in three weeks off, near the 7% of VO2max Coyle et al. measured). Sources: docs/runner-physiology.md.
import { RUNNER } from './run-session.js';

export const FIT = 42, TIRE = 7, KEEP = 60, DAY_MOST = 300;
export const PROFILE_KEY = 'sedan-runner-v1';
// How far training can take each part above the starting runner, and the load that gets 63% of the way there.
export const GAINS = { cs:[0.3,40], dPrime:[0.5,300], vmax:[0.1,30] };

export const newProfile = () => ({ v:1, day:null, ctl:0, atl:0, hard:0, sprint:0, runs:[] });

// A local calendar day number from a time and the minutes the clock is behind UTC (Date's getTimezoneOffset).
export const dayOf = (ms, offset = 0) => Math.floor((ms - offset*60000)/86400000);

const num = x => Number.isFinite(x) && x >= 0;
export function readProfile(raw) {
  if (!raw || raw.v !== 1 || ![raw.ctl,raw.atl,raw.hard,raw.sprint].every(num) || !Array.isArray(raw.runs)) return newProfile();
  return { ...newProfile(), ...raw, runs:raw.runs.slice(0,KEEP) };
}

// Decay the averages to a day (never back in time).
export function rest(profile, day) {
  const p = { ...profile };
  const gap = p.day === null ? 0 : Math.max(0,day-p.day);
  p.ctl *= Math.exp(-gap/FIT); p.hard *= Math.exp(-gap/FIT); p.sprint *= Math.exp(-gap/FIT);
  p.atl *= Math.exp(-gap/TIRE);
  p.day = p.day === null ? day : Math.max(p.day,day);
  return p;
}

// The day's load counts in full up to DAY_MOST, so a whole evening of runs can't buy a month of fitness.
const today = (p, day) => p.runs.filter(r=>r.day===day).reduce((sum,r)=>sum+r.load,0);
export function addRun(profile, run, day, place = '', workout = '') {
  const p = rest(profile, day), before = today(p, day);
  const load = Math.max(0,Math.min(run.load,DAY_MOST-before));
  const share = load/Math.max(1e-9,run.load);
  p.ctl += load*(1-Math.exp(-1/FIT));
  p.atl += load*(1-Math.exp(-1/TIRE));
  p.hard += share*run.hard*(1-Math.exp(-1/FIT));
  p.sprint += share*run.sprint*(1-Math.exp(-1/FIT));
  p.runs = [{ day, place, goal:run.goal, time:run.time, load:run.load, ...(workout ? { workout } : {}) }, ...p.runs].slice(0,KEEP);
  return p;
}

const grow = (base, [most,k], x) => base*(1+most*(1-Math.exp(-x/k)));

// The body for a run on a given day: the untrained base (the starting runner, or the runner card's) lifted by
// training, and how fresh the reserve starts (tuned for play: fatigue past fitness takes up to 40% off it).
export function bodyOf(profile, day, base = RUNNER) {
  const p = day === undefined ? profile : rest(profile, day);
  return { ...base,
    cs:grow(base.cs,GAINS.cs,p.ctl),
    dPrime:grow(base.dPrime,GAINS.dPrime,p.hard),
    vmax:grow(base.vmax,GAINS.vmax,p.sprint),
    fresh:1-Math.min(0.4,Math.max(0,p.atl-p.ctl)/100) };
}

// Fitness and fatigue at the end of each game day, the last `days` of them up to `day`, oldest first, with the load
// that counted that day. Worked back from the stored averages and the runs kept (addRun and rest undone day by day),
// so nothing more is stored. When the list of runs is full, days before its oldest run can't be known: left out.
export function history(profile, day, days = FIT) {
  if (profile.day === null) return [];
  const loads = new Map();
  for (const r of profile.runs) loads.set(r.day, (loads.get(r.day) || 0) + r.load);
  const counted = d => Math.min(DAY_MOST, loads.get(d) || 0), last = Math.max(day, profile.day);
  const from = Math.max(last-days+1, profile.runs.length >= KEEP ? profile.runs.at(-1).day : -Infinity);
  const fit = Math.exp(-1/FIT), tire = Math.exp(-1/TIRE), out = [];
  let ctl = profile.ctl, atl = profile.atl;
  for (let d = profile.day; d >= from; d--) {
    if (d <= last) out.push({ day:d, ctl, atl, load:counted(d) });
    ctl = Math.max(0, (ctl - counted(d)*(1-fit))/fit); atl = Math.max(0, (atl - counted(d)*(1-tire))/tire);
  }
  out.reverse();
  for (let d = profile.day+1; d <= last; d++) if (d >= from) out.push({ day:d, ctl:profile.ctl*fit**(d-profile.day), atl:profile.atl*tire**(d-profile.day), load:0 });
  return out;
}

// Training stress balance, fitness less fatigue, in words.
export function form(profile, day) {
  const p = day === undefined ? profile : rest(profile, day), tsb = p.ctl-p.atl;
  return tsb > 5 ? 'Fresh' : tsb > -10 ? 'Ready' : tsb > -30 ? 'Tired' : 'Very tired';
}
