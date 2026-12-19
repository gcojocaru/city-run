// One batch of tapered whiskers for the close-up face. Each root is
// anchored by barycentric coordinates on a triangle of the face mesh.
import * as THREE from 'three';
import { seeded } from './geom.js';
import { beardDensity, beardFlow, beardX } from './runner-grooming.js';

export function makeWhiskers(head,mesh,face,style,colour) {
  const random = seeded(257), uv = face.attributes.beardUV;
  const roots = [], tint = [], offsets = [], exertion = [], indices = [];
  const stride = 5*3; // root pair, middle pair, tip
  const delta = face.morphAttributes.position[0].array;
  const lengths = { moustache:3.6,goatee:5,trimmed:3.3,full:7.6 };
  const sample = (array,i,j,k,u,v)=>array[i]+u*(array[j]-array[i])+v*(array[k]-array[i]);
  for (let f=0;f<face.index.count;f+=3) {
    const a = face.index.getX(f), b = face.index.getX(f+1), c = face.index.getX(f+2);
    const r = Math.sqrt(random()), u = 1-r, v = random()*r;
    const x = beardX(sample(uv.array,a*2,b*2,c*2,u,v));
    const y = 160*(0.8-sample(uv.array,a*2+1,b*2+1,c*2+1,u,v));
    const coverage = beardDensity(x,y,style);
    if (y>106 || random()>=Math.sqrt(coverage)*0.81) continue;
    roots.push({a,b,c,u,v});
    const angle = x*Math.PI/240, sn = Math.sin(angle), cs = Math.cos(angle);
    const lip = y<58 && Math.abs(x)<36;
    const taper = THREE.MathUtils.smoothstep(y,-5,42)*THREE.MathUtils.smoothstep(coverage,0,0.7);
    const length = (lip ? 2.9 : lengths[style])*(0.43+0.57*taper)*(0.4+1.05*random())/1000;
    const width = (0.07+0.18*random())/1000;
    const drift = length*(beardFlow(x,y)+0.82*(random()-0.5));
    const lift = length*(0.19+0.34*random());
    const curl = length*(random()-0.5)*0.46;
    const tone = 0.36+1.35*random()**2;
    const start = offsets.length/3;
    function vertex(along,down,out,light) {
      offsets.push(cs*along+sn*out,-down,sn*along-cs*out);
      tint.push(light,light,light);
      for (let d=0;d<3;d++) exertion.push(sample(delta,3*a+d,3*b+d,3*c+d,u,v));
    }
    for (const side of [-1,1]) vertex(side*width,0,-0.00018,tone*0.48);
    for (const side of [-1,1]) vertex(drift*0.43+curl+side*width*0.67,length*0.46,lift*0.91,tone);
    vertex(drift,length,lift*0.68,tone*1.28);
    indices.push(start,start+1,start+2,start+2,start+1,start+3,start+2,start+3,start+4);
  }
  const g = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(offsets,3);
  g.setIndex(indices);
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
        for (let k=base+d;k<base+stride;k+=3) position.array[k] = root+offsets[k];
      }
      base += stride;
    }
    position.needsUpdate = true;
    g.computeVertexNormals();
    g.boundingSphere = null;
  }
  return { fit, pose(effort) { hairs.morphTargetInfluences[0] = effort; } };
}
