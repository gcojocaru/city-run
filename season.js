// The season: game days and the race calendar. A game day ends when the runner finishes a run or rests, so a plan of
// weeks plays in an evening; fitness and fatigue (runner-body.js) count these days. The calendar lists the races of
// races.js and the ones the player added from a GPX file within AHEAD days, and the runner enters one as the goal
// race. Day numbers count days since 1970-01-01, as runner-body.js's dayOf does; a new season starts on today's.
import { RACES, PARK_RACES } from './races.js';
import { readTrack } from './gpx.js';

export const SEASON_KEY = 'sedan-run-season-v1', RACES_KEY = 'sedan-run-races-v1';
// Each distance's metres and the fewest days ahead a goal race of it can be entered: time to build and taper.
export const DISTANCES = {
  '5k': { metres:5000, label:'5 km', lead:28 },
  '10k': { metres:10000, label:'10 km', lead:28 },
  half: { metres:21097.5, label:'Half marathon', lead:70 },
  marathon: { metres:42195, label:'Marathon', lead:70 },
};
export const AHEAD = 168, KEEP_LOG = 50, MOST_ADDED = 20;

export const dateDay = iso => Math.floor(Date.parse(iso+'T00:00:00Z')/864e5);
export const dayDate = day => new Date(day*864e5).toISOString().slice(0,10);
// 0 Sunday … 6 Saturday (day 0 was a Thursday).
export const weekday = day => ((day+4)%7+7)%7;
const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
// "Sat 3 Apr 2027"
export const dayLabel = (day, year = true) => {
  const d = new Date(day*864e5);
  return DAYS[d.getUTCDay()]+' '+d.getUTCDate()+' '+MONTHS[d.getUTCMonth()]+(year ? ' '+d.getUTCFullYear() : '');
};

export const newSeason = day => ({ v:1, day, goal:null, log:[] });
const whole = x => Number.isInteger(x);
export function readSeason(raw, today) {
  if (!raw || raw.v !== 1 || !whole(raw.day) || !Array.isArray(raw.log)) return newSeason(today);
  const goal = raw.goal && whole(raw.goal.day) && DISTANCES[raw.goal.distance] ? raw.goal : null;
  return { v:1, day:raw.day, goal, log:raw.log.filter(r => r && whole(r.day)).slice(0,KEEP_LOG) };
}

// The races the player added: [{ id, name, date, distance, pts, length, loop }], newest first.
export function readAdded(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(r => r && typeof r.id === 'string' && typeof r.name === 'string' && DISTANCES[r.distance] &&
    /^\d{4}-\d\d-\d\d$/.test(r.date) && Array.isArray(r.pts) && r.pts.length > 1).slice(0,MOST_ADDED);
}

// Add a race from a GPX file's text. The track must be within 10% of the distance (a watch's trace of a measured course
// is usually within 3%). → { list } or { error }.
export function addRace(list, text, { name, date, distance }) {
  const d = DISTANCES[distance];
  if (!d) return { error:'Choose the race distance.' };
  if (!/^\d{4}-\d\d-\d\d$/.test(date || '') || !Number.isFinite(dateDay(date))) return { error:'Choose the race date.' };
  let track;
  try { track = readTrack(text); } catch (e) { return { error:e.message }; }
  if (Math.abs(track.length/d.metres-1) > 0.1)
    return { error:'This track is '+(track.length/1000).toFixed(2)+' km, too far from '+d.label.toLowerCase()+'.' };
  const ids = new Set(list.map(r => r.id));
  let n = list.length+1; while (ids.has('mine-'+n)) n++;
  const race = { id:'mine-'+n, name:(name || track.name || 'My race').trim().slice(0,60), date, distance,
    pts:track.pts, length:Math.round(track.length), loop:track.loop };
  return { list:[race, ...list].slice(0,MOST_ADDED), race };
}
export const dropRace = (list, id) => list.filter(r => r.id !== id);

// Every race on the calendar from the day after `day` to AHEAD days on: { key, id, name, city, date, day, distance,
// metres, course, mine }, soonest first, the longer distance first on the same day.
export function upcoming(day, added = [], ahead = AHEAD) {
  const out = [], within = d => d > day && d <= day+ahead;
  const event = (race, d, distance, course, mine = false) => out.push({ key:race.id+':'+dayDate(d)+':'+distance, id:race.id,
    name:race.name, city:race.city || '', date:dayDate(d), day:d, distance, metres:DISTANCES[distance].metres, course, mine });
  for (const p of PARK_RACES) for (let d = day+1; d <= day+ahead; d++) {
    if (weekday(d) !== p.weekday || (p.monthly && new Date(d*864e5).getUTCDate() > 7)) continue;
    event(p, d, p.distance, 'park');
  }
  for (const r of RACES) for (const date of r.dates) {
    const d = dateDay(date);
    if (within(d)) for (const [distance, course] of Object.entries(r.courses)) event(r, d, distance, course);
  }
  for (const r of added) { const d = dateDay(r.date); if (within(d)) event(r, d, r.distance, r.id, true); }
  return out.sort((a, b) => a.day-b.day || b.metres-a.metres);
}

// Why a race can't be the goal race, or '' when it can.
export function entryCheck(season, ev) {
  const lead = DISTANCES[ev.distance].lead, wait = ev.day-season.day;
  if (season.goal?.key === ev.key) return 'Your goal race';
  if (wait <= 0) return 'Already run';
  if (wait < lead) return 'Needs '+lead/7+' weeks to train';
  if (wait > AHEAD) return 'Opens '+(wait-AHEAD)+' days later';
  return '';
}
export function enter(season, ev) {
  if (entryCheck(season, ev)) return season;
  const { key, id, name, city, date, day, distance, metres, course } = ev;
  return { ...season, goal:{ key, id, name, city, date, day, distance, metres, course } };
}
export const withdraw = season => ({ ...season, goal:null });
export const daysTo = season => season.goal ? season.goal.day-season.day : null;
// The goal race run: into the log with its time (seconds) and place in the field, and no goal race after it.
export const raceDone = (season, time, place, of) => !season.goal ? season :
  { ...season, goal:null, log:[{ ...season.goal, result:time, place, of }, ...season.log].slice(0,KEEP_LOG) };

// End the game day: the next one starts. A goal race whose day has gone without it being run goes into the log as
// not started (DNS).
export function endDay(season) {
  const s = { ...season, day:season.day+1, log:season.log.slice() };
  if (s.goal && s.goal.day < s.day) { s.log.unshift({ ...s.goal, result:'DNS' }); s.log = s.log.slice(0,KEEP_LOG); s.goal = null; }
  return s;
}
