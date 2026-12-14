// Post-processing for both drive pages: the scene is drawn into a linear HDR target, everything brighter than white
// glows (lamps, headlights, brake lights, lit windows, the stop's beam), then it is tone-mapped (the renderer's own
// toneMapping and exposure, through OutputPass) and colour-graded: saturation, warm highlights and cool shadows, a soft
// vignette, and at speed a blur that streaks the edges of the picture away from the middle; light shafts from a low sun
// through gaps between buildings and trees, and raindrops on the lens in the rain; then FXAA. q: the quality tier (quality.js); q.post turns it on.
// With a reversed float depth buffer and the tier's q.ao, small-scale ambient occlusion (screen-ao.js) darkens the scene's indirect light before tone mapping.
// High also traces wet roads against that depth buffer (wet-roads.js) while the ground holds water.
// postFx(renderer, scene, camera, q) → { render(), setSize(), look({ night, low, cover, sun, rain, wet, light, direct }), speed(v), target }, or null when the tier has no
// post-processing or the GPU can't render to half-float targets (the page then renders directly, as before).
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { VERT } from './screen-depth.js';
import { wetRoads } from './wet-roads.js';
import { screenAo } from './screen-ao.js';

const GRADE = {
  uniforms: { tDiffuse: { value: null }, sat: { value: 1.05 }, con: { value: 0 }, vib: { value: 0 }, warm: { value: new THREE.Vector3(1, 1, 1) }, cool: { value: new THREE.Vector3(1, 1, 1) }, vig: { value: 0.22 }, blur: { value: 0 },
    sunUv: { value: new THREE.Vector2() }, rays: { value: 0 }, rayCol: { value: new THREE.Color(1, 0.8, 0.55) }, rain: { value: 0 }, time: { value: 0 }, aspect: { value: 1 },
    glare: { value: 0 }, glareCol: { value: new THREE.Color(1, 0.85, 0.65) }, grain: { value: 0 }, fringe: { value: 0 } },
  vertexShader: VERT,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, con, vib, vig, blur, rays, rain, time, aspect, glare, grain, fringe; uniform vec3 warm, cool, rayCol, glareCol; uniform vec2 sunUv; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec2 uv = vUv; float rim = 0.0; vec2 glint = vec2(9.0);
      if (rain > 0.0) for (int k = 0; k < 2; k++) { // drops on the lens, two sizes: each sits a while, then dries away; the heavier the rain the more
        float n = k == 0 ? 11.0 : 24.0; vec2 g = vUv * vec2(aspect, 1.0) * n, cell = floor(g), f = fract(g) - 0.5;
        float h = hash(cell + float(k) * 17.0), life = fract(time * (0.04 + 0.08 * h) + h * 7.0);
        vec2 at = (vec2(hash(cell + 3.1), hash(cell + 5.7)) - 0.5) * 0.5; float r = (0.1 + 0.16 * hash(cell + 9.3)) * (1.0 - 0.4 * smoothstep(0.55, 0.8, life)), dd = length(f - at) / r; // (shrinking as it dries)
        if (h < rain * 0.42 && dd < 1.0 && life < 0.8) { // a small lens: the view behind, upside down and shrunk, dark at its edge, a glint up on the light side
          uv = vUv - (f - at) / vec2(aspect, 1.0) / n * (1.0 + 2.6 * (1.0 - 0.3 * dd * dd)); // (sampled about 2.5× wider round the drop's middle, mirrored)
          rim = smoothstep(0.62, 1.0, dd); glint = (f - at) / r - vec2(-0.35, 0.4);
        }
      }
      vec4 c = texture2D(tDiffuse, uv);
      if (fringe > 0.0) { vec2 o = (vUv - 0.5) * fringe * dot(vUv - 0.5, vUv - 0.5); c.r = texture2D(tDiffuse, uv + o).r; c.b = texture2D(tDiffuse, uv - o).b; } // the lens's colour fringe, only towards the frame's edges
      c.rgb = c.rgb * (1.0 - 0.45 * rim) + 0.35 * (1.0 - smoothstep(0.0, 0.22, length(glint)));
      if (blur > 0.0) { // speed: taps back towards the middle, none near it, the most at the corners
        vec2 r = (vUv - 0.5) * blur * smoothstep(0.12, 0.5, length(vUv - 0.5)) * 0.01;
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); // per-pixel shift: a smear, not five ghost copies
        for (int i = 1; i < 6; i++) c.rgb += texture2D(tDiffuse, vUv - r * (float(i) - j)).rgb;
        c.rgb /= 6.0;
      }
      if (rays > 0.0) { // light shafts: bright sky near the sun, seen along the way to it; what stands in the way blocks it
        vec2 d = (sunUv - vUv) / 20.0, p = vUv + d * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float acc = 0.0, w = 1.0;
        for (int i = 0; i < 20; i++) { p += d; vec3 s = texture2D(tDiffuse, p).rgb;
          acc += w * smoothstep(0.68, 0.95, dot(s, vec3(0.2126, 0.7152, 0.0722))) * (1.0 - smoothstep(0.0, 0.3, length((p - sunUv) * vec2(aspect, 1.0)))); w *= 0.96; }
        c.rgb += rayCol * rays * acc / 20.0;
      }
      if (glare > 0.0) { // the sun itself, where it shows: a hot halo, a starburst and faint ghosts in the lens, gone behind a building or tree
        float vis = 0.0; for (int i = 0; i < 5; i++) { vec2 o = vec2(i == 1 ? 1.0 : i == 2 ? -1.0 : 0.0, i == 3 ? 1.0 : i == 4 ? -1.0 : 0.0) * 0.006;
          vis += smoothstep(0.8, 0.96, dot(texture2D(tDiffuse, sunUv + o * vec2(1.0, aspect)).rgb, vec3(0.2126, 0.7152, 0.0722))); }
        vis *= glare / 5.0;
        vec2 d = (vUv - sunUv) * vec2(aspect, 1.0); float r = length(d), a = atan(d.y, d.x);
        float g = 0.55 * exp(-r * 16.0) + 0.16 * exp(-r * 4.0) + 0.1 * pow(abs(cos(a * 3.0 + 0.4)), 60.0) * exp(-r * 5.0) + 0.05 * pow(abs(cos(a * 7.0)), 80.0) * exp(-r * 9.0);
        vec2 axis = vec2(0.5) - sunUv; float ghosts = 0.0; // along the line through the middle of the frame, as a lens's inner reflections fall
        for (int i = 0; i < 4; i++) { float f = i == 0 ? 0.45 : i == 1 ? 0.8 : i == 2 ? 1.25 : 1.6, gr = i == 0 ? 0.035 : i == 1 ? 0.06 : i == 2 ? 0.025 : 0.09;
          ghosts += (0.5 + 0.5 * float(i == 1 || i == 3)) * (1.0 - smoothstep(gr * 0.6, gr, length((vUv - (sunUv + axis * 2.0 * f)) * vec2(aspect, 1.0)))); }
        c.rgb += vis * (glareCol * g + vec3(0.55, 0.75, 1.0) * ghosts * 0.05);
      }
      c.rgb = clamp(c.rgb, 0.0, 1.0); c.rgb = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), con); // filmic punch: an S-curve round mid-grey on the display values
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)), chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
      c.rgb = mix(vec3(l), c.rgb, sat + vib * (1.0 - chroma)) * mix(cool, warm, smoothstep(0.15, 0.85, l)); // vibrance (dull colours gain, vivid ones keep), split toning
      vec2 d = vUv - 0.5; c.rgb *= 1.0 - vig * dot(d, d) * 2.0;
      c.rgb += grain * (hash(gl_FragCoord.xy + fract(time * 7.13) * vec2(113.0, 71.0)) - 0.5) * (0.35 + 2.6 * l * (1.0 - l)); // film grain, most in the mid-tones; it also breaks up banding in the sky and haze
      gl_FragColor = c;
    }`
};

// Whether the real-map page can draw with a reversed float depth buffer instead of a logarithmic one: the scene then
// renders into this module's half-float target with a 32-bit float depth texture. A logarithmic depth buffer writes
// gl_FragDepth, which switches off the GPU's hidden-surface removal: on an M4 the same city view took 18 ms of GPU with
// it and 8 ms reversed. Needs EXT_clip_control and a float colour target; asked of a throwaway context, since the
// renderer's depth mode is fixed when it is made.
export function reversedDepthOk(q) {
  if (!q.post) return false;
  const gl = document.createElement('canvas').getContext('webgl2'), ok = !!gl?.getExtension('EXT_clip_control') && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return ok;
}

export function postFx(renderer, scene, camera, q) {
  if (!q.post || !(renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))) return null;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2()), w = size.x, h = size.y;
  const hdr = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); // (no MSAA: 4× on a half-float target cost ~5 ms of GPU on an M4; FXAA instead)
  if (renderer.capabilities.reversedDepthBuffer) hdr.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); // (reversed depth is only precise in float)
  const ldr = [new THREE.WebGLRenderTarget(w, h), new THREE.WebGLRenderTarget(w, h)];
  const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.3, 0.5, 1.1), output = new OutputPass(), grade = new ShaderPass(GRADE), fxaa = new FXAAPass();
  fxaa.renderToScreen = true;
  const ao = hdr.depthTexture && q.ao ? screenAo(renderer, camera, hdr.depthTexture, q.ao) : null; if (ao) { ao.output(output); ao.setSize(w, h); }
  const roads = hdr.depthTexture && q.roadReflections ? wetRoads(renderer, camera, hdr, output, q.roadReflections) : null;
  const sun = new THREE.Vector3(), at = new THREE.Vector3(), ahead = new THREE.Vector3(); let shafts = 0, glare = 0;
  grade.uniforms.fringe.value = 0.012;
  return {
    target: hdr, // (shader warm-up compiles against it: off-screen targets need programs without tone mapping)
    render() {
      const u = grade.uniforms; u.time.value = performance.now() / 1000; u.aspect.value = camera.aspect;
      u.rays.value = u.glare.value = 0;
      if ((shafts || glare) && camera.getWorldDirection(ahead).dot(sun) > 0) { // where the sun is on the screen; the shafts and glare fade as it leaves it
        at.copy(sun).multiplyScalar(100).add(camera.position).project(camera);
        u.sunUv.value.set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5);
        const edge = Math.max(Math.abs(at.x), Math.abs(at.y));
        u.rays.value = shafts * (1 - THREE.MathUtils.smoothstep(edge, 0.9, 1.5));
        u.glare.value = glare * (1 - THREE.MathUtils.smoothstep(edge, 0.85, 1.0)); // (off the frame its visibility can't be read)
      }
      renderer.setRenderTarget(hdr); renderer.render(scene, camera); // (render targets stay linear: no tone mapping yet)
      ao?.render(); // ambient occlusion from its depth, multiplied in by the Output pass
      roads?.render(); // sample the street before bloom adds to the HDR colour and alpha
      bloom.render(renderer, null, hdr); // glows added onto hdr
      output.render(renderer, ldr[0], hdr); // tone mapping, exposure, sRGB
      grade.render(renderer, ldr[1], ldr[0]);
      fxaa.render(renderer, null, ldr[1]); // antialiasing
      renderer.setRenderTarget(null);
    },
    setSize() {
      const s = renderer.getDrawingBufferSize(new THREE.Vector2());
      for (const t of [hdr, ...ldr]) t.setSize(s.x, s.y);
      bloom.setSize(s.x / 2, s.y / 2); fxaa.setSize(s.x, s.y); ao?.setSize(s.x, s.y);
    },
    // v: the car's speed in m/s (0 when not in the chase view): no blur up to 50 km/h, the most from about 160 km/h
    speed(v) { const t = Math.min(1, Math.max(0, (Math.abs(v) - 14) / 30)); grade.uniforms.blur.value = 0.8 * t * t * (3 - 2 * t); },
    // the light: night (lamps glow wide), low sun (golden: warmer, a little richer), cover (overcast: flatter, cooler);
    // sun: the way to the sun while it's up (light shafts, strongest low and in clear air); rain: how hard it rains (drops on the lens);
    // light: the sun or moon (its shadow map) and direct: the share of the light it gives (the ambient occlusion spares that)
    look({ night = false, low = 0, cover = 0, sun: dir = null, rain = 0, wet = 0, light = null, direct = 0 } = {}) {
      ao?.look(light, direct); roads?.look(wet);
      shafts = dir && !night ? (0.25 + 0.6 * low) * (1 - 0.85 * cover) : 0; if (dir) sun.copy(dir);
      glare = dir && !night ? (1 - cover) ** 2 * (0.7 + 0.5 * low) : 0; // (behind cloud the sun is a pale disc, no glare)
      grade.uniforms.glareCol.value.setRGB(1, 0.92 - 0.12 * low, 0.8 - 0.25 * low);
      grade.uniforms.grain.value = night ? 0.045 : 0.03;
      grade.uniforms.rain.value = rain;
      // only lights glow: sunlit white walls, road lines and headlit markings stay below the threshold (lamps are 3.5+)
      bloom.threshold = night ? 3.0 : 2.6; // (at night only lights pass, not a white car in the headlights or a lamp-lit wall)
      bloom.strength = night ? 0.42 : 0.12 + 0.08 * low; bloom.radius = night ? 0.6 : 0.4; // (wide and soft at night: the lamps' halo is the bloom, lamp_glows only a small hot core)
      const u = grade.uniforms;
      // clear daylight: contrast and vibrance; cloud flattens and greys it, rain most (a wet grey day, not a sunny one with drops)
      const grey = Math.max(cover, Math.min(1, rain * 1.5)), dull = grey * (0.5 + 0.5 * Math.min(1, rain * 1.5));
      u.con.value = night ? 0.16 : 0.3 - 0.14 * grey; u.vib.value = night ? 0.12 : 0.32 * (1 - grey);
      u.sat.value = night ? 1.0 : 1.04 + 0.06 * low - 0.18 * dull;
      u.warm.value.set(1 + 0.07 * low - 0.02 * dull, 1 + 0.015 * low, 1 - 0.08 * low + 0.02 * dull);
      u.cool.value.set(night ? 0.9 : 0.97 - 0.03 * low - 0.02 * dull, night ? 0.97 : 1, night ? 1.1 : 1.04 + 0.05 * low + 0.03 * dull);
    }
  };
}
