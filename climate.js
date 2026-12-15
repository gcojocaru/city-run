// The day's weather from the season's averages, not a forecast: monthly climate normals for the featured places and the
// race cities (NORMALS), a temperate default for the training park, and rough bands by latitude anywhere else. A day
// (season.js game days) at a place always gets the same weather: the pick is seeded by both. The run is mid-afternoon,
// so its temperature is near the day's high. No network: the table is data in the repo.
import { seeded } from './race-day.js';
import { metresBetween } from './gpx.js';
import { dayDate } from './season.js';
import { heatOf, HOT, COLD } from './run-session.js';

// [name, lat, lon, months: [high °C, low °C, afternoon relative humidity %, share of days with ≥ 1 mm of rain or snow] × 12],
// 1991–2020 from Open-Meteo's historical weather API (ERA5 reanalysis, CC BY 4.0: Hersbach et al. 2020; Zippenfennig 2023),
// averaged by tools/climate-normals.mjs. The humidity is each day's lowest, which comes in the afternoon.
export const NORMALS = [
  ["Chișinău", 47.0245, 28.8323, [[1,-5,71,0.21],[4,-4,63,0.21],[9,0,53,0.26],[16,5,48,0.3],[22,11,45,0.34],[26,16,46,0.34],[28,18,45,0.29],[27,17,43,0.21],[22,12,48,0.24],[15,7,57,0.2],[8,2,68,0.19],[3,-3,71,0.21]]],
  ["Bucharest", 44.4268, 26.1025, [[3,-5,72,0.21],[6,-3,62,0.23],[11,1,52,0.27],[17,6,48,0.32],[23,12,47,0.37],[26,16,48,0.41],[29,18,45,0.32],[29,18,42,0.23],[23,14,46,0.21],[17,8,57,0.23],[10,3,67,0.24],[4,-3,72,0.23]]],
  ["Prague", 50.0875, 14.4213, [[3,-3,70,0.31],[5,-2,61,0.3],[9,1,54,0.35],[15,4,48,0.32],[19,9,49,0.41],[23,13,49,0.41],[25,15,47,0.41],[25,15,46,0.35],[20,11,53,0.3],[14,6,61,0.31],[8,2,71,0.3],[4,-1,72,0.31]]],
  ["Berlin", 52.5163, 13.3777, [[3,-2,74,0.38],[5,-1,66,0.33],[8,1,59,0.36],[14,4,51,0.31],[19,9,50,0.34],[22,13,48,0.35],[24,15,49,0.38],[24,15,48,0.32],[19,11,56,0.31],[13,7,65,0.31],[8,3,76,0.33],[4,0,77,0.36]]],
  ["Tokyo", 35.6895, 139.6917, [[8,-1,49,0.22],[9,0,49,0.27],[12,3,52,0.38],[17,9,54,0.38],[22,14,58,0.38],[25,18,65,0.46],[28,22,68,0.43],[30,23,64,0.36],[26,20,64,0.46],[21,14,63,0.42],[16,8,59,0.33],[11,2,54,0.24]]],
  ["Rome", 41.8925, 12.4853, [[12,4,64,0.28],[13,4,58,0.32],[15,6,56,0.3],[18,9,55,0.35],[23,13,52,0.28],[27,17,46,0.18],[30,19,40,0.13],[31,20,41,0.14],[26,17,51,0.3],[21,13,60,0.34],[16,9,65,0.41],[13,5,65,0.34]]],
  ["Barcelona", 41.3713, 2.1517, [[13,5,61,0.2],[13,5,58,0.22],[16,7,57,0.22],[17,10,57,0.28],[21,13,58,0.23],[25,17,56,0.19],[27,20,55,0.15],[27,21,57,0.21],[24,18,61,0.36],[20,14,64,0.32],[16,9,62,0.27],[13,6,63,0.18]]],
  ["Paris", 48.8738, 2.295, [[7,2,74,0.37],[8,1,65,0.36],[12,3,59,0.34],[15,6,53,0.36],[19,9,54,0.36],[22,13,53,0.35],[24,15,49,0.31],[24,15,48,0.3],[21,12,53,0.28],[16,9,63,0.36],[11,5,73,0.38],[7,2,77,0.4]]],
  ["Vienna", 48.2082, 16.3738, [[3,-3,70,0.27],[6,-2,61,0.27],[10,1,54,0.31],[16,5,49,0.3],[20,10,50,0.38],[24,14,50,0.4],[26,16,47,0.39],[26,16,48,0.31],[20,12,55,0.31],[15,7,62,0.28],[9,3,70,0.3],[4,-2,72,0.29]]],
  ["Boston", 42.3497, -71.0784, [[2,-6,54,0.32],[3,-6,51,0.32],[7,-2,51,0.36],[13,4,49,0.37],[19,10,53,0.35],[24,15,53,0.34],[28,19,50,0.32],[27,18,51,0.3],[23,14,55,0.27],[16,8,56,0.32],[10,3,56,0.32],[5,-2,57,0.35]]],
  ["London", 51.5045, -0.13, [[7,2,76,0.36],[8,2,68,0.34],[11,3,62,0.34],[14,5,57,0.37],[17,8,56,0.32],[20,11,56,0.35],[22,13,54,0.35],[21,13,55,0.33],[19,11,59,0.3],[15,8,66,0.37],[10,5,75,0.37],[8,3,79,0.36]]],
  ["Chicago", 41.8758, -87.6189, [[-1,-7,66,0.29],[0,-7,65,0.26],[5,-2,64,0.32],[11,4,62,0.4],[18,11,62,0.39],[24,18,60,0.4],[27,21,57,0.37],[26,20,59,0.36],[22,16,58,0.3],[15,10,58,0.31],[8,3,61,0.29],[2,-3,65,0.29]]],
  ["Amsterdam", 52.3434, 4.8547, [[6,2,76,0.43],[6,1,71,0.4],[9,3,66,0.37],[13,6,61,0.36],[16,9,60,0.35],[19,12,62,0.4],[21,14,63,0.44],[21,14,63,0.44],[18,12,66,0.43],[14,9,71,0.45],[10,5,77,0.48],[6,2,78,0.46]]],
  ["New York", 40.7736, -73.9712, [[3,-5,53,0.3],[5,-5,51,0.3],[9,-1,50,0.33],[15,5,48,0.36],[21,11,52,0.36],[26,16,51,0.37],[29,20,49,0.36],[28,19,52,0.34],[24,15,54,0.32],[17,9,55,0.28],[11,3,55,0.27],[6,-1,57,0.31]]],
  ["Valencia", 39.4555, -0.3536, [[15,7,50,0.15],[16,7,46,0.16],[19,9,44,0.17],[21,11,43,0.21],[24,14,43,0.18],[28,18,41,0.12],[30,21,43,0.06],[31,22,46,0.14],[27,19,48,0.23],[23,15,50,0.22],[19,11,49,0.18],[16,8,53,0.17]]],
  ["San Francisco", 37.788, -122.4075, [[14,6,66,0.31],[15,7,63,0.33],[16,8,61,0.29],[17,9,57,0.17],[19,10,55,0.1],[21,12,52,0.03],[21,13,55,0.01],[22,13,55,0],[22,13,50,0.02],[21,12,50,0.09],[17,9,58,0.19],[13,6,63,0.3]]]
];

// A place uses the normals of a city within NEAR metres.
export const NEAR = 60000;
// The training park has no real place: north-west Europe's mild climate, the mean of these cities.
const PARK_FROM = ['Paris', 'London', 'Amsterdam'];
const mean = rows => rows[0].map((_, m) => rows[0][m].map((_, k) => rows.reduce((s, r) => s+r[m][k], 0)/rows.length));
export const PARK = mean(NORMALS.filter(n => PARK_FROM.includes(n[0])).map(n => n[3]));

// Rough normals for anywhere else, by latitude: warm and even near the equator, colder and more seasonal towards the
// poles, the seasons turned round in the south. shortcut: ignores coasts, deserts, monsoons and altitude; add a city to
// NORMALS where that matters.
export function band(lat) {
  const a = Math.abs(lat), avg = 27-0.55*Math.max(0, a-20), swing = Math.min(12, 0.35*Math.max(0, a-12));
  return Array.from({ length:12 }, (_, m) => {
    const t = avg-swing*Math.cos(2*Math.PI*((m+(lat < 0 ? 6 : 0))%12)/12);
    return [t+4.5, t-4.5, 50, 0.25];
  });
}

// The months for a place { lat, lon }, or null for the training park.
export function normalsAt(place) {
  if (!place) return PARK;
  let best = null, near = NEAR;
  for (const n of NORMALS) { const d = metresBetween([place.lat, place.lon], [n[1], n[2]]); if (d < near) { near = d; best = n[3]; } }
  return best || band(place.lat);
}

// The normals on a day, eased from one mid-month to the next so the 1st isn't a jump.
export function onDay(months, day) {
  const [y, m, d] = dayDate(day).split('-').map(Number), len = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const at = m-1+(d-0.5)/len-0.5, i = Math.floor(at), f = at-i, a = months[(i+12)%12], b = months[(i+13)%12];
  return a.map((v, k) => v+(b[k]-v)*f);
}

const LABELS = { clear:'Sunny', partly:'Partly cloudy', overcast:'Cloudy', fog:'Fog', snow:'Snow', storm:'Thunderstorm' };
// The weather on game day `day` at a place (null: the training park) → { kind, label, amount, temp, humidity } in
// weather.js's kinds (sky.js draws them, groundOf wets the ground): a wet day as often as the month has them, colder
// than 1 °C snow, at 24 °C and more sometimes a thunderstorm; a dry one sunny, partly cloudy or cloudy, a cool damp one
// sometimes foggy. Each day is up to ±9 °C off the normal (σ 3 °C), cooler and damper when it rains.
// hour: the local solar hour the run starts; the day's kind of weather is the afternoon's whatever the hour, the air
// cools from 15:30 to its low near dawn (diurnal) and holds the same water, so it's damper when cooler.
export function dayWeather(place, day, hour = 15.5) {
  const r = seeded((place ? place.lat.toFixed(2)+','+place.lon.toFixed(2) : 'park')+':'+day);
  const [hi, lo, rh, wetShare] = onDay(normalsAt(place), day), off = 6*(r()+r()+r()-1.5), wet = r() < wetShare;
  let temp = lo+0.9*(hi-lo)+off-(wet ? 2 : 0), humidity = Math.min(100, rh+(wet ? 20 : 0)), kind, amount = 0;
  const at = lo+0.9*(hi-lo)*diurnal(hour)+off-(wet ? 2 : 0), vapour = T => Math.exp(17.27*T/(T+237.3));
  if (wet) { amount = 0.3+0.7*r(); kind = temp-0.45*(hi-lo) < 1 ? 'snow' : hi >= 24 && r() < 0.35 ? 'storm' : 'rain'; }
  else { const c = r(); kind = c < 0.45 ? 'clear' : c < 0.75 ? 'partly' : humidity >= 70 && hi < 12 && r() < 0.4 ? 'fog' : 'overcast'; }
  if (kind === 'storm') amount = 1;
  const label = LABELS[kind] || (amount < 0.45 ? 'Light rain' : amount > 0.85 ? 'Heavy rain' : 'Rain');
  humidity = Math.min(100, humidity*vapour(temp)/vapour(at));
  return { kind, label, amount, temp:Math.round(at), humidity:Math.round(humidity) };
}
// 0 at the day's low (05:30) to 1 at its high (15:30): up over ten hours, down over fourteen.
export function diurnal(hour) {
  const h = ((hour%24)+24)%24;
  return h >= 5.5 && h <= 15.5 ? 0.5-0.5*Math.cos(Math.PI*(h-5.5)/10) : 0.5+0.5*Math.cos(Math.PI*(((h-15.5)%24+24)%24)/14);
}

// "Sunny · 27 °C · humid"
export const weatherText = w => w.label+' · '+w.temp+' °C'+(w.temp >= 20 && w.humidity >= 60 ? ' · humid' : '');
// What to do about it, by what the air takes off critical speed (run-session.js heatOf): '' on a cool day.
export function weatherAdvice(w) {
  const h = heatOf(w);
  return h.cs < 0.965 ? 'Hot day: run by heart rate, expect slower paces' : h.wbgt > HOT && h.cs <= 0.98 ? 'Warm: expect paces a little slower' :
    h.wbgt < COLD ? 'Cold: wrap up, paces a little slower' : '';
}
