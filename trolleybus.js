// Directed contact lines on traffic's kerb lanes. The same sampled wires feed the static mesh and the moving shoes.
import { cumLen, pointAt, runs, densify, bbox, pointGrid } from './geom.js';
import { nearestOn, turn } from './traffic.js';

function wire(e) {
  const t = e.r.t, tag = t.trolley_wire;
  if (Number(t.layer) || e.r.tunnel || (t.bridge && t.bridge !== 'no') || (t.tunnel && t.tunnel !== 'no') ||
      t.junction === 'roundabout' || t.trolleybus === 'no' || t.bus === 'no') return -1;
  if (!tag) return 0;
  return tag === 'yes' || tag === 'both' || tag === (e.ends[1] > 0 ? 'forward' : 'backward') ? 1 : -1;
}

// Follow only continuous streets, including the curved path through each junction. Never fill a gap in tagged wires.
function corridors(edges, half) {
  const unused = new Set(edges), paths = [];
  function next(e, back) {
    let pick, best = 0.82;
    for (const f of back ? e.from.ins : e.to.outs) {
      if (!unused.has(f) || wire(f) !== wire(e) || (!wire(e) && f.r !== e.r && !(e.r.name && e.r.name === f.r.name))) continue;
      const [x, z] = back ? f.dirB : e.dirB, [u, v] = back ? e.dirA : f.dirA;
      if (x*u + z*v > best) { best = x*u + z*v; pick = f; }
    }
    if (pick) unused.delete(pick);
    return pick;
  }
  for (const start of edges) {
    if (!unused.delete(start)) continue;
    const chain = [start];
    for (let e = next(start, true); e; e = next(e, true)) chain.unshift(e);
    for (let e = next(start, false); e; e = next(e, false)) chain.push(e);
    const line = [];
    for (const [i, e] of chain.entries()) {
      if (i) line.push(...turn(chain[i-1], 0, e, 0).pts.slice(1,-1));
      line.push(...e.lanes[0].pts);
    }
    const inside = (x,z) => Math.max(Math.abs(x),Math.abs(z)) < half;
    for (const pts of runs(densify(line, 12), inside)) {
      const cum = cumLen(pts), L = cum.at(-1);
      if (L > 15) paths.push({ pts, cum, L, bounds:bbox(pts), side:start.side, wired: !!wire(start), calls: [], street: start.r.name });
    }
  }
  return paths;
}

export function trolleyLines(graph, stops, country) {
  // Simplified maps can retain stop platforms but lose all transport tags. Require multiple spaced stops
  // on the same side of a named arterial. Elsewhere require explicit electrical evidence.
  const infer = country === 'MD' && !graph.edges.some(e => e.r.t.trolley_wire) && !stops.some(s => s.t.trolleybus);
  const platforms = stops.filter(s => s.t.trolleybus !== 'no');
  const tagged = platforms.some(s => s.t.trolleybus === 'yes');
  const edges = graph.edges.filter(e => wire(e) > 0 || (!wire(e) && (tagged || (infer && platforms.length >= 3 &&
    e.r.name && /^(primary|secondary)$/.test(e.r.type) && e.r.lanes.total >= (e.r.lanes.one ? 2 : 4)))));
  const paths = corridors(edges, graph.half);
  for (const { point: [x,z], t } of platforms) {
    let match, call, best = 10;
    for (const path of paths) {
      const {x0,x1,z0,z1} = path.bounds;
      if (x < x0-best || x > x1+best || z < z0-best || z > z1+best) continue;
      const { d, along } = nearestOn(path, x, z);
      if (d >= best) continue;
      const [a,b,u,v] = pointAt(path.pts,path.cum,along);
      // A platform on the opposite kerb must not board this direction on a narrow street.
      if (path.side * ((z-b)*u - (x-a)*v) < -2) continue;
      best = d; match = path; call = { along, t };
    }
    if (match) match.calls.push(call);
  }
  const lines = [];
  for (const { pts:g, cum, L, calls, wired, street } of paths) {
    calls.sort((a,b) => a.along - b.along);
    const electric = calls.some(c => c.t.trolleybus === 'yes');
    const stops = [];
    for (const { along } of calls) if (!stops.length || along - stops.at(-1) > 40) stops.push(along);
    if (!wired && !(electric && stops.length >= 2) && !(infer && stops.length >= 3 && stops.at(-1) - stops[0] >= 350)) continue;
    const service = stops.length > 0 && L > 75;
    if (service && L - stops.at(-1) > 20) stops.push(L);
    lines.push({ kind:'trolleybus', colour:'#1766ae', destination: calls.at(-1)?.t.name || street,
      g, cum, L, stops, wired, service, seed: Math.min(0.82, L / 1400) });
  }
  return lines.sort((a,b) => b.service - a.service || b.L - a.L).slice(0, 12);
}

export const GAUGE = 0.62;
export function contactWire(line, lamps, height, reserve) {
  const path = { pts: line.g, cum: line.cum }, supports = [];
  // Pre-filter against points at most 12 m apart before projecting onto the full polyline.
  const near = pointGrid(densify(line.g,12).map(([x,z]) => [x,z,16,0,1]),16);
  for (const [x,z,,,level,wall,scale=1] of lamps) {
    if (wall || scale < 0.95 || level || !near.near(x,z,0)) continue;
    const { along, d } = nearestOn(path,x,z);
    if (d < 13) supports.push({ along, d, x, z });
  }
  // Prefer short brackets from the near kerb. Only use a distant lamp in a gap.
  const anchors = [];
  for (const p of supports.sort((a,b) => a.d-b.d)) if (!anchors.some(q => Math.abs(q.along-p.along)<18)) anchors.push(p);
  // No lamp near the end of a line or across a long gap. Try a clear kerb site for a dedicated pole.
  if (reserve) {
    const n = Math.ceil(line.L/28);
    for (let i = 0; i <= n; i++) {
      const along = line.L*i/n;
      if (anchors.some(p => Math.abs(p.along-along)<18)) continue;
      const [x,z,dx,dz] = pointAt(line.g,line.cum,along);
      for (const off of [2.8,3.6,4.8,5.8,-2.8,-4.8,-6.5,-8.5]) {
        const a = x-dz*off, b = z+dx*off;
        if (!reserve(a,b)) continue;
        anchors.push({along,x:a,z:b,pole:true});
        break;
      }
    }
  }
  const samples = [], ends = [...new Set([...anchors.map(p => p.along), line.L])].sort((a,b) => a-b);
  let start = 0;
  for (const end of ends) {
    if (end === start) continue;
    const n = Math.max(1, Math.ceil((end-start)/5));
    for (let i = samples.length ? 1 : 0; i <= n; i++) {
      const t = i/n, s = start + (end-start)*t;
      const [x,z,dx,dz] = pointAt(line.g,line.cum,s);
      const y = height(x,z) + 5.85 - 0.4*t*(1-t);
      samples.push({ s, pair: [-GAUGE/2, GAUGE/2].map(o => [x-dz*o, y, z+dx*o]) });
    }
    start = end;
  }
  return { samples, anchors };
}

export function contactAt({ samples }, s) {
  let lo = 0, hi = samples.length-1;
  while (hi-lo > 1) {
    const mid = (lo+hi)>>1;
    if (samples[mid].s < s) lo = mid; else hi = mid;
  }
  const a = samples[lo], b = samples[hi], t = Math.max(0,Math.min(1,(s-a.s)/(b.s-a.s || 1)));
  return a.pair.map((p,i) => p.map((v,j) => v + t*(b.pair[i][j]-v)));
}
