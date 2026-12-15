import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGpx, readTrack, simplify, metresBetween, trackLength, fitsDistance, MOST } from '../gpx.js';
import { RACES, PARK_RACES } from '../races.js';
import { DISTANCES, AHEAD, newSeason, readSeason, readAdded, addRace, dropRace, upcoming, entryCheck, enter, withdraw,
  daysTo, endDay, dateDay, dayDate, weekday, dayLabel } from '../season.js';

// A straight track north from 47° N, one point every `step` metres, with a little sideways noise.
const metre = 1/111195;
function gpx(points, { tag = 'trkpt', name = 'Test &amp; run', step = 10 } = {}) {
  const pts = Array.from({ length:points }, (_, i) => [47+i*step*metre, 28.8+(i%2 ? 0.5 : 0)*metre/Math.cos(47*Math.PI/180)]);
  return '<?xml version="1.0"?><gpx><metadata><name>'+name+'</name></metadata><trk><trkseg>'+
    pts.map(([lat, lon], i) => '<'+tag+' lon="'+lon+'" lat="'+lat+'"><ele>'+(100+i)+'</ele></'+tag+'>').join('')+'</trkseg></trk></gpx>';
}

test('a GPX file gives its track points in order, its name, and its routes when it has no track', () => {
  const { name, pts } = parseGpx(gpx(3));
  assert.equal(name, 'Test & run');
  assert.equal(pts.length, 3); assert.equal(pts[2][2], 102);
  assert.ok(pts[1][0] > pts[0][0]);
  assert.equal(parseGpx(gpx(4, { tag:'rtept' })).pts.length, 4);
  assert.equal(parseGpx("<gpx><trkpt lat='1' lon='2'/><trkpt lat='x' lon='2'/><trkpt lat='91' lon='0'/></gpx>").pts.length, 1);
});

test('distances along the ground match a degree of latitude', () => {
  assert.ok(Math.abs(metresBetween([47,28],[48,28])-111195) < 50);
  assert.ok(Math.abs(trackLength([[47,28],[47+1000*metre,28],[47+2000*metre,28]])-2000) < 1);
});

test('simplifying keeps the ends and the corners and drops points that add nothing', () => {
  const line = Array.from({ length:101 }, (_, i) => [47+i*metre, 28]);
  assert.deepEqual(simplify(line), [line[0], line[100]]);
  const corner = [...line, ...Array.from({ length:50 }, (_, i) => [47+100*metre, 28+(i+1)*metre/0.68])];
  const kept = simplify(corner);
  assert.equal(kept.length, 3); assert.deepEqual(kept[1], line[100]);
});

test('a track reads as a course with its length, bounds and whether it loops', () => {
  const t = readTrack(gpx(501));
  assert.ok(Math.abs(t.length-5000) < 10, String(t.length));
  assert.ok(t.pts.length < 10 && t.pts.length >= 2);
  assert.ok(t.bounds.s === 47 && t.bounds.n > 47.04);
  assert.equal(t.loop, false);
  assert.ok(fitsDistance(t.length, 5000) && !fitsDistance(t.length, 5300));
  assert.throws(() => readTrack('<gpx></gpx>'), /No track/);
  assert.throws(() => readTrack(gpx(5)), /only 40 m/);
  const zigzag = gpx(3*MOST, { step:3 });
  assert.ok(readTrack(zigzag).pts.length <= MOST);
});

test('calendar days convert to dates and weekdays', () => {
  const d = dateDay('2027-04-03');
  assert.equal(dayDate(d), '2027-04-03');
  assert.equal(weekday(d), 6);
  assert.equal(dayLabel(d), 'Sat 3 Apr 2027');
  assert.equal(dayLabel(d, false), 'Sat 3 Apr');
});

test('every race in the list has dates, known distances and a source', () => {
  const ids = new Set();
  for (const r of RACES) {
    assert.ok(!ids.has(r.id), r.id); ids.add(r.id);
    assert.ok(r.dates.length && r.dates.every(d => /^\d{4}-\d\d-\d\d$/.test(d)), r.id);
    assert.ok(Object.keys(r.courses).length && Object.keys(r.courses).every(k => DISTANCES[k]), r.id);
    assert.match(r.source, /^https:\/\//);
    assert.ok(Number.isFinite(r.lat) && Number.isFinite(r.lon), r.id);
  }
  for (const p of PARK_RACES) assert.ok(DISTANCES[p.distance]);
});

test('the calendar lists the park races weekly and monthly and the real races by date', () => {
  const day = dateDay('2026-12-15'), list = upcoming(day);
  const park5 = list.filter(e => e.id === 'park-5k'), park10 = list.filter(e => e.id === 'park-10k');
  assert.equal(park5.length, 24);
  assert.ok(park5.every(e => weekday(e.day) === 6 && e.course === 'park'));
  assert.ok(park10.length >= 5 && park10.length <= 6);
  assert.ok(park10.every(e => weekday(e.day) === 0 && Number(e.date.slice(8)) <= 7));
  const paris = list.find(e => e.id === 'paris');
  assert.equal(paris.date, '2027-04-04'); assert.equal(paris.distance, 'marathon'); assert.equal(paris.course, 'courses/paris-marathon.gpx');
  assert.ok(!list.some(e => e.id === 'berlin'), 'September is more than 24 weeks off');
  assert.ok(list.every((e, i) => !i || list[i-1].day <= e.day));
  assert.ok(list.every(e => e.day > day && e.day <= day+AHEAD));
  const chisinau = upcoming(dateDay('2027-06-01')).filter(e => e.id === 'chisinau');
  assert.deepEqual(chisinau.map(e => e.distance), ['marathon','half','10k','5k']);
});

test('a race can be the goal once there is time to train for it', () => {
  const day = dateDay('2026-12-15'), s = newSeason(day), list = upcoming(day);
  const soon = list.find(e => e.id === 'park-5k'), later = list.find(e => e.id === 'park-5k' && e.day-day >= 28);
  assert.match(entryCheck(s, soon), /Needs 4 weeks/);
  assert.equal(enter(s, soon), s);
  const feb = dateDay('2027-02-01'), tokyo = upcoming(feb).find(e => e.id === 'tokyo');
  assert.match(entryCheck(newSeason(feb), tokyo), /Needs 10 weeks/);
  const entered = enter(s, later);
  assert.equal(entered.goal.key, later.key); assert.equal(daysTo(entered), later.day-day);
  assert.equal(entryCheck(entered, later), 'Your goal race');
  assert.equal(withdraw(entered).goal, null);
  assert.equal(daysTo(s), null);
});

test('a day ends with a run or a rest, and a goal race missed goes into the log', () => {
  const day = 20000, ev = upcoming(day).find(e => e.day-day >= 28);
  let s = enter(newSeason(day), ev);
  for (let i = 0; i < ev.day-day; i++) s = endDay(s);
  assert.equal(s.day, ev.day); assert.ok(s.goal);
  s = endDay(s);
  assert.equal(s.goal, null); assert.equal(s.log[0].result, 'DNS'); assert.equal(s.log[0].key, ev.key);
});

test('a stored season is checked, and a broken one starts afresh today', () => {
  assert.deepEqual(readSeason(null, 5), newSeason(5));
  assert.deepEqual(readSeason({ v:1, day:1.5, log:[] }, 5), newSeason(5));
  const s = readSeason({ v:1, day:9, goal:{ day:40, distance:'ultra' }, log:[{ day:3 }, null] }, 5);
  assert.equal(s.day, 9); assert.equal(s.goal, null); assert.equal(s.log.length, 1);
});

test('added races come from a GPX file near the distance and join the calendar', () => {
  const text = gpx(1001), day = dateDay('2027-01-01');
  assert.match(addRace([], text, { name:'', date:'2027-03-01', distance:'5k' }).error, /too far from 5 km/);
  assert.match(addRace([], text, { name:'x', date:'', distance:'10k' }).error, /date/);
  assert.match(addRace([], '<gpx/>', { name:'x', date:'2027-03-01', distance:'10k' }).error, /No track/);
  const { list, race } = addRace([], text, { name:' River 10 ', date:'2027-03-01', distance:'10k' });
  assert.equal(race.name, 'River 10'); assert.equal(race.id, 'mine-1'); assert.ok(Math.abs(race.length-10000) < 20);
  const two = addRace(list, text, { name:'', date:'2027-03-08', distance:'10k' });
  assert.equal(two.race.name, 'Test & run'); assert.equal(two.race.id, 'mine-2');
  assert.deepEqual(readAdded(JSON.parse(JSON.stringify(two.list))), two.list);
  assert.deepEqual(readAdded([{ id:'x' }, null]), []);
  const ev = upcoming(day, two.list).filter(e => e.mine);
  assert.deepEqual(ev.map(e => e.course), ['mine-1','mine-2']);
  assert.deepEqual(dropRace(two.list, 'mine-1').map(r => r.id), ['mine-2']);
});
