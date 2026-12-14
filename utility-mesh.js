import * as THREE from 'three';
import { gkey } from './geom.js';
import { planUtilities, wirePoint } from './utilities.js';

// Batch fittings and cable segments by tile. Wire runs stay together in
// their starting tile, with the mesh bounds covering the far supports.
export function addUtilities(scene, roads, controlled, look, limit) {
  const { poles, cabinets, spans, posts } = planUtilities(roads, controlled, look, limit);
  if (!posts.length) return posts;
  const tiles = new Map(), tile = 224, m = new THREE.Matrix4(), colour = new THREE.Color();
  const put = (p, paint, round=false) => {
    const key = gkey(Math.floor(p.x/tile),Math.floor(p.z/tile));
    if (!tiles.has(key)) tiles.set(key,[[],[]]);
    const batch = tiles.get(key)[+round];
    colour.set(paint);
    batch.push(...m.elements,colour.r,colour.g,colour.b);
  };
  function box(p,u,v,out,w,h,d,c,round=false) {
    const {nx,nz} = p;
    m.set(nz*w,0,nx*d,p.x+nz*u+nx*out, 0,h,0,p.y+v, -nx*w,0,nz*d,p.z-nx*u+nz*out, 0,0,0,1);
    put(p,c,round);
  }
  const steel = 0x636868, boot = 0x383b3c;
  for (const p of cabinets) {
    box(p,0,0.03,0,1,0.26,0.58,0x918d80);
    box(p,0,0.77,0,0.9,1.25,0.47,0x687972);
    box(p,0,1.405,0,0.98,0.06,0.54,0x4d5c59);
    for (const u of [-0.213,0.213]) {
      box(p,u,0.77,0.244,0.4,1.16,0.026,0x91a099);
      for (let i=0;i<5;i++) box(p,u,1.07+i*0.042,0.265,0.27,0.017,0.022,0x46504f);
      box(p,u*0.29,0.74,0.273,0.027,0.145,0.036,boot);
    }
    box(p,-0.23,0.87,0.26,0.14,0.075,0.012,0xd9ae4c);
    box(p,-0.23,0.87,0.268,0.092,0.015,0.008,boot);
  }
  const offsets = [-0.88,0,0.88];
  for (const p of poles) {
    box(p,0,4.12,0,0.25,8.58,0.25,0x80654c,true);
    box(p,0,0.48,0,0.3,1.18,0.3,steel,true);
    box(p,0,8.23,0,0.16,0.16,2.19,0x665444);
    for (const y of [1.85,6.75,8.04]) box(p,0,y,0,0.285,0.09,0.285,boot,true);
    for (const off of offsets) {
      box(p,0,8.44,off,0.084,0.29,0.084,boot,true);
      for (const y of [8.44,8.52]) box(p,0,y,off,0.15,0.049,0.15,0x557570,true);
    }
  }
  const direction = new THREE.Vector3(), up = new THREE.Vector3(0,1,0), q = new THREE.Quaternion();
  const center = new THREE.Vector3(), scale = new THREE.Vector3();
  for (const [a,b] of spans) for (const off of offsets) {
    let v = new THREE.Vector3(...wirePoint(a,b,off,0));
    for (let i=1;i<=8;i++) {
      const w = new THREE.Vector3(...wirePoint(a,b,off,i/8));
      direction.subVectors(w,v);
      scale.set(0.035,direction.length()+0.012,0.035);
      m.compose(center.addVectors(v,w).multiplyScalar(0.5),q.setFromUnitVectors(up,direction.normalize()),scale);
      put(a,0x282624);
      v=w;
    }
  }
  const mat = new THREE.MeshStandardMaterial({roughness:0.76});
  const geometries = [new THREE.BoxGeometry(),new THREE.CylinderGeometry(0.46,0.5,1,8)];
  const group = new THREE.Group(); group.name='street_utilities';
  for (const batches of tiles.values()) batches.forEach((batch,i) => {
    if (!batch.length) return;
    const mesh = new THREE.InstancedMesh(geometries[i],mat,batch.length/19);
    for (let j=0;j<mesh.count;j++) {
      mesh.setMatrixAt(j,m.fromArray(batch,j*19));
      mesh.setColorAt(j,colour.fromArray(batch,j*19+16));
    }
    mesh.castShadow=true; mesh.receiveShadow=true;
    group.add(mesh);
  });
  scene.add(group);
  return posts;
}
