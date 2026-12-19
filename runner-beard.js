// One batch of tapered whiskers for the close-up face. Each root is
// anchored by barycentric coordinates on a triangle of the face mesh.
import * as THREE from 'three';
import { seeded } from './geom.js';
import { beardDensity, beardX } from './runner-grooming.js';

export function makeWhiskers(head,mesh,face,style,colour) {
  const random = seeded(257), uv = face.attributes.beardUV;
  const roots = [], tint = [], offsets = [], exertion = [];
  const delta = face.morphAttributes.position[0].array;
  const lengths = { moustache:3.6,goatee:5,trimmed:3.3,full:7.6 };
  const sample = (array,i,j,k,u,v)=>array[i]+u*(array[j]-array[i])+v*(array[k]-array[i]);
  for (let f=0;f<face.index.count;f+=3) {
    const a = face.index.getX(f), b = face.index.getX(f+1), c = face.index.getX(f+2);
    const r = Math.sqrt(random()), u = 1-r, v = random()*r;
    const x = beardX(sample(uv.array,a*2,b*2,c*2,u,v));
    const y = 160*(0.8-sample(uv.array,a*2+1,b*2+1,c*2+1,u,v));
    const coverage = beardDensity(x,y,style);
    if (y>106 || random()>=coverage*0.74) continue;
    roots.push({a,b,c,u,v});
    const angle = x*Math.PI/240, sn = Math.sin(angle), cs = Math.cos(angle);
    const lip = y<58 && Math.abs(x)<36;
    const length = (lip ? 2.8 : lengths[style])*(0.45+0.94*random())/1000;
    const width = (0.09+0.21*random())/1000;
    const drift = length*((lip ? 0.68 : -0.36)*Math.sign(x)+0.64*(random()-0.5));
    const lift = length*(0.18+0.39*random());
    const tone = 0.31+0.95*random();
    for (const edge of [-1,1,0]) {
      const along = edge ? edge*width : drift, out = edge ? -0.00023 : lift;
      offsets.push(cs*along+sn*out,edge ? 0 : -length,sn*along-cs*out);
      const light = tone*(edge ? 0.6 : 1.18);
      tint.push(light,light,light);
      for (let d=0;d<3;d++) exertion.push(sample(delta,3*a+d,3*b+d,3*c+d,u,v));
    }
  }
  const g = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(offsets,3);
  g.setAttribute('position',position);
  g.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [new THREE.Float32BufferAttribute(exertion,3)];
  const hairs = mesh(head,g,new THREE.MeshStandardMaterial({ color:colour,roughness:0.79,vertexColors:true }));
  hairs.name = 'whiskers';
  hairs.castShadow = false;
  function fit() {
    const surface = face.attributes.position.array;
    let base = 0;
    for (const {a,b,c,u,v} of roots) {
      for (let d=0;d<3;d++) {
        const root = sample(surface,3*a+d,3*b+d,3*c+d,u,v);
        for (let k=base+d;k<base+9;k+=3) position.array[k] = root+offsets[k];
      }
      base += 9;
    }
    position.needsUpdate = true;
    g.computeVertexNormals();
    g.boundingSphere = null;
  }
  return { fit, pose(effort) { hairs.morphTargetInfluences[0] = effort; } };
}
