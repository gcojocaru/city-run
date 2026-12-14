// Walls and roofs use one compact, linear RG8 array alongside the colour photos. A layer only for
// surfaces with relief. Keep the same UVs as the colour map, with canvas row zero at the bottom of
// the array. The shader reverses v on both to put the courses right side up.
import { SURFACES, WALL_SURFACES } from './building-fronts.js';

export const RELIEF = WALL_SURFACES.filter(key => SURFACES[key][3]);
export function packNormals(rgba, rg, offset) {
  for (let i = 0; i < rgba.length; i += 4) {
    rg[offset++] = rgba[i];
    rg[offset++] = rgba[i + 1];
  }
}

// Ask three.js for its derivative frame, but supply our own array sample instead of a normalMap.
// The frame is built from the surface metres, independent of the window atlas or the roof pitch.
export function applyRelief(shader, texture, uv, mask, wet) {
  if (!texture) return;
  shader.uniforms.reliefMap = { value: texture };
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <normalmap_pars_fragment>', `
#define USE_NORMALMAP_TANGENTSPACE
#include <normalmap_pars_fragment>
#undef USE_NORMALMAP_TANGENTSPACE
uniform highp sampler2DArray reliefMap;
const int reliefLayer[${WALL_SURFACES.length}] = int[](${WALL_SURFACES.map(k => RELIEF.indexOf(k)).join(', ')});`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 photoUV = ${uv};
  int layer = reliefLayer[int(photoUV.z + 0.5)];
  mat3 basis = getTangentFrame(-vViewPosition, normal, photoUV.xy);
  vec2 gx = dFdx(photoUV.xy), gy = dFdy(photoUV.xy);
  float strength = (${mask}) * (1.0 - smoothstep(45.0, 115.0, length(vViewPosition)));
  if (layer >= 0 && strength > 0.0) {
    vec2 slope = (textureGrad(reliefMap, vec3(photoUV.xy, float(layer)), gx, gy).rg * 255.0 - 128.0) / 127.0;
    slope.y = -slope.y; // photo v runs down, OpenGL green points up
    float tilt = dot(slope, slope);
    normal = normalize(basis * vec3(slope * (0.78 * strength), sqrt(max(0.12, 1.0 - tilt))));
    // Water collects along the steep edges of the mortar and tile lips before the faces soak through.
    float joint = smoothstep(0.02, 0.28, tilt) * strength;
    diffuseColor.rgb *= 1.0 - 0.27 * joint * min(1.0, 3.0 * (${wet}));
  }
}`);
}
