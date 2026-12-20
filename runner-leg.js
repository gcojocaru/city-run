// The thigh and shin pivot about the solved knee. Corrective bones
// let the kneecap roll over the front and fold the skin behind it.
import * as THREE from 'three';
import { hairUV } from './runner-grooming.js';
import { legProfile } from './runner-anatomy.js';

export function makeLeg(root,material,side,width,ghost,shape,detail) {
  const { rest,flexed,folded,tension,colours,weights,segments:n } = legProfile(side,width,shape,detail);
  const geometry = new THREE.BufferGeometry(), indices = [], ids = [];
  for (let i=0;i<weights.length/4;i++) {
    const next = i%n===n-1 ? i-n+1 : i+1;
    if (i>=n) indices.push(i-n,next-n,i, i,next-n,next);
    const bone = rest[3*i+1]>0 ? 0 : 1;
    ids.push(bone,2,3+bone,0);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(rest,3));
  if (material.map) geometry.setAttribute('uv',new THREE.BufferAttribute(hairUV(geometry.attributes.position,side,false),2));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ids,4));
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  geometry.computeVertexNormals();
  const poses = detail ? [tension.quad,folded,tension.calf,tension.hamstring] : [flexed,folded];
  const targets = poses.map(shape=>{
    const target = new THREE.BufferGeometry();
    target.setIndex(geometry.index);
    target.setAttribute('position',new THREE.Float32BufferAttribute(shape,3));
    target.computeVertexNormals();
    return target;
  });
  for (const name of ['position','normal']) {
    geometry.morphAttributes[name] = targets.map(g=>g.attributes[name]);
  }

  const leg = new THREE.SkinnedMesh(geometry,material);
  leg.name = side<0 ? 'left_leg' : 'right_leg';
  leg.castShadow = leg.receiveShadow = !ghost;
  leg.boundingSphere = new THREE.Sphere(new THREE.Vector3(),0.49);
  const bones = ['thigh','shin','patella','upper_fold','lower_fold'].map(name=>{
    const bone = new THREE.Bone();
    bone.name = name;
    bone.matrixAutoUpdate = false;
    leg.add(bone);
    return bone;
  });
  leg.bind(new THREE.Skeleton(bones),new THREE.Matrix4());
  root.add(leg);

  const compression = new THREE.Vector3();
  return (x,y,z,thigh,shin,shift,load) => {
    leg.position.set(x,y,z);
    const fold = THREE.MathUtils.smoothstep(thigh-shin,1.93,2.35);
    leg.morphTargetInfluences[0] = (detail ? load.quad : load)*(1-fold);
    if (detail) {
      leg.morphTargetInfluences[2] = load.calf*(1-fold);
      leg.morphTargetInfluences[3] = load.hamstring*(1-fold);
    }
    leg.morphTargetInfluences[1] = fold;
    const [upper,lower,knee,above,below] = bones;
    upper.matrix.makeRotationX(thigh);
    lower.matrix.makeRotationX(shin);
    const half = (thigh-shin)/2, middle = (thigh+shin)/2, c = Math.cos(half);
    // The patella stays out in front while the back of the joint
    // compresses. A common sideways slope connects pelvis and ankle.
    knee.matrix.makeRotationX(middle);
    knee.matrix.scale(compression.set(1,1,1+0.12*(1-c)));
    knee.matrix.setPosition(0,-0.034*(1-c)*Math.sin(middle),0.034*(1-c)*Math.cos(middle));
    // Each side of the crease travels along its own bone, but the
    // depth axis of both points along the bisector of the knee.
    const dy = -Math.sin(middle)/c, dz = Math.cos(middle)/c;
    above.matrix.copy(upper.matrix);
    below.matrix.copy(lower.matrix);
    for (const bone of [above,below]) {
      bone.matrix.elements[9] = dy;
      bone.matrix.elements[10] = dz;
    }
    for (const bone of bones) {
      bone.matrix.elements[4] = shift;
      bone.matrixWorldNeedsUpdate = true;
    }
  };
}
