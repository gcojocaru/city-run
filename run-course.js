// Pick a circuit near the chosen map pin from the same walkways used by pedestrians.
// If the network is open, return along a connected stretch instead of drawing a shortcut.
import { cumLen, pointAt, trimLine, densify } from './geom.js';
import { nearestOn } from './traffic.js';
import { pathLayer } from './road-layout.js';

// What a foot lands on along a way (a street or path from the world's roadAt): 'grass', 'dirt' (gravel, earth, an
// unpaved path) or 'paved', as the world draws its surface (pathLayer); a street's sidewalk is paved.
export const footing = way => !way || way.drive ? 'paved' : way.t?.surface === 'grass' ? 'grass' : pathLayer(way.type, way.t?.surface);

function other(e,n) { return e.a === n ? e.b : e.a; }
function extendLine(points, path) {
  for (const p of path) {
    const last = points.at(-1);
    if (!last || Math.hypot(p[0]-last[0], p[1]-last[1]) > 0.001) points.push(p);
  }
}
function append(points, edge, from) { extendLine(points, from === edge.a ? edge.pts : edge.pts.slice().reverse()); }

// A bounded shortest path back to the start, omitting the first edge. Penalise road crossings.
function returnPath(first, allowed) {
  const queue = [{ node:first.b, cost:0 }], best = new Map([[first.b,0]]), via = new Map();
  while (queue.length) {
    let k = 0;
    for (let i=1; i<queue.length; i++) if (queue[i].cost < queue[k].cost) k = i;
    const { node, cost } = queue.splice(k,1)[0];
    if (cost !== best.get(node)) continue;
    if (node === first.a) {
      const path = [];
      for (let n = node; n !== first.b;) {
        const edge = via.get(n);
        path.push(edge); n = other(edge,n);
      }
      return path.reverse();
    }
    for (const edge of node.edges) {
      if (edge === first || !allowed.has(edge)) continue;
      const n = other(edge,node), d = cost + edge.len + (edge.cross ? 65 : 0);
      if (d > 1800 || best.get(n) <= d) continue;
      best.set(n,d); via.set(n,edge); queue.push({node:n,cost:d});
    }
  }
  return null;
}

function course(pts, loop) {
  const cum = cumLen(pts), length = cum.at(-1);
  // Include the shape, start and direction so a regenerated course gets its own record.
  let hash = 2166136261;
  for (const p of pts) for (const n of p) hash = Math.imul(hash ^ Math.round(n*10),16777619);
  return { pts,cum,length,loop,id:(hash>>>0).toString(36) };
}

// The walkways a course may use: inside the region, clear of buildings and water (clear).
export function walkable(walks, half, clear = () => true) {
  const allowed = new Set();
  for (const e of walks.edges) {
    if (e.dead || e.len < 0.01 || e.pts.some(([x,z]) => Math.max(Math.abs(x),Math.abs(z)) > half-4)) continue;
    if (densify(e.pts,2).every(([x,z]) => clear(x,z))) allowed.add(e);
  }
  return allowed;
}

export function runningCourse(walks, pin, half, clear = () => true) {
  const allowed = walkable(walks,half,clear), starts = [];
  for (const e of allowed) if (!e.cross && e.len >= 8) starts.push({edge:e, ...nearestOn(e,pin.x,pin.z)});
  starts.sort((a,b) => a.d-b.d);
  let choice, score = Infinity, backup, fallback = Infinity;
  for (const {edge,d,along} of starts.slice(0,48)) {
    const back = returnPath(edge,allowed);
    if (back) {
      const route = [edge,...back], length = route.reduce((s,e)=>s+e.len,0);
      const cost = d + 0.18*Math.abs(length-400) + 50*route.filter(e=>e.cross).length;
      if (length >= 120 && cost < score) {
        const pts = [];
        let n = edge.a;
        for (const e of route) { append(pts,e,n); n = other(e,n); }
        const start = Math.max(3, Math.min(edge.len-3,along));
        choice = course([...trimLine(pts,start,0),...trimLine(pts,0,length-start).slice(1)], true);
        score = cost;
      }
    }
    // Extend an open path in both directions, preferring the straightest continuation.
    const seen = new Set([edge.a,edge.b]);
    function extend(at,prev) {
      const points = [[at.x,at.z]];
      for (let distance=0; distance<400;) {
        const dx = at.x-prev.x, dz = at.z-prev.z;
        let pick, high = -Infinity;
        for (const e of at.edges) {
          const n = other(e,at);
          if (!allowed.has(e) || seen.has(n) || e.cross) continue;
          const rank = ((n.x-at.x)*dx+(n.z-at.z)*dz)/e.len;
          if (rank > high) { high = rank; pick = e; }
        }
        if (!pick) break;
        append(points,pick,at);
        distance += pick.len; prev = at; at = other(pick,at); seen.add(at);
      }
      return points;
    }
    const open = extend(edge.a,edge.b).reverse();
    append(open,edge,edge.a);
    open.push(...extend(edge.b,edge.a).slice(1));
    const span = cumLen(open).at(-1), rank = d - Math.min(250,span);
    if (span >= 35 && rank < fallback) {
      backup = course([...open,...open.slice(0,-1).reverse()],false); fallback = rank;
    }
  }
  return choice ?? backup ?? null;
}

// ---- Courses the runner draws: tapped points joined by the shortest way along the walkways ----
export const SNAP = 40;    // a tap further than this from any walkway is refused
export const MIN_COURSE = 50;

// The walkway point nearest a tap: { edge, along, d, x, z }, or null when none is within reach (at most SNAP).
export function snapTap(allowed, x, z, reach = SNAP) {
  let best = null;
  for (const e of allowed) {
    if (e.cross) continue; // a course starts and turns on a walkway, not in the road
    const n = nearestOn(e,x,z);
    if (n.d < Math.min(reach,SNAP) && (!best || n.d < best.d)) best = { edge:e, along:n.along, d:n.d };
  }
  if (!best) return null;
  const [px,pz] = pointAt(best.edge.pts,best.edge.cum,best.along);
  return { ...best, x:px, z:pz };
}

// The edge's points from s to t metres along it, in that order.
function piece(e, s, t) {
  const lo = Math.min(s,t), hi = Math.max(s,t), pts = trimLine(e.pts,lo,e.len-hi);
  return s <= t ? pts : pts.reverse();
}

// What running an edge from s to t metres along it costs: its length, twice over any part the course already ran
// (used: edge → [[from, to], …]), so a loop comes back another way where there is one.
function runCost(used, e, s, t) {
  const lo = Math.min(s,t), hi = Math.max(s,t);
  return hi-lo + (used.get(e) ?? []).reduce((sum,[a,b]) => sum+Math.max(0,Math.min(hi,b)-Math.max(lo,a)),0);
}
function mark(used, e, s, t) {
  if (!used.has(e)) used.set(e,[]);
  used.get(e).push([Math.min(s,t),Math.max(s,t)]);
}

// The shortest walk from one snapped point to another over the allowed edges (crossings cost a little more, see runCost
// for used), as points, or null when they aren't connected. Marks what it runs in used. Two points on one edge are
// joined along it, or round the rest of the network (or of the edge itself, a closed way) when that costs less.
export function legPath(allowed, from, to, used = new Map()) {
  const one = from.edge, last = to.edge, same = one === last, closed = one.a === one.b;
  let total = same ? runCost(used,one,from.along,to.along) : Infinity, end = null;
  // Leave the first edge by either end (out: the end left by), arrive on the last by either (into: the end come in by).
  const best = new Map(), via = new Map(), out = new Map(), into = new Map(), queue = [];
  const seed = (n,cost,at) => { if (!(best.get(n) <= cost)) { best.set(n,cost); via.set(n,null); out.set(n,at); queue.push({node:n,cost}); } };
  seed(one.a,runCost(used,one,from.along,0),0); seed(one.b,runCost(used,one,from.along,one.len),one.len);
  const goal = (n,cost,at) => { if (!(into.get(n)?.cost <= cost)) into.set(n,{cost,at}); };
  goal(last.a,runCost(used,last,0,to.along),0); goal(last.b,runCost(used,last,last.len,to.along),last.len);
  while (queue.length) {
    let k = 0;
    for (let i=1; i<queue.length; i++) if (queue[i].cost < queue[k].cost) k = i;
    const { node, cost } = queue.splice(k,1)[0];
    if (cost !== best.get(node) || cost >= total) continue;
    // On one edge, arriving straight back at the end just left is only a way round when the edge is closed.
    const g = into.get(node);
    if (g && cost+g.cost < total && (!same || closed || via.get(node))) { total = cost+g.cost; end = node; }
    for (const edge of node.edges) {
      if (edge === one || edge === last || !allowed.has(edge)) continue;
      const n = other(edge,node), d = cost + runCost(used,edge,0,edge.len) + (edge.cross ? 15 : 0);
      if (best.get(n) <= d) continue;
      best.set(n,d); via.set(n,edge); queue.push({node:n,cost:d});
    }
  }
  if (!end) {
    if (!same) return null;
    mark(used,one,from.along,to.along);
    return piece(one,from.along,to.along);
  }
  const edges = [];
  let n = end;
  for (let e; (e = via.get(n));) { edges.push(e); n = other(e,n); }
  edges.reverse();
  const pts = piece(one,from.along,out.get(n));
  mark(used,one,from.along,out.get(n));
  for (const e of edges) { append(pts,e,n); mark(used,e,0,e.len); n = other(e,n); }
  extendLine(pts,piece(last,into.get(end).at,to.along));
  mark(used,last,into.get(end).at,to.along);
  return pts;
}

// A course through the taps ([[x, z], …]) in order: back to the first when loop, else out and back. Each tap snaps to
// its walkway; null when fewer than two taps snap and join, or the course is under MIN_COURSE.
export function drawnCourse(allowed, taps, loop) {
  const snapped = taps.map(([x,z]) => snapTap(allowed,x,z));
  if (snapped.length < 2 || snapped.some(p => !p)) return null;
  const stops = loop ? [...snapped,snapped[0]] : snapped, pts = [], used = new Map();
  for (let i=1; i<stops.length; i++) {
    const leg = legPath(allowed,stops[i-1],stops[i],used);
    if (!leg) return null;
    extendLine(pts,leg);
  }
  if (pts.length < 2 || cumLen(pts).at(-1) < (loop ? MIN_COURSE : MIN_COURSE/2)) return null;
  return course(loop ? pts : [...pts,...pts.slice(0,-1).reverse()],loop);
}

export function coursePoint(route, distance) {
  const { pts, cum, length } = route;
  const s = ((distance % length) + length) % length;
  return pointAt(pts,cum,s);
}

// The grade is read over SPAN metres each way, so a kerb's 15 cm or a kink in the terrain grid isn't a hill.
export const SPAN = 8;
export function coursePose(route, distance, height) {
  const [x,z,tx,tz] = coursePoint(route,distance);
  const [ax,az] = coursePoint(route,distance-1), [bx,bz] = coursePoint(route,distance+1);
  const len = Math.hypot(bx-ax,bz-az);
  const [px,pz] = coursePoint(route,distance-SPAN), [qx,qz] = coursePoint(route,distance+SPAN);
  return { x,z,y:height(x,z),dx:len<0.05?tx:(bx-ax)/len,dz:len<0.05?tz:(bz-az)/len,
    grade:Math.max(-0.25,Math.min(0.25,(height(qx,qz)-height(px,pz))/(2*SPAN))) };
}

// ---- Saved courses: [{ name, taps: [[x, z], …], loop }] per place, newest first ----
export const MAX_ROUTES = 8;
const finite = v => Number.isFinite(v) && Math.abs(v) < 1e5;

// The saved courses in a stored value, dropping anything malformed.
export function readRoutes(value) {
  if (!Array.isArray(value)) return [];
  return value.filter(r => r && typeof r.name === 'string' && Array.isArray(r.taps) && r.taps.length >= 2 &&
    r.taps.every(t => Array.isArray(t) && t.length === 2 && t.every(finite)))
    .map(r => ({ name:r.name.slice(0,40), taps:r.taps.map(([x,z]) => [x,z]), loop:!!r.loop })).slice(0,MAX_ROUTES);
}

// The list with route saved: in place of the one at index (an edit), else first, keeping at most MAX_ROUTES.
// Taps are kept to the decimetre. A new route gets the first free name "Route n".
export function keepRoute(list, route, index = -1) {
  const taps = route.taps.map(([x,z]) => [Math.round(x*10)/10,Math.round(z*10)/10]);
  if (index >= 0 && index < list.length) return list.map((r,i) => i === index ? { ...r, taps, loop:!!route.loop } : r);
  let n = 1;
  while (list.some(r => r.name === 'Route '+n)) n++;
  return [{ name:route.name || 'Route '+n, taps, loop:!!route.loop }, ...list].slice(0,MAX_ROUTES);
}

export function dropRoute(list, index) { return list.filter((_,i) => i !== index); }
