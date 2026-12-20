// Hair grows in the resting skin coordinates so that it follows the
// existing rig and the face editor, including changes in muscle shape.
import { seeded } from './seeded.js';

function fade(x,start,end) {
  const t = Math.min(1,Math.max(0,(x-start)/(end-start)));
  return t*t*(3-2*t);
}

// The elbow and knee are at y=0. The outer forearm and the shin carry
// most of the hair. Leave the palms, armpits and joint creases clear.
export function growth(x,y,z,side,arm) {
  const outside = side*x/Math.max(0.001,Math.hypot(x,z));
  if (arm) {
    const forearm = 1-0.76*fade(y,-0.052,0.038);
    return forearm*(0.24+0.76*fade(outside,-0.82,0.43))
      *fade(y,-0.233,-0.18)*(1-fade(y,0.11,0.185));
  }
  const knee = 0.42+0.58*fade(Math.abs(y),0.005,0.071);
  const thigh = 1-fade(y,0.04,0.18)*(0.39+0.36*fade(-outside,0.1,0.9));
  return knee*thigh*fade(y,-0.41,-0.33)*(1-fade(y,0.21,0.31));
}

// Use the spare limb UVs for a phase offset and the local coverage.
// Projection in the shader avoids a seam on the closed rings of skin.
export function hairUV(position,side,arm) {
  const uv = new Float32Array(2*position.count);
  for (let i=0;i<position.count;i++) {
    uv[2*i] = (side<0 ? 0.41 : 0)+(arm ? 0.23 : 0);
    uv[2*i+1] = growth(position.getX(i),position.getY(i),position.getZ(i),side,arm);
  }
  return uv;
}

// Draw a tapered, curved filament from root to tip.
function strand(ctx,x,y,dx,dy,width,bend) {
  ctx.beginPath(); ctx.moveTo(x-width,y);
  ctx.quadraticCurveTo(x+dx*0.5+bend-width,y+dy*0.48,x+dx,y+dy);
  ctx.quadraticCurveTo(x+dx*0.5+bend+width,y+dy*0.48,x+width,y);
  ctx.fill();
}

// One repeating 20 × 30 cm field per density. Red is pigment coverage,
// green catches the light along individual shafts. Cache across outfits.
const fields = new Map();
export function hairField(ctx,w,h,style) {
  const key = style+'-'+w+'-'+h;
  if (fields.has(key)) return ctx.putImageData(fields.get(key),0,0);
  const random = seeded(776);
  const count = { light:1750,natural:3700,dense:6200 }[style];
  ctx.save(); ctx.scale(w/200,h/300);
  ctx.fillStyle = '#000'; ctx.fillRect(0,0,200,300);
  for (let i=0;i<count;i++) {
    const x = 200*random(), y = 300*random();
    const flow = Math.sin(x*Math.PI/50+1.2*Math.sin(y*Math.PI/75));
    const len = (3.4+8.8*random())*(style==='light' ? 0.72 : style==='dense' ? 1.24 : 1);
    const dx = len*(0.44*flow+0.88*(random()-0.5));
    const bend = (random()-0.5)*len*0.54;
    const width = 0.095+0.18*random(), alpha = 0.38+0.57*random();
    const highlight = random()<0.23;
    for (const u of [x,x<100 ? x+200 : x-200]) for (const v of [y,y-300]) {
      if (u< -18 || u>218 || v< -16) continue;
      ctx.fillStyle = '#f00'; ctx.globalAlpha = alpha*0.38;
      ctx.beginPath(); ctx.arc(u,v,0.4,0,Math.PI*2); ctx.fill();
      ctx.globalAlpha = alpha;
      strand(ctx,u,v,dx,len,width,bend);
      if (highlight) {
        ctx.fillStyle = '#0f0'; ctx.globalAlpha = 0.52;
        strand(ctx,u+0.29,v,dx,len,0.11,bend);
      }
    }
  }
  ctx.restore();
  fields.set(key,ctx.getImageData(0,0,w,h));
}

const stops = [[0,62],[0.27,65],[0.54,69],[0.77,65],[0.91,53],[1.04,32],[1.2,25],[1.34,-9],
  [1.44,13],[1.61,17],[1.78,12],[1.96,-13],[2.15,-32],[2.65,-44],[Math.PI,-45]];
// Angle around the head from the middle of the forehead, in radians.
// The scalp and its contact shadow use the same boundary in millimetres.
export function hairline(a,style,cap) {
  const close = style==='buzz' || style==='curls' || style==='fade';
  const swept = !cap && (style==='short' || style==='fade');
  const u = Math.abs(a);
  const k = Math.max(1,stops.findIndex(([x])=>x>=u)), [lo,h] = stops[k-1], [hi,l] = stops[k];
  const fringe = Math.max(0,Math.cos(a));
  const edge = 1.4*Math.sin(11*a)+0.86*Math.sin(24*a)+0.46*Math.sin(53*a);
  const fringeY = close ? 3*Math.cos(5*a)-3 : swept ? -4-9*Math.sin(4*a)-1.8*Math.sin(13*a) : 4*Math.sin(5*a+0.2);
  const nape = close ? 9*fade(u,1.9,2.58) : 0;
  return h+(l-h)*(u-lo)/(hi-lo)+edge+fringeY*fringe+nape;
}

// Fade the shadow down the forehead and behind the ears. Keep the
// closely clipped temples lighter than the overhanging front locks.
export function hairShadow(distance,angle,style,cap) {
  const cropped = style==='fade' || style==='curls';
  const overhang = cap || style==='buzz' ? 0 : cropped ? 1-fade(Math.abs(angle),0.76,1.38) : 1;
  const depth = 0.095+(style==='curls' ? 0.29 : 0.19)*overhang;
  return 1-depth*(1-fade(distance,-2,6+7*overhang));
}

// Cut irregular, fine gaps into the first few millimetres of hair.
// Correlated columns form tufts, individual speckles break up clipped ends.
export function hairlineMask(ctx,w,h) {
  const key = 'hairline-'+w+'-'+h;
  if (fields.has(key)) return ctx.putImageData(fields.get(key),0,0);
  const random = seeded(391), image = ctx.createImageData(w,h);
  for (let i=0;i<w;i++) {
    const angle = 2*Math.PI*i/w;
    const tuft = 0.04*Math.sin(109*angle)+0.04*Math.sin(184*angle)+0.15*(random()-0.5);
    for (let j=0;j<h;j++) {
      const k = (j*w+i)*4;
      // Three samples green for alpha maps. Leave the top row fully
      // opaque for strands that share this material beyond the edge.
      const density = 1-j/(h-1);
      const noise = tuft+0.55*(random()-0.5);
      image.data[k+1] = 255*(density+noise*4*density*(1-density));
      image.data[k+3] = 255;
    }
  }
  fields.set(key,image);
  ctx.putImageData(image,0,0);
}

// Wrap hair around the skull independently of the frontal colour map.
// The front half-turn spans 240 mm. Compress the blank back half into
// the outer margins, with the UV seam behind the ear.
export function beardU(arc) {
  return arc<=1 ? 0.125+0.75*arc : 0.875+0.25*(arc-1);
}

// The back half of the atlas crosses U=1. Wrap the extra copy of
// the seam vertex exactly as the repeating texture sampler does.
export const beardX = u => (u%1-0.5)*320;

// Millimetres around the head from the centreline, positive Y down.
// Leave the lips bare and blend the sideburns into a sloping cheek line.
export function beardDensity(x,y,style) {
  const a = Math.abs(x), full = style==='full';
  // Two fans joined below the philtrum, tapering around the corners.
  const wing = fade(a,12,36);
  const moustache = fade(y,40+4*wing,47+4*wing)*(1-fade(y,51.2+5*wing,55.6+5*wing))
    *(0.71+0.29*fade(a,0,5.5))*(1-fade(a,19,36));
  const ends = fade(a,21,32)*(1-fade(a,32,39))*fade(y,45,55)*(1-fade(y,56,65));
  if (style==='moustache') return Math.max(moustache,0.64*ends);
  // The narrow gap on each side of the soul patch closes at the chin.
  const join = fade(y,69,88);
  const corners = fade(a,21-3*join,28-4*join)*(1-fade(a,35,47))*fade(y,45,56)*(1-fade(y,77,89));
  const tuftLine = 69+1.7*fade(a,3,16)+0.76*Math.sin(0.55*a);
  const patch = fade(y,tuftLine,77)*(1-fade(a,5+11*join,18+17*join));
  const chin = fade(y,(full ? 70 : 74)+0.002*a*a,86+0.003*a*a);
  if (style==='goatee') {
    const tuft = chin*(1-fade(a,32,44+0.53*Math.max(0,y-74)));
    return Math.max(moustache,corners,patch,tuft,0.18*fade(y,69,75)*(1-fade(a,30,40)))*(1-fade(y,105,110));
  }
  // The cheek line rises towards the temple. Stagger the two sides
  // slightly without moving the corners of the mouth.
  const drift = 1.04*Math.sin(0.31*a)+0.74*Math.sin(0.59*a)+0.68*Math.sin(0.87*a);
  const line = 62-0.009*(a-23)**2+drift+(full ? 1.5*Math.sin(x*0.13) : 0);
  const temple = fade(a,68,91);
  const high = Math.max(40-32*temple,line-(full ? 17 : 8));
  const cheeks = fade(y,high,high+(full ? 23 : 24))*fade(a,23-6*join,36-10*join);
  const sideburn = fade(a,83,99)*fade(y,-23,13);
  const edge = 99+17*fade(y,13,52)+(full ? 24*fade(y,60,98) : 0);
  const lower = full ? 1-fade(y,109,115) : 1-fade(y,102,111);
  const underLip = (full ? 0.34 : 0.12)*fade(y,tuftLine,78)*(1-fade(a,24,33));
  return Math.max(moustache,corners*(full ? 1 : 0.73),patch*0.86,underLip,cheeks,chin,sideburn)
    *(1-fade(a,edge,edge+13))*fade(y,-24,0)*lower;
}

// Nearby whiskers share a bend. The moustache sweeps out, the sides
// turn in towards the jaw and the chin falls almost straight down.
export function beardFlow(x,y) {
  const a = Math.abs(x);
  const lip = (1-fade(y,51,62))*(1-fade(a,24,39));
  const jaw = -0.67*fade(a,30,65)*fade(y,14,52)*(1-fade(y,78,105));
  const wave = 0.22*Math.sin(x*0.32+y*0.13)+0.14*Math.sin(x*0.67-y*0.16);
  return Math.sign(x)*(lip*(0.69+0.36*fade(a,0,13))+(1-lip)*jaw)+wave;
}

// Keep tips away from the lip opening. Apply the same limit to the
// painted fibres and the longer 3D strands on the detailed model.
export function beardLength(x,y,length) {
  const a = Math.abs(x);
  if (y>=59 || a>=30) return length;
  const edge = 56.8+2.2*fade(a,8,22)+2.3*fade(a,22,30);
  return Math.min(length,Math.max(0,edge-y));
}

// Contact shadow in the resting neck coordinates, in metres. The
// shorter goatee covers only the throat. Keep the collar clear.
export function beardShadow(style,height,front) {
  const shade = style==='full' ? 0.5*fade(front,0,0.78) :
    style==='goatee' ? 0.32*fade(front,0.55,1) : style==='trimmed' ? 0.19*fade(front,0.08,1) : 0;
  return 1-shade*fade(height,0.466,0.537);
}

// A soft layer of pigment below sharper individual whiskers. Paint this
// once per style, independent of the runner's skin and hair colours.
export function beardField(ctx,w,h,style) {
  const key = style+'-'+w+'-'+h;
  if (fields.has(key)) return ctx.putImageData(fields.get(key),0,0);
  const random = seeded(127);
  const [length,shadow,count] = {
    shadow:[0.47,0.14,16000], stubble:[1.57,0.21,23500], trimmed:[4.2,0.62,54000],
    moustache:[6.2,0.7,61000], goatee:[6.7,0.72,59000], full:[8.2,0.85,69000]
  }[style];
  const base = ctx.createImageData(w,h);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const x = (i+0.5)*320/w-160, y = (j+0.5)*160/h-32;
    const k = 4*(j*w+i), density = beardDensity(x,y,style);
    const tuft = Math.sin(0.47*x+0.18*y)+Math.sin(0.23*x-0.09*y);
    base.data[k] = 255*shadow*density**1.35*(0.84+0.26*random()+0.08*tuft);
    base.data[k+3] = 255;
  }
  ctx.putImageData(base,0,0);
  ctx.save(); ctx.scale(w/320,h/160); ctx.translate(160,32);
  for (let i=0;i<count;i++) {
    const x = random()*260-130, y = random()*124-16;
    const density = beardDensity(x,y,style);
    if (density===0) continue;
    const a = Math.abs(x);
    const lip = y<58 && a<33;
    const len = beardLength(x,y,Math.min(length,lip ? 6 : 9)*(0.5+0.82*random()));
    if (!len) continue;
    const dx = len*(beardFlow(x,y)+0.56*(random()-0.5));
    const glint = random()<0.075;
    ctx.fillStyle = glint ? '#cf47f0' : random()<0.58 ? '#ff0070' : '#f00';
    ctx.globalAlpha = Math.sqrt(density)*(0.38+0.60*random())*(style==='shadow' ? 0.63 : 1);
    strand(ctx,x,y,dx,len,0.09+random()*0.18,len*(0.18*Math.sin(x*0.4+y*0.22)+0.36*(random()-0.5)));
  }
  ctx.restore();
  fields.set(key,ctx.getImageData(0,0,w,h));
}

// Brows start upright near the bridge, then lie flatter towards the
// temple. Stagger both ends of the strokes to avoid a solid outline.
export function brow(ctx,colour,side) {
  const random = seeded(82+side), detailed = ctx.canvas.width>384;
  const count = detailed ? 430 : 235;
  ctx.save();
  for (let i=0;i<count;i++) {
    const t = (i+random())/count, x = 10+41*t+1.2*(random()-0.5);
    const arch = -14.1-4.2*Math.sin(Math.PI*t)+2.1*t**3+side*(0.55-t);
    const spread = 4.3-2.85*t**2;
    const across = 2*random()-1, upright = 1-fade(t,0,0.36);
    const y = arch+spread*across+1.65*upright;
    // Hairs on the upper and lower margins converge along the arch.
    const length = 0.58+0.65*random();
    const dx = length*(5.6-4.5*upright+1.5*random());
    const dy = length*(-3.3*upright-1.94*across*(1-t)
      -1.25*Math.cos(Math.PI*t)+2.6*t**3+1.6*(random()-0.5));
    const taper = (0.27+0.73*fade(t,0,0.18))*(1-0.8*t**4);
    const glint = random()<0.075;
    ctx.globalAlpha = (glint ? 0.21 : 0.31+0.48*random())*taper;
    ctx.fillStyle = glint ? '#b38964' : colour;
    // Draw in a local frame so the tapered stroke keeps its thickness
    // even where the brow grows horizontally.
    ctx.save(); ctx.translate(x,y); ctx.rotate(Math.atan2(-dx,dy));
    const width = (0.08+0.14*random())*(detailed ? 1 : 1.5);
    strand(ctx,0,0,0,Math.hypot(dx,dy),width,1.2*random()-0.19);
    ctx.restore();
  }
  ctx.restore();
}

// A few loose hairs cross the larger sculpted locks, lifting away from
// the head before returning to the scalp. Sample the existing grid so
// the ribbons follow both swept and tied styles without extra draws.
export function looseHairs(vertices,colours,uv,indices,n,rows,swept,fade=false,tied=false) {
  const random = seeded(692), stride = rows+1;
  for (let k=0;k<(tied ? 350 : 680);k++) {
    const start = 1+Math.floor(random()*(rows-11)), col = n*random();
    if (fade && vertices[3*(Math.floor(col)*stride+start)+1]<0.064) continue;
    const length = tied ? 3+Math.floor(random()*5) : 5+Math.floor(random()*Math.min(14,rows-1-start-5));
    const angle = col*2*Math.PI/n-Math.PI;
    const sweep = tied ? 2.7*length*Math.sin(angle) : swept ? -7*Math.max(0,Math.cos(angle)) : 0;
    const drift = 4*(random()-0.5)+sweep;
    const lift = 0.0011+(tied ? 0.003 : 0.005)*random()**3;
    const half = 0.042+0.08*random(), tone = 0.42+(tied ? 0.92 : 1.36)*random();
    for (let j=0;j<=length;j++) {
      const t = j/length, y = start+j, bow = Math.sin(Math.PI*t);
      const base = vertices.length/3;
      for (const sign of [-1,1]) {
        const c = (n+col+t*drift+sign*half*(0.1+bow))%n;
        const f = c-Math.floor(c), a = Math.floor(c)*stride+y, b = a+stride;
        const offset = 1+(lift*bow-0.00048)/0.1;
        for (let m=0;m<3;m++) {
          vertices.push((vertices[3*a+m]*(1-f)+vertices[3*b+m]*f)*offset);
          colours.push(tone);
        }
        uv.push(uv[2*a]*(1-f)+uv[2*b]*f,uv[2*a+1]*(1-f)+uv[2*b+1]*f);
      }
      if (j) indices.push(base-2,base,base-1,base,base+1,base-1);
    }
  }
}

// Displace the resting surface under the hair so even the lower detail
// silhouette changes. Fade lateral offsets as the skull converges on its
// lowest point. Every copy of that vertex must have the same position.
export function shapeBeard(rest,uv,style) {
  if (!['trimmed','moustache','goatee','full'].includes(style)) return;
  const drop = style==='full' ? 14 : style==='goatee' ? 7 : style==='trimmed' ? 2 : 0;
  for (let i=0;i<rest.length/3;i++) {
    const x = beardX(uv[2*i]), y = (0.8-uv[2*i+1])*160;
    const a = Math.abs(x), angle = x*Math.PI/240;
    const density = beardDensity(x,y,style);
    const bottom = fade(y,97,110);
    const chin = fade(y,63,106);
    const lip = 1-fade(y,53,65);
    const depth = density*(1-bottom)*(lip*1.75+(1-lip)*drop*(0.27+0.34*chin));
    // A broad falloff under the chin keeps the underside smooth even
    // where the edge of a goatee is sharply trimmed.
    const border = style==='goatee' ? 1-fade(a,30,105) : 1-fade(a,92,154);
    const weight = ((1-chin)*density+chin*border)*(1-bottom)+bottom;
    rest[3*i] += depth*Math.sin(angle)/1000;
    rest[3*i+1] -= (drop*weight*chin*(1-0.31*fade(a,19,84)*(1-bottom))+density*lip*0.55)/1000;
    rest[3*i+2] -= (depth*Math.cos(angle)+bottom*drop*0.35)/1000;
  }
}

// A line of constant U follows a strand. For edges AB and AC the vector
// AB*dU(AC) - AC*dU(AB) has zero change in U. Average the neighbouring
// triangles at each vertex to carry reflections smoothly across the mesh.
// Strips with constant U (fine roots) have no preferred direction.
export function fibreAxes(position,uv,indices) {
  const sum = new Float32Array(position.length);
  for (let i=0;i<indices.length;i+=3) {
    const a = indices[i], b = indices[i+1], c = indices[i+2];
    const ab = uv[2*b]-uv[2*a], ac = uv[2*c]-uv[2*a];
    for (let d=0;d<3;d++) {
      const origin = position[3*a+d];
      const v = (position[3*b+d]-origin)*ac-(position[3*c+d]-origin)*ab;
      sum[3*a+d] += v;
      sum[3*b+d] += v;
      sum[3*c+d] += v;
    }
  }
  const axes = new Int8Array(sum.length);
  for (let i=0;i<sum.length;i+=3) {
    const length = Math.hypot(sum[i],sum[i+1],sum[i+2]);
    if (length>1e-12) for (let d=0;d<3;d++) axes[i+d] = Math.round(127*sum[i+d]/length);
  }
  return axes;
}

// A narrow reflection across the strands sits over a wider coloured sheen.
export function shadeHair(material) {
  const lighting = '#include <lights_physical_pars_fragment>';
  const surface = '#include <lights_physical_fragment>';
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 hairAxis; varying vec3 fibreAxis;\n' +
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        fibreAxis = mat3(modelViewMatrix)*hairAxis;
      `);
    shader.fragmentShader = 'varying vec3 fibreAxis;\n' + shader.fragmentShader.replace(lighting,`${lighting}
      vec3 fibre;
      float glint;
      void RE_Direct_Hair(IncidentLight source, vec3 p, vec3 n, vec3 viewDir,
                          vec3 coatNormal, PhysicalMaterial mat, inout ReflectedLight light) {
        vec3 energy = source.color * saturate(dot(n,source.direction));
        light.directDiffuse += energy * BRDF_Lambert(mat.diffuseContribution);
        vec3 h = normalize(source.direction + viewDir);
        float along = dot(h,fibre);
        float facing = saturate(dot(n,h));
        float gloss = exp(-38.0*along*along);
        float sheen = exp(-9.0*along*along);
        vec3 tint = sqrt(mat.diffuseContribution);
        light.directSpecular += energy * facing * facing * glint
          * (vec3(0.018)*gloss + 0.054*tint*sheen);
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Hair
    `).replace(surface,`
      fibre = fibreAxis * inversesqrt(max(dot(fibreAxis,fibreAxis),0.08));
      glint = dot(fibre,fibre);
      #ifdef USE_MAP
        glint *= smoothstep(0.16,0.98,sampledDiffuseColor.r);
      #else
        glint *= 0.48;
      #endif
      ${surface}
    `);
  };
}
