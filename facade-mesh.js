// Facade depth on screen (facade-parts.js lays it out): sills, ledges, balcony slabs, panel-block parapets and shutters
// as instances of one box, the wrought-iron railings as instances of one cut-out panel, one InstancedMesh of each per
// square of `tile` m (groups 'facade_parts' and 'facade_rails'), coloured per instance. A city has hundreds of thousands
// of them, so they are instanced, not merged, in squares twice the buildings' width (a quarter of the draw calls), and
// world.js shows only the squares near the camera (the tier's facadeParts.reach); the small parts (sills, ledges,
// shutters) come last in each box mesh, so its count leaves them out past FINE_NEAR of the reach.
// facadeInstances(tile) → { add({ boxes, rails }, wall, region, lift), build(scene, surf, wallFilm) → near(x, z, reach) }
import * as THREE from 'three';
import { gkey } from './geom.js';
import { makeTex } from './world-kit.js';
import { SURFACES, WALL_SURFACES } from './building-fronts.js';
import { PANEL, COOLER } from './facade-parts.js';

const FRAMES = ['#eaece6','#a78668','#d7dee0','#f1e8d7'].map(c => new THREE.Color(c));
const CLADDING = ['#c5c9be','#c3a78f','#98afaf','#e6d7b8'].map(c => new THREE.Color(c));
const ENAMEL = new THREE.Color('#e3e0d5');
const STONE = new THREE.Color('#ddd8cc'), CONCRETE = new THREE.Color('#d9d7d2');
const SHUTTERS = { French: ['#ebe8df', '#8fa3ad', '#6f8a73', '#b6bfc2'], Mediterranean: ['#3f6b4a', '#5b3d2a', '#2f5d78', '#7d8f5a'] }, OTHER = ['#e9e6dc', '#5f6f64', '#7b5b45', '#9aa6ad'];
const CAPS = ['#514b43', '#374a46', '#726760', '#3d4a57'].map(c => new THREE.Color(c));
const RAIL_W = 0.6, RAIL_H = 0.95; // m of railing per texture repeat across, and its full height
const METAL = new Set(['mullion', 'bracket', 'gutter', 'pipe', 'hopper', 'elbow', 'outlet']);
const FINE = new Set([...METAL, 'cooler', 'conduit', 'rim', 'strap', 'fascia', 'header', 'sill', 'ledge', 'shutter', 'step', 'nosing', 'jamb', 'lintel', 'hood']), FINE_NEAR = 0.45; // the small parts, most of them, show only within this share of the reach

// a unit box against the wall: x along it (−½…½), y up (0…1), z out of it (0…1); its front, ends, top and underside
function boxGeometry() {
  const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0.5);
  const idx = g.index.array, keep = []; for (let i = 0; i < idx.length; i += 3) { const z = [0, 1, 2].every(j => g.attributes.position.getZ(idx[i + j]) < 1e-6); if (!z) keep.push(idx[i], idx[i + 1], idx[i + 2]); } // (not the back, in the wall)
  g.setIndex(keep); return g;
}
function railGeometry() { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); return g; }

// wrought iron: a top and bottom rail, bars, and a ring between each pair of bars (cut out: alpha-tested, both sides);
// the pattern repeats every RAIL_W m along a railing of any length (the instance's own scale stretches its uv)
function railMaterial() {
  const tex = makeTex(128, 128, x => {
    x.clearRect(0, 0, 128, 128); x.fillStyle = '#fff'; x.strokeStyle = '#fff';
    x.fillRect(0, 0, 128, 9); x.fillRect(0, 112, 128, 7); x.fillRect(0, 28, 128, 4);
    for (let i = 0; i < 4; i++) { x.fillRect(i * 32 + 14, 0, 5, 128); x.lineWidth = 3; x.beginPath(); x.arc(i * 32 + 32, 72, 9, 0, Math.PI * 2); x.stroke(); x.fillRect(i * 32 + 30, 32, 4, 31); x.fillRect(i * 32 + 30, 81, 4, 31); }
  });
  tex.wrapT = THREE.ClampToEdgeWrapping; tex.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ color: 0x1c1e21, map: tex, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.55 });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    #ifdef USE_INSTANCING
      vMapUv = vec2(uv.x * length(instanceMatrix[0].xyz) / ${RAIL_W.toFixed(2)}, 1.0 - (1.0 - uv.y) * length(instanceMatrix[1].xyz) / ${RAIL_H.toFixed(2)});
    #endif`); };
  m.customProgramCacheKey = () => 'facade-rail';
  return m;
}

// Project the shared concrete photo in metres along the balcony front and returns. Only the
// upright parapets have PANEL.h and PANEL.t, so the other boxes keep their stone or shutter paint.
function boxMaterial(surf, wallFilm) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { partSurf: { value: surf }, partWet: wallFilm });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vPanel;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 size = vec3(length(instanceMatrix[0].xyz), instanceMatrix[1].y, length(instanceMatrix[2].xyz));
float panel = float(abs(size.y - ${PANEL.h}) < 0.001 && abs(min(size.x, size.z) - ${PANEL.t}) < 0.001);
bool alongX = abs(normal.x) < 0.5;
float u = alongX ? position.x + 0.5 : position.z;
float metres = alongX ? size.x : size.z;
vPanel = vec4(u * metres, position.y, metres * panel, instanceMatrix[3].y);
if (abs(size.z - ${PANEL.glass}) < 0.001 && abs(normal.y) < 0.5)
  vPanel = vec4(u, position.y, -2.0, metres);
if (normal.z > 0.9 && all(lessThan(abs(size - vec3(${COOLER.w}, ${COOLER.h}, ${COOLER.d})), vec3(0.001))))
  vPanel = vec4(u, position.y, -1.0, 0.0);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform highp sampler2DArray partSurf;
uniform float partWet;
varying vec4 vPanel;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 panelUV = vec2(vPanel.x, -vPanel.y - vPanel.w) / ${SURFACES.concrete[1]};
vec2 gx = dFdx(panelUV), gy = dFdy(panelUV), px = max(fwidth(vPanel.xy), vec2(0.001));
if (vPanel.z < -1.5) {
  float panes = max(1.0, floor(vPanel.w / 0.78 + 0.5));
  float x = vPanel.x * panes, y = vPanel.y;
  float vertical = abs(fract(x + 0.5) - 0.5) / panes;
  float horizontal = min(min(y,1.0-y),abs(y-0.74)*1.6);
  float frame = 1.0 - smoothstep(0.018,0.018+px.x,vertical*vPanel.w);
  frame = max(frame,1.0-smoothstep(0.025,0.025+px.y,horizontal));
  vec3 glass = mix(vec3(0.043,0.066,0.083),vec3(0.25,0.36,0.42),smoothstep(0.22,0.87,y));
  float curtain = smoothstep(0.67,0.74,fract(x)) * (1.0-smoothstep(0.03,0.12,px.x));
  glass += vec3(0.095,0.085,0.065)*curtain;
  glass *= 0.74 + 0.32*fract(floor(x)*0.618+diffuseColor.r);
  diffuseColor.rgb = mix(glass,diffuseColor.rgb,frame);
} else if (vPanel.z < 0.0) {
  vec2 q = (vPanel.xy - vec2(0.34, 0.5)) * vec2(${COOLER.w}, ${COOLER.h});
  float radius = length(q), aa = max(fwidth(radius), 0.002);
  float fan = 1.0 - smoothstep(0.21-aa, 0.21+aa, radius);
  float grille = 0.5 + 0.5*cos(285.0 * radius);
  float hub = 1.0 - smoothstep(0.044-aa, 0.044+aa, radius);
  float slats = step(0.68, vPanel.x)*step(vPanel.x,0.92)*step(abs(q.y+0.09),0.10);
  float detail = 1.0 - smoothstep(0.006,0.025,aa);
  diffuseColor.rgb *= mix(1.0, 0.19+0.31*detail*(grille-0.5)+0.35*hub, fan);
  diffuseColor.rgb *= 1.0 - slats * (0.28 + detail*0.22*cos(q.y*240.0));
  if (abs(q.y-0.13)<0.024 && abs(vPanel.x-0.79)<0.11) diffuseColor.rgb *= vec3(0.1,0.27,0.36);
} else if (vPanel.z > 0.0) {
  vec3 stone = textureGrad(partSurf, vec3(panelUV, ${WALL_SURFACES.indexOf('concrete')}.0), gx, gy).rgb * 1.4;
  float y = vPanel.y, distanceToEnd = min(vPanel.x, vPanel.z - vPanel.x);
  float joint = 1.0 - smoothstep(0.006, 0.006 + px.x, abs(distanceToEnd - 0.09));
  float cap = smoothstep(0.944 - px.y, 0.944 + px.y, y);
  float shade = 0.72 + 0.28 * smoothstep(0.0, 0.17, y);
  shade *= 1.0 - 0.32 * smoothstep(0.81, 0.95, y) - 0.38 * joint * (1.0 - smoothstep(0.015, 0.09, px.x));
  diffuseColor.rgb *= mix(stone * shade, vec3(0.22, 0.24, 0.26), cap) * (1.0 - 0.32 * partWet);
}`);
  };
  return m;
}

export function facadeInstances(tile) {
  const T = new Map(), at = (x, z) => { const i = Math.floor(x / tile), j = Math.floor(z / tile), k = gkey(i, j); let t = T.get(k); if (!t) T.set(k, t = { i, j, box: [], boxCol: [], fine: [], fineCol: [], rail: [] }); return t; };
  const feet = [];
  return {
    feet,
    // parts: facadeParts()'s; wall: the building's colour; lift: its ground height (m)
    add({ boxes, rails }, wall, region = {}, lift = 0) {
      const stone = wall.clone().lerp(STONE, 0.6), concrete = wall.clone().lerp(CONCRETE, 0.4), pal = (SHUTTERS[region.name] || OTHER).map(c => new THREE.Color(c));
      for (const p of boxes) {
        if (p.kind === 'step' || p.kind === 'outlet') feet.push(p);
        const c = p.kind === 'glazing' ? FRAMES[p.tone-1] : p.kind === 'parapet' && p.tone ? CLADDING[p.tone-1] :
          p.kind === 'cooler' || p.kind === 'conduit' ? ENAMEL : METAL.has(p.kind) || p.kind === 'hood' ? CAPS[p.tone] :
          p.kind === 'strap' || p.kind === 'rim' ? CONCRETE : p.kind === 'step' ? concrete : p.kind === 'shutter' ? pal[p.tone % pal.length] : p.kind === 'parapet' || (p.kind === 'slab' && p.d > 0.9) ? concrete : stone, t = at(p.x, p.z);
        const ox = p.x - p.nx * p.d / 2, oz = p.z - p.nz * p.d / 2; // (the middle of its back, on the wall)
        const f = p.ux * p.nz - p.uz * p.nx < 0 ? -p.w : p.w, small = FINE.has(p.kind); // (x turned round where along, up and out would be left-handed: the faces would turn inside out)
        (small ? t.fine : t.box).push(p.ux * f, 0, p.uz * f, 0, 0, p.h, 0, 0, p.nx * p.d, 0, p.nz * p.d, 0, ox, p.y + lift, oz, 1); (small ? t.fineCol : t.boxCol).push(c.r, c.g, c.b);
      }
      for (const r of rails) at(r.x, r.z).rail.push(r.ux * r.w, 0, r.uz * r.w, 0, 0, r.h, 0, 0, -r.uz, 0, r.ux, 0, r.x, r.y + lift, r.z, 1);
    },
    build(scene, surf, wallFilm) {
      const boxes = Object.assign(new THREE.Group(), { name: 'facade_parts' }), rails = Object.assign(new THREE.Group(), { name: 'facade_rails' });
      const bg = boxGeometry(), rg = railGeometry(), bm = boxMaterial(surf, wallFilm), rm = railMaterial(), meshes = [];
      const inst = (geo, mat, m, col, group, t, big) => { // big: how many come before the small parts, which are drawn only near
        const n = m.length / 16, mesh = new THREE.InstancedMesh(geo, mat, n); mesh.instanceMatrix.array.set(m); mesh.instanceMatrix.needsUpdate = true;
        if (col) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(col), 3);
        mesh.castShadow = group === boxes; mesh.receiveShadow = true; // (no railing shadows: the depth pass would need the pattern's uv)
        Object.assign(mesh.userData, { nearOnly: true, all: n, big, x0: t.i * tile, z0: t.j * tile }); mesh.computeBoundingSphere(); group.add(mesh); meshes.push(mesh);
      };
      for (const t of T.values()) {
        if (t.box.length + t.fine.length) inst(bg, bm, t.box.concat(t.fine), t.boxCol.concat(t.fineCol), boxes, t, t.box.length / 16);
        if (t.rail.length) inst(rg, rm, t.rail, null, rails, t, t.rail.length / 16);
      }
      T.clear(); scene.add(boxes, rails);
      return (x, z, reach) => { // by the point's distance from each square: out of reach nothing, within FINE_NEAR of it the small parts too
        for (const m of meshes) {
          const u = m.userData, d = Math.hypot(Math.max(u.x0 - x, 0, x - u.x0 - tile), Math.max(u.z0 - z, 0, z - u.z0 - tile));
          m.count = d < reach * FINE_NEAR ? u.all : u.big; m.visible = d < reach && m.count > 0;
        }
      };
    }
  };
}
