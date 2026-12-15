// Builds the monthly climate normals in climate.js (a development tool, never loaded by a page): for each featured
// place (places.js) and race city (races.js), 1991–2020 daily data from Open-Meteo's historical weather API (ERA5
// reanalysis, CC BY 4.0) averaged by month: mean daily high and low (°C), mean daily lowest relative humidity (%, the
// afternoon's) and the share of days with at least 1 mm of rain or snow. Prints the NORMALS entries to paste.
// Run: node tools/climate-normals.mjs
import { FEATURED } from '../places.js';
import { RACES } from '../races.js';
import { metresBetween } from '../gpx.js';

const places = [];
for (const [name, lat, lon] of [...RACES.map(r => [r.city, r.lat, r.lon]), ...FEATURED.map(([n, lat, lon]) => [n.split(' · ')[0], lat, lon])])
  if (!places.some(p => metresBetween([p.lat, p.lon], [lat, lon]) < 30000)) places.push({ name, lat, lon });

const round = (x, k = 1) => Math.round(x * k) / k;
for (const p of places) {
  const url = 'https://archive-api.open-meteo.com/v1/archive?latitude=' + p.lat + '&longitude=' + p.lon +
    '&start_date=1991-01-01&end_date=2020-12-31&daily=temperature_2m_max,temperature_2m_min,relative_humidity_2m_min,precipitation_sum&timezone=auto';
  let j;
  while ((j = await (await fetch(url)).json()).error) { console.error(j.reason); await new Promise(r => setTimeout(r, 61000)); } // the free API's per-minute limit
  const d = j.daily;
  const m = Array.from({ length: 12 }, () => [0, 0, 0, 0, 0]);
  d.time.forEach((t, i) => {
    const s = m[+t.slice(5, 7) - 1], v = [d.temperature_2m_max[i], d.temperature_2m_min[i], d.relative_humidity_2m_min[i], d.precipitation_sum[i]];
    if (v.some(x => x === null)) return;
    s[0] += v[0]; s[1] += v[1]; s[2] += v[2]; s[3] += v[3] >= 1; s[4]++;
  });
  const months = m.map(([hi, lo, rh, wet, n]) => [round(hi / n), round(lo / n), round(rh / n), round(wet / n, 100)]);
  console.log('  [' + JSON.stringify(p.name) + ', ' + p.lat + ', ' + p.lon + ', ' + JSON.stringify(months) + '],');
}
