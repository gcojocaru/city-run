// The wall material and car probe share uniforms, scoped to a single region.
// The street cube must never be bound for reading while rendering one of its faces.
export function windowGlass() {
  const streetCube = { value: null }, eye = new Float32Array(4);
  let faces = 0;
  return {
    uniforms: { streetCube, streetEye: { value: eye } },
    begin() { streetCube.value = null; eye[3] = 0; },
    finish(texture, face, { x, y, z }) {
      // Discard stale faces after teleporting. An incoming region has a fresh mask
      // even if its local coordinates happen to match those in the old region.
      if (Math.hypot(x - eye[0], y - eye[1], z - eye[2]) > 18) faces = 0;
      eye[0] = x; eye[1] = y; eye[2] = z;
      faces |= 1 << face;
      if (faces === 63) { streetCube.value = texture; eye[3] = 1; }
    }
  };
}

// Apply only to the glass mask left after the window reveal test. The built-in
// environment provides the sky, including when the local cube is unavailable.
export function applyGlass(shader, glass) {
  Object.assign(shader.uniforms, glass.uniforms);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
#ifdef FACADE_DEPTH
uniform samplerCube streetCube;
uniform vec4 streetEye;
#endif`).replace('#include <opaque_fragment>', `
if (fGlass > 0.01) {
  vec3 eyeRay = normalize(vViewPosition);
  float facing = clamp(dot(normal, eyeRay), 0.0, 1.0);
  float grazing = pow(1.0 - facing, 3.0);
  vec3 tint = mix(vec3(0.73, 0.89, 0.99), vec3(0.94, 0.99, 0.96), fWin);
  vec3 room = totalDiffuse * (0.64 - 0.34 * grazing) + totalEmissiveRadiance;
  vec3 sky = reflectedLight.indirectSpecular * (1.52 - 0.52 * grazing);
  #ifdef FACADE_DEPTH
    vec3 delta = cameraPosition - streetEye.xyz - vViewPosition * mat3(viewMatrix);
    float local = streetEye.w * (1.0 - smoothstep(20.0, 62.0, length(delta)));
    if (local > 0.0) {
      // Project the ray to the approximate opposite frontage, then look at
      // that point from the probe. Each pane has a slightly different tilt.
      vec3 ray = reflect(-eyeRay, normal) * mat3(viewMatrix);
      ray.y += (fWin - 0.5) * 0.022;
      vec3 dir = ray + delta * (facing / 19.0);
      vec3 street = textureCube(streetCube, dir).rgb;
      float fresnel = 0.27 + 0.51 * grazing;
      sky = mix(sky, min(street, vec3(3.0)) * fresnel, local);
      room *= 1.0 - local * fresnel;
    }
  #endif
  outgoingLight = mix(outgoingLight, room + sky * tint + reflectedLight.directSpecular, fGlass);
}
#include <opaque_fragment>`);
}
