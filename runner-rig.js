// The spine, shoulders and arms share one bind pose in hip space.
// The chest starts at the hip and each arm starts at its elbow.
import * as THREE from 'three';
import { trunkWeights, jointWeights, limbSegments, armMuscles, upperArmLength } from './runner-anatomy.js';
import { wrist } from './runner-hand.js';

const ribHeight = 0.17, shoulderHeight = 0.394;
const collarX = 0.026;

function muscles(g,side,count,n) {
  const pos = g.attributes.position;
  // Shape the deltoid across the old ring boundary. Its front and rear
  // heads converge on the outer arm above the biceps and triceps.
  const colour = g.attributes.color;
  for (let i=0;i<pos.count;i++) {
    const y = pos.getY(i), x = side*pos.getX(i), z = pos.getZ(i);
    if (y<=0.123 || x<=0) continue;
    const lateral = THREE.MathUtils.smoothstep(x,0,0.041);
    const t = THREE.MathUtils.smoothstep(y,0.123,0.248);
    const belly = lateral*t*(1-THREE.MathUtils.smoothstep(y,0.257,0.343));
    const edge = Math.exp(-(((y-0.147-1.4*Math.abs(z))/0.024)**2))*lateral;
    const ridge = belly*Math.exp(-(((z+0.011)/0.027)**2));
    pos.setX(i,pos.getX(i)+side*(0.0035*ridge-0.002*edge));
    const shade = 1+0.13*ridge-0.18*edge;
    colour.setXYZ(i,colour.getX(i)*shade,colour.getY(i)*shade,colour.getZ(i)*shade);
  }
  g.computeVertexNormals();
  const shapes = ['flex','extend','grip'].map(name=>{
    const target = new THREE.BufferGeometry();
    target.setIndex(g.index);
    target.setAttribute('position',pos.clone());
    target.name = name;
    return target;
  });
  for (let i=0;i<count;i++) {
    const a = 2*Math.PI*(i%n)/n, y = pos.getY(i);
    const deltas = armMuscles(y,side*Math.sin(a),-Math.cos(a));
    for (const target of shapes) {
      const [dx,dy,dz] = deltas[target.name];
      target.attributes.position.setXYZ(i,pos.getX(i)+side*dx,y+dy,pos.getZ(i)+dz);
    }
  }
  for (const target of shapes) target.computeVertexNormals();
  for (const attr of ['position','normal']) g.morphAttributes[attr] = shapes.map(g=>g.attributes[attr]);
}

// The elbow tip rolls halfway between the two bones. On the inside
// both sides of the fold share a depth axis along the bisector, keeping
// the distance to each bone constant even with the hand at the chest.
function bendElbow({forearm,tip,above,below},angle) {
  forearm.rotation.x = angle;
  const half = angle/2, c = Math.cos(half);
  tip.rotation.x = half;
  tip.scale.z = 1+0.12*(1-c);
  tip.position.y = -upperArmLength+0.023*(1-c)*Math.sin(half);
  tip.position.z = -0.023*(1-c)*c;
  above.matrix.identity();
  below.matrix.makeRotationX(angle);
  for (const fold of [above,below]) {
    fold.matrix.elements[9] = -Math.tan(half);
    fold.matrix.elements[10] = 1;
    fold.matrix.setPosition(0,-upperArmLength,0);
    fold.matrixWorldNeedsUpdate = true;
  }
}

export function makeRig(root,{ width,shoulderX,spread },ghost,detail) {
  const bones = [];
  function joint(parent,name,x,y,z=0) {
    const bone = new THREE.Bone();
    bone.position.set(x,y,z);
    bone.name = name;
    if (parent) parent.add(bone);
    bones.push(bone);
    return bone;
  }
  const pelvis = joint(null,'pelvis',0,0);
  const lumbar = joint(pelvis,'lumbar',0,0.06);
  const ribs = joint(lumbar,'thorax',0,ribHeight-0.06);
  ribs.scale.x = width;
  const neck = joint(ribs,'neck',0,0.5-ribHeight,-0.018);
  const bladeX = 0.108+0.5*(shoulderX-0.171);
  function chain(side) {
    const prefix = side<0 ? 'left_' : 'right_';
    const clavicle = joint(ribs,prefix+'clavicle',side*collarX,0.436-ribHeight);
    const blade = joint(ribs,prefix+'scapula',side*bladeX,0.405-ribHeight,0.068);
    const arm = joint(clavicle,prefix+'upper_arm',side*(shoulderX-collarX),shoulderHeight-0.436);
    const atElbow = name=>joint(arm,prefix+name,0,-upperArmLength);
    const forearm = atElbow('forearm'), tip = atElbow('elbow');
    const above = atElbow('upper_fold'), below = atElbow('lower_fold');
    const hand = joint(forearm,prefix+'wrist',0,wrist);
    return { side,prefix,clavicle,blade,arm,forearm,hand,tip,above,below };
  }
  const left = chain(-1), right = chain(1);
  // Bind before attaching to the scaled runner. Height changes in the
  // creator then affect the rig and its garments exactly once.
  pelvis.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  root.add(pelvis);
  for (const arm of [left,right]) arm.above.matrixAutoUpdate = arm.below.matrixAutoUpdate = false;

  function skin(name,g,material,side,weights) {
    const pos = g.attributes.position;
    const ids = new THREE.Uint16BufferAttribute(new Uint16Array(4*pos.count),4);
    const blend = new THREE.Float32BufferAttribute(new Float32Array(4*pos.count),4);
    for (let i=0;i<pos.count;i++) {
      const [a,b,c,d,u,v,w,t] = weights(i,pos.getX(i),pos.getY(i),pos.getZ(i));
      ids.setXYZW(i,bones.indexOf(a),bones.indexOf(b),bones.indexOf(c),bones.indexOf(d));
      blend.setXYZW(i,u,v,w,t);
    }
    g.setAttribute('skinIndex',ids);
    g.setAttribute('skinWeight',blend);
    const mesh = new THREE.SkinnedMesh(g,material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = !ghost;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,1.18,0),0.85);
    const bind = new THREE.Matrix4().makeScale(width,1,1);
    if (side) bind.setPosition(side*width*shoulderX,shoulderHeight-upperArmLength,0);
    mesh.bind(skeleton,bind);
    root.add(mesh);
    return mesh;
  }

  function trunk(g,material) {
    return skin('torso',g,material,0,(i,x,y,z)=>{
      const w = trunkWeights(x,y,z);
      if (y<=0.35) return [pelvis,lumbar,ribs,neck,w.hips,w.lumbar,w.ribs,0];
      const {clavicle,blade} = x<0 ? left : right;
      return [ribs,neck,clavicle,blade,w.ribs,w.neck,w.clavicle,w.blade];
    });
  }

  function bindArm(chain,{geometry,weights=[]},material) {
    // A bare shoulder shares vertices with the arm. On a tee the
    // bindings cover the entire sleeve including its texture seam.
    const start = geometry.attributes.position.count-weights.length;
    const {side,prefix,arm,forearm,hand,tip,above,below,blade,clavicle} = chain;
    if (start) muscles(geometry,side,start,limbSegments(detail));
    return skin(prefix+(start ? 'arm' : 'sleeve'),geometry,material,side,(i,x,y,z)=>{
      if (i>=start) {
        const [swing,travel] = weights[i-start];
        const shoulder = (1-swing)*travel, rear = THREE.MathUtils.smoothstep(z,-0.01,0.07);
        return [arm,clavicle,blade,ribs,swing,shoulder*(1-rear),shoulder*rear,1-swing-shoulder];
      }
      if (y<=wrist) {
        const turn = THREE.MathUtils.smoothstep(wrist-y,0,0.043);
        return [forearm,hand,arm,tip,1-turn,turn,0,0];
      }
      const upper = y>0;
      return [upper ? arm : forearm,tip,upper ? above : below,hand,...jointWeights(y,-z,0.152,0.04)];
    });
  }

  const angles = new THREE.Euler(), delta = new THREE.Quaternion(), inverse = new THREE.Quaternion();
  function swingArm(chain,mesh,step,grip,blend) {
    const {side,clavicle,blade,arm} = chain;
    const {shoulderZ:dz,shoulderY:dy,armYaw,armSpread,elbow} = step;
    // Rotate the collarbone from the sternum. Cancel its rotation at
    // the humerus so the prescribed arm swing stays relative to the ribs.
    const span = shoulderX-collarX;
    clavicle.rotation.set(0,-side*Math.asin(dz/span),side*Math.asin(dy/span));
    // Move the elbow out to clear a wider pelvis on the backswing.
    const open = spread*(1-0.55*blend*Math.max(0,step.swing));
    delta.setFromEuler(angles.set(step.arm,armYaw,armSpread+side*open,'XYZ'));
    arm.quaternion.copy(clavicle.quaternion).invert().multiply(delta);
    // Protraction wraps the shoulder blade outwards around the ribs.
    blade.position.set(side*(bladeX-0.48*dz),0.405-ribHeight+0.78*dy,0.068+0.47*dz);
    blade.rotation.set(0.32*step.arm,-side*4.4*dz,side*4*dy);
    bendElbow(chain,elbow);
    const flex = THREE.MathUtils.smoothstep(elbow,1.15,2.11);
    mesh.morphTargetInfluences[0] = blend*flex;
    mesh.morphTargetInfluences[1] = blend*(1-flex);
    mesh.morphTargetInfluences[2] = grip;
  }

  function posture(gait,head,lean,turn,roll,lift) {
    pelvis.position.set(gait.sway,gait.hip,0);
    pelvis.rotation.set(0,gait.pelvis,gait.tilt);
    // Split the relative rotation across both spine joints. The neck
    // takes most of the counter-turn so the gaze stays down the road.
    delta.setFromEuler(angles.set(lean,turn,roll,'XYZ'));
    delta.premultiply(inverse.copy(pelvis.quaternion).invert());
    lumbar.quaternion.identity().slerp(delta,0.53);
    ribs.quaternion.copy(lumbar.quaternion).invert().multiply(delta);
    ribs.scale.set(width,1+0.016*lift,1+0.028*lift);
    head.scale.set(1/width,1/ribs.scale.y,1/ribs.scale.z);
    delta.setFromEuler(angles.set(-0.85*lean,-0.8*turn,-0.75*roll,'ZYX'));
    neck.quaternion.identity().slerp(delta,0.62);
    head.quaternion.copy(neck.quaternion).invert().multiply(delta);
  }
  return { left,right,pelvis,ribs,neck,ribHeight,trunk,bindArm,swingArm,posture };
}
