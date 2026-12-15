// The Season page (index.html), the game's home: today's game day and a rest day, the goal race, the calendar of races over the next
// 24 weeks (season.js, races.js), adding a race from a GPX file, the race log, and the training log: fitness, fatigue and
// daily load over up to six weeks (runner-body.js history) and the latest runs. Saves sedan-run-season-v1 and
// sedan-run-races-v1.
import { showAppVersion } from './app-version.js';
import { stored, keep } from './storage.js';
import { dayOf, PROFILE_KEY, FIT, readProfile, rest, history, form, bodyOf } from './runner-body.js';
import { clock, pace, metres, heatOf } from './run-session.js';
import { loadCard, cardBody, bibOf, LEVELS } from './runner-card.js';
import { WORKOUTS, workoutPlan, planTime } from './workouts.js';
import { GEAR_KEY, readGear, gearBody } from './gear.js';
import { KEY, sessionName, planDays, todays, raceTime, goalPace, readTime } from './race-plan.js';
import { simulateDays } from './training-sim.js';
import { SEASON_KEY, RACES_KEY, DISTANCES, readSeason, readAdded, addRace, dropRace, upcoming, entryCheck, enter, withdraw,
  daysTo, endDay, dayLabel, dateDay, weekday } from './season.js';
import { RACES } from './races.js';
import { ordinal, fieldSize } from './race-day.js';
import { dayWeather, weatherText, weatherAdvice } from './climate.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
// No runner yet: making one comes first, then back here.
if (!loadCard(stored)) location.replace('Runner.html');
let season = readSeason(stored(SEASON_KEY), dayOf(Date.now(), new Date().getTimezoneOffset()));
let added = readAdded(stored(RACES_KEY)), only = '';
const save = () => { keep(SEASON_KEY, season); render(); };
const course = ev => ev.course === 'park' ? 'Training park course' : ev.mine ? 'Your GPX course' : ev.course ? 'GPX course' : 'Course still to come';
const site = id => RACES.find(r => r.id === id)?.site;
const days = n => n+(n === 1 ? ' day' : ' days');
const SHORT = { intervals:'Reps', progression:'Prog.', strides:'Strides', rest:'Rest' }; // the plan's names on a phone

// The training log (the meters above have its numbers): the chart (fitness and fatigue as lines on one scale, the day's load as faint
// bars on their own) and the latest runs.
const SVG = 'http://www.w3.org/2000/svg';
const shape = (tag, attrs) => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
function training() {
  // The chart starts a day before the first run kept, showing two weeks at least and six at most (FIT).
  const p = readProfile(stored(PROFILE_KEY)), first = p.runs.at(-1)?.day ?? season.day;
  const h = history(p, season.day, Math.min(FIT, Math.max(14, season.day-first+2)));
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

// The goal race's plan: the goal time against the best the body can run today, and the plan from last week's Monday
// to the end of next week (or race day), each day marked against what was run.
function racePlan() {
  const g = season.goal; if (!g) return;
  const day = season.day, p = readProfile(stored(PROFILE_KEY)), now = rest(p, day);
  const body = gearBody(bodyOf(p, day, cardBody(loadCard(stored))), readGear(stored(GEAR_KEY))), best = raceTime(body, g.metres);
  const t = g.target, need = t && goalPace(body, g.metres, t), cs = 1000/body.cs;
  $('target').value = t ? clock(t) : ''; $('target').placeholder = clock(Math.round(best/30)*30);
  // Readiness: full when today's best reaches the goal, empty 15% short of it (no goal time: today's best alone).
  $('readyFill').parentElement.hidden = !t; $('readyFill').style.width = t ? 100*Math.max(0.03, Math.min(1, 1-(best-t)/(0.15*t)))+'%' : 0;
  $('targetNote').className = '';
  $('targetNote').textContent = 'Your best today: '+clock(Math.round(best))+' at critical pace '+pace(body.cs)+' / km. '+(!t ? 'Set a goal time to aim for.' :
    need >= cs ? 'Goal '+clock(t)+': within reach now.' : 'Goal '+clock(t)+' needs critical pace '+clock(need)+' / km: '+Math.round(cs-need)+' s a km to find.');
  const monday = day-(weekday(day)+6)%7, f = form(p, day);
  const days = planDays(monday-7, monday+13, day, g, now.ctl, f, p.runs);
  const cells = days.map(d => el('div', { role:'listitem', className:[d.state, d.id === 'rest' ? 'rest' : KEY.has(d.id) ? 'key' : ''].join(' '),
    title:dayLabel(d.day)+' · '+(d.state === 'race' ? g.name : sessionName(d.id)+' · '+d.why)+({ done:' · done', missed:' · missed', other:' · ran something else' }[d.state] || '') },
    el('small', { textContent:dayLabel(d.day, false).slice(0, 6) }), el('b', {}, ...(d.state === 'race' ? ['Race'] :
      [el('span', { className:'long', textContent:sessionName(d.id).split(' ')[0] }), el('span', { className:'short', textContent:SHORT[d.id] || sessionName(d.id).split(' ')[0] })]))));
  while (cells.length%7) cells.push(el('div', { className:'gone' }));
  $('plan').replaceChildren(...cells);
  const key = (colour, text) => [el('i', { style:'background:'+colour }), text];
  $('planNote').replaceChildren('Lime names are the hard sessions; one missed moves to the next easy day. ',
    ...key('var(--lime)', 'Done'), ...key('var(--mist)', 'Another run'), ...key('#ff9b50', 'Missed'));
}

// Today, as a mission: the session's name, why, what it is, and one button to play it (the run page opens with the
// workout picked, ?workout=), or on race day the race, or on a rest day the rest. The day's weather (climate.js) is
// the training park's, or on race day the race start's: a chip, with advice on a hot or cold day under the name.
function mission(p, body) {
  const s = todays(season.day, season.goal, rest(p, season.day).ctl, form(p, season.day), p.runs);
  const g = season.goal, left = daysTo(season), w = WORKOUTS.find(x => x.id === s.id), fact = (b, text) => el('span', {}, el('b', { textContent:b }), ' '+text);
  $('kicker').textContent = 'Today · '+dayLabel(season.day, false);
  $('today').className = 'hero'+(left === 0 ? ' raceday' : w ? '' : ' restday');
  $('play').onclick = null; $('placeGo').href = 'Places.html';
  // Race day: the race is run from the run page (Run.html?race), in the training park or at the race's start.
  const mine = g && added.find(r => r.id === g.id);
  const at = left !== 0 || g.course === 'park' ? null : RACES.find(r => r.id === g.id) || (mine && { lat:mine.pts[0][0], lon:mine.pts[0][1] });
  const air = dayWeather(at, season.day), tip = weatherAdvice(air);
  if (left === 0) {
    $('mission').textContent = 'Race day'; $('why').textContent = g.name+(g.city ? ', '+g.city : '')+': '+fieldSize(g.distance)+' rivals on the start line.';
    $('facts').replaceChildren(fact(DISTANCES[g.distance].label, 'race'), ...(g.target ? [fact(clock(g.target), 'goal time')] : []));
    $('play').textContent = 'Start the race';
    $('play').href = 'Run.html?race'+(at ? '#'+at.lat.toFixed(4)+','+at.lon.toFixed(4)+'|'+encodeURIComponent(g.city || g.name) : '');
    $('placeGo').hidden = true;
  } else if (w) {
    const plan = workoutPlan(w);
    $('mission').textContent = w.name; $('why').textContent = s.why[0].toUpperCase()+s.why.slice(1)+'.';
    $('facts').replaceChildren(fact(metres(plan.goal), ''), fact('~'+Math.round(planTime(plan, { ...body, cs:body.cs*heatOf(air).cs })/60), 'min'), fact('Builds', w.builds));
    $('play').textContent = 'Run it in the park'; $('play').href = 'Run.html?workout='+w.id;
    $('placeGo').hidden = false; $('placeGo').title = 'Choose a place, then run it there'; $('placeGo').textContent = 'Run it on a city\'s streets'; $('placeGo').href = 'Places.html?workout='+w.id;
  } else {
    $('mission').textContent = 'Rest day'; $('why').textContent = s.why[0].toUpperCase()+s.why.slice(1)+'. Fatigue falls faster than fitness.';
    $('facts').replaceChildren(fact('Form', form(p, season.day)));
    $('play').textContent = 'Take the rest day'; $('play').href = '#'; $('play').onclick = e => { e.preventDefault(); $('rest').click(); };
    $('placeGo').hidden = false; $('placeGo').textContent = 'Run anyway'; $('placeGo').href = 'Run.html'; $('placeGo').title = 'A free run in the training park';
  }
  $('facts').append(fact(weatherText(air), ''));
  if (tip) $('why').append(' '+tip+'.');
  $('rest').hidden = !w && left !== 0; $('simDay').hidden = $('simWeek').hidden = left === 0; // race day is for running
}

// The runner now, as meters: fitness and its change over the week, form on a gauge, critical pace, the week's running.
function meters(p, body) {
  const now = rest(p, season.day), was = history(p, season.day, 8)[0], tsb = now.ctl-now.atl, change = now.ctl-(was?.ctl ?? 0);
  const week = p.runs.filter(r => r.day > season.day-7), f = form(p, season.day);
  const meter = (label, value, note, extra = [], up) => el('div', { className:'meter' }, el('small', { textContent:label }), el('b', { textContent:value }), ...extra, el('em', { textContent:note, className:up ? 'up' : '' }));
  const gauge = el('div', { className:'gaugeBar' }, el('i', { style:'left:'+100*Math.max(0, Math.min(1, (tsb+40)/60))+'%' }));
  $('meters').replaceChildren(meter('Fitness', now.ctl.toFixed(1), (change >= 0 ? '+' : '−')+Math.abs(change).toFixed(1)+' this week', [], change > 0.05),
    meter('Form', f, 'Fatigue '+now.atl.toFixed(1)+' · '+(f === 'Fresh' || f === 'Ready' ? 'go hard' : f === 'Tired' ? 'hard days go easy' : 'rest first'), [gauge]),
    meter('Critical pace', pace(body.cs), '5 km in '+clock(Math.round(raceTime(body, 5000)))),
    meter('This week', week.length+(week.length === 1 ? ' run' : ' runs'), metres(week.reduce((m, r) => m+r.goal, 0))));
}

// A race on the calendar, with its Enter button (or why it can't be entered).
function raceRow(ev) {
  const why = entryCheck(season, ev), mine = season.goal?.key === ev.key, link = site(ev.id);
  const button = el('button', { textContent:mine ? 'Your goal race' : why || 'Enter', disabled:!!why || mine,
    className:why || mine ? '' : 'action', onclick:() => { if (!why) { season = enter(season, ev); save(); scrollTo({ top:0, behavior:'smooth' }); } } });
  return el('div', { className:'race'+(mine ? ' goal' : '') },
    el('div', { className:'when' }, el('b', { textContent:dayLabel(ev.day, false).slice(4) }), el('small', { textContent:'in '+days(ev.day-season.day) })),
    el('div', { className:'what' }, el('b', { textContent:ev.name }),
      el('span', {}, el('span', { className:'tag', textContent:DISTANCES[ev.distance].label }), (ev.city ? ev.city+' · ' : '')+course(ev)),
      ...(link ? [' ', el('a', { href:link, target:'_blank', rel:'noopener', textContent:'Site', style:'padding:0 4px;background:none;color:var(--mist);font-size:12px' })] : [])),
    button);
}

function render() {
  const p = readProfile(stored(PROFILE_KEY)), card = loadCard(stored);
  const body = gearBody(bodyOf(p, season.day, cardBody(card)), readGear(stored(GEAR_KEY)));
  $('runnerName').textContent = card?.name || 'Your runner'; $('bib').textContent = card ? bibOf(card) : '—';
  $('runnerLevel').textContent = card ? LEVELS[card.level]?.name || '' : '';
  mission(p, body); meters(p, body); training(); racePlan();
  const g = season.goal, left = daysTo(season);
  $('noGoal').hidden = !!g; $('goalRace').hidden = !g;
  if (g) {
    $('goalName').textContent = g.name+' · '+DISTANCES[g.distance].label;
    $('goalWhere').textContent = dayLabel(g.day)+(g.city ? ' · '+g.city : '')+' · '+course(g);
    $('countNum').textContent = left > 0 ? left : 'GO'; $('countUnit').textContent = left > 0 ? (left === 1 ? 'day to go' : 'days to go') : 'Race day';
  } else $('soon').replaceChildren(...upcoming(season.day, added).filter(ev => !entryCheck(season, ev)).slice(0, 3).map(raceRow));
  $('filters').replaceChildren(...[['', 'All'], ...Object.entries(DISTANCES).map(([k, d]) => [k, d.label])].map(([k, label]) => {
    const b = el('button', { textContent:label, onclick:() => { only = k; render(); } });
    b.setAttribute('aria-pressed', String(only === k)); return b;
  }));
  const list = upcoming(season.day, added).filter(ev => !only || ev.distance === only), rows = [];
  let month = '';
  for (const ev of list) {
    const m = ev.date.slice(0, 7);
    if (m !== month) { month = m; rows.push(el('div', { className:'month', textContent:new Date(ev.day*864e5).toLocaleDateString('en-GB', { month:'long', year:'numeric', timeZone:'UTC' }) })); }
    rows.push(raceRow(ev));
  }
  $('races').replaceChildren(...(rows.length ? rows : [el('p', { className:'muted', textContent:'No races in the next 24 weeks.' })]));
  $('mine').replaceChildren(...added.map(r => el('div', { className:'race' },
    el('div', { className:'when' }, el('b', { textContent:dayLabel(dateDay(r.date), false).slice(4) }), el('small', { textContent:r.date.slice(0,4) })),
    el('div', { className:'what' }, el('b', { textContent:r.name }), el('span', { textContent:DISTANCES[r.distance].label+' · '+(r.length/1000).toFixed(2)+' km track'+(r.loop ? ' · loop' : '') })),
    el('button', { textContent:'Delete', onclick:() => { added = dropRace(added, r.id); keep(RACES_KEY, added); render(); } }))));
  $('noLog').hidden = !!season.log.length; $('logTable').hidden = !season.log.length;
  $('logRows').replaceChildren(...season.log.map(r => el('tr', {},
    el('td', { textContent:r.date }), el('td', { textContent:r.name }), el('td', { textContent:DISTANCES[r.distance].label }),
    el('td', { textContent:r.result === 'DNS' ? 'Did not start' : clock(Math.round(r.result))+(r.place ? ' · '+ordinal(r.place)+' of '+r.of : '') }))));
}

$('rest').onclick = () => { season = endDay(season); save(); };
// The tabs under the goal race: one section at a time.
function tab(name) {
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  for (const s of document.querySelectorAll('.tab')) s.hidden = s.id !== name;
}
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => tab(b.dataset.tab);
$('allRaces').onclick = () => { tab('calendar'); $('calendar').scrollIntoView({ behavior:'smooth' }); };
tab('training');
// Simulated training: the plan's days run at once, then stored as if run (profile, shoes, game day), with a line per day.
function simulate(n) {
  const before = readProfile(stored(PROFILE_KEY)), was = rest(before, season.day).ctl;
  const { state, days:done } = simulateDays({ profile:before, gear:readGear(stored(GEAR_KEY)), season }, cardBody(loadCard(stored)), n, day => dayWeather(null, day));
  if (!done.length) { $('simLog').hidden = false; $('simLog').replaceChildren(el('p', { textContent:'Race day: this one is for running.' })); return; }
  keep(PROFILE_KEY, state.profile); keep(GEAR_KEY, state.gear); season = state.season; save();
  const now = rest(state.profile, season.day).ctl;
  $('simLog').hidden = false;
  $('simLog').replaceChildren(el('p', { textContent:days(done.length)+' simulated · fitness '+was.toFixed(1)+' → '+now.toFixed(1)+' · form '+form(state.profile, season.day) }),
    ...done.map(d => el('div', {}, el('span', { textContent:dayLabel(d.day, false) }), el('b', { textContent:sessionName(d.session.id) }),
      el('small', {}, ...(d.run ? [metres(d.run.goal)+' · '+clock(Math.round(d.run.time)), el('span', { className:'pace', textContent:' · '+pace(d.run.goal/d.run.time)+' / km' })] : ['Rest'])))));
}
$('simDay').onclick = () => simulate(1);
$('simWeek').onclick = () => simulate(7);
$('withdraw').onclick = () => { season = withdraw(season); save(); };
$('targetForm').onsubmit = e => {
  e.preventDefault();
  const text = $('target').value, t = text.trim() ? readTime(text, season.goal.metres) : null;
  if (text.trim() && !t) { $('targetNote').className = 'error'; $('targetNote').textContent = 'Type the time as mm:ss or h:mm:ss, at a pace between 2:00 and 15:00 a km.'; return; }
  season = { ...season, goal:{ ...season.goal, target:t || undefined } }; save();
};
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
