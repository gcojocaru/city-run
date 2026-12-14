// Inferred street fittings, separate from the map's traffic rules. Cabinet
// doors face the curb. Each pole must carry a span to another clear site.
import { cumLen, pointAt, gkey } from './geom.js';

const eligible = r => r.walk && !r.tunnel && (!r.t.tunnel || r.t.tunnel === 'no') && (!r.t.bridge || r.t.bridge === 'no') && !Number(r.t.layer || 0) && !r.t.junction;
const base = (x,z,dx,dz,side,offset) => ({
  x: x-dz*side*offset, z: z+dx*side*offset, nx: dz*side, nz: -dx*side, h: Math.atan2(-dz,dx)
});

export function planUtilities(roads, controlled, { free, hit, reserve, height, inBuilding, signs, crossings, half }, limit) {
  const poles = [], cabinets = [], spans = [], posts = [], obstacles = new Map();
  if (!limit) return { poles, cabinets, spans, posts };
  const key = (x,z) => gkey(Math.floor(x/6),Math.floor(z/6));
  for (const {x,z} of [...signs, ...crossings.map(([x,z]) => ({x,z}))]) {
    const k = key(x,z);
    if (!obstacles.has(k)) obstacles.set(k,[]);
    obstacles.get(k).push([x,z]);
  }
  function clear(p, radius) {
    const {x,z,h} = p;
    if (Math.max(Math.abs(x),Math.abs(z)) > half || !free(x,z) || hit(x,z,h,radius,radius)) return false;
    for (let i=-1; i<=1; i++) for (let j=-1; j<=1; j++)
      if (obstacles.get(key(x+i*6,z+j*6))?.some(([u,v]) => Math.hypot(x-u,z-v)<2.2)) return false;
    p.y = height(x,z)+0.045;
    return true;
  }
  function cabinet(arms) {
    for (const a of arms) {
      const r = a.road;
      if (!eligible(r)) continue;
      const [x,z] = r.g[a.i];
      for (const d of [a.clear+4, a.clear+7, a.clear+11]) for (const side of [-1,1]) {
        if (d+1 >= a.available) continue;
        const p = base(x+d*a.dx,z+d*a.dz,a.dx,a.dz,side,r.hw+1.78);
        if (!clear(p,0.83)) continue;
        const ends = [-0.46,0.46].map(u=>[p.x+a.dx*u,p.z+a.dz*u]);
        if (!ends.every(([u,v]) => free(u,v) && Math.abs(height(u,v)+0.045-p.y)<0.09)) continue;
        cabinets.push(p);
        reserve({...p,kind:'cabinet'},0.49,0.28);
        posts.push([p.x,p.z,0.5,0,1.45]);
        return;
      }
    }
  }
  for (const arms of controlled) {
    if (cabinets.length >= limit/3) break;
    cabinet(arms);
  }
  function spanFits(a,b) {
    const d = Math.hypot(a.x-b.x,a.z-b.z);
    if (d<14 || d>44 || a.nx*b.nx+a.nz*b.nz<0.93) return false;
    for (let i=1;i<10;i++) {
      const t=i/10, x=a.x+(b.x-a.x)*t, z=a.z+(b.z-a.z)*t;
      if (height(x,z) > a.y+(b.y-a.y)*t+1.2) return false;
      for (const off of [-1,0,1]) if (inBuilding(x+a.nx*off,z+a.nz*off,7.5)) return false;
    }
    return true;
  }
  function install(p) {
    poles.push(p);
    reserve({...p,kind:'pole'},0.14,0.14);
    posts.push([p.x,p.z,0.14,0,8.8]);
  }
  for (const r of roads) {
    if (poles.length+2 > limit) break;
    if (!eligible(r) || !['residential','unclassified'].includes(r.type) || r.hw>5 || r.t.power === 'underground') continue;
    for (const line of r.markSections) {
      const distances = cumLen(line), length = distances.at(-1);
      if (length < 40) continue;
      const count = Math.max(1, Math.round((length-13)/32));
      for (const side of [1,-1]) {
        let last = null, linked = false, made = false;
        for (let i=0;i<=count && poles.length+2<=limit;i++) {
          const s = 6.5 + i*(length-13)/count;
          let p;
          for (const delta of [0,2,-2,4,-4]) {
            const candidate = base(...pointAt(line,distances,s+delta),side,r.hw+0.55);
            if (clear(candidate,0.65)) { p=candidate; break; }
          }
          if (p && last && spanFits(last,p)) {
            if (!linked) install(last);
            install(p);
            spans.push([last,p]); made = linked = true;
          } else linked=false;
          last=p;
        }
        if (made) break;
      }
    }
  }
  return { poles, cabinets, spans, posts };
}

// The end points coincide with the insulators. Sag is greatest at midspan.
export function wirePoint(a,b,offset,t) {
  const sag = Math.min(0.92,Math.hypot(a.x-b.x,a.z-b.z)*0.022);
  return [a.x+a.nx*offset+(b.x-a.x+(b.nx-a.nx)*offset)*t,
    a.y+8.59+(b.y-a.y)*t-4*t*(1-t)*sag,
    a.z+a.nz*offset+(b.z-a.z+(b.nz-a.nz)*offset)*t];
}
