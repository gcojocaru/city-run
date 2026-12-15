// The unnamed race pack shares one instanced draw per body part. Use the
// player's stride solver and local axes (-Z forward) at lower mesh density.
import * as THREE from 'three';
import { SKIN, HAIR } from './pedestrian-figures.js';
import { contours } from './runner-model.js';
import { packHead } from './runner-head.js';
import { stridePose } from './runner-stride.js';
import { blobTex, makeTex } from './world-kit.js';

const shirts = ['#ff542c','#dbff5d','#2c7be5','#ffffff','#e0245e','#17b890',
  '#ffb400','#7a4fd6','#212940','#00a6d6','#f06292','#9ccc65'].map(c=>new THREE.Color(c));
const shorts = ['#162231','#312839','#152740','#38303c','#122f37'].map(c=>new THREE.Color(c));
const white = new THREE.Color('#f6f6f1');

// Draw a four-digit bib as two halves from a shared atlas of 00 to 99.
// The number comes from the finish list and stays with the runner when
// their position in the visible set changes.
function bibs(max,part) {
  const map = makeTex(640,960,ctx=>{
    ctx.textAlign = 'center'; ctx.font = 'bold 47px sans-serif';
    for (let i=0;i<100;i++) {
      const x = (i%10)*64, y = Math.floor(i/10)*96;
      ctx.fillStyle='#faf9ef'; ctx.fillRect(x,y,64,96);
      ctx.fillStyle='#172731'; ctx.fillRect(x,y+4,64,16);
      ctx.fillText(String(i).padStart(2,'0'),x+32,y+72,62);
    }
  });
  const card = part('bib',new THREE.PlaneGeometry(0.1,0.14),4,map);
  const offset = new THREE.InstancedBufferAttribute(new Float32Array(max*8),2);
  card.geometry.setAttribute('tile',offset);
  card.material.onBeforeCompile = shader=>{
    shader.vertexShader = 'attribute vec2 tile;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv = (tile + 0.02 + vMapUv * 0.96) * 0.1;');
  };
  return (chest,number,place)=>{
    for (const side of [1,-1]) for (const half of [-1,1]) {
      const digits = half<0 ? Math.floor(number/100) : number%100;
      offset.setXY(card.count,digits%10,9-Math.floor(digits/10));
      place(card,white,chest,side*half*0.049,0.3,side*0.119,side*0.12,
        (side<0 ? Math.PI : 0)+half*0.21);
    }
  };
}

export function raceFigures(scene,max) {
  const parts = [];
  function part(name,shape,count=1,map=null) {
    const material = name==='shadow' ? new THREE.MeshBasicMaterial({ map,transparent:true,depthWrite:false })
      : new THREE.MeshLambertMaterial({ map });
    const mesh = new THREE.InstancedMesh(shape,material,count*max);
    mesh.name = 'race_'+name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    parts.push(mesh); scene.add(mesh);
    return mesh;
  }
  const shape = rows=>contours(rows,8);
  const head = packHead(), face = part('face',head.geometry,1,head.map);
  const hair = part('hair',head.hair);
  hair.material.vertexColors = true;
  const neck = part('neck',shape([[0.43,0.075,0.071],[0.55,0.052,0.055,-0.017],[0.62,0.058,0.06,-0.04]]));
  const shirt = part('shirt',contours([[0.024,0.173,0.135],[0.18,0.15,0.104],
    [0.38,0.192,0.128],[0.44,0.177,0.105],[0.49,0.069,0.065],[0.485,0,0]],12));
  const bib = bibs(max,part);
  const sleeve = part('sleeve',shape([[-0.13,0.062,0.066],[-0.035,0.07,0.078],
    [0.021,0.06,0.065],[0.047,0.029,0.034],[0.05,0,0]]),2);
  const arm = part('arm',shape([[-0.338,0,0],[-0.323,0.029,0.032],[-0.30,0.039,0.041],[-0.235,0.039,0.043],[-0.107,0.053,0.055]]),2);
  const forearm = part('forearm',shape([[-0.329,0,0],[-0.32,0.024,0.029],[-0.3,0.032,0.035],[-0.26,0.032,0.035],
    [-0.23,0.025,0.026],[-0.07,0.041,0.044],[0,0.037,0.039],[0.035,0,0]]),2);
  const seat = part('waist',shape([[-0.11,0.105,0.074],[-0.042,0.171,0.129,0.007],[0.055,0.138,0.094],[0.06,0,0]]));
  const cuff = part('shorts',shape([[-0.18,0.087,0.098],[0,0.087,0.107],[0.038,0.059,0.065],[0.05,0,0]]),2);
  const thigh = part('thigh',shape([[-0.498,0,0],[-0.482,0.037,0.041],[-0.454,0.05,0.054],[-0.421,0.052,0.054],[-0.14,0.074,0.082]]),2);
  const calf = part('calf',shape([[-0.445,0.031,0.033],[-0.28,0.037,0.041],
    [-0.16,0.056,0.063,0.013],[-0.075,0.05,0.052],[0,0.046,0.048],[0.027,0.038,0.043],[0.05,0,0]]),2);
  const sock = part('sock',shape([[-0.46,0.035,0.037],[-0.33,0.04,0.041]]),2);
  const shoe = part('shoe',shape([[-0.074,0.057,0.138,-0.055],[-0.047,0.059,0.13,-0.057],[-0.033,0.055,0.105,-0.04],
    [0.025,0.047,0.067,0.001],[0.031,0,0]]),2);
  const sole = part('sole',shape([[-0.096,0,0,-0.05],[-0.095,0.056,0.13,-0.055],
    [-0.068,0.062,0.145,-0.055],[-0.065,0,0]]),2);
  const shadow = part('shadow',new THREE.PlaneGeometry(0.72,0.9).rotateX(-Math.PI/2),1,blobTex(0.14,0.48));
  shadow.castShadow = shadow.receiveShadow = false;

  // Reuse the local transforms across every runner and frame.
  const root = new THREE.Matrix4(), chest = new THREE.Matrix4(), pivot = new THREE.Matrix4();
  const local = new THREE.Object3D(), scale = new THREE.Vector3();
  function transform(parent,x,y,z,rx=0,ry=0,rz=0) {
    local.position.set(x,y,z); local.rotation.set(rx,ry,rz);
    local.updateMatrix();
    return local.matrix.premultiply(parent);
  }
  function place(mesh,colour,parent,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    mesh.setMatrixAt(mesh.count,transform(parent,x,y,z,rx,ry,rz));
    mesh.setColorAt(mesh.count++,colour);
  }
  function sync(people) {
    for (const mesh of parts) mesh.count = 0;
    for (let i=0;i<Math.min(people.length,max);i++) {
      const p = people[i];
      const k = p.look, skin = SKIN[k.skin%SKIN.length], top = shirts[k.shirt%shirts.length];
      const pants = shorts[k.pants%shorts.length];
      const { hip,sway,blend,left,right } = stridePose(p.stride,p.v,k.scale);
      root.makeRotationY(p.heading).scale(scale.setScalar(k.scale)).setPosition(p.x,p.y,p.z);
      place(shadow,white,root,0,0.013,0);
      const lean = -blend*(0.055+0.016*p.v), twist = 0.12*blend*left.swing;
      chest.copy(transform(root,sway,hip,0,lean,twist));
      place(shirt,top,chest); place(neck,skin,chest); bib(chest,p.number,place);
      pivot.copy(transform(chest,0,0.648,-0.048,-lean*0.85,-twist*0.8));
      place(face,skin,pivot); place(hair,HAIR[k.hair%HAIR.length],pivot);
      place(seat,pants,root,sway,hip,0);
      for (const side of [-1,1]) {
        const leg = side<0 ? left : right;
        pivot.copy(transform(chest,side*0.177,0.409+leg.shoulderY,leg.shoulderZ,leg.arm,leg.armYaw,leg.armSpread));
        place(sleeve,top,pivot); place(arm,skin,pivot);
        place(forearm,skin,pivot,0,-0.292,0,leg.elbow);
        const x = side*0.09+sway, ankle = side*0.09*(1-blend*(0.55-0.36*leg.lift));
        const knee = (x+ankle)/2, inset = (knee-ankle)/0.445;
        const angle = Math.atan2(leg.hipZ-leg.kneeZ,leg.hipY-leg.kneeY);
        pivot.copy(transform(root,x,leg.hipY,leg.hipZ,angle,0,-inset));
        place(cuff,pants,pivot); place(thigh,skin,pivot);
        const shin = Math.atan2(leg.kneeZ-leg.z,leg.kneeY-leg.y);
        pivot.copy(transform(root,knee,leg.kneeY,leg.kneeZ,shin,0,-inset));
        place(calf,skin,pivot); place(sock,white,pivot);
        pivot.copy(transform(root,ankle,leg.y,leg.z,leg.pitch));
        place(shoe,shirts[(k.shirt+3)%shirts.length],pivot); place(sole,white,pivot);
      }
    }
    for (const mesh of parts) {
      if (mesh.geometry.attributes.tile) mesh.geometry.attributes.tile.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  return { sync };
}
