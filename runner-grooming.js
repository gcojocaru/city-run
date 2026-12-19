// Hair grows in the resting skin coordinates so that it follows the
// existing rig and the face editor, including changes in muscle shape.
import { seeded } from './geom.js';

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

// Wrap hair around the skull independently of the frontal colour map.
// The front half-turn spans 240 mm. Compress the blank back half into
// the outer margins, with the UV seam behind the ear.
export function beardU(arc) {
  return arc<=1 ? 0.125+0.75*arc : 0.875+0.25*(arc-1);
}

// Millimetres around the head from the centreline, positive Y down.
// Leave the lips bare and blend the sideburns into a sloping cheek line.
export function beardDensity(x,y) {
  const a = Math.abs(x);
  const moustache = fade(y,40,48+0.24*Math.max(0,a-14))*(1-fade(y,49.7+0.24*a,54+0.24*a))
    *(0.22+0.78*fade(a,0,6))*(1-fade(a,21,36));
  const corners = fade(a,28,36)*(1-fade(a,36,47))*fade(y,49,62)*(1-fade(y,76,85));
  const patch = fade(y,69,77)*(1-fade(a,8,23));
  const line = 69-0.008*(a-16)**2;
  const jaw = fade(y,line,line+16)*fade(a,17,36);
  const chin = fade(y,77+0.004*a*a,88+0.003*a*a);
  const sideburn = fade(a,77,98)*fade(y,-23,14);
  const edge = 99+17*fade(y,13,52);
  return Math.max(moustache,corners*0.65,patch*0.74,jaw,chin,sideburn)*(1-fade(a,edge,edge+13))
    *fade(y,-24,0)*(1-fade(y,102,111));
}

// A soft layer of pigment below sharper individual whiskers. Paint this
// once per style, independent of the runner's skin and hair colours.
export function beardField(ctx,w,h,style) {
  const key = style+'-'+w+'-'+h;
  if (fields.has(key)) return ctx.putImageData(fields.get(key),0,0);
  const random = seeded(127);
  const [length,shadow,count] = {
    shadow:[0.47,0.17,16000], stubble:[1.57,0.28,21500], trimmed:[5,0.68,46000]
  }[style];
  const base = ctx.createImageData(w,h);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const x = (i+0.5)*320/w-160, y = (j+0.5)*160/h-32;
    const k = 4*(j*w+i), density = beardDensity(x,y);
    base.data[k] = 255*shadow*density*(0.82+0.29*random()+0.06*Math.sin(0.47*x+0.18*y));
    base.data[k+3] = 255;
  }
  ctx.putImageData(base,0,0);
  ctx.save(); ctx.scale(w/320,h/160); ctx.translate(160,32);
  for (let i=0;i<count;i++) {
    const x = random()*260-130, y = random()*124-16;
    const density = beardDensity(x,y);
    if (density===0) continue;
    const a = Math.abs(x), side = Math.sign(x);
    const len = length*(0.5+0.82*random());
    const flow = y<58 && a<33 ? 0.78 : -0.65*fade(a,15,60);
    const dx = len*(side*flow+0.9*(random()-0.5));
    const glint = random()<0.09;
    ctx.fillStyle = glint ? '#cf47f0' : random()<0.58 ? '#ff0070' : '#f00';
    ctx.globalAlpha = density*(0.38+0.60*random())*(style==='shadow' ? 0.63 : 1);
    strand(ctx,x,y,dx,len,0.13+random()*0.24,dx*0.32);
  }
  ctx.restore();
  fields.set(key,ctx.getImageData(0,0,w,h));
}

// Brows start upright near the bridge, then lie flatter towards the
// temple. Stagger both ends of the strokes to avoid a solid outline.
export function brow(ctx,colour,side) {
  const random = seeded(82+side);
  ctx.save();
  ctx.fillStyle = colour;
  for (let i=0;i<235;i++) {
    const t = random(), x = 12+39*t;
    const arch = -12.4-4.55*Math.sin(Math.PI*t)+3.2*t**3+side*0.45;
    const spread = 0.38+0.63*Math.sin(Math.PI*(0.25+0.74*t));
    const y = arch+(random()*6-2.9)*spread;
    const dx = (1.4+6*t)*(0.61+0.65*random());
    const dy = -5.1*(1-t)+3.8*t**3+1.6*(random()-0.5);
    ctx.globalAlpha = (0.26+0.55*random())*(1-0.73*t**4);
    // Draw in a local frame so the tapered stroke keeps its thickness
    // even where the brow grows horizontally.
    ctx.save(); ctx.translate(x,y); ctx.rotate(Math.atan2(-dx,dy));
    strand(ctx,0,0,0,Math.hypot(dx,dy),0.14+0.23*random(),0.9*random());
    ctx.restore();
  }
  ctx.restore();
}

// A few loose hairs cross the larger sculpted locks, lifting away from
// the head before returning to the scalp. Sample the existing grid so
// the ribbons follow both swept and tied styles without extra draws.
export function looseHairs(vertices,colours,uv,indices,n,rows,swept) {
  const random = seeded(692), stride = rows+1;
  for (let k=0;k<680;k++) {
    const start = 1+Math.floor(random()*(rows-11)), col = n*random();
    const length = 5+Math.floor(random()*Math.min(14,rows-1-start-5));
    const drift = 4*(random()-0.5)-(swept ? 7*Math.max(0,-Math.cos(col*2*Math.PI/n)) : 0);
    const lift = 0.0008+0.003*random()**3;
    const half = 0.055+0.12*random(), tone = 0.46+1.45*random();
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
        uv.push(uv[2*a]*(1-f)+uv[2*b]*f,uv[2*a+1]);
      }
      if (j) indices.push(base-2,base,base-1,base,base+1,base-1);
    }
  }
}
