import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseGpx, readTrack, metresBetween, fitsDistance } from '../gpx.js';
import { RACES } from '../races.js';
import { DISTANCES } from '../season.js';

// The real races' courses: GPX files in courses/, traced by tools/route-courses.mjs from courses/plan.json.
const root = new URL('..', import.meta.url), file = path => readFileSync(new URL(path, root), 'utf8');
const plan = JSON.parse(file('courses/plan.json')).courses;
const courses = RACES.flatMap(r => Object.entries(r.courses).filter(([, c]) => c).map(([distance, path]) => ({ race:r, distance, path })));

test('every course a race names is a GPX file in courses/ that reads as a track', () => {
  assert.ok(courses.length >= 19);
  for (const { race, distance, path } of courses) {
    assert.match(path, /^courses\/[a-z0-9-]+\.gpx$/, race.id);
    assert.equal(path, 'courses/'+race.id+'-'+distance+'.gpx');
    const t = readTrack(file(path));
    assert.ok(t.pts.length >= 4 && t.pts.length <= 4000, path);
    assert.ok(t.name, path);
  }
});

test('each course is its race distance, within the 3% a GPS trace of a measured course is', () => {
  for (const { distance, path } of courses) {
    const { length } = readTrack(file(path));
    assert.ok(fitsDistance(length, DISTANCES[distance].metres), path+': '+(length/1000).toFixed(2)+' km');
  }
});

test('each course runs through its race city: it starts or finishes within 15 km of the race\'s point', () => {
  for (const { race, path } of courses) {
    const { pts } = parseGpx(file(path));
    // (Boston runs into the city from Hopkinton, 37 km out)
    assert.ok(Math.min(metresBetween(pts[0], [race.lat, race.lon]), metresBetween(pts.at(-1), [race.lat, race.lon])) < 15000, path);
    // no jumps: the file's points follow the streets at most 200 m apart
    for (let i = 1; i < pts.length; i++) assert.ok(metresBetween(pts[i-1], pts[i]) < 201, path+' at point '+i);
  }
});

test('the plan the courses are traced from names each course once, with its race, distance and source', () => {
  const ids = plan.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const c of plan) {
    assert.ok(RACES.some(r => r.id === c.race && r.courses[c.distance] === 'courses/'+c.id+'.gpx'), c.id);
    assert.match(c.source, /^https:\/\//, c.id);
    assert.ok(c.desc && c.legs.length > 1, c.id);
  }
  const gpx = readdirSync(new URL('courses/', root)).filter(f => f.endsWith('.gpx')).map(f => f.slice(0, -4)).sort();
  assert.deepEqual(gpx, ids.slice().sort());
});
