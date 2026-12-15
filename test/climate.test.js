import test from 'node:test';
import assert from 'node:assert/strict';
import { NORMALS, NEAR, PARK, band, normalsAt, onDay, dayWeather, diurnal, weatherText, weatherAdvice } from '../climate.js';
import { RACES } from '../races.js';
import { FEATURED } from '../places.js';
import { dateDay } from '../season.js';
import { metresBetween } from '../gpx.js';

const days = (from, n) => Array.from({ length:n }, (_, i) => dateDay(from)+i);
const avg = xs => xs.reduce((s, x) => s+x, 0)/xs.length;

test('every race city and featured place has its own normals, twelve sane months each', () => {
  for (const [lat, lon] of [...RACES.map(r => [r.lat, r.lon]), ...FEATURED.map(f => f.slice(1))])
    assert.ok(NORMALS.some(n => metresBetween([lat, lon], [n[1], n[2]]) < NEAR), lat+','+lon);
  for (const [name, , , months] of NORMALS) {
    assert.equal(months.length, 12, name);
    for (const [hi, lo, rh, wet] of months) assert.ok(hi > lo && hi < 40 && lo > -20 && rh > 10 && rh <= 100 && wet >= 0 && wet <= 1, name);
  }
  assert.equal(normalsAt({ lat:48.86, lon:2.35 }), NORMALS.find(n => n[0] === 'Paris')[3]);
  // The park: a mild north-west European year.
  assert.equal(normalsAt(null), PARK);
  assert.ok(PARK[0][0] > 4 && PARK[0][0] < 10 && PARK[6][0] > 19 && PARK[6][0] < 27);
});

test('anywhere else gets a band by latitude: warm at the equator, seasons turned round in the south', () => {
  assert.deepEqual(normalsAt({ lat:-15, lon:-150 }), band(-15));
  const eq = band(0), north = band(60), south = band(-60);
  assert.ok(Math.max(...eq.map(m => m[0]))-Math.min(...eq.map(m => m[0])) < 1 && eq[0][0] > 28);
  assert.ok(north[0][0] < 0 && north[6][0] > 15 && Math.abs(south[6][0]-north[0][0]) < 1e-9);
});

test('a day\'s normals ease from month to month', () => {
  const m = NORMALS[0][3];
  assert.ok(Math.abs(onDay(m, dateDay('2027-07-16'))[0]-m[6][0]) < 0.2);
  const step = Math.abs(onDay(m, dateDay('2027-05-01'))[0]-onDay(m, dateDay('2027-04-30'))[0]);
  assert.ok(step < 0.5, step+'');
});

test('the same place and day always have the same weather, and a season looks like its climate', () => {
  const paris = { lat:48.8738, lon:2.295 };
  assert.deepEqual(dayWeather(paris, 20800), dayWeather(paris, 20800));
  assert.notDeepEqual(days('2027-01-01', 10).map(d => dayWeather(paris, d).temp), days('2027-01-01', 10).map(() => dayWeather(paris, 20800).temp));
  const kinds = new Set(['clear', 'partly', 'overcast', 'fog', 'rain', 'snow', 'storm']);
  for (const [name, lat, lon, months] of NORMALS) {
    const july = days('2027-07-01', 31).map(d => dayWeather({ lat, lon }, d)), [hi, lo, , wet] = months[6];
    assert.ok(july.every(w => kinds.has(w.kind) && Number.isInteger(w.temp) && w.humidity <= 100));
    // Mid-afternoon: near the day's high, give or take the day's luck.
    assert.ok(Math.abs(avg(july.map(w => w.temp))-(lo+0.9*(hi-lo))) < 3, name);
    assert.ok(Math.abs(july.filter(w => ['rain', 'storm', 'snow'].includes(w.kind)).length/31-wet) < 0.3, name);
    assert.ok(!july.some(w => w.kind === 'snow'), name);
  }
  // Chișinău's winter brings snow; storms only come on hot days.
  const winter = days('2027-01-01', 59).map(d => dayWeather({ lat:47.0245, lon:28.8323 }, d));
  assert.ok(winter.some(w => w.kind === 'snow') && !winter.some(w => w.kind === 'storm'));
});

test('the air cools from mid-afternoon to dawn and is damper when cool, the day\'s weather the same', () => {
  assert.equal(diurnal(15.5), 1); assert.ok(diurnal(5.5) < 1e-9 && diurnal(29.5) < 1e-9);
  for (let h = 0; h < 24; h += 0.25) assert.ok(Math.abs(diurnal(h)-diurnal(h+0.25)) < 0.07, 'smooth at '+h);
  const rome = { lat:41.9, lon:12.5 }, day = dateDay('2027-07-15');
  const noon = dayWeather(rome, day), dawn = dayWeather(rome, day, 6), dusk = dayWeather(rome, day, 21);
  assert.deepEqual(dayWeather(rome, day, 15.5), noon);
  assert.equal(dawn.kind, noon.kind); assert.equal(dawn.label, noon.label);
  assert.ok(dawn.temp < dusk.temp && dusk.temp < noon.temp, dawn.temp+' '+dusk.temp+' '+noon.temp);
  assert.ok(dawn.humidity > noon.humidity && dawn.humidity <= 100);
});

test('the weather reads as a line with advice for the heat and the cold', () => {
  assert.equal(weatherText({ label:'Sunny', temp:27, humidity:65 }), 'Sunny · 27 °C · humid');
  assert.equal(weatherText({ label:'Rain', temp:9, humidity:90 }), 'Rain · 9 °C');
  assert.match(weatherAdvice({ temp:31, humidity:55 }), /^Hot day/);
  assert.match(weatherAdvice({ temp:21, humidity:50 }), /^Warm/);
  assert.match(weatherAdvice({ temp:23, humidity:50 }), /^Warm/); // a sunny 23 °C isn't a hot day yet
  assert.match(weatherAdvice({ temp:-10, humidity:70 }), /^Cold/);
  assert.equal(weatherAdvice({ temp:12, humidity:60 }), '');
  assert.equal(weatherAdvice({ temp:17, humidity:52 }), ''); // a touch over the band: no warning yet
});
