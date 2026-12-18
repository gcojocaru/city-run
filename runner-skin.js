import { seeded } from './geom.js';

// Approximate scattering by smoothing the transition from lit skin to shadow.
// Red spreads furthest. The extra area under each softened cosine is w²/6,
// so divide by 1 + w²/3 to retain the original integrated diffuse response.
// Keep Three's specular lobe and use the already shadowed incident light.
const lighting = '#include <lights_physical_pars_fragment>';
const skinLighting = `${lighting}
void RE_Direct_Skin(IncidentLight source, vec3 p, vec3 n, vec3 viewDir,
                    vec3 coatNormal, PhysicalMaterial material, inout ReflectedLight light) {
  RE_Direct_Physical(source, p, n, viewDir, coatNormal, material, light);
  float cosine = dot(n, source.direction);
  float lambert = max(cosine, 0.0);
  const vec3 w = vec3(0.58, 0.32, 0.20);
  vec3 edge = max(w - abs(cosine), 0.0);
  vec3 soft = (lambert + edge * edge / (4.0 * w)) / (1.0 + w * w / 3.0);
  light.directDiffuse += (soft - lambert) * source.color * BRDF_Lambert(material.diffuseContribution);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`;

export function shadeSkin(material) {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(lighting,skinLighting);
  };
  material.customProgramCacheKey = () => 'runner-skin';
  return material;
}

// The front half-turn projects directly onto the painted features. Wrap
// through the blank atlas margins on the return trip behind the ears so
// no triangle can stretch the eyes or lips across the side of the head.
export function faceU(x,halfWidth,halfTurns) {
  if (halfTurns<=1) return 0.5+x/192;
  const margin = 0.5-halfWidth/192;
  return 1+margin*(2*halfTurns-3);
}

// Face atlas coordinates are millimetres from eye level, positive down.
export function shade(ctx,x,y,w,h,colour) {
  ctx.save(); ctx.translate(x,y); ctx.scale(w,h);
  const gradient = ctx.createRadialGradient(0,0,0,0,0,1);
  gradient.addColorStop(0,colour); gradient.addColorStop(1,'transparent');
  ctx.fillStyle = gradient; ctx.fillRect(-1,-1,2,2); ctx.restore();
}

// Pack pore height in red and roughness in green. Keep a single CPU copy
// across outfit changes. Each runner owns and disposes its GPU texture.
let surface;
export function skinSurface(ctx,w,h) {
  if (!surface) {
    ctx.fillStyle = '#009e00'; ctx.fillRect(0,0,w,h);
    ctx.save(); ctx.translate(w/2,h/2); ctx.scale(2,2);
    shade(ctx,0,-36,58,37,'#008800');
    shade(ctx,0,11,15,39,'#007f00');
    shade(ctx,0,29,18,13,'#007f00');
    shade(ctx,0,64,22,7,'#006600');
    shade(ctx,0,92,32,23,'#008600');
    for (const side of [-1,1]) {
      shade(ctx,side*43,21,27,21,'#008c00');
      shade(ctx,side*32,0,15,6,'#008000');
    }
    ctx.restore();
    surface = ctx.getImageData(0,0,w,h);
    const random = seeded(742);
    for (let i=0;i<surface.data.length;i+=4) {
      // Fade before the temples where the UVs stretch around the scalp.
      const x = (i/4)%w-w/2;
      const mask = Math.min(1,Math.max(0,(144-Math.abs(x))/44));
      const pore = (random()**4-0.2)*mask;
      surface.data[i] = 160-165*pore;
      surface.data[i+1] += 22*pore;
    }
  }
  ctx.putImageData(surface,0,0);
}

// Eye coordinates are in millimetres, positive Y up. Both lids travel
// towards the same curved line. Effort narrows only the open part.
export function eyeRim(t,closed,effort) {
  const arch = 4*t*(1-t), x = 17+30*t;
  const line = -1.6+2.1*t-1.95*arch;
  const aperture = arch*(1-closed)*(1-0.16*effort);
  return { x,upper:line+(8.1-1.8*t)*aperture,lower:line-(1.2+1.2*t)*aperture };
}
