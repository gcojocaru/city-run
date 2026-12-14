// Local surface detail in map metres. One RGBA texel holds contact shade, wheel wear,
// roadside dirt and water at drain outlets. Stamp the strongest contribution at each
// point, so a join between way segments doesn't double the strength of a track.
import { gkey, offsetLine } from './geom.js';

export const DETAIL_HALF = 64;
const CELL = 32, CONTACT = 0, TRACK = 1, DUST = 2, WATER = 3;
export function groundDetail({ blds, trees, plants, lamps, objects, feet, roads }, density) {
  const bins = new Map(), n = 2 * DETAIL_HALF * density, data = new Uint8Array(n * n * 4);
  function stroke(channel, a, b, radius, strength = 1) {
    const [x, z] = a, dx = b[0] - x, dz = b[1] - z;
    // Bound both the number of cells touched by a diagonal and its raster bounds.
    if (Math.max(Math.abs(dx), Math.abs(dz)) > 12) {
      const mid = [x + dx / 2, z + dz / 2];
      stroke(channel, a, mid, radius, strength);
      stroke(channel, mid, b, radius, strength);
      return;
    }
    const s = { x, z, dx, dz, inv: 1 / (dx * dx + dz * dz || 1), radius, channel, strength };
    const k = gkey(Math.floor(x / CELL), Math.floor(z / CELL));
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(s);
  }
  function line(channel, points, r, strength) {
    for (let i = 1; i < points.length; i++) stroke(channel, points[i - 1], points[i], r, strength);
  }
  const spot = (x, z, r, weight) => stroke(CONTACT, [x, z], [x, z], r, weight);
  for (const b of blds) if (!Number.isFinite(b.minH)) {
    for (const ring of [b.ring, ...b.holes]) {
      line(CONTACT, ring, 0.94, 0.88);
      stroke(CONTACT, ring.at(-1), ring[0], 0.94, 0.88);
    }
  }
  for (const [x, z, size] of trees) {
    spot(x, z, Math.min(4, size * 2.8), 0.35);
    spot(x, z, Math.min(1.4, size * 0.86), 1);
  }
  for (const p of plants) spot(p.x, p.z, p.width * 0.8, 0.74);
  for (const [x, z, , , deck, wall] of lamps) if (!deck && !wall) spot(x, z, 0.53, 0.92);
  for (const o of objects) {
    if (o.kind === 'bench' || o.kind === 'bin' || o.kind === 'bollard') spot(o.x, o.z, o.kind === 'bench' ? 1.12 : 0.55, 0.72);
  }
  for (const { kind, x, z, ux, uz, nx, nz, w, d } of feet) {
    if (kind === 'outlet') stroke(WATER, [x, z], [x + nx * 0.42, z + nz * 0.42], 0.52);
    else stroke(CONTACT, [x - ux * w / 2, z - uz * w / 2], [x + ux * w / 2, z + uz * w / 2], d / 2 + 0.44);
  }
  for (const { markSections, hw, lanes, walk, surface } of roads) {
    const { edge, shift, width, total } = lanes;
    for (const section of markSections) {
      for (const side of [-1, 1]) {
        const kerb = offsetLine(section, hw * side);
        if (walk) line(CONTACT, kerb, 0.33, 0.56);
        if (surface.layer !== 'road') continue;
        line(DUST, kerb, walk ? 0.98 : 1.34);
        if (width < 2) continue;
        for (let i = 0; i < total; i++) {
          const centre = shift - edge + (i + 0.5) * width;
          line(TRACK, offsetLine(section, centre + side * Math.min(0.77, width * 0.29)), 0.57);
        }
      }
    }
  }

  // Overlap in new pixel coordinates. Preserve the previous samples on normal
  // drives, and rebuild from scratch on large jumps such as a reset or teleport.
  let x0, x1, z0, z1;
  function shift(dx, dz) {
    x0 = Math.max(0, -dx); x1 = Math.min(n, n - dx);
    z0 = Math.max(0, -dz); z1 = Math.min(n, n - dz);
    if (x1 <= x0 || z1 <= z0) { data.fill(0); return; }
    const offset = (dz * n + dx) * 4;
    data.copyWithin(Math.max(0, -offset), Math.max(0, offset));
    data.fill(0, 0, z0 * n * 4);
    data.fill(0, z1 * n * 4);
    for (let j = z0; j < z1; j++) {
      if (x0) data.fill(0, j * n * 4, (j * n + x0) * 4);
      if (x1 < n) data.fill(0, (j * n + x1) * 4, (j + 1) * n * 4);
    }
  }

  function stamp({ x, z, dx, dz, inv, radius, channel, strength }, left, top) {
    const col = (x - left) * density - 0.5, row = (z - top) * density - 0.5, r = radius * density;
    const i0 = Math.max(0, Math.ceil(col + Math.min(0, dx * density) - r));
    const i1 = Math.min(n - 1, Math.floor(col + Math.max(0, dx * density) + r));
    const j0 = Math.max(0, Math.ceil(row + Math.min(0, dz * density) - r));
    const j1 = Math.min(n - 1, Math.floor(row + Math.max(0, dz * density) + r));
    if (i0 >= x0 && i1 < x1 && j0 >= z0 && j1 < z1) return;
    const falloff = 1 / (radius * radius);
    for (let j = j0; j <= j1; j++) {
      const v = (j - row) / density;
      for (let i = i0; i <= i1; i++) {
        const u = (i - col) / density, t = Math.max(0, Math.min(1, (u * dx + v * dz) * inv));
        const a = u - dx * t, b = v - dz * t, f = 1 - (a * a + b * b) * falloff;
        if (f <= 0) continue;
        const k = (j * n + i) * 4 + channel;
        data[k] = Math.max(data[k], Math.round(255 * strength * f * f * f));
      }
    }
  }
  // Snap to whole metres so the samples are identical across moves. The shader
  // fades at 48 m, leaving 16 m to move before a new upload is needed.
  let cx = Infinity, cz = Infinity;
  function follow(x, z) {
    if (Math.max(Math.abs(cx - x), Math.abs(cz - z)) < 15) return null;
    shift((Math.round(x) - cx) * density, (Math.round(z) - cz) * density);
    cx = Math.round(x); cz = Math.round(z);
    const left = cx - DETAIL_HALF, top = cz - DETAIL_HALF;
    const i0 = Math.floor(left / CELL), j0 = Math.floor(top / CELL);
    const cells = 2 * DETAIL_HALF / CELL;
    // One cell of margin includes all strokes about to enter the square.
    for (let j = j0 - 1; j <= j0 + cells + 1; j++) for (let i = i0 - 1; i <= i0 + cells + 1; i++) {
      const bin = bins.get(gkey(i, j));
      if (bin) for (const s of bin) stamp(s, left, top);
    }
    return [left, top];
  }
  return { n, data, follow };
}
