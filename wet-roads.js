// High quality on the real map. Only wet road materials write negative alpha in the HDR
// target (world-kit.js). Trace against that same frame at half resolution before bloom,
// then composite through the full-size mask so the reflection stays off tyres and kerbs.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { VERT, DEPTH } from './screen-depth.js';

const trace = steps => new THREE.ShaderMaterial({
  defines: { STEPS: steps },
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, near: { value: 0.1 }, far: { value: 1000 },
    proj: { value: new THREE.Vector2() }, texel: { value: new THREE.Vector2() } },
  vertexShader: VERT,
  fragmentShader: `${DEPTH}
    uniform sampler2D tDiffuse;
    uniform vec2 texel;
    varying vec2 vUv;
    float edge(vec2 uv) {
      vec2 d = min(uv, 1.0 - uv);
      return smoothstep(0.0, 0.055, min(d.x, d.y));
    }
    // Interpolate reciprocal depth along the projected segment. A crossing from in front
    // to behind a surface is a candidate hit. Reject silhouettes with a large depth jump.
    vec3 hit(vec3 p, vec3 ray, vec2 uv) {
      vec3 end = p + ray * 90.0;
      vec2 delta = 0.5 + 0.5 * proj * end.xy / -end.z - uv;
      float a = -1.0 / p.z, b = -1.0 / end.z;
      float lo = 0.0;
      for (int i = 1; i <= STEPS; i++) {
        float hi = float(i) / float(STEPS);
        vec2 q = uv + hi * delta;
        if (edge(q) == 0.0) return vec3(0.0);
        float z = -viewZ(q);
        if (z < 1.0 / mix(a, b, hi)) {
          for (int j = 0; j < 5; j++) {
            float t = (lo + hi) * 0.5;
            if (-viewZ(uv + t * delta) < 1.0 / mix(a, b, t)) hi = t;
            else lo = t;
          }
          q = uv + hi * delta;
          z = -viewZ(q);
          float gap = 1.0 / mix(a, b, hi) - z;
          float confidence = 1.0 - smoothstep(0.12 + 0.015 * z, 0.4 + 0.05 * z, gap);
          return vec3(q, confidence * edge(q));
        }
        lo = hi;
      }
      // The reflected direction at infinity is useful only when it actually sees sky.
      vec2 sky = 0.5 + 0.5 * proj * ray.xy / -ray.z;
      return vec3(sky, edge(sky) * float(viewZ(sky) < -far));
    }
    void main() {
      gl_FragColor = vec4(0.0);
      vec2 uv = (gl_FragCoord.xy * 2.0 - 0.5) * texel; // centre of the first full-size texel, even at odd sizes
      float wet = -texture2D(tDiffuse, uv).a;
      if (wet <= 0.0) return;
      vec3 p = viewPos(uv);
      if (-p.z > 85.0) return;
      vec3 n = viewNormal(uv, p, texel), eye = normalize(p), ray = reflect(eye, n);
      if (ray.z >= -0.05) return;
      vec3 h = hit(p, ray, uv);
      if (h.z <= 0.0) return;
      // Water is more reflective at grazing angles. Puddles reflect a sharper image
      // than the thin film on rough tarmac. Limit hot pixels from bare bulbs.
      float f = pow(1.0 - clamp(-dot(eye, n), 0.0, 1.0), 5.0);
      float k = h.z * (0.09 + 0.7 * f) * (1.0 - smoothstep(45.0, 85.0, -p.z));
      float rough = 1.0 - smoothstep(0.16, 0.9, wet);
      vec2 stretch = (h.xy - uv) * (0.006 + 0.032 * rough);
      // A small, repeatable deflection from the grain already encoded in the surface mask.
      h.xy += stretch * (clamp(wet - 0.32, -0.15, 0.15) * 5.0 * rough);
      vec3 c = texture2D(tDiffuse, h.xy).rgb * 0.34;
      c += (texture2D(tDiffuse, h.xy + stretch).rgb + texture2D(tDiffuse, h.xy - stretch).rgb) * 0.23;
      c += (texture2D(tDiffuse, h.xy + 2.0 * stretch).rgb + texture2D(tDiffuse, h.xy - 2.0 * stretch).rgb) * 0.10;
      gl_FragColor = vec4(min(c, vec3(2.5)) * k, k);
    }`
});

export function wetRoads(renderer, camera, hdr, output, steps) {
  const m = output.material;
  if (!m.fragmentShader.includes('uniform sampler2D tDiffuse;') || !m.fragmentShader.includes('// tone mapping')) {
    console.warn('wet-roads: three.js OutputShader changed, no wet-road reflections');
    return null;
  }
  const pass = new ShaderPass(trace(steps)), u = pass.uniforms;
  const reflected = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  Object.assign(output.uniforms, { roadImage: { value: reflected.texture }, roadOn: { value: 0 } });
  m.fragmentShader = m.fragmentShader.replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse, roadImage; uniform float roadOn;')
    .replace('// tone mapping', `if (roadOn > 0.5 && gl_FragColor.a < 0.0) {
      vec4 r = texture2D(roadImage, vUv);
      gl_FragColor.rgb += min(1.0, -gl_FragColor.a) * (r.rgb - r.a * gl_FragColor.rgb);
    }
    gl_FragColor.a = 1.0;
    // tone mapping`);
  m.needsUpdate = true;
  return {
    look(wet) { output.uniforms.roadOn.value = wet > 0 ? 1 : 0; },
    render() {
      if (!output.uniforms.roadOn.value) return;
      reflected.setSize(Math.ceil(hdr.width / 2), Math.ceil(hdr.height / 2));
      u.texel.value.set(1 / hdr.width, 1 / hdr.height);
      u.tDepth.value = hdr.depthTexture; u.near.value = camera.near; u.far.value = camera.far;
      u.proj.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]);
      pass.render(renderer, reflected, hdr);
    }
  };
}
