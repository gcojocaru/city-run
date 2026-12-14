// Fullscreen vertex shader and view reconstruction for effects using reversed float depth.
export const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
export const DEPTH = `uniform sampler2D tDepth; uniform float near, far; uniform vec2 proj;
  float viewZ(vec2 uv) { float d = texture2D(tDepth, uv).r; return d <= 0.0 ? -1e5 : near * far / ((near - far) * d - near); } // (reversed depth: 1 at the near plane, 0 for the sky)
  vec3 viewPos(vec2 uv) { float z = viewZ(uv); return vec3((uv * 2.0 - 1.0) / proj * -z, z); }
  vec3 viewNormal(vec2 uv, vec3 p, vec2 texel) {
    // the surface's normal from its neighbours, on each axis the side nearer in depth (so an edge doesn't bend it)
    vec3 r = viewPos(uv + vec2(texel.x, 0.0)) - p, l = p - viewPos(uv - vec2(texel.x, 0.0)), u = viewPos(uv + vec2(0.0, texel.y)) - p, d = p - viewPos(uv - vec2(0.0, texel.y));
    return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  }`;
