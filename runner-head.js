// Local forward is -Z. Sculpt and paint in millimetres relative to eye level.
import * as THREE from 'three';
import { makeTex } from './world-kit.js';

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
  return 6*bump(42,-19,23,18) + 5*bump(33,16,23,10) - 4*bump(32,1,18,10)
    + 10*bump(0,-13,9,26) + 16*bump(0,-30,12,10) + 9*bump(11,-35,7,6)
    + 5*bump(0,-59,31,18) + 2*bump(0,-57,21,4) + 2*bump(0,-66,15,5)
    - 1*bump(0,-77,17,5) + 4*bump(0,-94,21,11);
}

// The denser front half carries the features. Paint is projected from the
// front so the landmarks on the texture coincide with the sculpted surface.
function faceGeometry() {
  const vertices = [], uv = [], indices = [], n = 96;
  for (let row=0;row<=80;row++) {
    const y = -114+236*row/80, [w,front,back] = section(y);
    for (let i=0;i<n;i++) {
      const a = (i<72 ? i/72 : 1+(i-72)/24)*Math.PI;
      const x = -w*Math.cos(a), f = Math.sin(a);
      const z = (back-front-(front+back)*f)/2 - (i<=72 ? f*relief(x,y) : 0);
      vertices.push(x/1000,y/1000,z/1000);
      uv.push(i<=72 ? 0.5+x/192 : 0.01,0.5+y/256);
      const j = row*n+i, k = row*n+(i+1)%n;
      if (row) indices.push(j-n,j,k-n,j,k,k-n);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

function complexion(L) {
  return makeTex(384,512,ctx => {
    ctx.fillStyle = L.skin; ctx.fillRect(0,0,384,512);
    ctx.translate(192,256); ctx.scale(2,2);
    function shade(x,y,w,h,colour) {
      ctx.save(); ctx.translate(x,y); ctx.scale(w,h);
      const gradient = ctx.createRadialGradient(0,0,0,0,0,1);
      gradient.addColorStop(0,colour); gradient.addColorStop(1,'transparent');
      ctx.fillStyle = gradient; ctx.fillRect(-1,-1,2,2); ctx.restore();
    }
    function fill(path,colour) {
      ctx.fillStyle = colour; ctx.fill(new Path2D(path));
    }
    shade(0,38,19,8,'#42170e88');
    shade(0,76,23,6,'#5a201054');
    fill('M-25 59 Q-18 58 -6 54 L0 55 L6 54 Q18 58 25 59 Q0 79 -25 59','#9139308c');
    fill('M-25 59 Q-8 59 0 60 Q8 59 25 59 Q0 65 -25 59','#361913cf');
    shade(0,66,12,3,'#fff1de69');
    for (const side of [-1,1]) {
      ctx.save(); ctx.scale(side,1);
      shade(44,27,25,22,'#c249322b');
      shade(32,-4,26,17,'#411b1170');
      shade(32,8,20,5,'#79321b50');
      shade(11,38,5,2.7,'#200c08f0');
      fill('M17 1 Q28 -10 47 -2 Q35 8 17 1','#e1cfc3');
      ctx.save(); ctx.clip(new Path2D('M17 1 Q28 -10 47 -2 Q35 8 17 1'));
      ctx.fillStyle = '#42261e'; ctx.beginPath(); ctx.arc(32,-1,6,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = '#160f12'; ctx.beginPath(); ctx.arc(32,-1,3.5,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(31-side*2,-3,2,2); ctx.restore();
      fill('M17 2 Q29 -13 49 -3 L46 -1 Q31 -8 17 2','#2c1917');
      fill('M16 -11 Q34 -16 46 -11 L55 -8 Q45 -20 34 -19 L15 -16 Z',L.hair);
      shade(33,-16,25,5,'#23161bb0');
      ctx.restore();
    }
  });
}

// Follow the temples and the nape. Ridge height fades towards the crown.
function hairGeometry(short,cap) {
  const vertices = [], colours = [], indices = [], n = 96;
  const stop = [[0,64],[0.49,68],[0.87,57],[1.07,30],[1.22,24],[1.34,-4],
    [1.44,16],[1.72,17],[1.96,-13],[2.15,-45],[2.65,-66],[Math.PI,-72]];
  for (let i=0;i<n;i++) {
    const a = 2*Math.PI*i/n-Math.PI, u = Math.abs(a);
    const k = Math.max(1,stop.findIndex(([x])=>x>=u)), [lo,h] = stop[k-1], [hi,l] = stop[k];
    const start = THREE.MathUtils.lerp(h,l,(u-lo)/(hi-lo))-(short ? 6*Math.sin(a*4)*Math.max(0,Math.cos(a)) : 0);
    for (let j=0;j<=20;j++) {
      const t = Math.sin(Math.PI*j/40), y = start+(122-start)*t;
      const [w,front,back] = section(y);
      const wave = Math.sin(26*a+5*t+Math.sin(7*a));
      const lift = (short && !cap ? 14 : 6)*(1+0.18*wave*(1-t));
      const pad = (1-t**5)*Math.min(1,t*19)*(5+lift*Math.max(0,Math.cos(a))*t);
      vertices.push((w+pad)*Math.sin(a)/1000,(y+lift*t*t)/1000,
        ((back-front)/2-((front+back)/2+pad)*Math.cos(a))/1000);
      const shade = 0.92+0.24*wave*(1-t);
      colours.push(shade,shade,shade);
      const p = i*21+j, q = ((i+1)%n)*21+j;
      if (j) indices.push(p-1,p,q-1,p,q,q-1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

export function makeHead(torso,L,width,ghost,{ mat, ell, mesh, skin, hair, shorts, trim, sole, contours }) {
  const head = new THREE.Group();
  torso.add(head); head.position.set(0,0.648,-0.048); head.scale.x = 1/width;
  const face = ghost ? skin : new THREE.MeshStandardMaterial({map:complexion(L),roughness:0.73});
  mesh(head,faceGeometry(),face);
  const ear = ghost ? skin : mat(new THREE.Color(L.skin).multiplyScalar(0.68));
  for (const side of [-1,1]) {
    ell(head,skin,side*0.076,-0.012,0,0.013,0.029,0.016).rotation.x = 0.2;
    if (!ghost) ell(head,ear,side*0.086,-0.009,-0.004,0.003,0.015,0.008);
  }
  if (!ghost && L.shades) {
    const lens = mat('#142331'); lens.metalness = 0.25; lens.roughness = 0.24;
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
  if (L.cap) {
    ell(head,shorts,0,0.086,0,0.091,0.065,0.117);
    ell(head,shorts,0,0.055,-0.126,0.087,0.008,0.067);
    ell(head,trim,0,0.061,0.108,0.059,0.012,0.009);
    ell(head,trim,0,0.09,-0.116,0.028,0.009,0.006).rotation.z = -0.22;
  }
  return { head, tail };
}
