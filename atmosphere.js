// A low layer of haze over the streets. Measure distance along the viewing
// ray, so panning past a building doesn't change the amount of air in front
// of it. Above the street the air clears, especially on a blue-sky day.
export function airRange(elevation, night, haze) {
  const daylight = Math.min(1, Math.max(0, (elevation + 3) / 13));
  const near = night ? 36 : 12 + 8 * daylight;
  const far = night ? 650 : 760 + 190 * daylight * daylight * (3 - 2 * daylight);
  return { near: near + (4 - near) * haze, far: far + (140 - far) * haze };
}

const PARS = `
#if defined(USE_FOG) && !defined(FOG_EXP2)
#define STREET_AIR
varying vec3 vAirOffset;
float streetHaze() {
  float dist = length(vAirOffset);
  float t = clamp((dist - fogNear) / (fogFar - fogNear), 0.0, 1.0);
  float clearAir = smoothstep(160.0, 700.0, fogFar);
  float high = smoothstep(2.0, 85.0, vAirOffset.y);
  float low = 1.0 - smoothstep(0.03, 0.38, abs(vAirOffset.y) / max(1.0, dist));
  float density = mix(1.05, 1.47, low) - high * 0.55 * clearAir;
#ifdef CLEAR_AIR
  density *= 1.0 - 0.35 * clearAir; // (Medium, High: clear air keeps the street ahead crisp, and the veil only closes in towards the edge)
  return mix(1.0 - exp(-density * t), 1.0, smoothstep(0.32 + 0.23 * clearAir, 1.0, t));
#else
  float veil = 1.0 - exp(-density * t);
  return mix(veil, 1.0, smoothstep(0.32, 1.0, t));
#endif
}
#endif
`;

// Installed once on the real-map page. Retain the original fog hooks for
// other render paths and share the same falloff with the extended skyline.
// clear: thinner haze in clear air (the quality tiers with post-processing), decided once, with the page's tier.
export function installAir(chunks, clear = false) {
  if (chunks.fog_pars_fragment.includes('#define STREET_AIR')) return;
  const linear = 'smoothstep( fogNear, fogFar, vFogDepth )';
  if (!chunks.fog_fragment.includes(linear)) return;
  chunks.fog_pars_vertex += '\n#if defined(USE_FOG) && !defined(FOG_EXP2)\nvarying vec3 vAirOffset;\n#endif\n';
  chunks.fog_vertex += '\n#if defined(USE_FOG) && !defined(FOG_EXP2)\nvAirOffset = mvPosition.xyz * mat3(viewMatrix);\n#endif\n';
  chunks.fog_pars_fragment += (clear ? '\n#define CLEAR_AIR' : '') + PARS;
  chunks.fog_fragment = chunks.fog_fragment.replace(linear, 'streetHaze()');
}
