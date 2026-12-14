// Shrubs and flower beds share one leafy spray texture, one geometry per finish and a material.
// The dark, dense heart and arching outer sprays keep their volume when seen from above.
import * as THREE from 'three';
import { seeded, gkey } from './geom.js';
import { makeTex } from './world-kit.js';
import { swaying } from './roadside-trees.js';

function foliage(season) {
  const random = seeded(13247);
  const petals = season === 'autumn' ? ['#e09825', '#bf4530', '#f3c35a'] : ['#de3655', '#fe9c99', '#fff3cf'];
  return makeTex(512, 256, ctx => {
    function oval(x, y, w, h, a, color) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.ellipse(x, y, w, h, a, 0, Math.PI * 2); ctx.fill();
    }
    for (const offset of [0, 256]) {
      ctx.save(); ctx.translate(offset, 0);
      for (let i = 0; i < 46; i++) {
        const x = 26 + random() * 204, y = 16 + random() * 59 + Math.pow((x - 128) / 103, 2) * 74;
        const foot = 128 + (x - 128) * 0.67;
        ctx.strokeStyle = '#423f28'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(foot, 256); ctx.lineTo(x, y); ctx.stroke();
        for (let j = 0; j < 19; j++) {
          const t = j / 18, u = foot + t * (x - foot), v = 256 + t * (y - 256), side = j % 2 ? -1 : 1;
          const light = (0.52 + 0.48 * t) * (0.56 + random() * 0.64);
          oval(u + side * 8, v, 5 + random() * 3, 10 + random() * 6, side * (0.4 + random()),
            `rgb(${113 * light},${149 * light},${64 * light})`);
        }
        if (offset && season !== 'bare' && random() < 0.68) {
          const color = petals[Math.floor(random() * petals.length)];
          for (let k = 0; k < 5; k++) {
            const a = k * 2 * Math.PI / 5;
            oval(x + 6 * Math.sin(a), y + 6 * Math.cos(a), 5, 6, -a, color);
          }
          oval(x, y, 3, 3, 0, '#ffcb37');
        }
      }
      ctx.restore();
    }
  });
}

function clump(flowers) {
  const p = [], uv = [], normal = [], shade = [], indices = [];
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4, x = Math.cos(a), z = Math.sin(a), inner = i < 4;
    const top = inner ? 1.05 : 0.91 + 0.09 * Math.sin(7 * i), half = inner ? 0.36 : 0.31;
    const base = p.length / 3;
    for (const t of [0, 1]) for (const side of [-1, 1]) {
      const r = inner ? t * 0.26 : 0.25 + 0.16 * t, u = x * r - z * half * side, v = z * r + x * half * side;
      p.push(u, t ? top : -0.07, v);
      normal.push(u, t ? 0.68 : 0.07, v);
      uv.push((flowers ? 0.5 : 0) + (side < 0 ? 0.004 : 0.496), t ? 0.996 : 0.004);
      const k = t ? 1.32 : 0.29; shade.push(k, k, k);
    }
    indices.push(base, base+2, base+1, base+1, base+2, base+3);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, data] of [['position', p], ['normal', normal], ['color', shade], ['uv', uv]])
    g.setAttribute(name, new THREE.Float32BufferAttribute(data, name === 'uv' ? 2 : 3));
  g.setIndex(indices); g.normalizeNormals();
  return g;
}

// A recessed soil centre, two rings of cast iron slots and a scattering of
// leaves. A shallow skirt closes the gap between the rim and sloping paving.
function treeGrate(season, wear) {
  const random = seeded(80891);
  const map = makeTex(512, 512, ctx => {
    ctx.translate(256, 256);
    function ring(r, width, color) {
      ctx.lineWidth = width; ctx.strokeStyle = color;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 2 * Math.PI); ctx.stroke();
    }
    ctx.fillStyle = '#56402c'; ctx.fillRect(-256, -256, 512, 512);
    for (let i = 0; i < 2300; i++) {
      ctx.fillStyle = random() < 0.5 ? '#342819' : '#795943';
      ctx.fillRect(random() * 280 - 140, random() * 280 - 140, 1 + random() * 5, 2 + random() * 8);
    }
    ring(190, 132, '#343231'); ring(187, 114, '#67655e');
    for (const r of [131, 179, 234, 247]) { ring(r, 5, '#2b2826'); ring(r + 3, 2, '#aba79b'); }
    for (let i = 0; i < 72; i++) {
      ctx.rotate(Math.PI / 36);
      for (const y of [139, 188]) {
        ctx.fillStyle = '#a49e8d'; ctx.fillRect(-5, y + 2, 11, 34);
        ctx.fillStyle = '#1a1917'; ctx.fillRect(-6, y, 10, 34);
      }
      if (i % 9 === 0) {
        ctx.fillStyle = '#262526'; ctx.fillRect(-5, 234, 10, 24);
        ctx.fillStyle = '#b6b3ab'; ctx.fillRect(-3, 238, 6, 7);
      }
    }
    const count = season === 'autumn' ? 58 : season === 'bare' ? 18 : 8;
    for (let i = 0; i < count; i++) {
      ctx.rotate(random() * 6);
      ctx.fillStyle = ['#bc7d33', '#8d5327', '#c49a43'][i % 3];
      ctx.beginPath(); ctx.ellipse(0, 84 + random() * 154, 4, 9, random() * 3, 0, Math.PI * 2); ctx.fill();
    }
  });
  map.anisotropy = 4;
  const geo = new THREE.CylinderGeometry(0.5, 0.5, 0.064, 32).translate(0, -0.032, 0);
  // The cylindrical return samples just a narrow strip of dark iron.
  const uv = geo.attributes.uv;
  for (let i = 0; i < 66; i++) uv.setXY(i, 0.5, 0.013);
  return { geo, mat: wear(new THREE.MeshStandardMaterial({ map, metalness: 0.32, roughness: 0.71 }), 'pave') };
}

// Clusters of tapered, bent blades with a dark root and a sunlit tip.
// All blades in a tuft use an upward normal to avoid black back faces.
function tussock() {
  const random = seeded(721), p = [], normal = [], colors = [], indices = [];
  for (let i = 0; i < 33; i++) {
    const a = random() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    const r = random() * 0.32, lean = 0.035 + random() * 0.14, h = 0.44 + random() * 0.56;
    const w = 0.009 + random() * 0.015, tint = 0.65 + random() * 0.55, base = p.length / 3;
    for (const [t, side] of [[0,-1], [0,1], [0.55,-1], [0.55,1], [1,0]]) {
      const across = side * w * (1 - 0.7 * t), length = r + lean * t * t;
      p.push(dx * length - dz * across, t ? t * h : -0.26, dz * length + dx * across);
      normal.push(dx * 0.23, 1, dz * 0.23);
      const k = (0.22 + t * 0.96) * tint;
      colors.push(k * (0.82 + 0.28 * t), k, k * 0.85);
    }
    for (const index of [0, 1, 2, 2, 1, 3, 2, 3, 4]) indices.push(base + index);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, values] of [['position', p], ['normal', normal], ['color', colors]])
    g.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
  g.setIndex(indices); g.normalizeNormals();
  return g;
}

export function addPlanting(scene, plants, height, wear, reach, season) {
  if (!plants.length) return;
  const group = new THREE.Group(), cells = new Map(), tile = 96;
  group.name = 'planting'; scene.add(group);
  const form = i => {
    if (i === 3) return treeGrate(season, wear);
    const grass = i === 2;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.97 });
    if (!grass) { mat.map = sprays ??= foliage(season); mat.alphaTest = 0.34; }
    mat.defines.UNDERGROWTH = '';
    return { geo: grass ? tussock() : clump(i), mat: swaying(wear(mat, 'tree')) };
  };
  let sprays;
  for (const plant of plants) {
    const x = Math.floor(plant.x / tile), z = Math.floor(plant.z / tile), key = gkey(x, z);
    if (!cells.has(key)) cells.set(key, { x: x * tile, z: z * tile, sets: [[], [], [], []] });
    cells.get(key).sets[plant.kind === 'grate' ? 3 : plant.kind === 'grass' ? 2 : Number(plant.kind === 'flowers')].push(plant);
  }
  const forms = [], tiles = [], m = new THREE.Object3D(), c = new THREE.Color();
  for (const cell of cells.values()) cell.sets.forEach((set, i) => {
    if (!set.length) return;
    const { geo, mat } = forms[i] ??= form(i);
    const mesh = new THREE.InstancedMesh(geo, mat, set.length);
    mesh.castShadow = i < 2; mesh.receiveShadow = true; mesh.userData.nearOnly = true;
    set.forEach(({ x, z, width, h, angle, tint, dx, dz }, j) => {
      if (i === 3) {
        m.matrix.set(width, 0, 0, x, width * dx, 1, width * dz, height(x, z) + 0.079, 0, 0, width, z, 0, 0, 0, 1);
        mesh.setMatrixAt(j, m.matrix);
        return;
      }
      m.position.set(x, height(x, z), z); m.rotation.y = angle; m.scale.set(width, h, width); m.updateMatrix();
      mesh.setMatrixAt(j, m.matrix);
      if (i === 2) {
        const dry = season === 'bare' ? 0.92 : season === 'autumn' ? 0.52 : 0.05;
        mesh.setColorAt(j, c.setRGB(0.14 + tint * 0.09 + dry * 0.31, 0.24 + tint * 0.14, 0.055 + dry * 0.10));
        return;
      }
      const warm = season === 'autumn' && !i ? 0.75 : 0;
      mesh.setColorAt(j, c.setRGB(0.58 + tint * 0.62 + warm, 0.74 + tint * 0.31, 0.94 + (1 - tint) * 0.45));
    });
    group.add(mesh);
    tiles.push({ x: cell.x, z: cell.z, mesh, distance: i === 2 ? 42 : reach });
  });
  return (x, z) => {
    for (const cell of tiles) {
      cell.mesh.visible = Math.max(cell.x - x, x - cell.x - tile, cell.z - z, z - cell.z - tile) < cell.distance;
    }
  };
}
