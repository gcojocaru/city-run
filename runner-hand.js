// Metres from the elbow, with -Z towards the thumb and +side towards
// the back of the hand. The palm continues the forearm's ring mesh.
import * as THREE from 'three';
import { handQuads, nailBeds, openHand, looseHand, closedHand } from './runner-palm.js';

export const wrist = -0.235;
// Bridge the 20-point carpal loop to the finer forearm ring. Always
// advance the nearer arc midpoint, sharing indices at both boundaries.
export function joinHand(g,side,n) {
  const offset = g.attributes.position.count;
  const indices = Array.from(g.index.array);
  const colours = Array.from(g.attributes.color.array);
  const rim = 20, lower = i=>offset+(rim+side*i)%rim;
  for (let i=0,j=0;i<rim || j<n;) {
    if ((i+0.5)*n < (j+0.5)*rim) {
      indices.push(lower(i),lower(i+1),j%n);
      i++;
    } else {
      indices.push(lower(i),(j+1)%n,j%n);
      j++;
    }
  }
  for (let i=0;i<handQuads.length;i+=4) {
    const a = offset+handQuads[i], b = offset+handQuads[i+1];
    const c = offset+handQuads[i+2], d = offset+handQuads[i+3];
    if (side>0) indices.push(a,b,c,a,c,d);
    else indices.push(a,d,c,a,c,b);
  }
  for (let i=0;i<openHand.length;i+=3) {
    const x = openHand[i]/10, y = openHand[i+1]/10;
    const palm = THREE.MathUtils.smoothstep(-x,4,22)*THREE.MathUtils.smoothstep(-y,10,56);
    const nail = nailBeds[i/3]/100;
    colours.push(1+0.1*palm+0.29*nail,1+0.04*palm+0.23*nail,1+0.05*palm+0.31*nail);
  }
  const pos = new THREE.BufferAttribute(new Float32Array(offset*3+openHand.length),3);
  pos.array.set(g.attributes.position.array);
  g.setAttribute('position',pos);
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(indices);
  function write(attr,points) {
    for (let i=0;i<points.length;i+=3) {
      attr.setXYZ(offset+i/3,side*points[i]*0.0001,wrist+points[i+1]*0.0001,points[i+2]*0.0001);
    }
  }
  write(pos,openHand);
  return (loose,closed)=>{
    write(loose,looseHand);
    write(closed,closedHand);
  };
}

// Small models keep the simpler swept palm and digits.
export const palmRows = [
  [-0.085,0,0],[-0.083,0.008,0.026],[-0.08,0.012,0.035],
  [-0.077,0.014,0.038],[-0.072,0.016,0.039],[-0.064,0.017,0.04],
  [-0.054,0.018,0.041],[-0.04,0.019,0.038],[-0.027,0.021,0.035],
  [-0.016,0.022,0.031],[-0.008,0.0225,0.029],[0,0.023,0.028]
].map(([y,w,d])=>[wrist+y,w,d]);

export function palmShape(outside,front,bulge) {
  const pad = bulge(wrist-0.04,0.023)*Math.max(0,-outside)*Math.max(0,front);
  const knuckles = bulge(wrist-0.075,0.009);
  const ridges = Math.max(0,outside)*Math.cos(13.6*front+Math.PI);
  const heel = Math.max(0,-outside)*bulge(wrist-0.057,0.024);
  return [
    -0.012*pad+0.004*heel+0.002*knuckles*Math.max(0,outside)+ridges*(0.001+0.0015*knuckles),
    -0.007*pad,1+0.06*ridges+0.05*heel-0.13*bulge(wrist-0.087,0.006)-0.06*knuckles
  ];
}

// Sweep each digit along its phalanges. Rest and grip use identical
// topology so the GPU can interpolate positions and normals together.
function digit(contours,side,length,radius,curl,thumb = false) {
  const rings = [[0,0],[0.035,0.91],[0.1,1.1],[0.18,1.04],[0.32,0.97],[0.4,1],[0.45,1.03],
    [0.52,0.94],[0.63,0.89],[0.71,0.91],[0.77,0.88],[0.85,0.86],
    [0.93,0.8],[0.969,0.66],[0.99,0.4],[1,0]];
  let x = 0, y = 0, last = 0, angle = 0;
  const centres = rings.map(([t])=>{
    const flex = thumb ? THREE.MathUtils.smoothstep(t,0.36,0.65)
      : THREE.MathUtils.smoothstep(t,0.32,0.56)+0.64*THREE.MathUtils.smoothstep(t,0.64,0.85);
    const next = -side*curl*flex;
    x += Math.sin((angle+next)/2)*(t-last)*length;
    y -= Math.cos((angle+next)/2)*(t-last)*length;
    last = t; angle = next;
    return [x,y,angle];
  });
  const n = 12, geo = contours(rings.map(([t,r])=>[-t,r*radius,r*radius]).reverse(),n);
  const pos = geo.attributes.position, colours = [];
  for (let i=0;i<pos.count;i++) {
    const j = rings.length-1-Math.floor(i/n), t = rings[j][0];
    const [cx,cy,a] = centres[j];
    const back = side*Math.sin(2*Math.PI*i/n);
    const nail = back>0.7 && t>=0.77 && t<=0.969;
    const r = pos.getX(i)*(nail ? 0.94 : 1);
    pos.setXY(i,cx+r*Math.cos(a),cy+r*Math.sin(a));
    const tone = t<0.12 ? 0.75 : t===0.45 || t===0.71 ? 0.87 : 1;
    colours.push(...(nail ? [1.18,1.13,1.14] : [tone,tone,tone]));
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  geo.computeVertexNormals();
  return geo;
}

export function makeHand(hand,side,mesh,skin,contours,detail) {
  function turn(blend,sprint,swing) {
    const grip = blend*(0.73+0.18*sprint-0.045*swing);
    hand.rotation.set(0.065*blend*swing,side*(-0.28+0.68*blend),-side*(0.055+0.074*grip-(detail ? 0.04*(1-blend) : 0)));
    return grip;
  }
  if (detail) return turn;
  function finger(length,radius,rest,grip,x,y,z,thumb = false) {
    const open = digit(contours,side,length,radius,rest,thumb);
    const closed = digit(contours,side,length,radius,grip,thumb);
    for (const name of ['position','normal']) open.morphAttributes[name] = [closed.attributes[name]];
    return mesh(hand,open,skin,side*x,y,z);
  }
  const fingers = [0.076,0.084,0.078,0.063].map((length,i) =>
    finger(length,[0.0097,0.01,0.0094,0.0082][i],0.36+0.065*i,1.36+0.045*i,
      0.005,-0.072+0.0014*i*i,-0.026+i*0.0176));
  const thumb = finger(0.087,0.0128,-0.31,-0.57,-0.003,-0.015,-0.009,true);

  function curlHand(blend,sprint,swing) {
    const grip = turn(blend,sprint,swing);
    thumb.rotation.set(0.59-0.12*grip,side*0.24,-side*(0.23+0.31*grip));
    thumb.morphTargetInfluences[0] = grip;
    for (const [i,f] of fingers.entries()) {
      f.rotation.set((1.5-i)*0.067*(1-grip),0,-side*(0.17+0.056*i+0.89*grip));
      f.morphTargetInfluences[0] = grip;
    }
    return grip;
  }
  return curlHand;
}
