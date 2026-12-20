import { seeded } from './seeded.js';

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
  const vec3 w = vec3(0.71, 0.5, 0.38);
  vec3 edge = max(w - abs(cosine), 0.0);
  vec3 soft = (lambert + edge * edge / (4.0 * w)) / (1.0 + w * w / 3.0);
  light.directDiffuse += (soft - lambert) * source.color * BRDF_Lambert(material.diffuseContribution);
  #ifdef RUNNER_BODY
    // Only thin ear tissue transmits backlight. Use the same shadowed
    // radiance as the rest of the skin so the effect fades in shade.
    float through = earTransmission * max(-cosine, 0.0) * max(-dot(viewDir, source.direction), 0.0);
    light.directDiffuse += through * source.color * vec3(0.107,0.021,0.01) * sqrt(material.diffuseContribution);
  #endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`;

// The simulation accumulates heart-rate load and seconds at sprint speed.
// Use those totals so perspiration survives a recovery interval, pause or
// change of playback speed. The creator previews a warmed-up effort.
export function sweatLevel({ load = 0, sprint = 0 }) {
  return 1-Math.exp(-load/9-sprint/65);
}

// On the body, project a small repeating tile in the rest pose. Blend
// projections near their edges so the skin stays continuous at joints.
const bodyVaryings = `
varying vec3 skinPoint;
varying vec3 skinBlend;
`;
const bodySurface = `
  vec3 grain = texture2D(roughnessMap,skinPoint.yz).rgb * skinBlend.x
             + texture2D(roughnessMap,skinPoint.xz).rgb * skinBlend.y
             + texture2D(roughnessMap,skinPoint.xy).rgb * skinBlend.z;
  float moisture = sweat * (0.32 + 0.60 * grain.b);
  float roughnessFactor = roughness + 0.24 * (grain.g - 0.5) - 0.17 * moisture;
  diffuseColor.rgb *= 1.0 + vec3(0.20,0.26,0.32) * (grain.r - 0.5);
`;

// The face already has a linear surface map. Blue holds the distribution
// of sweat, with a broad film and small beads that catch moving light.
const faceSurface = `
  #include <roughnessmap_fragment>
  // The surface map stores pigment variation in alpha.
  float skinTint = texelRoughness.a - 0.75 + 0.18 * (texelRoughness.r - 0.63);
  diffuseColor.rgb *= 1.0 + skinTint * vec3(0.17,0.33,0.27);
  float moisture = sweat * texelRoughness.b;
  // Pores, creases and freckles share one texture lookup.
  vec3 detail = texture2D(bumpMap, vBumpMapUv).rgb;
  float pores = (detail.r - 0.5) * complexion.x;
  float freckles = detail.b * complexion.y;
  float crease = detail.g * complexion.z;
  diffuseColor.rgb *= (1.0 - vec3(0.57,0.79,0.85) * freckles)
    * (1.0 - vec3(0.35,0.46,0.49) * crease) * (1.0 + 0.48 * pores);
  roughnessFactor = clamp(roughnessFactor + 0.108 - 0.221 * complexion.w
    - 0.11 * pores - 0.205 * moisture, 0.34, 0.92);
  float relief = 0.54 * pores - 0.165 * crease + 0.30 * moisture;
`;
const response = `
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0,0.94,0.91), moisture);
  #include <lights_physical_fragment>
  // Lower normal-incidence reflectance than Three's default 4% dielectric.
  material.specularColor = vec3(mix(0.024, 0.032, moisture));
  material.specularColorBlended = material.specularColor;
`;

// Blend two vertical projections in bind space, weighted by the resting
// normal. Only arms and legs have a map with hair coverage and highlights.
const bodyHair = `
  vec3 p = skinPoint * vec3(0.833333,0.555556,0.833333) + vMapUv.x;
  vec2 coverage = texture2D(map,p.xy).rg * skinBlend.z
                + texture2D(map,p.zy+vec2(0.31,0.17)).rg * skinBlend.x;
  coverage *= vMapUv.y;
  vec3 hairTint = hairColour;
`;
const hairPigment = `
  vec3 pigment = hairTint * 0.46 + diffuseColor.rgb * 0.09;
  diffuseColor.rgb = mix(diffuseColor.rgb, pigment, coverage.r);
  diffuseColor.rgb += vec3(0.26,0.20,0.15) * coverage.g;
`;

export function shadeSkin(material,sweat,ear = false,hair = null,complexion = null) {
  const body = sweat && !material.bumpMap;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(lighting,skinLighting);
    if (hair) {
      shader.uniforms.hairColour = { value:hair.colour };
      shader.fragmentShader = 'uniform vec3 hairColour;\n'+shader.fragmentShader;
      if (hair.beard) {
        shader.uniforms.beardMap = { value:hair.beard };
        shader.vertexShader = 'attribute vec2 beardUV; varying vec2 whiskers;\n' +
          shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n whiskers = beardUV;');
        shader.fragmentShader = 'varying vec2 whiskers; uniform sampler2D beardMap;\n' +
          shader.fragmentShader.replace('#include <color_fragment>',`
            #include <color_fragment>
            vec3 strands = texture2D(beardMap,whiskers).rgb;
            vec2 coverage = strands.rg;
            vec3 hairTint = hairColour * (0.61 + 1.36 * strands.b);
            ${hairPigment}
          `).replace('#include <lights_physical_fragment>',`
            roughnessFactor = mix(roughnessFactor,0.83,coverage.r);
            #include <lights_physical_fragment>
          `);
      } else shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',bodyHair+hairPigment);
    }
    if (!sweat) return;
    shader.uniforms.sweat = sweat;
    if (body) {
      shader.uniforms.earTransmission = { value:ear ? 1 : 0 };
      shader.vertexShader = bodyVaryings + shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        skinPoint = position * 6.0;
        skinBlend = normal * normal;
      `);
      shader.fragmentShader = bodyVaryings + '#define RUNNER_BODY\nuniform float earTransmission;\n' + shader.fragmentShader;
    } else {
      shader.uniforms.complexion = { value:complexion };
      shader.fragmentShader = 'uniform vec4 complexion;\n' +
        shader.fragmentShader.replace('#include <normal_fragment_maps>',`
          normal = perturbNormalArb(-vViewPosition, normal,
            vec2(dFdx(relief), dFdy(relief)), faceDirection);
        `);
    }
    shader.fragmentShader = 'uniform float sweat;\n'
      + shader.fragmentShader.replace('#include <roughnessmap_fragment>',body ? bodySurface : faceSurface)
        .replace('#include <lights_physical_fragment>',response);
  };
  const program = sweat ? (body ? 'runner-body' : 'runner-face') : 'runner-skin';
  material.customProgramCacheKey = () => program + (hair ? '-hair' : '');
  return material;
}

// Interpolate a repeatable lattice across the image. Wrap the final
// row and column so the same field can tile across the limbs.
function surfaceNoise(w,h,size,random,apply) {
  const grid = Array.from({length:size*size},()=>random()-0.5);
  const at = (x,y)=>grid[(y%size)*size+x%size];
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const u = x*size/w, v = y*size/h, a = Math.floor(u), b = Math.floor(v);
    const row = j=>at(a,j)*(1-u+a)+at(a+1,j)*(u-a);
    const noise = row(b)*(1-v+b)+row(b+1)*(v-b);
    apply(4*(y*w+x),noise);
  }
}

// A tile of pigment, roughness and sweat variation, from millimetre
// pores to centimetre patches. Wrap the noise lattice at every scale.
let tile;
export function bodySurfaceMap(ctx,w,h) {
  if (!tile) {
    tile = ctx.createImageData(w,h);
    const random = seeded(2356);
    for (let i=0;i<tile.data.length;i+=4) {
      tile.data[i] = 128;
      tile.data[i+1] = 128+112*(random()-0.5);
      tile.data[i+2] = 128;
      tile.data[i+3] = 255;
    }
    for (const size of [8,24,64]) surfaceNoise(w,h,size,random,(i,noise)=>{
      tile.data[i] += 72*noise;
      tile.data[i+1] += 81*noise;
      tile.data[i+2] += 140*noise;
    });
  }
  ctx.putImageData(tile,0,0);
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

// Draw the high-frequency face detail once in resting face coordinates.
// Canvas Y is positive down. A single cached image serves every preset.
let detailMap;
export function skinDetailMap(ctx,w,h) {
  if (detailMap) return ctx.putImageData(detailMap,0,0);
  ctx.save();
  ctx.fillStyle = '#000'; ctx.fillRect(0,0,w,h);
  ctx.translate(w/2,h/2); ctx.scale(w/192,h/256);
  const random = seeded(294);
  // Broken, tapering folds with a slight ripple. Vary their extent
  // on each side of the forehead and around the outer eye.
  function fold(x,y,dx,dy,bow,width,strength) {
    ctx.beginPath();
    for (let i=0;i<=40;i++) {
      const t = i/40;
      ctx.lineTo(x+t*dx,y+t*dy+4*t*(1-t)*bow+0.23*Math.sin(16*t+x)+0.2*random());
    }
    const fade = ctx.createLinearGradient(x,y,x+dx,y+dy);
    fade.addColorStop(0,'#00ff0000'); fade.addColorStop(0.45,'#00ff00');
    fade.addColorStop(1,'#00ff0000');
    ctx.strokeStyle = fade;
    for (const scale of [3,1]) {
      ctx.lineWidth = width*scale; ctx.globalAlpha = strength/(scale*scale);
      ctx.stroke();
    }
  }
  for (let i=0;i<3;i++) fold(-41+10*random(),-31-8*i,64+14*random(),1-3*random(),2+i,0.49,0.57-0.08*i);
  for (const side of [-1,1]) {
    ctx.save(); ctx.scale(side,1);
    fold(6,-12,1+3*random(),-16,-1,0.55,0.44);
    for (let i=0;i<4;i++) fold(44,1+i,12+6*random(),i*3-3,-0.9,0.43,0.68);
    fold(16,4,31,2,4+random(),0.57,0.55);
    fold(20,9,22,1,2,0.37,0.36);
    fold(17,34,13,25,-4,0.8,0.42);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  // Group freckles over the nose and cheeks. A few larger marks
  // have an irregular outline made from overlapping spots.
  ctx.globalCompositeOperation = 'lighter';
  for (let i=0;i<480;i++) {
    const x = random()*118-59;
    const y = 8+14*(random()+random())-5*Math.sin(x*0.1);
    const r = 0.35+1.26*random()**3;
    ctx.globalAlpha = 0.44+0.56*random();
    shade(ctx,x,y,r,r*0.84,'#0000ff');
    if (r>1) shade(ctx,x+0.23*r,y-0.1*r,r*0.72,r*0.6,'#0000ff97');
  }
  ctx.restore();
  detailMap = ctx.getImageData(0,0,w,h);
  const pixels = detailMap.data;
  // A shallow pit with a low rim, strongest across the central face.
  // Keep the edges neutral where the projection wraps over the temples.
  for (let i=0;i<pixels.length;i+=4) pixels[i] = 128;
  for (let i=0;i<35000;i++) {
    const x = 134*random()-67, y = 155*random()-57;
    const skin = Math.min(1,(67-Math.abs(x))/15,(y+57)/12,(98-y)/12);
    const strength = skin*(0.35+0.65*random())*(Math.abs(x)<36 && y>9 && y<40 ? 1 : 0.62);
    const cx = w*(0.5+x/192), cy = h*(0.5+y/256), r = 0.64+0.85*random();
    for (let v=Math.floor(cy)-2;v<=cy+2;v++) for (let u=Math.floor(cx)-2;u<=cx+2;u++) {
      const d = ((u-cx)**2+0.77*(v-cy)**2)/(r*r);
      if (d<2.2) pixels[4*(v*w+u)] += strength*124*(d-0.9)*(1-d/2.2)**2;
    }
  }
  ctx.putImageData(detailMap,0,0);
}

// Pack grain, roughness, sweat and pigment into RGBA. The map
// controls the surface only, so alpha never changes skin opacity.
let surface;
export function skinSurface(ctx,w,h) {
  if (!surface) {
    ctx.fillStyle = '#00ac04'; ctx.fillRect(0,0,w,h);
    ctx.save(); ctx.translate(w/2,h/2); ctx.scale(2,2);
    shade(ctx,0,-36,58,37,'#009ac8');
    shade(ctx,0,11,15,39,'#0090aa');
    shade(ctx,0,29,18,13,'#0090aa');
    shade(ctx,0,64,22,7,'#007409');
    shade(ctx,0,92,32,23,'#00993a');
    for (const side of [-1,1]) {
      shade(ctx,side*58,-20,14,29,'#009995');
      shade(ctx,side*43,21,27,21,'#009d72');
      shade(ctx,side*32,0,15,6,'#00a00a');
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
      surface.data[i+1] += 47*pore;
      surface.data[i+3] = 191-34*pore;
      surface.data[i+2] *= 0.75+0.5*random();
    }
    // Several scales of mottling break up the smooth cheek gradients.
    // Fade at the atlas margins before the projection wraps behind the ears.
    const pigment = seeded(427);
    for (const size of [14,36,83,171]) surfaceNoise(w,h,size,pigment,(i,noise)=>{
      const mask = Math.max(0,Math.min(1,(144-Math.abs((i/4)%w-w/2))/44));
      surface.data[i+1] += 18*noise*mask;
      surface.data[i+3] += 48*noise*mask;
    });
    // Cluster beads above the brows, along the temples and cheekbones.
    for (let j=0;j<265;j++) {
      const x = Math.floor(w*(0.17+0.66*random()));
      const y = Math.floor(h*(0.26+0.41*random()));
      const centre = 4*(y*w+x)+2;
      if (surface.data[centre]<32) continue;
      const radius = 1.2+2.2*random()**2;
      for (let dy=-4;dy<=4;dy++) for (let dx=-3;dx<=3;dx++) {
        const dome = Math.max(0,1-(dx*dx+0.65*dy*dy)/(radius*radius));
        const k = centre + 4*(dy*w+dx);
        surface.data[k] += dome*(255-surface.data[k]);
      }
    }
  }
  ctx.putImageData(surface,0,0);
}

// Short, smooth shifts between fixations while standing. Return the
// displacement in millimetres, with a centred gaze for static poses.
export function restingGaze(seconds=0) {
  const t = seconds%8.8;
  const move = start=>{
    const u = Math.min(1,Math.max(0,(t-start)/0.09));
    return u*u*(3-2*u);
  };
  return 0.56*(move(1.14)-move(2.11))-0.72*(move(4.38)-move(5.22))
    +0.32*(move(6.89)-move(7.95));
}

// Stretch the original pupil and iris fibres together, keeping the outer
// ring fixed. Use the brightest directional source so the pupil responds
// to the preview lights and the course sun without repainting the atlas.
export function shadeEye(material) {
  material.onBeforeCompile = shader => {
    // These coordinates follow the lids even as the iris looks around.
    shader.vertexShader = 'attribute vec2 lidCoord; varying vec2 vLid;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLid = lidCoord;');
    shader.fragmentShader = 'varying vec2 vLid;\n' + shader.fragmentShader.replace('#include <map_fragment>',`
      float brightness = 0.0;
      #if NUM_DIR_LIGHTS > 0
        for (int i=0; i<NUM_DIR_LIGHTS; i++) {
          brightness = max(brightness,dot(directionalLights[i].color,vec3(0.213,0.715,0.072)));
        }
      #endif
      vec2 atlas = vec2(36.0,18.0);
      vec2 centre = vec2(0.5,0.5+0.95/18.0);
      vec2 offset = (vMapUv-centre)*atlas;
      float radius = length(offset);
      float pupil = mix(3.22,1.56,smoothstep(0.1,3.32,brightness));
      float iris = clamp((radius-pupil)/(5.6-pupil),0.0,1.0);
      float sampleRadius = 2.32*min(1.0,radius/pupil) + (5.6-2.32)*iris;
      vec2 shift = offset * ((sampleRadius-radius)/max(radius,0.001));
      vec2 eyeUV = vMapUv + shift * (1.0-step(5.6,radius)) / atlas;
      diffuseColor *= texture2D(map,eyeUV);
      // The pink fold in the inner corner curves around the white of
      // the eye. Its width stays fixed when the lids close.
      float y = 2.0*vLid.y-1.0;
      float fold = vLid.x - 0.026*y*y;
      float duct = 1.0-smoothstep(0.074,0.112,fold);
      diffuseColor.rgb *= mix(vec3(1.0),vec3(1.55,0.65,0.56),duct);
      diffuseColor.rgb *= 0.72+0.28*smoothstep(0.0,0.021,abs(fold-0.08));
    `).replace('#include <opaque_fragment>',`
      // A faint sky reflection rolls over the wet cornea as the head
      // turns. The lash strip occupies a separate swatch above the eye.
      #if NUM_HEMI_LIGHTS > 0
        vec3 ray = reflect(-geometryViewDir,normal);
        float sky = smoothstep(-0.06,0.36,dot(ray,hemisphereLights[0].direction));
        float wet = (1.0-smoothstep(5.8,9.0,radius)) * (1.0-step(0.9,vMapUv.y));
        // A narrow meniscus reflects the sky just above the lower lid.
        float rim = 1.0-smoothstep(0.0,0.031,abs(vLid.y-0.043));
        float film = rim * smoothstep(0.025,0.16,vLid.x) * (1.0-smoothstep(0.76,0.97,vLid.x));
        outgoingLight += hemisphereLights[0].skyColor *
          ((0.004+0.022*sky)*wet + (0.026+0.088*sky)*film);
      #endif
      // Broaden the directional reflection to represent a finite
      // light source. Keep the highlight off the lashes and eye corners.
      #if NUM_DIR_LIGHTS > 0
        float cornea = (1.0-smoothstep(4.0,6.0,radius)) * (1.0-step(0.9,vMapUv.y));
        for (int i=0; i<NUM_DIR_LIGHTS; i++) {
          vec3 halfway = normalize(geometryViewDir+directionalLights[i].direction);
          float glint = pow(max(0.0,dot(normal,halfway)),225.0);
          outgoingLight += cornea * glint * directionalLights[i].color * 0.33;
        }
      #endif
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = ()=>'runner-eye-waterline';
  return material;
}

// Coordinates are in millimetres from the iris centre. The curvature
// flattens beyond the cornea as it merges into the sclera.
export function corneaNormal(x,y,out=[],offset=0) {
  const radius = 8.4+0.042*(x*x+y*y);
  const nx = x/radius, ny = y/radius;
  out[offset] = nx;
  out[offset+1] = ny;
  out[offset+2] = -Math.sqrt(1-nx*nx-ny*ny);
  return out;
}

// Eye coordinates are in millimetres, positive Y up. Both lids travel
// towards the same curved line. Effort narrows only the open part.
export function eyeRim(t,closed,effort,smile = 0) {
  const arch = 4*t*(1-t), x = 17+30*t;
  // A recessed inner corner and a slight rise where the lower lid
  // meets the tear duct interrupt the otherwise smooth arc.
  const corner = Math.exp(-(((t-0.06)/0.057)**2));
  const line = -1.55+2.64*t-2.18*arch-0.34*corner;
  const rise = Math.exp(-(((t-0.139)/0.066)**2));
  const aperture = arch**0.84*(1-closed)*(0.965-0.133*effort);
  const upper = line+(8.48-2.72*t-1.4*corner)*aperture;
  const cheek = smile*(0.91+0.6*t);
  const lower = line-Math.max(0,1.12+1.48*t-0.89*rise-cheek)*aperture;
  return { x,upper,lower };
}
