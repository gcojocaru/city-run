// One fixed batch for trolley wires and brackets, one moving batch for the twin roof collectors.
import * as THREE from 'three';
import { contactWire, contactAt, GAUGE } from './trolleybus.js';
import { BUS } from './buses.js';

export function trolleyView(world, lines, wires, lamps, height, reserve) {
  if (!wires.length) return () => {};
  const fixed = [], contacts = new Map();
  const lift = ([x,y,z], d) => [x,y+d,z];
  for (const line of wires) {
    const wire = contactWire(line, lamps, height, reserve);
    contacts.set(line, wire);
    for (let j = 1; j < wire.samples.length; j++) {
      const { pair } = wire.samples[j];
      pair.forEach((p,i) => fixed.push([wire.samples[j-1].pair[i], p, 0.036]));
    }
    for (const { along,x,z,pole:standalone } of wire.anchors) {
      const pair = contactAt(wire, along), pole = [x, height(x,z)+6.3, z];
      if (standalone) fixed.push([lift(pole,-6.4),lift(pole,0.8),0.16]);
      const far = pair.reduce((a,b) => Math.hypot(a[0]-x,a[2]-z) > Math.hypot(b[0]-x,b[2]-z) ? a : b);
      const end = lift(far,0.45);
      fixed.push([pole,end,0.064],[lift(pole,0.65),end,0.032]);
      for (const p of pair) fixed.push([p,lift(p,0.46),0.045],[lift(p,0.1),lift(p,0.24),0.11]);
    }
  }
  const geometry = new THREE.BoxGeometry(), metal = new THREE.MeshStandardMaterial({ color:'#303539',roughness:0.68 });
  function batch(name, n) {
    const mesh = new THREE.InstancedMesh(geometry,metal,n);
    mesh.name = name; mesh.count = 0; world.add(mesh);
    return mesh;
  }
  const axis = new THREE.Vector3(0,1,0), rot = new THREE.Quaternion(), m = new THREE.Matrix4();
  const pos = new THREE.Vector3(), dir = new THREE.Vector3(), size = new THREE.Vector3();
  function rod(mesh,a,b,w) {
    pos.fromArray(a); dir.fromArray(b).sub(pos);
    const length = dir.length();
    if (length < 0.001) return;
    pos.addScaledVector(dir,0.5);
    mesh.setMatrixAt(mesh.count++, m.compose(pos,rot.setFromUnitVectors(axis,dir.normalize()),size.set(w,length,w)));
  }
  const cables = batch('trolley_wires',fixed.length);
  for (const part of fixed) rod(cables,...part);
  const capacity = wires.filter(l => l.service).reduce((sum,l) => sum + Math.ceil(l.L/BUS.spacing) + 2,0);
  if (!capacity) return () => {};
  const rods = batch('trolley_collectors',4*capacity);
  rods.frustumCulled = false;
  return cars => {
    rods.count = 0;
    for (const c of cars) {
      const wire = contacts.get(lines[c.line]);
      if (!wire || rods.count + 4 > rods.instanceMatrix.count) continue;
      const dx = Math.cos(c.h), dz = -Math.sin(c.h), y = height(c.x,c.z) + BUS.height + 0.4;
      const shoes = contactAt(wire,c.s-BUS.len);
      for (const [i,p] of shoes.entries()) {
        const o = (i-0.5)*GAUGE;
        rod(rods,[c.x-dx*0.45-dz*o, y, c.z-dz*0.45+dx*o],p,0.066);
        rod(rods,[p[0]-dx*0.17,p[1],p[2]-dz*0.17],[p[0]+dx*0.17,p[1],p[2]+dz*0.17],0.105);
      }
    }
    rods.instanceMatrix.needsUpdate = true;
  };
}
