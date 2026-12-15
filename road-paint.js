// Transit and cycle markings. All offsets are relative to the laid-out street, after parking and cycle strips.
import { cumLen, pointAt, densify } from './geom.js';
import { outsideJunctions } from './road-layout.js';
import { nearestOn } from './traffic.js';

const BUS = [
  [[0,0],[0,1],[0.8,1],[1,0.91],[1,0.61],[0.8,0.5],[0,0.5],[0.8,0.5],[1,0.4],[1,0.09],[0.8,0],[0,0]],
  [[0,1],[0,0.1],[0.2,0],[0.8,0],[1,0.1],[1,1]],
  [[1,0.93],[0.8,1],[0.2,1],[0,0.9],[0,0.6],[0.2,0.5],[0.8,0.5],[1,0.4],[1,0.1],[0.8,0],[0.2,0],[0,0.07]]
];

// Lane values run left to right as seen by the driver. Do not label a lane merely open to buses.
export function busOffsets({ t, lanes: L }) {
  if (L.width < 2.5) return [];
  const out = [];
  for (const dir of [1,-1]) {
    const side = dir * L.side, n = dir > 0 ? L.forward : L.backward;
    const suffix = dir > 0 ? ':forward' : ':backward';
    const tag = t['bus:lanes'+suffix] ?? t['psv:lanes'+suffix] ?? (L.one ? t['bus:lanes'] ?? t['psv:lanes'] : null);
    const entries = tag?.split('|');
    const lane = t['busway:'+(side > 0 ? 'right' : 'left')] ?? t['busway:both'] ?? t.busway;
    for (let k = 0; k < n; k++) {
      if (entries ? entries.length === n && entries[L.side > 0 ? n-1-k : k] === 'designated' :
          k === 0 && (lane === 'lane' || t.highway === 'busway')) {
        out.push({ dir, off: L.shift + side * (L.edge - (k+0.5)*L.width) });
      }
    }
  }
  return out;
}

export function busMarks(roads) {
  const strokes = [];
  for (const r of roads) for (const { dir,off } of busOffsets(r)) {
    for (const line of r.markSections) {
      const cum = cumLen(line), len = cum.at(-1);
      for (let s = 10; s <= len-10; s += 55) {
        const [x,z,u,v] = pointAt(line,cum,s), [,,a,b] = pointAt(line,cum,s-2), [,,c,d] = pointAt(line,cum,s+2);
        if (a*c + b*d < 0.99) continue;
        BUS.forEach((letter,i) => {
          const points = letter.map(([across,up]) => {
            const k = off + dir*((i-1)*0.68 + (across-0.5)*0.45), l = dir*(up-0.5)*3;
            return [x + u*l - v*k, z + v*l + u*k];
          });
          for (let j = 1; j < points.length; j++) strokes.push([...points[j-1],...points[j],0.14]);
        });
      }
    }
  }
  return strokes;
}

const ground = t => (!t.bridge || t.bridge === 'no') && (!t.tunnel || t.tunnel === 'no') && !Number(t.layer);

// Reuse the junction cuts for paint only. A crossing must not split a driving lane or change spawns.
export function clearCrossings(roads, points, cycles, roadAt) {
  const gaps = new Map();
  function leave([x,z], half) {
    const {drv,de} = roadAt(x,z);
    if (!drv || de > -0.5 || drv.r.tunnel || !ground(drv.r.t)) return;
    const r = drv.r, {along} = nearestOn({ pts:r.g, cum:r.distances },x,z);
    if (!gaps.has(r)) gaps.set(r,r.gaps.slice());
    gaps.get(r).push([along-half,along+half]);
  }
  for (const p of points) leave(p,1.85);
  for (const strip of cycles) leave(strip[strip.length>>1],1.35);
  return roads.map(r => {
    if (!gaps.has(r)) return r;
    const cut = gaps.get(r).sort((a,b) => a[0]-b[0]);
    return { ...r, markSections: outsideJunctions({ ...r, gaps:cut },0) };
  });
}

// Yellow kerb zigzags at mapped platforms, entirely within a marking section and clear of zebra stripes.
export function stopBays(stops, roadAt, crossings) {
  const bays = [], centres = [];
  for (const { point: [x,z] } of stops) {
    const { drv, de } = roadAt(x,z);
    if (!drv || de > 6 || drv.hw < 3 || !ground(drv.r.t) || drv.r.tunnel) continue;
    const side = Math.sign((z-drv.az)*drv.dx - (x-drv.ax)*drv.dz);
    if (!side || drv.r.bike?.sides[side > 0 ? 1 : 0] || drv.r.lanes.one * drv.r.lanes.side === -side) continue;
    for (const pts of drv.r.markSections) {
      const cum = cumLen(pts), { d,along } = nearestOn({pts,cum},x,z);
      if (d > drv.hw + 6 || along < 8 || along > cum.at(-1)-8) continue;
      const bay = [];
      for (let i = 0; i <= 10; i++) {
        const [px,pz,dx,dz] = pointAt(pts,cum,along-7.5+i*1.5), k = side*(drv.hw - (i%2 ? 2.35 : 0.63));
        bay.push([px-dz*k,pz+dx*k]);
      }
      if (crossings.some(([a,b]) => Math.hypot(a-x,b-z)<drv.hw+11) ||
          centres.some(([a,b]) => Math.hypot(a-bay[5][0],b-bay[5][1]) < 4)) break;
      centres.push(bay[5]); bays.push(bay); break;
    }
  }
  return bays;
}

// Only the pieces of a mapped cycle crossing actually over an at-grade carriageway.
export function cycleCrossings(paths, roadAt) {
  const lines = [];
  for (const { g,t,type } of paths) {
    if (type !== 'cycleway' || !ground(t) || !(t.cycleway === 'crossing' || t.crossing) ||
        /^(unmarked|no|informal)$/.test(t.crossing) || t['crossing:markings'] === 'no') continue;
    const pts = densify(g,0.5);
    let strip;
    for (let i = 1; i < pts.length; i++) {
      const [x,z] = pts[i-1], [u,v] = pts[i], { drv,de } = roadAt((x+u)/2,(z+v)/2);
      if (!drv || de >= -0.25 || drv.r.tunnel || !ground(drv.r.t) ||
          Math.abs((u-x)*drv.dx+(v-z)*drv.dz) >= 0.7*Math.sqrt(drv.l2)*Math.hypot(u-x,v-z)) { strip = null; continue; }
      if (!strip) { strip = [pts[i-1]]; lines.push(strip); }
      strip.push(pts[i]);
    }
  }
  return lines.filter(line => cumLen(line).at(-1) >= 2);
}
