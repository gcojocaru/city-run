// One curved patch for each exposed eye plus a narrow upper lash line.
// Project the colour map in head space so lids slide over a fixed iris.
import * as THREE from 'three';
import { sculptFace } from './runner-face.js';
import { seeded } from './geom.js';
import { makeTex } from './world-kit.js';
import { eyeRim, shade } from './runner-skin.js';

function iris(ctx,w,h,[inner,colour,edge]) {
  const random = seeded(932);
  ctx.translate(w/2,h/2); ctx.scale(w/36,h/18);
  ctx.fillStyle = '#c18d83'; ctx.fillRect(-18,-9,36,18);
  shade(ctx,0,1,24,15,'#fff5e8');
  shade(ctx,0,2,23,13,'#ddd3cb');
  shade(ctx,-14,1,4,4,'#ae574f9e');
  shade(ctx,14,1,4,4,'#ae574f9e');
  ctx.translate(0,-0.25);
  const ring = ctx.createRadialGradient(0,0,0,0,0,6);
  for (const [at,tint] of [[0,'#140f10'],[0.445,'#161013'],[0.49,inner],
    [0.64,colour],[0.84,colour],[0.96,edge],[1,edge]]) ring.addColorStop(at,tint);
  ctx.fillStyle = ring;
  ctx.beginPath(); ctx.arc(0,0,6,0,Math.PI*2); ctx.fill();
  for (let i=0;i<150;i++) {
    const a = random()*Math.PI*2, r = 2.75+random(), end = 5.5-random();
    ctx.strokeStyle = random()<0.5 ? '#d8944c47' : '#2b19198b';
    ctx.lineWidth = 0.08+random()*0.21;
    ctx.beginPath(); ctx.moveTo(r*Math.cos(a),r*Math.sin(a));
    ctx.lineTo(end*Math.cos(a+0.04),end*Math.sin(a+0.04)); ctx.stroke();
  }
  shade(ctx,0,-4,17,6,'#301b1cba');
  shade(ctx,1.9,-1.3,2.2,1.6,'#ffffff');
  ctx.fillStyle = '#fffffa'; ctx.fillRect(1.4,-1.65,0.94,0.77);
  shade(ctx,-2.6,1.1,0.8,0.52,'#ffffffba');
  // The lash strip samples a solid swatch outside the eye projection.
  ctx.fillStyle = '#341e1c'; ctx.fillRect(-18,-8.35,36,1.4);
}

export function makeEyes(head,mesh,depth,skin,colours) {
  const n = 32, rows = 8, stride = n+1, count = 2*stride*(rows+3);
  const g = new THREE.BufferGeometry(), indices = [];
  const position = new THREE.Float32BufferAttribute(new Float32Array(count*3),3);
  const uv = new THREE.Float32BufferAttribute(new Float32Array(count*2),2);
  const colour = new THREE.Float32BufferAttribute(new Float32Array(count*3),3);
  g.setAttribute('position',position.setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv',uv.setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color',colour);
  // Cache the curved horizontal profile of the socket on the face.
  const profile = [];
  // Roll each lid over the eye, then bury the outer edge in the socket.
  // Each pair gives the distance from the eye edge in mm and its tint.
  const bands = [[0,0.63],[0.42,0.88],[1.16,0.87],[2.46,0.85],[4.6,0.68]];
  const lids = new THREE.BufferGeometry(), triangles = [], tones = [];
  const rim = new THREE.Float32BufferAttribute(new Float32Array(4*bands.length*stride*3),3);
  lids.setAttribute('position',rim.setUsage(THREE.DynamicDrawUsage));
  for (let strip=0;strip<4;strip++) for (const [row,[,tone]] of bands.entries()) {
    for (let i=0;i<=n;i++) {
      const j = (strip*bands.length+row)*stride+i, k = j+stride;
      const tint = row<2 ? 0.72 : 0.92;
      const value = tone*(strip%2 ? 0.72 : 1);
      tones.push(value,value*tint,value*tint);
      if (i===n || row===bands.length-1) continue;
      if (strip===0 || strip===3) triangles.push(j,k,j+1,j+1,k,k+1);
      else triangles.push(j,j+1,k,j+1,k+1,k);
    }
  }
  lids.setIndex(triangles);
  lids.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
  for (let i=0;i<=n;i++) {
    const x = eyeRim(i/n,0,0).x;
    profile.push(Array.from({length:29},(_,k)=>depth(x,k-14)));
  }
  for (let eye=0;eye<2;eye++) for (let row=0;row<rows+3;row++) {
    for (let i=0;i<=n;i++) {
      const j = (eye*(rows+3)+row)*stride+i;
      const corner = Math.abs(i/n-0.5)*2;
      const light = row>rows ? 1 : 1-0.53*(row/rows)**5-0.27*corner**4;
      colour.setXYZ(j,light,light,light);
      if (i===n || row===rows || row===rows+2) continue;
      const k = j+stride;
      if (eye) indices.push(j,k,j+1,j+1,k,k+1);
      else indices.push(j,j+1,k,j+1,k+1,k);
    }
  }
  g.setIndex(indices);
  let lastClosed, lastEffort, lastShape;
  function pose(closed,effort,shape) {
    if (closed===lastClosed && effort===lastEffort && shape===lastShape) return;
    lastShape = shape;
    lastClosed = closed; lastEffort = effort;
    for (let i=0;i<=n;i++) {
      const t = i/n, {x,lower,upper} = eyeRim(t,closed,effort);
      const arch = 4*t*(1-t);
      const socket = profile[i];
      for (let row=0;row<rows+3;row++) {
        const lash = row>rows;
        const y = lash ? upper+(row-rows-1)*(0.39+0.61*t)*Math.sqrt(arch) : lower+(upper-lower)*row/rows;
        const z = socket[14]-0.65-arch*(1.0-0.026*y*y)-(lash ? 0.48 : 0);
        for (let eye=0;eye<2;eye++) {
          const j = (eye*(rows+3)+row)*stride+i, side = 2*eye-1;
          position.setXYZ(j,side*x/1000,y/1000,z/1000);
          uv.setXY(j,0.5+side*(x-31.5)/36,lash ? 0.96 : 0.5+y/18);
        }
      }
      for (let strip=0;strip<4;strip++) {
        const top = strip%2, edge = top ? upper : lower;
        const start = socket[14]-0.65-arch*(1-0.026*edge*edge);
        for (let row=0;row<bands.length;row++) {
          const dist = bands[row][0], t = dist/4.6;
          const y = edge+(top ? 1 : -1)*dist*Math.sqrt(arch);
          const k = Math.floor(y);
          const face = THREE.MathUtils.lerp(socket[k+14],socket[k+15],y-k);
          const roll = Math.sin(Math.sqrt(t)*Math.PI)*arch;
          const z = THREE.MathUtils.lerp(start,face+1,t)-roll*(top ? 0.46 : 0.39);
          const j = (strip*bands.length+row)*stride+i;
          rim.setXYZ(j,(strip<2 ? -x : x)/1000,y/1000,z/1000);
        }
      }
    }
    // Every pose starts from the unmodified eye surface above. Preserve
    // iris coordinates as the eyelids slide and the sockets change shape.
    sculptFace(position.array,position.array,shape);
    sculptFace(rim.array,rim.array,shape);
    rim.needsUpdate = true;
    lids.computeVertexNormals();
    position.needsUpdate = uv.needsUpdate = true;
    g.computeVertexNormals();
  }
  const surface = new THREE.MeshStandardMaterial({
    map:makeTex(384,192,(ctx,w,h)=>iris(ctx,w,h,colours)),vertexColors:true,roughness:0.32
  });
  mesh(head,g,surface).name = 'eyes';
  mesh(head,lids,skin).name = 'eyelids';
  return pose;
}
