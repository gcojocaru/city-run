// Steam from the manholes in the cold (real-map page): soft puffs rising and drifting off the steaming covers nearest
// the camera (weather-fx.js steamFrom, steamOf), drawn with a particle pool in the region's group.
// streetSteam(group, manholes, height, n) → update(dt, x, z, k, wind): k 0–1 how much it steams, wind 0–1.
import * as THREE from 'three';
import { steamFrom } from './weather-fx.js';

const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(0.5, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); return t; })();

// A pool of n points (size in metres, colour with alpha that fades over each one's life), moved on the CPU.
function pool(scene, n, blending, height) {
  const P = new Float32Array(n * 3), C = new Float32Array(n * 4), S = new Float32Array(n), vel = new Float32Array(n * 3), life = new Float32Array(n), age = new Float32Array(n).fill(1), grow = new Float32Array(n), base = new Float32Array(n * 4), fall = new Float32Array(n);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)).setAttribute('color', new THREE.BufferAttribute(C, 4).setUsage(THREE.DynamicDrawUsage)).setAttribute('aSize', new THREE.BufferAttribute(S, 1).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.PointsMaterial({ size: 1, map: soft, vertexColors: true, transparent: true, depthWrite: false, blending, sizeAttenuation: true });
  m.onBeforeCompile = sh => { sh.vertexShader = 'attribute float aSize;\n' + sh.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = min(size * aSize, 150.0);'); }; // a size per point
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 3; scene.add(pts);
  let next = 0, live = 0;
  return {
    emit(x, y, z, vx, vy, vz, t, s0, s1, [r, gr, b, a], gravity = 0) {
      const i = next; next = (next + 1) % n; live = Math.min(n, live + 1);
      P.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); life[i] = t; age[i] = 0; S[i] = s0; grow[i] = (s1 - s0) / t; base.set([r, gr, b, a], i * 4); fall[i] = gravity;
    },
    update(dt) {
      if (!live) return;
      for (let i = 0; i < n; i++) {
        if (age[i] >= 1) { C[i * 4 + 3] = 0; continue; }
        age[i] = Math.min(1, age[i] + dt / life[i]); vel[i * 3 + 1] -= fall[i] * dt;
        for (let k = 0; k < 3; k++) P[i * 3 + k] += vel[i * 3 + k] * dt;
        const floor = height(P[i * 3], P[i * 3 + 2]) + 0.05; if (P[i * 3 + 1] < floor) { P[i * 3 + 1] = floor; vel[i * 3 + 1] *= -0.3; }
        S[i] += grow[i] * dt; const f = (1 - age[i]) ** 2;
        C.set([base[i * 4], base[i * 4 + 1], base[i * 4 + 2], base[i * 4 + 3] * f], i * 4);
      }
      for (const a of ['position', 'color', 'aSize']) g.attributes[a].needsUpdate = true;
    }
  };
}


export function streetSteam(group, manholes, height, n = 160) {
  const puffs = pool(group, n, THREE.NormalBlending, height);
  let near = [], at = null, owed = 0;
  return function update(dt, x, z, k, wind = 0) {
    if (k > 0 && manholes.length) {
      if (!at || Math.hypot(x - at[0], z - at[1]) > 3) { near = steamFrom(manholes, x, z); at = [x, z]; } // (picked again every 3 m)
      owed += near.length * 8 * k * dt;
      for (; owed >= 1; owed--) {
        const [mx, mz] = near[Math.floor(Math.random() * near.length)], R = () => (Math.random() - 0.5) * 0.4;
        puffs.emit(mx + R(), height(mx, mz) + 0.05, mz + R(), R() + wind * 1.5, 0.5 + Math.random() * 0.4, R() + wind * 0.6, 3 + Math.random(), 0.6, 3, [0.92, 0.93, 0.95, 0.3 * (0.5 + 0.5 * k)]);
      }
    }
    puffs.update(dt);
  };
}
