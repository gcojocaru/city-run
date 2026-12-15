// Traces the race courses of courses/plan.json along OpenStreetMap's streets and writes them as GPX in courses/.
// A course is the organiser's published route as a list of legs, [street, [lat, lon], 'at'?]: run along that street
// (or any of its names, split by |; * for any street, through a park) to where it meets the next leg's street nearest the point, or to the street's
// nearest point to it with 'at' (a turnaround, the start and the finish). Each leg is the shortest way that keeps to
// its street, as other streets cost NAMELESS times as much, over the streets of the OpenFreeMap vector tiles round the
// course (OpenMapTiles, data © OpenStreetMap contributors, ODbL; decoded by vector-fallback.js), run `laps` times.
// A development tool, run by hand: NODE_USE_ENV_PROXY=1 node tools/route-courses.mjs [course id …] (STREETS=1 also
// prints the streets each course follows, to check against the organiser's description).
import { readFile, writeFile } from 'node:fs/promises';
import { fetchVectorArea } from '../vector-fallback.js';
import { metresBetween, trackLength, fitsDistance, simplify } from '../gpx.js';
import { DISTANCES } from '../season.js';

const NAMELESS = 4, REACH = 350;
const root = new URL('..', import.meta.url), plan = JSON.parse(await readFile(new URL('courses/plan.json', root), 'utf8'));
const only = process.argv.slice(2);
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const matcher = name => { if (name === '*') return () => true; const alts = name.split('|').map(norm).filter(Boolean); return n => { n = norm(n); return !!n && alts.some(a => n.includes(a)); }; };

// The street graph of the area: nodes by position, edges with their length and street name.
async function streets(lat, lon, d, key) {
  const file = process.env.CACHE && process.env.CACHE+'/'+key+'.json';
  let elements = file && await readFile(file, 'utf8').then(JSON.parse, () => null);
  if (!elements) { ({ elements } = await fetchVectorArea(lat, lon, fetch, d)); elements = elements.filter(e => e.type === 'way' && e.tags.highway); if (file) await writeFile(file, JSON.stringify(elements)); }
  // Crossing streets in the tiles don't always share a vertex: join every pair of segments where they cross, and a
  // street's end to the street it stops within JOIN metres of.
  const ids = new Map(), pos = [], adj = [], segs = [];
  const node = (lat, lon) => { const k = lat.toFixed(6)+','+lon.toFixed(6); let i = ids.get(k);
    if (i === undefined) { ids.set(k, i = pos.length); pos.push([lat, lon]); adj.push([]); } return i; };
  const ky = 110574, kx = 111320*Math.cos(lat*Math.PI/180), xy = i => [(pos[i][1]-lon)*kx, (pos[i][0]-lat)*ky];
  for (const e of elements) {
    if (e.type !== 'way' || !e.tags.highway || !e.geometry) continue;
    const name = e.tags.name || '', g = e.geometry.map(p => node(p.lat, p.lon));
    for (let k = 1; k < g.length; k++) if (g[k-1] !== g[k]) segs.push({ a:g[k-1], b:g[k], name, cuts:[] });
  }
  const CELL = 60, JOIN = 4, grid = new Map(), P = pos.map((_, i) => xy(i));
  segs.forEach((sg, i) => { const [ax, az] = P[sg.a], [bx, bz] = P[sg.b];
    for (let x = Math.floor((Math.min(ax, bx)-JOIN)/CELL); x <= Math.floor((Math.max(ax, bx)+JOIN)/CELL); x++)
      for (let z = Math.floor((Math.min(az, bz)-JOIN)/CELL); z <= Math.floor((Math.max(az, bz)+JOIN)/CELL); z++) {
        const key = x+','+z; (grid.get(key) || grid.set(key, []).get(key)).push(i); } });
  const seen = new Set();
  const project = (p, sg) => { const [ax, az] = P[sg.a], [bx, bz] = P[sg.b], dx = bx-ax, dz = bz-az, l2 = dx*dx+dz*dz || 1;
    const t = Math.max(0, Math.min(1, ((p[0]-ax)*dx+(p[1]-az)*dz)/l2)); return [t, Math.hypot(ax+dx*t-p[0], az+dz*t-p[1])]; };
  for (const list of grid.values()) for (let u = 0; u < list.length; u++) for (let v = u+1; v < list.length; v++) {
    const i = list[u], j = list[v], key = i < j ? i+':'+j : j+':'+i; if (seen.has(key)) continue; seen.add(key);
    const s1 = segs[i], s2 = segs[j];
    if (s1.a === s2.a || s1.a === s2.b || s1.b === s2.a || s1.b === s2.b) continue;
    const [ax, az] = P[s1.a], [bx, bz] = P[s1.b], [cx, cz] = P[s2.a], [dx, dz] = P[s2.b];
    const den = (bx-ax)*(dz-cz)-(bz-az)*(dx-cx);
    if (den) { const t = ((cx-ax)*(dz-cz)-(cz-az)*(dx-cx))/den, w = ((cx-ax)*(bz-az)-(cz-az)*(bx-ax))/den;
      if (t > 0 && t < 1 && w > 0 && w < 1) { const n = node(pos[s1.a][0]+(pos[s1.b][0]-pos[s1.a][0])*t, pos[s1.a][1]+(pos[s1.b][1]-pos[s1.a][1])*t);
        P[n] = xy(n); s1.cuts.push([t, n]); s2.cuts.push([w, n]); continue; } }
    // an end of one within JOIN of the other
    for (const [end, other, self] of [[s1.a, s2, s1], [s1.b, s2, s1], [s2.a, s1, s2], [s2.b, s1, s2]]) {
      const [t, d] = project(P[end], other); if (d < JOIN && t > 0 && t < 1) other.cuts.push([t, end]);
    }
  }
  for (const sg of segs) {
    const chain = [sg.a, ...sg.cuts.sort((p, q) => p[0]-q[0]).map(c => c[1]), sg.b];
    for (let k = 1; k < chain.length; k++) { const a = chain[k-1], b = chain[k]; if (a === b) continue;
      const len = metresBetween(pos[a], pos[b]); adj[a].push([b, len, sg.name]); adj[b].push([a, len, sg.name]); }
  }
  return { pos, adj };
}

// points at most `most` metres apart, so a long straight boulevard still reads as a street trace
const STEP = 200;
function densify(pts, most) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i-1], pts[i]], n = Math.ceil(metresBetween(a, b)/most);
    for (let k = 1; k < n; k++) out.push([a[0]+(b[0]-a[0])*k/n, a[1]+(b[1]-a[1])*k/n]);
    out.push(b);
  }
  return out;
}

function shortest({ pos, adj }, from, to, on) {
  const dist = new Float64Array(pos.length).fill(Infinity), prev = new Int32Array(pos.length).fill(-1), heap = [[0, from]];
  dist[from] = 0;
  const push = x => { heap.push(x); let i = heap.length-1; while (i) { const p = (i-1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0;
    for (;;) { const l = 2*i+1, r = l+1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
      if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [d, a] = pop(); if (a === to) break; if (d > dist[a]) continue;
    for (const [b, len, name] of adj[a]) { const nd = d+len*(on(name) ? 1 : NAMELESS); if (nd < dist[b]) { dist[b] = nd; prev[b] = a; push([nd, b]); } }
  }
  if (prev[to] < 0 && from !== to) throw new Error('no way');
  const path = []; for (let v = to; v >= 0; v = v === from ? -1 : prev[v]) path.push(v);
  return path.reverse();
}

// The leg's end: where its street meets the next leg's nearest the point, else the street's nearest node to it. With no
// point, the nearest such junction to where the course is.
function target(g, hint, on, next, from) {
  const reach = hint ? REACH : 8000; hint = hint || g.pos[from];
  const box = reach/100000*1.5;
  let best = -1, bd = reach, joint = -1, jd = reach;
  g.pos.forEach((p, i) => {
    if (i === from || Math.abs(p[0]-hint[0]) > box || Math.abs(p[1]-hint[1]) > box*2) return;
    const names = g.adj[i].map(e => e[2]); if (!names.some(on)) return;
    const d = metresBetween(p, hint);
    if (d < bd) { bd = d; best = i; }
    if (next && names.some(next) && d < jd) { jd = d; joint = i; }
  });
  return { node: joint >= 0 ? joint : best, off: Math.round(joint >= 0 ? jd : bd), joint: joint >= 0 };
}

// A new node where the hint falls on the nearest edge of its street (a turnaround, the start, the finish), splitting it.
function split(g, hint, on) {
  const k = Math.cos(hint[0]*Math.PI/180), xy = p => [(p[1]-hint[1])*k*111320, (p[0]-hint[0])*110574];
  let best = null, bd = REACH;
  g.adj.forEach((edges, a) => {
    const pa = g.pos[a]; if (Math.abs(pa[0]-hint[0]) > 0.02 || Math.abs(pa[1]-hint[1]) > 0.03) return;
    for (const [b, , name] of edges) {
      if (b < a || !on(name)) continue;
      const [ax, az] = xy(pa), [bx, bz] = xy(g.pos[b]), dx = bx-ax, dz = bz-az, t = Math.max(0, Math.min(1, -(ax*dx+az*dz)/(dx*dx+dz*dz || 1)));
      const d = Math.hypot(ax+dx*t, az+dz*t); if (d < bd) { bd = d; best = { a, b, t, name }; }
    }
  });
  if (!best) return { node:-1, off:REACH };
  const { a, b, t, name } = best, pa = g.pos[a], pb = g.pos[b], n = g.pos.length;
  g.pos.push([pa[0]+(pb[0]-pa[0])*t, pa[1]+(pb[1]-pa[1])*t]); g.adj.push([]);
  for (const v of [a, b]) { const len = metresBetween(g.pos[n], g.pos[v]); g.adj[n].push([v, len, name]); g.adj[v].push([n, len, name]); }
  return { node:n, off:Math.round(bd), joint:false };
}

const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const cache = new Map();
for (const c of plan.courses) {
  if (only.length && !only.includes(c.id)) continue;
  const hints = c.legs.filter(l => l[1]), lats = c.box ? [c.box[0], c.box[2]] : hints.map(l => l[1][0]), lons = c.box ? [c.box[1], c.box[3]] : hints.map(l => l[1][1]);
  const lat = (Math.min(...lats)+Math.max(...lats))/2, lon = (Math.min(...lons)+Math.max(...lons))/2;
  const d = Math.max(metresBetween([Math.min(...lats), lon], [Math.max(...lats), lon]), metresBetween([lat, Math.min(...lons)], [lat, Math.max(...lons)]))/2+(c.box ? 300 : 800);
  const key = c.area || c.id;
  if (!cache.has(key)) cache.set(key, await streets(lat, lon, d, key));
  const g = cache.get(key), out = [], log = [];
  let at = -1, sum = 0;
  c.legs.forEach(([name, hint, how], i) => {
    const on = matcher(name), next = i && c.legs[i+1] && how !== 'at' && norm(c.legs[i+1][0]) !== norm(name) ? matcher(c.legs[i+1][0]) : null;
    const t = how === 'at' || !i ? split(g, hint, on) : target(g, hint, on, next, at);
    if (t.node < 0) { log.push('  !! '+name+' not found near '+hint); return; }
    if (hint && t.off > 60) log.push('  ! '+name+': '+t.off+' m from the point'+(t.joint ? ' (junction)' : ''));
    let path;
    try { path = at < 0 ? [t.node] : shortest(g, at, t.node, on); } catch { log.push('  !! no way to '+name+' near '+hint); return; }
    const len = trackLength(path.map(v => g.pos[v]));
    out.push(...(out.length ? path.slice(1) : path)); sum += len;
    if (process.env.STREETS) log.push('  '+(sum/1000).toFixed(1).padStart(5)+'  '+name+' '+(len/1000).toFixed(2)+' km'+(hint ? '' : ' to '+g.pos[t.node].map(x => x.toFixed(5))));
    at = t.node;
  });
  const lap = out.map(v => g.pos[v]);
  let pts = lap; for (let k = 1; k < (c.laps || 1); k++) pts = pts.concat(lap.slice(1));
  pts = densify(simplify(pts, 1), STEP);
  const length = trackLength(pts), metres = DISTANCES[c.distance].metres;
  console.log(c.id, (length/1000).toFixed(3)+' km', (100*(length/metres-1)).toFixed(1)+'%', fitsDistance(length, metres) ? 'ok' : 'OFF');
  if (log.length) console.log(log.join('\n'));
  const gpx = '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="City Run tools/route-courses.mjs" '+
    'xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>'+esc(c.name)+'</name><desc>'+esc(c.desc)+'</desc>'+
    '<copyright author="OpenStreetMap contributors"><license>https://opendatacommons.org/licenses/odbl/</license></copyright>'+
    '</metadata>\n<trk><name>'+esc(c.name)+'</name><trkseg>\n'+
    pts.map(([la, lo]) => '<trkpt lat="'+la.toFixed(6)+'" lon="'+lo.toFixed(6)+'"/>').join('\n')+'\n</trkseg></trk>\n</gpx>\n';
  await writeFile(new URL('courses/'+c.id+'.gpx', root), gpx);
}
