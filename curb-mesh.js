import * as THREE from 'three';
import { seeded, splitByTile } from './geom.js';
import { makeTex } from './world-kit.js';

// A repeat along the street spans four different concrete panels. Four atlas rows keep the
// panel joints, curb stone, drainage channel and tactile dots in one draw call.
function concreteAtlas() {
  const rand = seeded(807);
  const map = makeTex(1024, 512, (ctx) => {
    ctx.scale(1, 2);
    ['#bab4aa', '#a59f94', '#89867e', '#b49a64'].forEach((color, row) => {
      const y = row * 64;
      ctx.fillStyle = color;
      ctx.fillRect(0, y, 1024, 64);
      for (let panel = 0; panel < 4; panel++) {
        const start = panel * 256;
        ctx.fillStyle = `rgba(75,59,39,${rand() * 0.14})`;
        ctx.fillRect(start, y, 256, 64);
        ctx.fillStyle = 'rgba(55,47,41,.66)';
        ctx.fillRect(start, y, 2.4, 64);
        ctx.fillStyle = 'rgba(255,248,229,.58)';
        ctx.fillRect(start + 2.4, y, 1.6, 64);
      }
      const edge = ctx.createLinearGradient(0, y, 0, y + 64);
      edge.addColorStop(0, 'rgba(71,59,42,0.34)');
      edge.addColorStop(0.22, 'rgba(71,59,42,0)');
      edge.addColorStop(0.76, 'rgba(62,50,35,0)');
      edge.addColorStop(1, row === 2 ? 'rgba(40,32,24,0.64)' : 'rgba(62,50,35,0.29)');
      ctx.fillStyle = edge; ctx.fillRect(0, y, 1024, 64);
      for (let i = 0; i < 10000; i++) {
        ctx.fillStyle = rand() < 0.55 ? 'rgba(58,48,38,.13)' : 'rgba(255,250,236,.22)';
        ctx.fillRect(rand() * 1024, y + rand() * 62, 1 + rand() * 1.7, 0.45 + rand() * 0.73);
      }
      if (row === 1 || row === 2) {
        // Chips along the top of the kerb and small pockets of grit caught by the lip.
        // Keep a separate seed so the panel finishes above and below never change.
        const next = seeded(713 + row);
        for (let i = 0; i < (row === 1 ? 38 : 180); i++) {
          const x = 4 + next() * 1016, v = y + (row === 1 ? 6 : 58) + (row === 1 ? 1 : -1) * next() ** 3 * 42;
          const r = 0.7 + next() ** 3 * (row === 1 ? 5 : 3);
          ctx.fillStyle = 'rgba(255,245,218,.34)';
          ctx.fillRect(x, v + r, r * 1.5, 1.3);
          ctx.fillStyle = next() < 0.8 ? 'rgba(53,43,32,.56)' : 'rgba(173,132,79,.58)';
          ctx.beginPath();
          ctx.moveTo(x - r * 0.4, v); ctx.lineTo(x + r, v - r * 0.55);
          ctx.lineTo(x + r * 1.7, v + r * 0.7); ctx.lineTo(x, v + r);
          ctx.fill();
        }
      }
      if (row === 0) {
        // Bevel along the kerb and a few hairline fractures running in from panel corners.
        ctx.fillStyle = 'rgba(72,61,50,.61)'; ctx.fillRect(0, 8, 1024, 0.85);
        ctx.fillStyle = 'rgba(255,250,236,.53)'; ctx.fillRect(0, 9, 1024, 0.7);
        for (const start of [256, 768]) {
          ctx.strokeStyle = 'rgba(61,52,45,.48)'; ctx.lineWidth = 0.84;
          ctx.beginPath(); let v = start === 256 ? 23 : 45; ctx.moveTo(start, v);
          for (let i = 1; i <= 18; i++) {
            v += (start === 256 ? -1 : 1) + rand() * 3 - 1.5;
            ctx.lineTo(start + 4 * i, v);
          }
          ctx.stroke();
        }
      }
    });
    for (let x = 6; x < 1024; x += 10)
      for (let y = 196; y < 256; y += 5) {
        ctx.fillStyle = '#8c784f';
        ctx.beginPath();
        ctx.ellipse(x, y, 2.4, 1.2, 0, 0, 2 * Math.PI);
        ctx.fill();
        ctx.fillStyle = '#c5ae7a';
        ctx.beginPath();
        ctx.ellipse(x - 0.5, y - 0.5, 1.7, 0.92, 0, 0, 2 * Math.PI);
        ctx.fill();
      }
  });
  map.anisotropy = 4;
  return map;
}

// The kerb's cross-section, from the gutter out to the back of the pavement: the prototype's eight points (lip and
// crossfall), or six for every other street. bandsOf: [from, to, atlas row] per strip of it (tactile: the dotted row);
// away from a crossing the light kerb's pavement is one strip.
const FULL = [0, 1, 2, 3, 4, 5, 6, 7], LIGHT = [0, 1, 2, 5, 6, 7];
const bandsOf = (keep, tactile) =>
  keep === FULL
    ? [2, 1, 1, 1, tactile ? 3 : 0, 0, 1].map((band, i) => [i, i + 1, band])
    : tactile ? [[0, 1, 2], [1, 2, 1], [2, 3, 3], [3, 4, 0], [4, 5, 1]] : [[0, 1, 2], [1, 2, 1], [2, 4, 0], [4, 5, 1]];

function kerbTriangles(B, block, height, keep) {
  for (const { sections, cuts, side } of block.strips) {
    function row(section) {
      const { x, z, nx, nz, rise, width } = section;
      const at = (offset, y) => {
        const px = x + nx * offset,
          pz = z + nz * offset;
        return [px, height(px, pz) + y, pz];
      };
      const tie = Math.min(1, section.s - block.start, block.end - section.s);
      const gutter = 0.05 + 0.005 * tie,
        top = 0.05 + 0.005 * tie + rise;
      // Match both original layers at the ends of the block, including the
      // centimetre by which the existing sidewalk sits below the asphalt.
      const slab = (crossfall) => 0.04 + (0.015 + crossfall) * tie + rise;
      const all = [
        () => at(-0.32, gutter),
        () => at(0, gutter),
        () => at(0, top),
        () => at(Math.min(width, 0.024), top + 0.003 * tie),
        () => at(Math.min(width, 0.18), slab(0.003)),
        () => at(Math.min(width, 0.72), slab(0.006)),
        () => at(width, slab(0.013)),
        () => at(width, 0.04),
      ];
      return keep.map((i) => all[i]());
    }
    let previous = row(sections[0]);
    for (let j = 1; j < sections.length; j++) {
      const a = sections[j - 1],
        b = sections[j],
        next = row(b);
      if (!a.width && !b.width) {
        previous = next;
        continue;
      }
      const rows = bandsOf(keep, cuts.some((c) => Math.abs((a.s + b.s) / 2 - c) < 1.5));
      for (const [i, k, band] of rows) {
        const u0 = a.s / 7.2,
          u1 = b.s / 7.2;
        // Canvas row zero maps to the top of the texture. Inset the sampling
        // rectangle to leave a mipmap gutter between neighboring finishes.
        const v0 = 1 - (band * 64 + 3) / 256,
          v1 = 1 - (band * 64 + 61) / 256;
        const points = [previous[i], previous[k], next[k], next[i]];
        const coords = [
          [u0, v0],
          [u0, v1],
          [u1, v1],
          [u1, v0],
        ];
        for (const n of side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
          B.p.push(...points[n]);
          B.uv.push(...coords[n]);
        }
      }
      previous = next;
    }
  }
}

function kerbMesh(p, uv, mat, name, shadow) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

export const kerbMaterial = (wear) => wear(new THREE.MeshStandardMaterial({ map: concreteAtlas(), roughness: 0.87 }), 'pave');

export function addCurbBlock(scene, block, height, mat) {
  const B = { p: [], uv: [] };
  kerbTriangles(B, block, height, FULL);
  scene.add(kerbMesh(B.p, B.uv, mat, 'mapped_block_curbs', true));
}

// Every other street's kerbs (curb-block.js planKerbs): group `kerbs`, one mesh per tile m square, casting no shadow.
export function addKerbs(scene, blocks, height, mat, tile) {
  const B = { p: [], uv: [] }, group = new THREE.Group();
  for (const block of blocks) kerbTriangles(B, block, height, LIGHT);
  for (const T of splitByTile(B, tile, { p: 3, uv: 2 }).values()) group.add(kerbMesh(T.p, T.uv, mat, 'kerb_tile', false));
  group.name = 'kerbs';
  scene.add(group);
  return B.p.length / 9;
}
