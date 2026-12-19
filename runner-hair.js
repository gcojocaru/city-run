import * as THREE from 'three';
import { seeded } from './geom.js';
import { looseHairs } from './runner-grooming.js';

// Follow the temples and the nape. Ridge height fades towards the crown.
export function hairGeometry(style,cap,n,rows,roots,section,joinNormals) {
  const vertices = [], colours = [], indices = [], uv = [];
  const detailed = roots && rows>=32;
  const buzz = style==='buzz', fade = style==='fade', curls = style==='curls';
  const swept = (style==='short' || fade) && !cap;
  const curly = curls && !cap;
  const close = fade || buzz || curls;
  const random = seeded(721);
  const stop = [[0,64],[0.49,68],[0.87,57],[1.07,30],[1.22,24],[1.34,-4],
    [1.44,16],[1.72,17],[1.96,-13],[2.15,-45],[2.65,-66],[Math.PI,-72]];
  function hairline(a) {
    const u = Math.abs(a);
    const k = Math.max(1,stop.findIndex(([x])=>x>=u)), [lo,h] = stop[k-1], [hi,l] = stop[k];
    const fringe = Math.max(0,Math.cos(a));
    const edge = 0.72*Math.sin(45*a)+0.52*Math.sin(33*a)+0.46*Math.sin(73*a);
    const fringeY = close ? 3*Math.cos(5*a)-3 : swept ? -4-9*Math.sin(4*a)-1.8*Math.sin(13*a) : 4*Math.sin(5*a+0.2);
    return THREE.MathUtils.lerp(h,l,(u-lo)/(hi-lo))+edge+fringeY*fringe;
  }
  for (let i=0;i<=n;i++) {
    const a = 2*Math.PI*i/n-Math.PI, fringe = Math.max(0,Math.cos(a));
    const start = hairline(a);
    const side = THREE.MathUtils.smoothstep(Math.abs(a),0.53,1.41);
    for (let j=0;j<=rows;j++) {
      const t = Math.sin(Math.PI*j/(rows*2)), y = start+(122-start)*t;
      const [w,front,back] = section(y);
      // Sweep the front locks to one side, tapering to a common crown.
      const comb = a+(swept ? 0.84*fringe : 0.55*Math.sin(a))*t+0.09*Math.sin(5*a)*t*(1-t);
      const wave = Math.sin(16*comb+0.55*Math.sin(7*comb))+0.34*Math.sin(41*comb+2*t);
      const part = swept ? Math.exp(-(((comb+0.45)/0.105)**2)) : 0;
      const lock = (1-t**4)*Math.min(1,t*12);
      // A fade grows out towards the crown. Keep the hair under the
      // visor close enough to avoid poking through it on a turn.
      const growth = THREE.MathUtils.smoothstep(y,2+11*side,59+19*side);
      const crown = close ? (1-side)*0.96+side*growth : 1;
      const curl = 1.3*Math.sin(26*a+9*t)+1.2*Math.sin(42*a-23*t)+1.5*Math.cos(43*t+4*a);
      const lift = swept ? 12+fringe*(15+9*Math.sin(a)+3*Math.cos(8*a)) : 6;
      const locks = 4+(lift-3)*fringe*t+(1.5*wave-6*part)*fringe;
      const pad = lock*(buzz ? 2+0.55*crown : curly ? 2.7+crown*(15+curl+3*fringe) :
        fade ? 2.8+crown*(locks-2.8) : locks);
      const top = close ? THREE.MathUtils.smoothstep(y,65,122) : t*t;
      const height = buzz ? 3 : curly ? 22 : swept ? 12 : 6;
      const rise = buzz ? 0 : curly ? (8+curl)*crown : (lift-4+wave-4*part)*crown;
      vertices.push(((w+pad)*Math.sin(a)+(swept ? 9*top : 0))/1000,
        (y+height*top+rise*t*lock)/1000,
        ((back-front)/2-((front+back)/2+pad)*Math.cos(a))/1000);
      const tone = buzz ? 0.86+0.18*random() : curly ? 0.76+0.064*curl : 0.91+lock*(0.17*wave-0.31*part+0.12*Math.sin(57*comb)+0.09*Math.sin(81*comb+5*t));
      // Fade into the scalp along the first row, especially at the temples.
      if (roots && close) {
        const edge = THREE.MathUtils.smoothstep(y-start,0,14);
        const nape = THREE.MathUtils.smoothstep(Math.abs(a),1.74,2.58)*(1-THREE.MathUtils.smoothstep(y,-65,-10));
        const skin = (1-edge)*0.94+edge*(buzz ? 0.06+0.16*side+0.44*nape : (0.65+0.29*nape)*(1-crown)**2);
        const mix = Math.min(1,skin*(0.87+0.24*random()));
        for (const c of ['r','g','b']) colours.push(tone*(1-mix)+mix*roots[c]);
      } else if (roots && !j) {
        const tint = 0.39+0.32*random();
        colours.push(tint*roots.r,tint*roots.g,tint*roots.b);
      } else colours.push(tone,tone,tone);
      const grain = close && !buzz ? 0.025+0.42*crown+0.53*t+0.016*Math.sin(27*a+11*t) : t;
      uv.push((buzz ? a : comb)/Math.PI+1,grain);
      const p = i*(rows+1)+j, q = p+rows+1;
      if (j && i<n) indices.push(p-1,p,q-1,p,q,q-1);
    }
  }
  // Individual tapered strands follow the forehead down to the temples.
  // Build them into the scalp draw call and bury their ends in the locks.
  if (detailed && !buzz) for (let i=0;i<680;i++) {
    const a = (random()-0.5)*(i<585 ? 2.85 : 6.28), start = hairline(a);
    if (close && Math.abs(a)>0.96) continue;
    const reach = 0.58+random()**2*(swept ? 5.6 : 4.2), thick = 0.12+0.29*random();
    const bend = (swept ? 0.08*Math.cos(a) : 0.044*Math.sin(a))+0.05*(random()-0.5);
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
  else if (detailed && !cap && !buzz) looseHairs(vertices,colours,uv,indices,n,rows,swept,fade);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices); g.computeVertexNormals();
  joinNormals(g,n*(rows+1),1,rows+1);
  return g;
}

// Fine strands follow the same sweep as the sculpted locks.
export function strands(ctx,w,h,style) {
  const random = seeded(735);
  const cropped = ['buzz','fade','curls'].includes(style);
  if (cropped) {
    const image = ctx.createImageData(w,h);
    for (let k=0;k<image.data.length;k+=4) {
      const value = 97+random()*170;
      image.data[k] = image.data[k+1] = image.data[k+2] = value;
      image.data[k+3] = 255;
    }
    ctx.putImageData(image,0,0);
    if (style==='buzz') return;
    ctx.save(); ctx.beginPath(); ctx.rect(0,0,w,h*0.61); ctx.clip();
  }
  ctx.fillStyle = '#d2d2d2'; ctx.fillRect(0,0,w,h);
  for (let i=0;i<w*3;i++) {
    const x = random()*w, y = random()*h;
    ctx.strokeStyle = random()<0.5 ? '#0004' : '#ffffff7d';
    ctx.lineWidth = 0.5+random();
    ctx.beginPath(); ctx.moveTo(x,y-0.6*h);
    ctx.quadraticCurveTo(x+6*random()-3,y,x,y+0.6*h);
    ctx.stroke();
  }
  if (cropped) ctx.restore();
}

// Wind small locks in a tangent plane on the scalp. Each ribbon lifts
// from the underlying hair and returns to it, with a narrower free end.
function coils(vertices,colours,uv,indices,n,rows) {
  const random = seeded(81), stride = rows+1;
  const p = new THREE.Vector3(), normal = p.clone(), u = p.clone(), v = p.clone(), point = p.clone();
  for (let i=0;i<1370;i++) {
    const column = Math.floor(n*random()), a = 2*Math.PI*column/n-Math.PI;
    // The grid starts much lower at the nape. Distribute coils across
    // the part above the fade to avoid a sparse patch on the back.
    let first = 1;
    while (first<rows-2 && vertices[3*(column*stride+first)+1]<0.025) first++;
    const row = first+Math.floor((rows-first)*(1-Math.sqrt(random())));
    const k = column*stride+row;
    p.fromArray(vertices,3*k);
    const thick = THREE.MathUtils.smoothstep(p.y,0.024,0.076);
    if (thick<0.02) continue;
    normal.copy(p); normal.y *= 0.76; normal.normalize();
    u.set(Math.cos(a),0,Math.sin(a));
    v.crossVectors(normal,u).normalize();
    u.crossVectors(v,normal).normalize();
    const radius = (0.004+0.0046*random())*(0.58+0.42*thick);
    const phase = 6.28*random(), turns = 3.5+4.4*random(), tone = 0.48+random()*0.97;
    const tilt = 0.22+random()*0.74, axis = 6.28*random();
    const sn = Math.sin(axis), cs = Math.cos(axis);
    const wide = radius*(0.11+random()*0.27);
    const base = vertices.length/3;
    for (let j=0;j<=12;j++) {
      const t = j/12, theta = phase+turns*t, bow = Math.sin(t*Math.PI);
      for (const s of [-1,1]) {
        const r = radius*(1.16-0.55*t)+s*wide*(0.18+0.82*bow);
        const x = Math.cos(theta)*r, y = Math.sin(theta)*r*tilt;
        point.copy(p).addScaledVector(u,cs*x-sn*y).addScaledVector(v,sn*x+cs*y)
          .addScaledVector(normal,radius*(bow*(1.02+0.46*Math.cos(theta))-0.29));
        vertices.push(point.x,point.y,point.z);
        const tint = tone*(0.46+0.56*bow);
        colours.push(tint,tint,tint);
        uv.push(uv[k*2]+0.002*s,uv[k*2+1]+0.16*t);
      }
      const b = base+2*j;
      if (j) indices.push(b-2,b-1,b,b,b-1,b+1);
    }
  }
}
