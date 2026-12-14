// Inferred planting and furniture follow mapped streets and paths. Use one
// spacing grid per feature type so mapped features always get first choice.
import { cumLen, pointAt, gkey } from './geom.js';
import { leafSeason, treeAt, treeShape } from './tree-kinds.js';

function spacing(distance, points) {
  const grid = new Map(), cell = n => Math.floor(n / distance);
  function put(x,z) {
    const key = gkey(cell(x),cell(z));
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push([x,z]);
  }
  for (const [x,z] of points) put(x,z);
  return (x,z) => {
    const ix = cell(x), iz = cell(z);
    for (let i=ix-1; i<=ix+1; i++) for (let j=iz-1; j<=iz+1; j++)
      if (grid.get(gkey(i,j))?.some(([a,b]) => (x-a)**2 + (z-b)**2 < distance**2)) return false;
    put(x,z);
    return true;
  };
}

export function publicWay({ t, tunnel }) {
  return !tunnel && (!t.bridge || t.bridge === 'no') && (!t.tunnel || t.tunnel === 'no') &&
    !(+t.layer) && !['private','no'].includes(t.access) && t.foot !== 'no' && t.indoor !== 'yes';
}

// Prioritize pedestrian streets. Set the rows back beyond the walking
// surface, leaving intersections and corners open.
export function avenueTrees(trees, roads, paths, { clear, areaAt, inBuilding, roadAt, half, lat, furniture }, limit) {
  const reserve = spacing(6.5, [...trees, ...furniture.map(o => o.point)]);
  const season = leafSeason(lat), shape = treeShape({ genus: 'Tilia' }, lat);
  let n = 0;
  for (const r of [...paths, ...roads]) {
    const walk = r.type === 'pedestrian';
    if (!(walk || (r.walk && ['primary','secondary','tertiary'].includes(r.type))) || !publicWay(r)) continue;
    const cum = cumLen(r.g), len = cum.at(-1), step = walk ? 10 : 13;
    for (let d = 9; d < len - 8; d += step) {
      if (n >= limit) return;
      const [a,b,ux,uz] = pointAt(r.g,cum,d);
      if (Math.max(Math.abs(a),Math.abs(b)) > half + 12) continue;
      for (const side of [1,-1]) {
        const off = side * (r.hw + (walk ? 1.35 : 3.45));
        const x = a - uz*off, z = b + ux*off;
        if (Math.max(Math.abs(x),Math.abs(z)) > half || !clear(x,z) ||
            areaAt(x,z,['parking','paving','water','pitch'])) continue;
        const { ae, de } = roadAt(x,z);
        if (ae < 0.9 || de < 3 || (walk && de < 5)) continue;
        if ([[3,0],[-3,0],[0,3],[0,-3]].some(([dx,dz]) => inBuilding(x+dx,z+dz,3))) continue;
        if (!reserve(x,z)) continue;
        trees.push(treeAt(x,z,shape,season,0.88 + 0.18 * Math.sin(x*11 + z*5)));
        if (++n >= limit) return;
      }
    }
  }
}

// Face the seats toward the walk. Keep both ends clear, including the
// space for a bin, and save the back edge for a low planted border.
export function pathSeats(paths, objects, { areaAt, clear, add, half, height }, limit) {
  const beds = [], reserve = spacing(22, objects.filter(o => o.kind === 'bench').map(o => [o.x,o.z]));
  for (const r of paths) {
    const promenade = r.type === 'pedestrian';
    if ((!promenade && r.type !== 'footway') || !publicWay(r) || r.t.footway === 'crossing') continue;
    const cum = cumLen(r.g), len = cum.at(-1);
    for (let d = 14, i = 0; d < len-8; d += promenade ? 26 : 41, i++) {
      if (beds.length >= limit) return beds;
      const [a,b,ux,uz] = pointAt(r.g,cum,d);
      if (Math.max(Math.abs(a),Math.abs(b)) > half + 5) continue;
      const first = i % 2 ? -1 : 1;
      for (const side of [first,-first]) {
        const nx = -uz*side, nz = ux*side, x = a + nx*(r.hw+1), z = b + nz*(r.hw+1);
        const h = Math.atan2(-uz,ux) + (side < 0 ? Math.PI : 0);
        const fits = (u,v) => {
          const px = x + ux*u + nx*v, pz = z + uz*u + nz*v;
          return (promenade || areaAt(px,pz,['garden'])) && !areaAt(px,pz,['parking','pitch','water']) &&
            clear(px,pz) && Math.abs(height(px,pz) - height(x,z)) < 0.08;
        };
        if (![0,1,-1].every(u => fits(u,-0.36) && fits(u,0.36)) || !reserve(x,z)) continue;
        if (!add({ kind:'bench', x,z,h })) continue;
        if (fits(1.65,0) && fits(1.92,0)) add({ kind:'bin', x:x+ux*1.65, z:z+uz*1.65, h });
        beds.push({x,z,ux,uz,nx,nz});
        break;
      }
    }
  }
  return beds;
}
