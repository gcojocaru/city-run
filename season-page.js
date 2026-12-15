// The Season page (Season.html): today's game day and a rest day, the goal race, the calendar of races over the next
// 24 weeks (season.js, races.js), adding a race from a GPX file, and the race log. Saves sedan-run-season-v1 and
// sedan-run-races-v1.
import { showAppVersion } from './app-version.js';
import { stored, keep } from './storage.js';
import { dayOf } from './runner-body.js';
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

function render() {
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
