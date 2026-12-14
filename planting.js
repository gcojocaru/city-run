// Low planting on the real map. Hedge runs have already been split at crossings by buildWalls.
// Generate in metres, with a separate seed per feature so the rest of the street stays put.
import { publicWay } from './public-spaces.js';
import { bbox, cumLen, pointAt, gkey, inPoly, seeded, signedArea } from './geom.js';

const EXCLUDE = ['water', 'paving', 'parking', 'pitch'];
export function planPlanting(hedges, polys, { roadAt, nearRail, inBuilding, areaAt, hit, half, yards = [], borders = [], paths = [], clear }, limit) {
  const plants = [], edge = half + 12;
  let attempts = 0;
  const full = () => plants.length >= limit || attempts >= 6 * limit;
  function add(x, z, width, h, kind, random, inside) {
    if (full() || Math.abs(x) > edge || Math.abs(z) > edge) return;
    attempts++;
    const r = width * 0.52, { ae, de, drv } = roadAt(x, z);
    if (ae < r || (drv?.r.walk && de < 2.2 + r) || nearRail(x, z) || hit(x, z, 0, r, r)) return;
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      const a = x + dx, b = z + dz;
      if ((inside && !inside(a, b)) || areaAt(a, b, EXCLUDE) || inBuilding(a, b, 0.4)) return;
    }
    plants.push({ x, z, width, h, kind, angle: random() * 2 * Math.PI, tint: random() });
  }
  for (const { g, height } of hedges) {
    if (full()) break;
    const random = seeded(g[0][0] * 1793 + g[0][1] * 527);
    // Keep the ends leafy, with continuous spacing across bends and short OSM segments.
    let next = 0.08;
    for (let i = 1; i < g.length && !full(); i++) {
      const [x, z] = g[i - 1], dx = g[i][0] - x, dz = g[i][1] - z;
      const len = Math.hypot(dx, dz);
      for (; next < len && !full(); next += 0.62) {
        const u = next / len;
        add(x + u * dx, z + u * dz, 1.14, height * (1.02 + random() * 0.12), 'hedge', random);
      }
      next -= len;
    }
    if (next < 0.36 && !full()) {
      const [x, z] = g.at(-1);
      add(x, z, 1.14, height * 1.08, 'hedge', random);
    }
  }
  // A low planted back to each seating group, with flowers at both ends.
  for (const { x,z,ux,uz,nx,nz } of borders) {
    if (plants.length >= limit*0.18) break;
    const random = seeded(x*127 + z*289);
    for (let j=-4; j<=4; j++) {
      const end = Math.abs(j) >= 3, offset = 0.97 + random()*0.09;
      add(x+ux*j*0.48+nx*offset,z+uz*j*0.48+nz*offset, end ? 0.54 : 0.82,
        (end ? 0.32 : 0.62)+random()*0.14, end ? 'flowers' : 'shrub', random);
    }
  }
  // Interrupted ribbons of low planting along broad pedestrian promenades.
  // Avoid trees, path junctions, seating and every mapped hard surface.
  const edgeBudget = Math.min(limit*0.28, plants.length+420);
  for (const path of paths) {
    if (plants.length >= edgeBudget || full()) break;
    if (path.type !== 'pedestrian' || path.hw < 2 || !publicWay(path)) continue;
    const cum = cumLen(path.g), random = seeded(path.g[0][0]*719 + path.g[0][1]*399);
    for (let d=6; d<cum.at(-1)-5 && plants.length<edgeBudget && !full(); d+=10+random()*4) {
      for (const side of [-1,1]) {
        const offset = side*(path.hw+0.91), count = 6+Math.floor(random()*6);
        for (let i=0; i<count && d+i*0.51 < cum.at(-1)-4; i++) {
          const [a,b,dx,dz] = pointAt(path.g,cum,d+i*0.51);
          const x = a-dz*offset, z = b+dx*offset;
          if (!clear(x,z) || roadAt(x,z).de < 3.2) continue;
          const flower = i < 2 || i > count-3;
          add(x,z,flower ? 0.63 : 0.89,(flower ? 0.29 : 0.43)+random()*0.12,flower ? 'flowers' : 'shrub',random);
        }
      }
    }
  }
  // Mapped beds get first choice within gardens. In larger parks follow the boundary in
  // short, irregular groups, leaving open stretches of lawn and the middle of the park free.
  const gardens = polys.filter(p => p.kind === 'park' && (p.t.leisure === 'park' || p.t.leisure === 'garden' || p.t.landuse === 'flowerbed'));
  const beds = gardens.filter(p => p.t.landuse === 'flowerbed');
  for (const p of [...beds, ...gardens.filter(p => p.t.landuse !== 'flowerbed')]) {
    if (full()) break;
    const { outer, holes = [] } = p, b = bbox(outer), random = seeded(p.id || b.x0 * 143 + b.z0);
    if (b.x0 > edge || b.x1 < -edge || b.z0 > edge || b.z1 < -edge) continue;
    const inside = (x, z) => inPoly(x, z, outer) && !holes.some(h => inPoly(x, z, h));
    if (p.t.landuse === 'flowerbed') {
      const x0 = Math.max(-edge, b.x0), z0 = Math.max(-edge, b.z0);
      const x1 = Math.min(edge, b.x1), z1 = Math.min(edge, b.z1);
      const step = Math.max(0.45, Math.sqrt((x1 - x0) * (z1 - z0) / 450));
      for (let x = x0 + 0.28; x < x1 && !full(); x += step)
        for (let z = z0 + 0.28; z < z1 && !full(); z += step)
          add(x + 0.08 * random(), z + 0.08 * random(), 0.52, 0.28 + 0.22 * random(), 'flowers', random, inside);
      continue;
    }
    const side = Math.sign(signedArea(outer)), garden = p.t.leisure === 'garden';
    for (let i = 0; i < outer.length && !full(); i++) {
      const [x, z] = outer[i], q = outer[(i + 1) % outer.length], dx = q[0] - x, dz = q[1] - z;
      const len = Math.hypot(dx, dz);
      if (len < 2 || Math.min(x, q[0]) > edge || Math.max(x, q[0]) < -edge || Math.min(z, q[1]) > edge || Math.max(z, q[1]) < -edge) continue;
      const ux = dx / len, uz = dz / len, centre = -x * ux - z * uz;
      for (let s = Math.max(1, centre - edge * 1.5) + random() * 2; s < Math.min(len, centre + edge * 1.5) && !full(); s += (garden ? 4 : 8) + random() * 7) {
        const flower = garden && random() < 0.45, n = 3 + Math.floor(random() * 5);
        for (let j = 0; j < n; j++) {
          const u = s + j * (flower ? 0.48 : 0.79), v = side * (0.85 + random() * 0.8);
          if (u > len) break;
          add(x + ux * u - uz * v, z + uz * u + ux * v, flower ? 0.62 : 1 + random() * 0.65,
            flower ? 0.35 + random() * 0.2 : 0.55 + random() * 0.75, flower ? 'flowers' : 'shrub', random, inside);
        }
      }
    }
  }
  // Low border planting in the unpaved setback of a house. Keep the approach to each door open.
  for (const { wall, doors, id } of yards) {
    if (full()) break;
    const random = seeded((id || wall.a[0]) * 53477 + 7);
    if (random() > 0.57 || wall.length > 45) continue;
    const flower = random() < 0.38;
    for (let s = 0.9 + random(); s < wall.length - 0.7 && !full(); s += 0.55 + random() * 0.28) {
      if (doors.some(d => Math.abs(d - s) < 1.55) || random() < 0.16) continue;
      const out = 0.58 + random() * 0.16;
      const x = wall.a[0] + wall.dx * s + wall.nx * out, z = wall.a[1] + wall.dz * s + wall.nz * out;
      add(x, z, 0.61 + random() * 0.31, 0.35 + random() * (flower ? 0.24 : 0.47), flower ? 'flowers' : 'shrub', random);
    }
  }
  return plants;
}

// Fit pavement openings to the actual crossfall, and scatter small tussocks
// in groups on soft ground. Neither changes the tree position or walk surface.
export function planLandscape(trees, plants, { roadAt, nearRail, areaAt, inBuilding, hit, rise, height, yards = [] }, limit) {
  const pits = [], grass = [];
  if (!limit) return { pits, grass };
  const occupied = new Map();
  let attempts = 0;
  function tuft(x, z, random) {
    if (grass.length >= limit || ++attempts > 5 * limit) return;
    const { ae, de, drv } = roadAt(x, z);
    const width = 0.29 + random() * 0.45, r = width * 0.52;
    if (ae < r || (drv?.r.walk && de < 2.2 + r) || rise(x, z) || areaAt(x, z, EXCLUDE) ||
        inBuilding(x, z, 0.15) || nearRail(x, z) || hit(x, z, 0, r, r)) return;
    grass.push({ x, z, kind: 'grass', width, h: 0.14 + random() * 0.22, angle: random() * Math.PI * 2, tint: random() });
  }
  // A few blades at the foot of shrubs, then irregular patches beside house walls.
  for (const p of plants) {
    if (grass.length >= limit * 0.4 || attempts > 2 * limit) break;
    const random = seeded(p.x * 8917 + p.z * 1171);
    for (let i = 0; i < 3; i++) {
      const a = p.angle + i * 2.4, r = p.width * (0.43 + random() * 0.29);
      tuft(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, random);
    }
  }
  for (const { wall, doors, id } of yards) {
    if (grass.length >= limit * 0.7 || attempts > 3 * limit) break;
    const random = seeded((id || wall.a[0]) * 89387 + 137);
    for (let d = 0.35; d < Math.min(48, wall.length) - 0.3; d += 0.33 + random() * 0.42) {
      if (doors.some(u => Math.abs(u - d) < 1.28) || random() < 0.42) continue;
      const out = 0.26 + 0.33 * random();
      tuft(wall.a[0] + wall.dx * d + wall.nx * out, wall.a[1] + wall.dz * d + wall.nz * out, random);
    }
  }
  for (const [x, z, size, , wide] of trees) {
    const { de, drv, ae } = roadAt(x, z);
    if (drv?.r.walk && de <= 2.2) {
      if (pits.length >= limit / 2 || drv.r.tunnel || (drv.r.t.bridge && drv.r.t.bridge !== 'no')) continue;
      const r = Math.min(0.84, 0.53 + 0.2 * size, ae - 0.12, 2.12 - de);
      if (r < Math.max(0.46, size * wide * 0.38) || hit(x, z, 0, r, r) || areaAt(x, z, ['water', 'pitch'])) continue;
      // Check the rim too. At a dropped kerb or a junction there may be no
      // continuous plane for an iron surround even with room in plan view.
      const y = height(x, z), dx = (height(x + r, z) - height(x - r, z)) / (2 * r);
      const dz = (height(x, z + r) - height(x, z - r)) / (2 * r);
      let fits = true;
      for (let i = 0; i < 8 && fits; i++) {
        const u = r * Math.cos(i * Math.PI / 4), v = r * Math.sin(i * Math.PI / 4);
        fits = Math.abs(height(x + u, z + v) - y - u * dx - v * dz) < 0.017 &&
          roadAt(x + u, z + v).ae > 0.06 && !inBuilding(x + u, z + v, 0.1);
      }
      if (!fits) continue;
      const ix = Math.floor(x / 2), iz = Math.floor(z / 2);
      for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
        const nearby = occupied.get(gkey(i, j));
        if (nearby?.some(p => Math.hypot(x - p.x, z - p.z) < r + p.width / 2)) fits = false;
      }
      if (!fits) continue;
      const pit = { x, z, dx, dz, width: 2 * r, kind: 'grate' };
      const k = gkey(ix, iz);
      if (!occupied.has(k)) occupied.set(k, []);
      occupied.get(k).push(pit);
      pits.push(pit);
    } else if (grass.length < limit && attempts < 5 * limit && ae > 0.6 && de < 22) {
      const random = seeded(x * 821 + z * 3109);
      for (let i = 0; i < 7; i++) {
        const a = random() * Math.PI * 2, r = size * wide * 0.3 + random() * 0.86;
        tuft(x + Math.sin(a) * r, z + Math.cos(a) * r, random);
      }
    }
  }
  return { pits, grass };
}
