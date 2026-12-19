import * as THREE from 'three';
import { seeded } from './geom.js';
import { looseHairs } from './runner-grooming.js';

// Project the same grain over the crown and the falling hair where
// the two surfaces overlap. Coordinates are head-local millimetres.
export function longGrain(x,y,z) {
  const a = Math.atan2(x,-0.78*z);
  return [a/Math.PI+1,0.45+y/240,0.91+0.14*Math.sin(17*a)+0.1*Math.sin(42*a)];
}

// Match the lighting across the two meshes only at the back of the
// skull, releasing the lower strands as they fall past the ears.
export function blendLongHair(g,count=g.attributes.position.count) {
  const { position, normal } = g.attributes;
  const dome = new THREE.Vector3(), surface = new THREE.Vector3();
  for (let i=0;i<count;i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const weight = THREE.MathUtils.smoothstep(y,-0.028,0.014)
      * (1-THREE.MathUtils.smoothstep(y,0.06,0.09))*THREE.MathUtils.smoothstep(z,-0.025,0.017);
    if (!weight) continue;
    dome.set(1.6*x,0.77*y,z-0.005).normalize();
    surface.fromBufferAttribute(normal,i).lerp(dome,weight).normalize();
    normal.setXYZ(i,surface.x,surface.y,surface.z);
  }
}

// Follow the temples and the nape. Ridge height fades towards the crown.
export function hairGeometry(style,cap,n,rows,roots,section,joinNormals) {
  const vertices = [], colours = [], indices = [], uv = [], edgeUV = [];
  const detailed = roots && rows>=32;
  const buzz = style==='buzz', fade = style==='fade', curls = style==='curls';
  const swept = (style==='short' || fade) && !cap;
  const curly = curls && !cap;
  const tied = style==='ponytail' || style==='bun';
  const close = fade || buzz || curls;
  const slope = style==='ponytail' ? 0.21 : cap ? 0.3 : 0.93;
  const random = seeded(721);
  const stop = [[0,62],[0.27,65],[0.54,69],[0.77,65],[0.91,53],[1.04,32],[1.2,25],[1.34,-9],
    [1.44,13],[1.61,17],[1.78,12],[1.96,-13],[2.15,-32],[2.65,-44],[Math.PI,-45]];
  function hairline(a) {
    const u = Math.abs(a);
    const k = Math.max(1,stop.findIndex(([x])=>x>=u)), [lo,h] = stop[k-1], [hi,l] = stop[k];
    const fringe = Math.max(0,Math.cos(a));
    const edge = 1.4*Math.sin(11*a)+0.86*Math.sin(24*a)+0.46*Math.sin(53*a);
    const fringeY = close ? 3*Math.cos(5*a)-3 : swept ? -4-9*Math.sin(4*a)-1.8*Math.sin(13*a) : 4*Math.sin(5*a+0.2);
    return THREE.MathUtils.lerp(h,l,(u-lo)/(hi-lo))+edge+fringeY*fringe;
  }
  for (let i=0;i<=n;i++) {
    const a = 2*Math.PI*i/n-Math.PI, fringe = Math.max(0,Math.cos(a));
    const nape = THREE.MathUtils.smoothstep(Math.abs(a),1.9,2.58);
    const start = hairline(a)-(detailed ? 5 : 0)+(close ? 9*nape : 0);
    const side = THREE.MathUtils.smoothstep(Math.abs(a),0.53,1.41);
    const border = (buzz ? 14 : close ? 10+6*side : 9)+11*nape;
    // Keep sparse roots on the skull. Lifting the surface before it
    // becomes opaque leaves a gap at the far temple in profile.
    const inset = detailed ? 0.57*border : 0;
    for (let j=0;j<=rows;j++) {
      const t = Math.sin(Math.PI*j/(rows*2)), y = start+(122-start)*t;
      const [w,front,back] = section(y);
      // Sweep the front locks to one side, tapering to a common crown.
      // For tied styles, measure longitude around the hair tie so
      // strands converge there instead of at the top of the head.
      const z = (back-front-(front+back)*Math.cos(a))/2;
      const comb = tied ? Math.atan2(w*Math.sin(a),y-z*slope) :
        a+(swept ? 0.84*fringe : 0.55*Math.sin(a))*t+0.09*Math.sin(5*a)*t*(1-t);
      const wave = Math.sin(16*comb+0.55*Math.sin(7*comb))+0.34*Math.sin(41*comb+2*t);
      const part = swept ? Math.exp(-(((comb+0.45)/0.105)**2)) : 0;
      const lock = (1-t**4)*THREE.MathUtils.smoothstep(y-start,inset,inset+(curly ? 18 : 13));
      // A fade grows out towards the crown. Keep the hair under the
      // visor close enough to avoid poking through it on a turn.
      const growth = THREE.MathUtils.smoothstep(y,2+11*side,59+19*side);
      const crown = close ? (1-side)*0.96+side*growth : 1;
      const curl = 1.3*Math.sin(26*a+9*t)+1.2*Math.sin(42*a-23*t)+1.5*Math.cos(43*t+4*a);
      const lift = swept ? 12+fringe*(15+9*Math.sin(a)+3*Math.cos(8*a)) : 6;
      const locks = 4+(lift-3)*fringe*t+(1.5*wave-6*part)*fringe
        + (swept ? (1.4*wave+0.55*Math.sin(36*comb+6*t))*(0.3+t) : 0);
      const pad = 0.34*(1-t)+lock*(buzz ? 2+0.55*crown : curly ? 2.7+crown*(14+curl+1.5*fringe) :
        fade ? 2.8+crown*(locks-2.8) : locks);
      const top = close ? THREE.MathUtils.smoothstep(y,65,122) : t*t;
      const height = buzz ? 3 : curly ? 22 : swept ? 12 : 6;
      const rise = buzz ? 0 : curly ? (8+curl)*crown : (lift-4+1.65*wave-4*part)*crown;
      const x = (w+pad)*Math.sin(a)+(swept ? 9*top : 0);
      const level = y+height*top+rise*t*lock, depth = z-pad*Math.cos(a);
      vertices.push(x/1000,level/1000,depth/1000);
      const long = style==='long' && longGrain(x,level,depth);
      const tone = long ? long[2] : buzz ? 0.86+0.18*random() : curly ? 0.76+0.064*curl : 0.91+lock*(0.17*wave-0.31*part+0.12*Math.sin(57*comb)+0.09*Math.sin(81*comb+5*t));
      // Let skin show through the clipped sides. A separate set of UVs
      // follows the hairline in millimetres, independent of the comb.
      const edge = THREE.MathUtils.smoothstep(y-start,0.28*border,1.22*border);
      if (detailed) edgeUV.push(i/n,Math.min(1,(y-start)/border));
      if (roots) {
        const taper = nape*(1-THREE.MathUtils.smoothstep(y,-52,6));
        const skin = buzz ? 0.085+0.15*side+0.52*taper :
          close ? (0.64+0.36*taper)*(1-crown)**2 : 0.22*taper;
        const mix = Math.min(1,((1-edge)+edge*skin)*(0.89+0.22*random()));
        for (const c of ['r','g','b']) colours.push(tone*(1-mix)+mix*roots[c]*(detailed ? 1.18 : 1));
      } else colours.push(tone,tone,tone);
      const grain = close && !buzz ? 0.025+0.42*crown+0.53*t+0.016*Math.sin(27*a+11*t) : t;
      // Break up the straight grain beneath ringlets with shorter waves.
      const ripple = curly ? crown*(Math.sin(53*t+11*a)+Math.cos(49*a-31*t)) : 0;
      if (long) uv.push(long[0],long[1]);
      else uv.push((buzz ? a : comb)/Math.PI+1+0.017*ripple,grain+0.023*ripple);
      const p = i*(rows+1)+j, q = p+rows+1;
      if (j && i<n) indices.push(p-1,p,q-1,p,q,q-1);
    }
  }
  // Individual tapered strands follow the forehead down to the temples.
  // Build them into the scalp draw call and bury their ends in the locks.
  if (detailed && !buzz) for (let i=0;i<680;i++) {
    const a = (random()-0.5)*(i<585 ? 2.85 : 6.28), start = hairline(a);
    if (close && Math.abs(a)>0.96) continue;
    const reach = random()**2*(swept ? 6.4 : 4.2)-1.5, thick = 0.08+0.22*random();
    const bend = (swept ? 0.047*Math.cos(a) : 0.038*Math.sin(a))+0.084*(random()-0.5);
    const tone = 0.6+1.1*random(), base = vertices.length/3;
    for (let j=0;j<=4;j++) {
      const t = j/4, y = start-reach+(reach+8)*t;
      const [w,front,back] = section(y);
      const pad = 0.36+1.95*Math.sin(Math.PI*t);
      for (const side of [-1,1]) {
        const angle = a+bend*(1-t)**2+side*thick*(0.2+t)/w;
        vertices.push((w+pad)*Math.sin(angle)/1000,y/1000,
          ((back-front)/2-((front+back)/2+pad)*Math.cos(angle))/1000);
        const fade = 0.68*(1-t)**2, baseTone = tone*(1-fade);
        colours.push(baseTone+fade*roots.r,baseTone+fade*roots.g,baseTone+fade*roots.b);
        uv.push(a/Math.PI+1,0.1*t);
      }
      const k = base+2*j;
      if (j) indices.push(k-2,k,k-1,k,k+1,k-1);
    }
  }
  if (detailed && curly) coils(vertices,colours,uv,indices,n,rows);
  else if (detailed && !cap && !buzz) looseHairs(vertices,colours,uv,indices,n,rows,swept,fade,tied);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  if (detailed) {
    // The loose strands and coils already taper to a point.
    const mask = new Float32Array(uv.length).fill(1);
    mask.set(edgeUV);
    g.setAttribute('uv1',new THREE.BufferAttribute(mask,2));
  }
  g.setIndex(indices); g.computeVertexNormals();
  if (style==='long') blendLongHair(g,(n+1)*(rows+1));
  joinNormals(g,n*(rows+1),1,rows+1);
  return g;
}

// Fine strands follow the same sweep as the sculpted locks.
export function strands(ctx,w,h,style) {
  const random = seeded(735);
  const cropped = ['buzz','fade','curls'].includes(style);
  ctx.fillStyle = '#d2d2d2'; ctx.fillRect(0,0,w,h);
  if (style!=='buzz') for (let i=0;i<w*3;i++) {
    const x = random()*w, y = random()*h;
    ctx.strokeStyle = random()<0.5 ? '#0005' : '#ffffff88';
    ctx.lineWidth = 0.4+random();
    ctx.beginPath(); ctx.moveTo(x,y-0.6*h);
    ctx.quadraticCurveTo(x+9*random()-4.5,y,x,y+0.6*h);
    ctx.stroke();
  }
  if (!cropped) return;
  const image = ctx.getImageData(0,0,w,h);
  for (let j=0;j<h;j++) {
    const amount = style==='buzz' ? 1 : THREE.MathUtils.smoothstep(j/h,0.39,0.76);
    for (let i=0;i<w;i++) {
      const k = (j*w+i)*4;
      const value = THREE.MathUtils.lerp(image.data[k],48+random()*244,amount);
      image.data[k] = image.data[k+1] = image.data[k+2] = value;
    }
  }
  ctx.putImageData(image,0,0);
}

// A raised spine rounds each curl. Drift the centre as it winds so
// neighbouring locks overlap and the tips tuck back into the hair.
function coils(vertices,colours,uv,indices,n,rows) {
  const random = seeded(81), stride = rows+1;
  const p = new THREE.Vector3(), normal = p.clone(), u = p.clone(), v = p.clone(), point = p.clone();
  for (let i=0;i<5*n;i++) {
    const column = i%n, a = 2*Math.PI*column/n-Math.PI;
    // The grid starts much lower at the nape. Distribute coils across
    // the part above the fade to avoid a sparse patch on the back.
    let first = 4;
    while (first<rows-2 && vertices[3*(column*stride+first)+1]<0.025) first++;
    // Stagger rows on adjacent meridians to avoid bare vertical strips.
    const band = (0.618*column+0.2*Math.floor(i/n)+0.14*random())%1;
    const row = first+Math.floor((rows-first)*(1-Math.sqrt(band)));
    const k = column*stride+row;
    p.fromArray(vertices,3*k);
    const thick = THREE.MathUtils.smoothstep(p.y,0.024,0.076);
    if (thick<0.02) continue;
    normal.copy(p); normal.y *= 0.76; normal.normalize();
    u.set(Math.cos(a),0,Math.sin(a));
    v.crossVectors(normal,u).normalize();
    u.crossVectors(v,normal).normalize();
    const radius = (0.004+0.006*random())*(0.56+0.44*thick);
    const phase = Math.PI*2*random(), turns = 2.7+3.2*random(), tone = 0.58+random()*0.81;
    const tilt = 0.42+random()*0.55, axis = Math.PI*2*random();
    const sn = Math.sin(axis), cs = Math.cos(axis);
    const wide = radius*(0.19+random()*0.37);
    const base = vertices.length/3;
    for (let j=0;j<=10;j++) {
      const t = j/10, theta = phase+turns*t, bow = Math.sin(t*Math.PI);
      const width = wide*(0.09+0.91*bow)*(1.22-0.65*t);
      for (let s=-1;s<=1;s++) {
        const r = radius*(1.18-0.48*t)+s*width;
        const x = Math.cos(theta)*r+radius*(t-0.5), y = Math.sin(theta)*r*tilt;
        const arch = radius*(bow*(1.04+0.23*Math.cos(theta))-0.35);
        point.copy(p).addScaledVector(u,cs*x-sn*y).addScaledVector(v,sn*x+cs*y)
          .addScaledVector(normal,arch+(s===0 ? 0.58*width : 0));
        vertices.push(point.x,point.y,point.z);
        const tint = tone*(0.44+0.56*bow)*(s===0 ? 1.26 : 0.79);
        colours.push(tint,tint,tint);
        uv.push(uv[k*2]+0.006*s,0.52+0.36*t);
      }
      const b = base+3*j;
      if (j) indices.push(b-3,b-2,b,b,b-2,b+1,b-2,b-1,b+1,b+1,b-1,b+2);
    }
  }
}
