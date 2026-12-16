// Local forward is -Z. Sculpt and paint in millimetres relative to eye level.
import * as THREE from 'three';
import { shadeSkin, skinSurface, faceU, shade } from './runner-skin.js';
import { makeTex } from './world-kit.js';
import { paintMark } from './kit-art.js';
import { kitPrint } from './runner-card.js';

// Height, half width, depth in front of and behind the ears.
const skull = [
  [-114,0,76,-76],[-110,23,91,-48],[-99,39,97,-21],[-82,57,95,1],
  [-63,64,98,26],[-40,71,97,63],[-19,77,98,84],[0,77,97,97],
  [21,76,101,103],[47,76,98,103],[69,73,88,95],[91,62,69,82],
  [109,43,42,62],[118,25,19,42],[121,14,4,27],[122,0,-12,12]
];
function section(y) {
  y = Math.min(122,y);
  const i = Math.max(1,skull.findIndex(row => row[0]>=y));
  const a = skull[i-1], b = skull[i], t = (y-a[0])/(b[0]-a[0]);
  // Cubic Hermite interpolation avoids a visible crease between slices.
  const prev = skull[Math.max(0,i-2)], next = skull[Math.min(skull.length-1,i+1)];
  return [1,2,3].map(k => {
    const dy = b[0]-a[0];
    const slopeA = dy*(b[k]-prev[k])/(b[0]-prev[0]);
    const slopeB = dy*(next[k]-a[k])/(next[0]-a[0]);
    return THREE.MathUtils.lerp(a[k],b[k],t*t*(3-2*t)) + t*(1-t)*((1-t)*slopeA-t*slopeB);
  });
}

// Blend the nose bridge, cheekbones, brow, eye sockets and chin into one surface.
function relief(x,y) {
  const bump = (cx,cy,w,h) => Math.exp(-(((Math.abs(x)-cx)/w)**2+((y-cy)/h)**2));
  return 4*bump(42,-21,24,25) + 4*bump(33,16,24,13) - 3*bump(32,1,20,12)
    + 10*bump(0,-13,10,29) + 15*bump(0,-30,12,12) + 7*bump(11,-35,8,7)
    + 5*bump(0,-59,31,18) + 2*bump(0,-57,21,4) + 2*bump(0,-66,15,5)
    - 1*bump(0,-77,17,5) + 4*bump(0,-94,21,11);
}

// The denser front half carries the features. Paint is projected from the
// front so the landmarks on the texture coincide with the sculpted surface.
function faceGeometry(n = 96,rows = 80) {
  const vertices = [], uv = [], indices = [], frontCount = n*3/4, stride = n+1;
  for (let row=0;row<=rows;row++) {
    const y = -114+236*row/rows, [w,front,back] = section(y);
    for (let i=0;i<=n;i++) {
      const arc = i<=frontCount ? i/frontCount : 1+(i-frontCount)/(n-frontCount);
      const a = arc*Math.PI;
      const x = -w*Math.cos(a), f = Math.sin(a);
      const z = (back-front-(front+back)*f)/2 - (i<=frontCount ? f*relief(x,y) : 0);
      vertices.push(x/1000,y/1000,z/1000);
      uv.push(faceU(x,w,arc),0.5+y/256);
      const j = row*stride+i;
      if (row && i<n) indices.push(j-stride,j,j+1-stride,j,j+1,j+1-stride);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices); g.computeVertexNormals();
  // The two copies of the UV seam share a single lighting normal.
  const normal = g.attributes.normal, v = new THREE.Vector3(), other = new THREE.Vector3();
  for (let j=0;j<normal.count;j+=stride) {
    v.fromBufferAttribute(normal,j).add(other.fromBufferAttribute(normal,j+n)).normalize();
    normal.setXYZ(j,v.x,v.y,v.z);
    normal.copyAt(j+n,normal,j);
  }
  return g;
}

function complexion(ctx,L,closed) {
  ctx.save();
  ctx.fillStyle = L.skin; ctx.fillRect(0,0,384,512);
  ctx.translate(192,256); ctx.scale(2,2);
  function fill(path,colour) {
    ctx.fillStyle = colour; ctx.fill(new Path2D(path));
  }
  // Keep the chosen complexion under the flush on the nose and cheeks.
  ctx.globalCompositeOperation = 'soft-light';
  shade(ctx,0,28,22,25,'#d6574338');
  shade(ctx,0,-31,54,30,'#ffc58048');
  for (const side of [-1,1]) {
    shade(ctx,side*43,24,35,29,'#ce604737');
    shade(ctx,side*51,55,28,26,'#60475550');
  }
  ctx.globalCompositeOperation = 'source-over';
  shade(ctx,0,38,18,6,'#42170e38');
  shade(ctx,0,76,24,7,'#5a201038');
  shade(ctx,0,59,31,14,'#8e383639');
  const lip = ctx.createLinearGradient(0,54,0,70);
  lip.addColorStop(0,'#79353362'); lip.addColorStop(0.4,'#77322fad');
  lip.addColorStop(0.7,'#ae554c52'); lip.addColorStop(1,'#9a504435');
  fill('M-25 59 Q-18 58 -6 54 L0 55 L6 54 Q18 58 25 59 Q0 79 -25 59',lip);
  fill('M-25 59 Q-8 59 0 60 Q8 59 25 59 Q0 65 -25 59','#361913cf');
  shade(ctx,0,66,12,3,'#fff1de32');
  for (const side of [-1,1]) {
    ctx.save(); ctx.scale(side,1);
    shade(ctx,44,27,29,22,'#b9574815');
    shade(ctx,32,-5,26,14,'#411b1152');
    shade(ctx,32,7,22,7,'#79321b29');
    shade(ctx,10,38,4,2,'#200c08bd');
    shade(ctx,24,60,5,4,'#34171268');
    shade(ctx,4,48,3,7,'#ffd1ab23');
    // The upper lid moves over the iris while the eye corners stay put.
    const lid = 'M17 1 Q'+(28+7*closed)+' '+(-10+18*closed)+' 47 -2';
    const opening = new Path2D(lid+' Q35 8 17 1');
    const white = ctx.createRadialGradient(32,2,4,32,2,16);
    white.addColorStop(0,'#e1d5c9'); white.addColorStop(1,'#956d5d');
    ctx.fillStyle = white; ctx.fill(opening);
    ctx.save(); ctx.clip(opening);
    ctx.fillStyle = '#311d18'; ctx.beginPath(); ctx.arc(32,-1,6.3,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#77442b'; ctx.beginPath(); ctx.arc(32,-1,5,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#160f12'; ctx.beginPath(); ctx.arc(32,-1,3.5,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(31-side*2,-3,2,2); ctx.restore();
    ctx.lineWidth = 1.9; ctx.strokeStyle = '#2c1917'; ctx.stroke(new Path2D(lid));
    fill('M16 -12 Q36 -17 46 -12 L54 -8 Q44 -20 34 -19 L15 -16 Z',L.hair);
    shade(ctx,34,-13,22,6,'#411a1542');
    ctx.strokeStyle = '#5427196b'; ctx.lineWidth = 0.8;
    ctx.stroke(new Path2D('M18 -5 Q31 -14 48 -6'));
    shade(ctx,33,-16,25,5,'#23161bb0');
    ctx.restore();
  }
  ctx.restore();
}

// Follow the temples and the nape. Ridge height fades towards the crown.
function hairGeometry(short,cap,n = 96,rows = 20) {
  const vertices = [], colours = [], indices = [];
  const stop = [[0,64],[0.49,68],[0.87,57],[1.07,30],[1.22,24],[1.34,-4],
    [1.44,16],[1.72,17],[1.96,-13],[2.15,-45],[2.65,-66],[Math.PI,-72]];
  for (let i=0;i<n;i++) {
    const a = 2*Math.PI*i/n-Math.PI, u = Math.abs(a);
    const k = Math.max(1,stop.findIndex(([x])=>x>=u)), [lo,h] = stop[k-1], [hi,l] = stop[k];
    const start = THREE.MathUtils.lerp(h,l,(u-lo)/(hi-lo))-(short ? 6*Math.sin(a*4)*Math.max(0,Math.cos(a)) : 0);
    for (let j=0;j<=rows;j++) {
      const t = Math.sin(Math.PI*j/(rows*2)), y = start+(122-start)*t;
      const [w,front,back] = section(y);
      const wave = Math.sin(26*a+5*t+Math.sin(7*a));
      const lift = (short && !cap ? 14 : 6)*(1+0.18*wave*(1-t));
      const pad = (1-t**5)*Math.min(1,t*19)*(5+lift*Math.max(0,Math.cos(a))*t);
      vertices.push((w+pad)*Math.sin(a)/1000,(y+lift*t*t)/1000,
        ((back-front)/2-((front+back)/2+pad)*Math.cos(a))/1000);
      const shade = 0.92+0.24*wave*(1-t);
      colours.push(shade,shade,shade);
      const p = i*(rows+1)+j, q = ((i+1)%n)*(rows+1)+j;
      if (j) indices.push(p-1,p,q-1,p,q,q-1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

// A single neutral face texture for the pack. Each instance supplies
// its skin colour. Use fewer cross sections than the close-up model.
export function packHead() {
  const map = makeTex(384,512,ctx => complexion(ctx,{ skin:'#ffffff',hair:'#382624' },0));
  return { geometry:faceGeometry(16,16),hair:hairGeometry(true,false,20,6),map };
}

// The cap follows the temples and sits lower at the nape. The crown has
// one seam at the back so the front panel can carry the collection print.
function runningCap(head,L,ghost,mesh,shorts) {
  const n = 56, points = [], uv = [], indices = [];
  const rings = [[49,85,107],[54,87,109],[68,88,110],[86,87,109],
    [101,83,104],[116,75,95],[128,62,80],[138,45,60],[144,25,34],[146,0,0]];
  for (const [y,w,d] of rings) {
    for (let i=0;i<=n;i++) {
      const a = 2*Math.PI*i/n, back = Math.cos(a), j = points.length/3;
      const dip = (5+12*back)*(146-y)/97;
      points.push(w*Math.sin(a)/1000,(y-dip)/1000,(d*back+4)/1000);
      uv.push(i/n,(y-49)/97);
      if (i && j>n) indices.push(j-n-2,j-n-1,j-1,j-1,j-n-1,j);
    }
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  crown.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  crown.setIndex(indices); crown.computeVertexNormals();
  const cloth = ghost ? shorts : new THREE.MeshStandardMaterial({ roughness:0.92,
    map:makeTex(512,128,ctx => {
      const print = kitPrint(L.brand,L.shorts);
      ctx.fillStyle = L.shorts; ctx.fillRect(0,0,512,128);
      ctx.fillStyle = '#0003'; ctx.fillRect(0,115,512,13);
      for (const x of [0,102,190,322,410,511]) {
        ctx.fillStyle = '#0004'; ctx.fillRect(x,0,2,116);
        ctx.fillStyle = '#ffffff26'; ctx.fillRect(x+2,0,1,116);
      }
      ctx.fillStyle = '#0005';
      for (let y=16;y<96;y+=6) for (let x=12+y%12/3;x<186;x+=6) {
        ctx.fillRect(x,y,2,3); ctx.fillRect(512-x,y,2,3);
      }
      ctx.fillStyle = print?.ink ?? '#dbff5d';
      ctx.fillRect(0,103,62,4); ctx.fillRect(450,103,62,4);
      if (print) paintMark(ctx,L.brand,print.ink,256,78,59,45);
      else ctx.fill(new Path2D('M235 94 L251 71 H263 L247 94 Z M252 94 L268 71 H277 L261 94 Z'));
    }) });
  mesh(head,crown,cloth);

  // Sweep the visor between a curved headband and a rounded leading edge.
  const brim = new THREE.BoxGeometry(2,0.004,1,32,1,5);
  const pos = brim.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const x = Math.sin(pos.getX(i)*Math.PI/2), t = 0.5-pos.getZ(i);
    const z = THREE.MathUtils.lerp(-0.092+0.069*x*x,-0.111-0.074*Math.sqrt(1-x*x),t);
    pos.setXYZ(i,0.083*x*(1-0.056*t),0.062+pos.getY(i)-0.014*x*x-0.019*t,z);
  }
  brim.computeVertexNormals();
  mesh(head,brim,shorts);
}

// Sculpt the rim, inner fold and lobe in the same surface as the outer ear.
function earShape(side) {
  const g = new THREE.SphereGeometry(1,28,24), pos = g.attributes.position, colours = [];
  for (let i=0;i<pos.count;i++) {
    const x = side*pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const radius = Math.hypot(y,z);
    const rim = Math.exp(-(((radius-0.8)/0.14)**2))*Math.max(0,x);
    const hollow = Math.exp(-(((z+0.16)/0.52)**2+(y/0.59)**2))*Math.max(0,x);
    const fold = Math.exp(-(((z-0.26)/0.21)**2+((y-0.24)/0.6)**2))*Math.max(0,x);
    const tone = 1-0.44*hollow+0.13*rim;
    colours.push(tone,tone*0.94,tone*0.93);
    pos.setXYZ(i,side*(0.076+0.011*x+0.006*rim-0.006*hollow+0.003*fold),
      0.029*y-0.012,0.016*z*(1+0.18*y)+0.005*y);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.computeVertexNormals();
  return g;
}

export function makeHead(torso,L,width,ghost,{ mat, ell, mesh, skin, skinDetail, hair, shorts, trim, sole, contours }) {
  const head = new THREE.Group();
  torso.add(head); head.position.set(0,0.627,-0.054); head.scale.x = 1/width;
  const face = ghost ? skin : shadeSkin(new THREE.MeshStandardMaterial({
    map:makeTex(384,512,ctx => complexion(ctx,L,0)),roughness:0.55
  }));
  if (!ghost && skinDetail) {
    face.bumpMap = face.roughnessMap = makeTex(384,512,skinSurface,false);
    face.bumpScale = 0.085;
    face.roughness = 1;
  }
  // Keep the same GPU texture and only repaint on a change of lid position.
  let lastLid = 0;
  function blink(amount) {
    const lid = Math.round(amount*6);
    if (ghost || L.shades || lid===lastLid) return;
    lastLid = lid;
    complexion(face.map.image.getContext('2d'),L,lid/6);
    face.map.needsUpdate = true;
  }
  mesh(head,faceGeometry(),face);
  for (const side of [-1,1]) mesh(head,earShape(side),skin);
  if (!ghost && L.shades) {
    const lens = mat('#ffffff'); lens.metalness = 0.16; lens.roughness = 0.24;
    lens.map = makeTex(64,64,ctx => {
      const glass = ctx.createLinearGradient(0,0,0,64);
      for (const [at,c] of [[0,'#182940'],[0.36,'#508695'],[0.5,'#1d394e'],[0.53,'#0d1829'],[1,'#1e2941']]) {
        glass.addColorStop(at,c);
      }
      ctx.fillStyle = glass; ctx.fillRect(0,0,64,64);
    });
    ell(head,sole,0,0.007,-0.112,0.028,0.005,0.006);
    for (const side of [-1,1]) {
      ell(head,lens,side*0.041,0,-0.096,0.046,0.024,0.013).rotation.y = -side*0.55;
      ell(head,shorts,side*0.078,0.012,-0.037,0.005,0.006,0.046).rotation.y = -side*0.04;
    }
  }
  if (L.hairStyle !== 'shaved') {
    const scalp = ghost ? hair : mat(L.hair);
    if (!ghost) scalp.vertexColors = true;
    mesh(head,hairGeometry(L.hairStyle==='short',L.cap),scalp);
  }
  if (L.hairStyle === 'long') {
    mesh(head,contours([[-0.19,0.09,0.03,0.125],[-0.16,0.098,0.051,0.115],
      [-0.071,0.092,0.068,0.084],[0.02,0.086,0.071,0.059],[0.076,0.088,0.075,0.05]]),hair);
  }
  if (L.hairStyle === 'bun') ell(head,hair,0,L.cap?0.04:0.1,0.121,0.058,0.055,0.057);
  let tail;
  if (L.hairStyle === 'ponytail') {
    tail = new THREE.Group(); head.add(tail); tail.position.set(0,0.02,0.11);
    ell(tail,trim,0,0,0,0.035,0.036,0.034);
    mesh(tail,contours([[-0.22,0,0,0.036],[-0.189,0.022,0.025,0.018],[-0.11,0.036,0.034],
      [-0.057,0.043,0.04],[0,0.024,0.027]]),hair);
  }
  if (L.cap) runningCap(head,L,ghost,mesh,shorts);
  return { head, tail, blink };
}
