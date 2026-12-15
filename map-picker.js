// The place picker (Places.html, from the Season page's Choose a place): the map picker. Search (Nominatim), a click on the map or the GPS, featured places,
// Surprise me and recent places (places.js), or the training park. Preview run opens Run.html on the chosen point.
import { regionAround, tileBounds } from './area-tiles.js';
import { snap } from './osm-query.js';
import { FEATURED, readRecent, addRecent, surprise } from './places.js';
import { stored, keep } from './storage.js';
import { showAppVersion } from './app-version.js';
import { LEVELS, loadCard, bibOf } from './runner-card.js';

const $ = id => document.getElementById(id);
const LS_PLACE = 'sedan-map-last-place-v1';
const LS_RECENT = 'sedan-map-recent-v1'; // the last places run: [{ lat, lon, name }] (places.js)

// ---------------- Map picker ----------------
// Nominatim's usage policy: at most one request a second for the whole site, cache the results, no search-as-you-type.
// So searches run on submit and are remembered, and a clicked spot is named once, when you press Preview run.
const GEO_KEY = 'sedan-geocode-cache-v1'; let nomLast = 0;
async function nominatim(path) {
  const saved = stored(GEO_KEY), cache = saved && typeof saved === 'object' ? saved : {};
  if (cache[path]) return cache[path].v;
  const wait = nomLast + 1100 - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait));
  nomLast = Date.now();
  const r = await fetch('https://nominatim.openstreetmap.org/' + path, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('place search replied ' + r.status);
  const v = await r.json();
  cache[path] = { v, t: Date.now() }; const ks = Object.keys(cache); if (ks.length > 60) ks.sort((a, b) => cache[a].t - cache[b].t).slice(0, ks.length - 60).forEach(k => delete cache[k]);
  keep(GEO_KEY, cache);
  return v;
}
async function reverseName(lat, lon) {
  try {
    const a = (await nominatim('reverse?format=json&zoom=17&lat=' + lat.toFixed(4) + '&lon=' + lon.toFixed(4))).address || {};
    return [a.road || a.pedestrian || a.neighbourhood || a.suburb, a.city || a.town || a.village || a.county, a.country].filter(Boolean).join(', ');
  } catch { return ''; }
}
function showPicker() {
  const p = stored(LS_PLACE), last = Number.isFinite(p?.lat) && Number.isFinite(p?.lon) ? p : null;
  const map = L.map('map', { zoomControl: false, worldCopyJump: true }).setView(last ? [last.lat, last.lon] : [30, 0], last ? 15 : 2);
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' });
  L.control.layers({ Street: street, Satellite: sat }, null, { position: 'topright' }).addTo(map);
  let marker = null, rect = null, chosen = null, gpsMarker = null;
  const go = $('go'), info = $('placeInfo'), gpsNote = $('gpsNote');
  function choose(lat, lon, name, fromGps) {
    lon = snap(((lon + 540) % 360) - 180); lat = snap(lat); // (tidy coordinates for the address; the region comes from the grid of squares)
    chosen = { lat, lon, name: name || '' };
    const r = regionAround(lat, lon), b = [r.tiles[0], r.tiles[3]].map(tileBounds); // the region you'll drive: its 2×2 squares
    const bounds = [[b[1].s, b[0].w], [b[0].n, b[1].e]];
    if (!marker) {
      rect = L.rectangle(bounds, { color: '#ffbd66', weight: 2, fillOpacity: 0.1, interactive: false }).addTo(map);
      marker = L.circleMarker([lat, lon], { radius: 8, color: '#fff', weight: 3, fillColor: '#ffbd66', fillOpacity: 1, interactive: false }).addTo(map);
    }
    marker.setLatLng([lat, lon]); rect.setBounds(bounds);
    go.disabled = false;
    info.textContent = name || lat.toFixed(4) + ', ' + lon.toFixed(4);
    gpsNote.hidden = !fromGps; if (fromGps) gpsNote.textContent = 'Picked from your GPS location';
  }
  map.on('click', e => { choose(e.latlng.lat, e.latlng.lng); if (map.getZoom() < 14) map.setView(e.latlng, 15); });
  const locateBtn = $('locateMe'), msg = $('searchMsg');
  locateBtn.addEventListener('click', () => {
    if (!navigator.geolocation) { msg.textContent = 'GPS is not available in this browser.'; return; }
    locateBtn.disabled = true; locateBtn.setAttribute('aria-busy', 'true'); locateBtn.querySelector('[data-label]').textContent = 'Finding your location…'; msg.textContent = '';
    navigator.geolocation.getCurrentPosition(async pos => {
      const lat = pos.coords.latitude, lon = pos.coords.longitude;
      if (!gpsMarker) { const icon = L.divIcon({ className: '', html: '<div class="gps-pin"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }); gpsMarker = L.marker([lat, lon], { icon, interactive: false, zIndexOffset: 1000 }).addTo(map); }
      else gpsMarker.setLatLng([lat, lon]);
      map.setView([lat, lon], 15);
      choose(lat, lon, '', true);
      info.textContent = lat.toFixed(4) + ', ' + lon.toFixed(4);
      msg.textContent = 'Location found. Confirm the spot on the map.';
      try { const name = await reverseName(lat, lon); if (chosen && Math.abs(chosen.lat - snap(lat)) < 0.0001 && Math.abs(chosen.lon - snap(((lon + 540) % 360) - 180)) < 0.0001) { chosen.name = name; info.textContent = name || info.textContent; } } catch {}
      locateBtn.disabled = false; locateBtn.removeAttribute('aria-busy'); locateBtn.querySelector('[data-label]').textContent = 'Use my location';
    }, err => {
      msg.textContent = err.code === 1 ? 'Location access was denied. Allow location access, or pick a place on the map.' : 'Could not get your location. Try again, or pick a place on the map.';
      locateBtn.disabled = false; locateBtn.removeAttribute('aria-busy'); locateBtn.querySelector('[data-label]').textContent = 'Use my location';
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
  });
  if (last) choose(last.lat, last.lon, last.name);
  // one click to a place: featured city centres, a surprise, the player's recent places
  const recent = readRecent(stored(LS_RECENT));
  const jump = (lat, lon, name) => { map.setView([lat, lon], 15); choose(lat, lon, name); };
  const chip = (label, fn, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip ' + cls; b.textContent = label; b.onclick = fn; return b; };
  $('featured').append(chip('Surprise me', () => { const [n, la, lo] = surprise(Math.random(), last); jump(la, lo, n); }, 'surprise'), ...FEATURED.map(([n, la, lo]) => chip(n.split(' · ')[0], () => jump(la, lo, n))));
  $('recentK').hidden = !recent.length; $('recent').append(...recent.map(p => chip((p.name || p.lat.toFixed(3) + ', ' + p.lon.toFixed(3)).split(',')[0], () => jump(p.lat, p.lon, p.name))));
  $('searchForm').addEventListener('submit', async e => {
    e.preventDefault();
    const q = $('q').value.trim(); if (!q) return;
    msg.textContent = 'Searching…';
    try {
      const j = await nominatim('search?format=json&limit=1&q=' + encodeURIComponent(q.toLowerCase()));
      if (!j.length) { msg.textContent = 'No match. Try another search or click the map.'; return; }
      msg.textContent = '';
      const lat = +j[0].lat, lon = +j[0].lon;
      map.setView([lat, lon], 15);
      choose(lat, lon, j[0].display_name.split(',').slice(0, 3).join(',').trim());
    } catch { msg.textContent = 'Search failed. Click the map instead.'; }
  });
  $('parkRun').onclick = () => location.assign('Run.html');
  addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.closest?.('input,select,textarea,button')) return;
    if (!go.disabled) { e.preventDefault(); go.click(); }
  });
  go.addEventListener('click', async () => {
    if (!chosen || go.disabled) return;
    go.disabled = true;
    if (!chosen.name) { go.querySelector('.go-label').textContent = 'Finding the address…'; chosen.name = await reverseName(chosen.lat, chosen.lon); }
    keep(LS_PLACE, chosen); keep(LS_RECENT, addRecent(recent, chosen));
    location.assign('Run.html' + location.search + '#' + chosen.lat.toFixed(4) + ',' + chosen.lon.toFixed(4) + '|' + encodeURIComponent(chosen.name));
  });
}

showAppVersion();
// No runner yet: the start screen comes first. Otherwise show who is running, with a link to change them.
const card = loadCard(stored);
if (!card) location.replace('Runner.html');
else {
  $('runnerName').textContent = (card.name || 'Your runner')+' · #'+bibOf(card);
  $('runnerLevel').textContent = LEVELS[card.level].name;
  $('runnerDot').style.background = card.shirt;
  showPicker();
}
