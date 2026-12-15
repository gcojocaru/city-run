// GPX tracks: a race's course as the organiser publishes it or a watch records it. readTrack(text) reads the track
// points (or a route's, when there is no track), drops the points that add nothing (Douglas–Peucker at TOLERANCE
// metres), and measures the course. Plain text parsing, so it runs in Node as well as the page.

export const TOLERANCE = 3, MOST = 4000;
const R = 6371008.8, rad = Math.PI/180;

// Metres between two [lat, lon] points along the ground.
export function metresBetween(a, b) {
  const dLat = (b[0]-a[0])*rad, dLon = (b[1]-a[1])*rad;
  const h = Math.sin(dLat/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));
}
export const trackLength = pts => pts.reduce((sum, p, i) => i ? sum+metresBetween(pts[i-1],p) : 0, 0);

const unescape = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&lt;/g,'<').replace(/&gt;/g,'>')
  .replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&').trim();
const attr = (attrs, name) => Number((attrs.match(new RegExp('\\b'+name+'\\s*=\\s*["\']([^"\']*)["\']')) || [])[1]);

// The points of every trkpt (or, with none, rtept) in file order, and the first name in the file.
export function parseGpx(text) {
  const read = tag => Array.from(String(text).matchAll(new RegExp('<'+tag+'\\b([^>]*?)(?:/>|>([\\s\\S]*?)</'+tag+'>)','g')), ([, attrs, body]) => {
    const lat = attr(attrs,'lat'), lon = attr(attrs,'lon'), ele = Number((body || '').match(/<ele>\s*([^<]*)<\/ele>/)?.[1]);
    return Number.isFinite(ele) ? [lat,lon,ele] : [lat,lon];
  }).filter(([lat,lon]) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180);
  const trk = read('trkpt'), pts = trk.length ? trk : read('rtept');
  const name = String(text).match(/<name>([\s\S]*?)<\/name>/);
  return { name: name ? unescape(name[1]) : '', pts };
}

// Douglas–Peucker on a flat projection about the first point, keeping the first and last.
export function simplify(pts, tol = TOLERANCE) {
  if (pts.length < 3) return pts.slice();
  const k = Math.cos(pts[0][0]*rad), xy = pts.map(([lat,lon]) => [(lon-pts[0][1])*rad*R*k, (lat-pts[0][0])*rad*R]);
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length-1] = 1;
  const stack = [[0,pts.length-1]];
  while (stack.length) {
    const [a,b] = stack.pop(), [ax,az] = xy[a], [bx,bz] = xy[b], dx = bx-ax, dz = bz-az, L2 = dx*dx+dz*dz;
    let far = -1, worst = tol;
    for (let i = a+1; i < b; i++) {
      const [px,pz] = xy[i], t = L2 ? Math.max(0,Math.min(1,((px-ax)*dx+(pz-az)*dz)/L2)) : 0;
      const d = Math.hypot(px-ax-t*dx, pz-az-t*dz);
      if (d > worst) { worst = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a,far],[far,b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// A course from a GPX file: { name, pts: [[lat, lon], …] (6 decimals, about 10 cm), length, bounds, loop } or an Error's
// message for the player. A loop ends within 200 m of its start.
export function readTrack(text) {
  const { name, pts:raw } = parseGpx(text);
  if (raw.length < 2) throw new Error('No track in this file: it needs a GPX track or route with at least two points.');
  const length = trackLength(raw);
  if (length < 100) throw new Error('This track is only '+Math.round(length)+' m long.');
  let pts = simplify(raw), tol = TOLERANCE;
  while (pts.length > MOST) pts = simplify(raw, tol *= 1.5);
  pts = pts.map(([lat,lon]) => [Math.round(lat*1e6)/1e6, Math.round(lon*1e6)/1e6]);
  const lats = pts.map(p => p[0]), lons = pts.map(p => p[1]);
  return { name, pts, length,
    bounds: { s:Math.min(...lats), w:Math.min(...lons), n:Math.max(...lats), e:Math.max(...lons) },
    loop: metresBetween(pts[0],pts.at(-1)) < 200 };
}

// Whether a track's length suits a race distance: within 3%, as a GPS trace of a measured course usually is.
export const fitsDistance = (length, metres) => Math.abs(length/metres-1) <= 0.03;
