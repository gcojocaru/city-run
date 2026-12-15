// The Season page (Season.html): today's game day and a rest day, the goal race, the calendar of races over the next
// 24 weeks (season.js, races.js), adding a race from a GPX file, the race log, and the training log: fitness, fatigue and
// daily load over up to six weeks (runner-body.js history) and the latest runs. Saves sedan-run-season-v1 and
// sedan-run-races-v1.
import { showAppVersion } from './app-version.js';
import { stored, keep } from './storage.js';
import { dayOf, PROFILE_KEY, FIT, readProfile, rest, history, form } from './runner-body.js';
import { clock, pace, metres } from './run-session.js';
import { SEASON_KEY, RACES_KEY, DISTANCES, readSeason, readAdded, addRace, dropRace, upcoming, entryCheck, enter, withdraw,
  daysTo, endDay, dayLabel, dateDay } from './season.js';
import { RACES } from './races.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
let season = readSeason(stored(SEASON_KEY), dayOf(Date.now(), new Date().getTimezoneOffset()));
let added = readAdded(stored(RACES_KEY)), only = '';
const save = () => { keep(SEASON_KEY, season); render(); };
const course = ev => ev.course === 'park' ? 'Training park course' : ev.mine ? 'Your GPX course' : ev.course ? 'GPX course' : 'Course still to come';
const site = id => RACES.find(r => r.id === id)?.site;
const days = n => n+(n === 1 ? ' day' : ' days');

// The training log: four numbers, the chart (fitness and fatigue as lines on one scale, the day's load as faint
// bars on their own) and the latest runs.
const SVG = 'http://www.w3.org/2000/svg';
const shape = (tag, attrs) => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
function training() {
  // The chart starts a day before the first run kept, showing two weeks at least and six at most (FIT).
  const p = readProfile(stored(PROFILE_KEY)), first = p.runs.at(-1)?.day ?? season.day, now = rest(p, season.day);
  const h = history(p, season.day, Math.min(FIT, Math.max(14, season.day-first+2)));
  const week = p.runs.filter(r => r.day > season.day-7), tsb = now.ctl-now.atl;
  const stat = (label, value, note) => el('div', {}, el('small', { textContent:label }), el('b', { textContent:value }), el('small', { textContent:note }));
  $('trainStats').replaceChildren(stat('Fitness', now.ctl.toFixed(1), '6-week average load'), stat('Fatigue', now.atl.toFixed(1), '1-week average load'),
    stat('Form', form(p, season.day), (tsb >= 0 ? '+' : '−')+Math.abs(tsb).toFixed(1)+' fitness − fatigue'),
    stat('Last 7 days', week.length+(week.length === 1 ? ' run' : ' runs'), metres(week.reduce((m, r) => m+r.goal, 0))));
  const W = 600, H = 140, n = h.length, top = Math.max(1, ...h.map(r => Math.max(r.ctl, r.atl))), most = Math.max(1, ...h.map(r => r.load));
  const x = i => n > 1 ? 6+i*(W-12)/(n-1) : W/2, y = v => H-6-(H-14)*v/top, bar = Math.max(2, 0.6*(W-12)/Math.max(1, n-1));
  const line = (key, cls) => shape('polyline', { points:h.map((r, i) => x(i)+','+y(r[key])).join(' '), class:cls, fill:'none', 'vector-effect':'non-scaling-stroke' });
  $('chart').replaceChildren(...h.flatMap((r, i) => r.load ? [shape('rect', { x:x(i)-bar/2, y:H-(H-14)*0.7*r.load/most, width:bar, height:(H-14)*0.7*r.load/most, class:'load' })] : []),
    ...(n > 1 ? [line('atl', 'fatigue'), line('ctl', 'fitness')] : []));
  $('chartFrom').textContent = n ? dayLabel(h[0].day, false) : ''; $('chartTo').textContent = n ? dayLabel(h.at(-1).day, false) : '';
  $('noRuns').hidden = p.runs.length > 0; $('chartBox').hidden = $('runs').hidden = !p.runs.length;
  $('runRows').replaceChildren(...p.runs.slice(0, 8).map(r => el('tr', {},
    el('td', { textContent:dayLabel(r.day, false) }), el('td', { textContent:r.place || 'Training park' }), el('td', { textContent:metres(r.goal) }),
    el('td', { textContent:clock(Math.round(r.time)) }), el('td', { textContent:pace(r.goal/r.time)+' / km' }), el('td', { textContent:Math.round(r.load) }))));
}

function render() {
  training();
  $('dayName').textContent = dayLabel(season.day);
  $('dayNote').textContent = 'A day ends when you finish a run or take a rest day.';
  const g = season.goal, left = daysTo(season);
  $('noGoal').hidden = !!g; $('goalRace').hidden = !g;
  if (g) {
    $('goalName').textContent = g.name+' · '+DISTANCES[g.distance].label;
    $('goalWhere').textContent = dayLabel(g.day)+(g.city ? ' · '+g.city : '')+' · '+course(g);
    $('countdown').textContent = left > 0 ? days(left)+' to go' : 'Race day';
  }
  $('filters').replaceChildren(...[['', 'All'], ...Object.entries(DISTANCES).map(([k, d]) => [k, d.label])].map(([k, label]) => {
    const b = el('button', { textContent:label, onclick:() => { only = k; render(); } });
    b.setAttribute('aria-pressed', String(only === k)); return b;
  }));
  const list = upcoming(season.day, added).filter(ev => !only || ev.distance === only), rows = [];
  let month = '';
  for (const ev of list) {
    const m = ev.date.slice(0, 7);
    if (m !== month) { month = m; rows.push(el('div', { className:'month', textContent:new Date(ev.day*864e5).toLocaleDateString('en-GB', { month:'long', year:'numeric', timeZone:'UTC' }) })); }
    const why = entryCheck(season, ev), mine = season.goal?.key === ev.key, link = site(ev.id);
    const button = el('button', { textContent:mine ? 'Your goal race' : why || 'Enter', disabled:!!why && !mine,
      className:why ? '' : 'action', onclick:() => { if (!why) { season = enter(season, ev); save(); } } });
    if (mine) button.disabled = true;
    rows.push(el('div', { className:'race'+(mine ? ' goal' : '') },
      el('div', { className:'when' }, el('b', { textContent:dayLabel(ev.day, false).slice(4) }), el('small', { textContent:'in '+days(ev.day-season.day) })),
      el('div', { className:'what' }, el('b', { textContent:ev.name }),
        el('span', {}, el('span', { className:'tag', textContent:DISTANCES[ev.distance].label }), (ev.city ? ev.city+' · ' : '')+course(ev)),
        ...(link ? [' ', el('a', { href:link, target:'_blank', rel:'noopener', textContent:'Site', style:'padding:0 4px;background:none;color:var(--mist);font-size:12px' })] : [])),
      button));
  }
  $('races').replaceChildren(...(rows.length ? rows : [el('p', { className:'muted', textContent:'No races in the next 24 weeks.' })]));
  $('mine').replaceChildren(...added.map(r => el('div', { className:'race' },
    el('div', { className:'when' }, el('b', { textContent:dayLabel(dateDay(r.date), false).slice(4) }), el('small', { textContent:r.date.slice(0,4) })),
    el('div', { className:'what' }, el('b', { textContent:r.name }), el('span', { textContent:DISTANCES[r.distance].label+' · '+(r.length/1000).toFixed(2)+' km track'+(r.loop ? ' · loop' : '') })),
    el('button', { textContent:'Delete', onclick:() => { added = dropRace(added, r.id); keep(RACES_KEY, added); render(); } }))));
  $('log').hidden = !season.log.length;
  $('logRows').replaceChildren(...season.log.map(r => el('tr', {},
    el('td', { textContent:r.date }), el('td', { textContent:r.name }), el('td', { textContent:DISTANCES[r.distance].label }),
    el('td', { textContent:r.result === 'DNS' ? 'Did not start' : r.result }))));
}

$('rest').onclick = () => {
  season = endDay(season); save();
  $('dayNote').textContent = 'Rest day taken: fatigue falls faster than fitness.';
};
$('withdraw').onclick = () => { season = withdraw(season); save(); };
$('gpxDistance').replaceChildren(...Object.entries(DISTANCES).map(([k, d]) => el('option', { value:k, textContent:d.label })));
$('addForm').onsubmit = async e => {
  e.preventDefault();
  const file = $('gpxFile').files[0], note = $('addNote');
  if (!file) return;
  const text = file.size > 20e6 ? '' : await file.text();
  const r = addRace(added, text, { name:$('gpxName').value, date:$('gpxDate').value, distance:$('gpxDistance').value });
  note.className = r.error ? 'error' : '';
  if (r.error) { note.textContent = r.error; return; }
  added = r.list; keep(RACES_KEY, added);
  note.textContent = r.race.name+' added: '+(r.race.length/1000).toFixed(2)+' km on '+r.race.date+'.';
  $('addForm').reset(); render();
};
render();
showAppVersion();
