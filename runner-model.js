// Articulated runner. Local forward is -Z. Stance moves the shoe back at ground speed,
// then the heel lifts, swings through and lands. Two fixed-length leg segments meet at the knee.
import { shoulder, dress, waistMotion } from './runner-kit.js';
import { shoeParts } from './runner-shoe.js';
import { shadeSkin } from './runner-skin.js';
import { makeHead } from './runner-head.js';
import { ANKLE, bendSkin, idlePose, stridePose } from './runner-stride.js';
import * as THREE from 'three';
import { blobTex, makeTex } from './world-kit.js';

const TAU = 2*Math.PI;
// Smooth oval cross sections, ordered from bottom to top. Each row sets
// height, half width, half depth, and an optional forward/back offset.
export function contours(rows,n = 24) {
  const vertices = [], indices = [];
  for (const [y,w,d,z=0] of rows) {
    for (let i=0;i<n;i++) {
      const a = TAU*i/n, j = vertices.length/3, k = i===n-1 ? j-i : j+1;
      vertices.push(w*Math.sin(a),y,z+d*Math.cos(a));
      if (j>=n) indices.push(j-n,k-n,j, j,k-n,k);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

// A continuous surface from the hem to the base of the skull. The neckline
// dips over the sternum, with a deeper cut and narrower straps on the singlet.
function trunk(tee) {
  const body = [
    [0.05,0.16,0.116],[0.055,0.166,0.121],[0.067,0.166,0.121],[0.079,0.165,0.12],
    [0.095,0.161,0.117],[0.106,0.156,0.114],[0.117,0.152,0.111],[0.131,0.149,0.108],
    [0.146,0.146,0.105],[0.162,0.145,0.104],[0.18,0.146,0.104],[0.2,0.15,0.105],
    [0.24,0.16,0.11],[0.29,0.177,0.118],[0.335,0.19,0.125],[0.38,0.194,0.127],
    [0.402,tee?0.193:0.164,0.125],[0.426,tee?0.185:0.144,0.12],[0.447,tee?0.169:0.134,0.112],
    [0.464,tee?0.145:0.128,0.098,-0.003],[0.478,0.112,0.088,-0.007],[0.486,0.094,0.082,-0.009]
  ];
  const binding = [[0.49,0.09,0.08,-0.009],[0.494,0.081,0.076,-0.009]];
  const neck = [
    [0.497,0.078,0.073,-0.01],[0.504,0.071,0.066,-0.012],[0.514,0.063,0.061,-0.014],
    [0.525,0.057,0.058,-0.017],[0.539,0.053,0.056,-0.02],[0.55,0.051,0.055,-0.023],
    [0.562,0.051,0.055,-0.025],[0.583,0.055,0.06,-0.03],
    [0.609,0.058,0.064,-0.036],[0.64,0.049,0.05,-0.04]
  ];
  const chest = contours([...body,...binding,...neck]), pos = chest.attributes.position;
  const tones = new Float32Array(pos.count*3).fill(1);
  for (let i=0;i<pos.count;i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // The lower back curves inward above the waistband. Broaden behind
    // the shoulder blades while keeping both bib panels clear.
    const back = Math.max(0,Math.cos(TAU*(i%24)/24));
    const waist = Math.exp(-(((y-0.14)/0.059)**2));
    const blade = Math.exp(-(((Math.abs(x)-0.108)/0.048)**2+((y-0.386)/0.061)**2));
    const spine = Math.exp(-((x/0.031)**2+((y-0.402)/0.07)**2));
    pos.setZ(i,z+back*(0.009*blade*THREE.MathUtils.smoothstep(y,0.35,0.39)-0.005*spine-0.013*waist));
    if (y<0.335) continue;
    const front = Math.max(0,-Math.cos(TAU*(i%24)/24));
    const cut = THREE.MathUtils.smoothstep(y,0.335,0.486)*(1-THREE.MathUtils.smoothstep(y,0.494,0.54));
    const dip = cut*((tee?0.034:0.063)*front**2+0.01*(1-front));
    // Twin tendons run from behind the jaw to the collarbones.
    const tendon = Math.exp(-(((Math.abs(x)-0.014-0.34*(y-0.49))/0.011)**2));
    const clavicle = Math.exp(-(((y-0.505+0.09*Math.abs(x))/0.006)**2));
    const throat = Math.exp(-((x/0.017)**2+((y-0.537)/0.01)**2));
    const relief = front*(0.006*tendon*THREE.MathUtils.smoothstep(y,0.49,0.53)+0.004*clavicle+0.003*throat);
    // Soft contact shade along the collar, between the tendons and under the jaw.
    const tone = 1-0.16*Math.exp(-(((y-0.494)/0.008)**2))
      -front*(0.48*THREE.MathUtils.smoothstep(y,0.505,0.57)+0.14*(1-tendon)-0.11*clavicle);
    tones.set([tone,1.12*tone-0.12,1.22*tone-0.22],3*i);
    const trap = THREE.MathUtils.smoothstep(Math.abs(x),0.068,0.19)*THREE.MathUtils.smoothstep(y,0.335,0.455);
    const nape = THREE.MathUtils.smoothstep(y,0.494,0.63);
    pos.setXYZ(i,x,y-dip-0.01*trap-0.013*nape,pos.getZ(i)-relief-0.006*nape);
  }
  chest.setAttribute('color',new THREE.BufferAttribute(tones,3));
  const collar = (body.length-1)*24*6, skin = collar+binding.length*24*6;
  chest.addGroup(0,collar,0);
  chest.addGroup(collar,skin-collar,1);
  chest.addGroup(skin,chest.index.count-skin,2);
  return chest;
}

// Deform the original vertices each frame so the pose never accumulates drift.
function joint(object,radius) {
  const g = object.geometry, pos = g.attributes.position;
  const rest = pos.array.slice();
  pos.setUsage(THREE.DynamicDrawUsage);
  g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(),0.5);
  return (upper,lower,shift = 0) => {
    bendSkin(rest,pos.array,upper,lower,radius,shift);
    pos.needsUpdate = true;
    g.computeVertexNormals();
  };
}

// Shape and shade the main muscle groups once in the resting skin.
// Positive lateral distance is always the outside of the limb.
function sculpt(rows,side,width,shape) {
  const g = contours(rows), pos = g.attributes.position, colours = [];
  for (let i=0;i<pos.count;i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const angle = TAU*(i%24)/24;
    const outside = side*Math.sin(angle), front = -Math.cos(angle);
    const bulge = (at,spread) => Math.exp(-(((y-at)/spread)**2));
    const [dx,dz,tone] = shape(outside,front,bulge,y);
    pos.setXYZ(i,(x+side*dx)*width,y,(z+dz)*width);
    colours.push(tone,1.3*tone-0.3,1.45*tone-0.45);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  return g;
}

function legSkin(width,side) {
  return sculpt([
    [-0.445,0.031,0.033],[-0.35,0.032,0.035],[-0.305,0.033,0.037,0.002],
    [-0.27,0.037,0.042,0.006],[-0.23,0.046,0.051,0.009],[-0.198,0.051,0.057,0.012],
    [-0.17,0.054,0.06,0.014],[-0.153,0.055,0.061,0.014],[-0.137,0.055,0.061,0.013],
    [-0.121,0.054,0.059,0.011],[-0.105,0.053,0.057,0.008],
    [-0.09,0.051,0.054,0.005],[-0.078,0.05,0.052,0.003],[-0.066,0.048,0.05],[-0.045,0.046,0.048,-0.002],
    [-0.028,0.046,0.048,-0.003],[-0.014,0.048,0.049,-0.004],[-0.007,0.049,0.05,-0.004],[0,0.05,0.051,-0.004],[0.008,0.051,0.052,-0.004],
    [0.018,0.051,0.052,-0.004],[0.036,0.051,0.053,-0.004],[0.062,0.053,0.055,-0.005],
    [0.085,0.056,0.06,-0.006],[0.113,0.06,0.065,-0.007],[0.15,0.065,0.072,-0.008],
    [0.19,0.07,0.078,-0.007],[0.23,0.073,0.081,-0.004],[0.27,0.074,0.082],
    [0.285,0.074,0.081],[0.312,0.073,0.08],[0.331,0.054,0.055],[0.343,0,0]
  ],side,width,(outside,front,bulge) => {
    // The inside calf head runs lower. Keep the tibia and kneecap
    // prominent on the front, with a hollow behind the knee.
    const calf = bulge(-0.148+0.027*outside,0.071)*Math.max(0,-front);
    const soleus = bulge(-0.216,0.061)*Math.max(0,-outside);
    const tendon = bulge(-0.285,0.062)*Math.max(0,-front)**8;
    const knee = bulge(0,0.036), patella = knee*Math.max(0,front)**5;
    const quad = bulge(0.12+0.04*outside,0.064)*Math.max(0,front);
    const ridge = bulge(-0.17,0.123)*Math.max(0,front)**10;
    const inner = bulge(0.077,0.046)*Math.max(0,-outside)*Math.max(0,front);
    const hamstring = bulge(0.192,0.083)*Math.max(0,-front);
    const lateral = Math.max(0,outside)*bulge(0.175,0.085);
    const shade = Math.max(0,-outside)**2*bulge(0.228,0.13);
    const dx = outside*(0.009*calf+0.009*quad+0.002*knee)-0.012*inner+0.005*lateral-0.005*soleus;
    const dz = 0.014*calf*(0.26+outside**2)+0.005*tendon-0.008*patella-0.005*ridge-0.009*quad-0.009*inner+0.008*hamstring;
    return [dx,dz,1-0.21*shade-0.10*knee-0.23*bulge(0.294,0.034)+0.08*ridge+0.12*patella+0.06*inner-0.09*soleus-0.09*calf];
  });
}

// Each half of the waistband opens into a leg. Both sides share the centre
// seam down to the crotch, then each cuff follows its own thigh.
function shortsLeg(side,width,mesh,root,shorts,shirt,ghost) {
  const n = 24, rows = 10;
  const g = new THREE.BufferGeometry(), indices = [];
  const pos = new THREE.BufferAttribute(new Float32Array(3*(n+1)*rows),3);
  g.setAttribute('position',pos.setUsage(THREE.DynamicDrawUsage));
  for (let j=1;j<rows;j++) for (let i=0;i<n;i++) {
    const k = j*(n+1)+i, h = k-n-1;
    if (side>0) indices.push(h,k,h+1,k,k+1,h+1);
    else indices.push(h,h+1,k,k,h+1,k+1);
  }
  g.setIndex(indices);
  if (shorts.map) {
    const uv = [];
    for (let j=0;j<rows;j++) for (let i=0;i<=n;i++) uv.push(side>0 ? i/n : 1-i/n,1-j/(rows-1));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  }
  const band = 6*n*(rows-2);
  g.addGroup(0,band,0); g.addGroup(band,6*n,1);
  const object = mesh(root,g,ghost ? shorts : [shorts,shirt]);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(),0.38);
  const backSeam = [[-0.033,0.128],[-0.083,0.096],[-0.11,0.012]];
  const frontSeam = [[-0.032,-0.111],[-0.082,-0.076],[-0.11,0.012]];
  const cuts = Array.from({length:n+1},(_,i) => {
    const angle = Math.PI*i/n;
    return { outside:Math.sin(angle), back:Math.cos(angle),
      across:-Math.cos(2*angle), depth:Math.sin(2*angle) };
  });
  return (x,hip,angle,inset,hipRise,hipZ) => {
    object.position.set(x,hip,0);
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let i=0;i<=n;i++) {
      const { outside,back,across,depth } = cuts[i];
      const waist = 0.134*outside, seat = 0.168*outside;
      const dx = 0.09+0.09*across, dz = 0.104*depth*Math.max(width,0.97);
      // Depth is periodic where the two edges meet on the inner thigh.
      const length = 0.174-0.028*outside**10+0.006*depth;
      for (let j=0;j<rows;j++) {
        const k = j*(n+1)+i;
        if (j<3) {
          const t = j/2;
          pos.setXYZ(k,side*width*(waist+(seat-waist)*t),0.084-0.075*t,
            back*(0.078+t*0.038)+0.007*t);
        } else {
          const t = j===rows-1 ? 1 : (j-2)*0.16;
          // Below the seat each arc closes on the inner thigh. Keep the
          // seam centred until the two legs separate at row five.
          const split = Math.min(1,(j-2)/3);
          const seam = (back>0 ? backSeam : frontSeam)[j-3];
          const follow = seam ? THREE.MathUtils.smoothstep(outside,0,0.52) : 1;
          const h = length*t;
          const legY = -h*c-dz*s, legZ = -h*s+dz*c;
          // Round the back across both glutes. Let the cuff rise freely with the knee.
          const seatZ = 0.116*back+0.007+0.049*Math.max(0,depth)**2;
          const z = THREE.MathUtils.lerp(seatZ,legZ,split);
          pos.setXYZ(k,side*(width*THREE.MathUtils.lerp(seat,dx,split)-inset*t*follow),
            seam ? THREE.MathUtils.lerp(seam[0],legY,follow) : legY,
            seam ? THREE.MathUtils.lerp(seam[1],z,follow) : z);
        }
      }
    }
    // Smooth the transition to the moving thigh, leaving the centre
    // seam and the hem untouched so the legs still meet in every pose.
    const stride = 3*(n+1), a = pos.array;
    for (let i=3;i<stride-3;i++) {
      let above = a[stride+i];
      for (let j=2;j<=6;j++) {
        const k = stride*j+i, current = a[k];
        a[k] = 0.5*current+0.25*(above+a[k+stride]);
        above = current;
      }
    }
    // Rotate the shared seat about its centre. At the hem the cloth
    // follows the displaced thigh instead, keeping the cuffs concentric.
    for (let k=0;k<pos.count;k++) {
      const leg = THREE.MathUtils.smoothstep(Math.floor(k/(n+1)),5,7);
      const weight = THREE.MathUtils.lerp(pos.getX(k)/(side*width*0.09),1,leg);
      pos.setY(k,pos.getY(k)+hipRise*weight);
      pos.setZ(k,pos.getZ(k)+hipZ*weight);
    }
    pos.needsUpdate = true; g.computeVertexNormals();
  };
}

function armSkin(side) {
  return sculpt([
    [-0.267,0,0],[-0.25,0.021,0.028],
    [-0.235,0.024,0.028],[-0.2,0.025,0.029],[-0.165,0.028,0.032],[-0.131,0.032,0.036],
    [-0.1,0.036,0.04],[-0.071,0.039,0.042],[-0.049,0.038,0.041],[-0.028,0.036,0.038],
    [-0.013,0.034,0.036,0.002],[-0.006,0.034,0.037,0.004],[0,0.034,0.037,0.005],[0.006,0.034,0.037,0.004],[0.015,0.034,0.036,0.003],
    [0.032,0.035,0.037],[0.052,0.037,0.04],[0.08,0.04,0.045],
    [0.105,0.043,0.048],[0.13,0.045,0.05],[0.16,0.046,0.052],[0.19,0.048,0.053]
  ],side,1,(outside,front,bulge,y) => {
    // The uppermost ring shares its exact profile with the deltoid.
    if (y>=Math.fround(0.19)) return [0,0,1];
    const fade = 1-THREE.MathUtils.smoothstep(y,0.16,0.19);
    const biceps = bulge(0.12,0.06)*Math.max(0,front)*fade;
    const forearm = bulge(-0.076,0.058);
    const triceps = bulge(0.143,0.073)*Math.max(0,-front)*fade;
    const elbow = bulge(0,0.022);
    // The outer forearm crosses toward the thumb. Keep the back edge
    // straighter along the ulna, ending in the bony tip of the elbow.
    const ridge = Math.max(0,0.8*outside+0.6*front)**6*bulge(-0.087,0.093);
    const tip = elbow*Math.max(0,-front)**6;
    return [0.003*forearm+0.002*outside*elbow+0.004*ridge,
      -0.007*biceps+0.005*triceps-0.003*forearm*front+0.003*tip-0.003*ridge,
      1-0.08*elbow+0.08*tip+0.075*biceps+0.08*ridge-0.12*Math.max(0,-outside)*bulge(0.17,0.08)*fade];
  });
}

// A ghost (the personal best replayed) is one pale see-through material, casting no shadow.
// `look` dresses and sizes the runner (runner-card.js `lookOf`): skin, hair and its style, cap, shirt, shorts, shoes,
// the bib's number and name, and `scale` (height over 1.76 m). Anything left out keeps the default runner.
export const LOOK = { skin:'#b96f4c', hair:'#281f20', hairStyle:'short', cap:true, shirt:'#ff542c', shorts:'#172537',
  shoes:'#dbff5d', bib:'024', name:'', scale:1, wear:0, build:'classic', top:'tee', brand:'plain', shades:false };
const worn = (colour, dirt, k) => '#'+new THREE.Color(colour).lerp(new THREE.Color(dirt),k).getHexString();
// Wrap both bibs around the shirt's elliptical cross section, just above the fabric.
function raceBib(L) {
  const bib = makeTex(384,256,ctx => {
    ctx.fillStyle='#f6f5ea'; ctx.fillRect(0,0,384,256);
    ctx.fillStyle='#122733'; ctx.fillRect(0,0,384,68);
    ctx.textAlign='center'; ctx.font='bold 43px sans-serif'; ctx.fillStyle='#dcff59';
    ctx.fillText(L.name ? L.name.toUpperCase() : 'CITY RUN',192,49,315);
    ctx.fillRect(0,65,384,6);
    for (const x of [16,368]) for (const y of [16,240]) {
      ctx.fillStyle = '#6a7175';
      ctx.beginPath(); ctx.arc(x,y,7,0,TAU); ctx.fill();
      ctx.fillStyle = '#ecf2ed';
      ctx.beginPath(); ctx.arc(x-1,y-2,4,0,TAU); ctx.fill();
    }
    ctx.fillStyle='#122733'; ctx.font='900 184px sans-serif'; ctx.fillText(L.bib,192,228,352);
  });
  const geometry = new THREE.PlaneGeometry(0.206,0.136,20,6);
  const pos = geometry.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const radius = 0.155+0.035*(pos.getY(i)+0.277-0.20)/0.18;
    pos.setZ(i,0.68*Math.sqrt(radius**2-pos.getX(i)**2)+0.006);
  }
  geometry.computeVertexNormals();
  return { geometry, material:new THREE.MeshStandardMaterial({ map:bib }) };
}

// Sweep the finger along its three phalanges. Blend the two shapes on
// the GPU as the grip tightens, without adding meshes for each knuckle.
function fingerShape(side,length,thickness,curl) {
  const rings = [[0,1.12],[0.12,1],[0.36,0.97],[0.45,1],[0.54,0.92],
    [0.67,0.83],[0.74,0.88],[0.83,0.8],[0.93,0.75],[0.98,0.53],[1,0]];
  let x = 0, y = 0, last = 0, angle = 0;
  const centres = rings.map(([t])=>{
    const next = -side*curl*(THREE.MathUtils.smoothstep(t,0.32,0.56)+0.66*THREE.MathUtils.smoothstep(t,0.64,0.85));
    x += Math.sin((angle+next)/2)*(t-last)*length;
    y -= Math.cos((angle+next)/2)*(t-last)*length;
    last = t; angle = next;
    return [x,y,angle];
  });
  const geo = contours(rings.map(([t,r])=>[-t,r*thickness,r*thickness]).reverse(),10);
  const pos = geo.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const [cx,cy,a] = centres[rings.length-1-Math.floor(i/10)];
    const r = pos.getX(i);
    pos.setXY(i,cx+r*Math.cos(a),cy+r*Math.sin(a));
  }
  geo.computeVertexNormals();
  return geo;
}

function makeHand(forearm,side,mesh,skin) {
  const hand = new THREE.Group();
  forearm.add(hand); hand.position.y = -0.235;
  mesh(hand,contours([[-0.09,0.004,0.022],[-0.084,0.014,0.037],[-0.074,0.02,0.043],
    [-0.061,0.02,0.042],[-0.039,0.021,0.038],[-0.021,0.024,0.034],
    [-0.006,0.024,0.029],[0.014,0.023,0.027]]),skin);
  const fingers = [0.074,0.082,0.077,0.061].map((length,i)=>{
    const radius = [0.0097,0.01,0.0094,0.0083][i];
    const open = fingerShape(side,length,radius,0.23+0.058*i);
    const bent = fingerShape(side,length,radius,1.07+0.07*i);
    for (const name of ['position','normal']) open.morphAttributes[name] = [bent.attributes[name]];
    const finger = mesh(hand,open,skin,side*0.007,-0.078+0.003*i,-0.029+i*0.019);
    finger.rotation.x = (1.5-i)*0.052;
    return finger;
  });
  // The thumb opposes the index finger from the palm side of the wrist.
  const thumb = mesh(hand,contours([[-0.072,0,0],[-0.069,0.008,0.01],[-0.06,0.011,0.013],
    [-0.048,0.012,0.013],[-0.04,0.011,0.012],[-0.024,0.016,0.018],
    [-0.01,0.017,0.019],[0.012,0.007,0.01]],12),skin,-side*0.014,-0.021,-0.021);
  return (blend,sprint,swing) => {
    const grip = blend*(0.72+0.16*sprint-0.06*swing);
    hand.rotation.set(0.06*blend*swing,side*(0.21+0.13*blend),-side*(0.055+0.065*grip));
    thumb.rotation.set(0.42-0.16*grip,0,-side*(0.13+0.28*grip));
    for (const [i,finger] of fingers.entries()) {
      finger.rotation.z = -side*(0.095+0.05*i+0.84*grip);
      finger.morphTargetInfluences[0] = grip;
    }
  };
}

// A curved strap and raised bezel. The dial identifies the selected sensor
// without putting a simulated heart rate or time on the runner.
function watchModel(parent,watch,ghost,mesh,band,caseMat) {
  const strap = mesh(parent,new THREE.CylinderGeometry(0.033,0.032,0.025,24),band,0,-0.207);
  strap.scale.x = 0.91;
  const bezel = mesh(parent,new THREE.CylinderGeometry(0.023,0.025,0.011,32),caseMat,-0.032,-0.207);
  bezel.rotation.z = Math.PI/2;
  if (ghost) return;
  const dial = makeTex(96,96,ctx => {
    ctx.fillStyle = '#0b1923'; ctx.fillRect(0,0,96,96);
    ctx.translate(48,48); ctx.fillStyle = '#ccdce4';
    for (let i=0;i<12;i++) {
      ctx.fillRect(-1.5,-42,3,6);
      ctx.rotate(TAU/12);
    }
    ctx.strokeStyle = watch==='gpsHr' ? '#ff6477' : '#ceff54';
    ctx.lineWidth = 5;
    if (watch==='gpsHr') ctx.stroke(new Path2D('M-30 0 H-10 L-4 -18 L5 16 L12 0 H30'));
    else if (watch==='stopwatch') ctx.stroke(new Path2D('M0 -25 V0 L16 9'));
    else ctx.stroke(new Path2D('M0 -21 L17 15 L0 7 L-17 15 Z'));
  });
  const screen = mesh(parent,new THREE.CircleGeometry(0.020,32),
    new THREE.MeshBasicMaterial({ map:dial }),-0.038,-0.207);
  screen.rotation.y = -Math.PI/2;
}

export function runnerModel(ghost = false, look = {}, { weave = true, skinDetail = true, footShadows = true } = {}) {
  const L = { ...LOOK, ...look };
  const root = new THREE.Group(), torso = new THREE.Group();
  root.name = ghost ? 'ghost_runner' : 'runner'; root.add(torso);
  const pale = ghost && new THREE.MeshStandardMaterial({ color:'#c9f1ff', emissive:'#3f86a8', roughness:0.6,
    transparent:true, opacity:0.42 });
  const mat = color => pale || new THREE.MeshStandardMaterial({ color, roughness:0.81 });
  const hair = mat(L.hair), shirt = mat(L.shirt), shoes = mat(worn(L.shoes,'#8a8172',0.45*L.wear));
  const skin = pale || shadeSkin(new THREE.MeshStandardMaterial({ color:L.skin, roughness:0.53 }));
  const limbSkin = pale || shadeSkin(skin.clone());
  if (!ghost) limbSkin.vertexColors = true;
  const shorts = mat(L.shorts), trim = mat('#dbff5d'), white = mat('#f4f2e9'), sole = mat(worn('#293641','#6d6a63',0.6*L.wear));
  const midsole = mat(worn('#f4f2e9','#c9bd9c',0.7*L.wear));
  root.scale.setScalar(L.scale);
  function mesh(parent,geometry,material,x=0,y=0,z=0) {
    const obj = new THREE.Mesh(geometry,material);
    obj.position.set(x,y,z); obj.castShadow = obj.receiveShadow = !ghost;
    parent.add(obj); return obj;
  }
  const sphere = new THREE.SphereGeometry(1,16,12);
  function ell(parent,material,x,y,z,w,h,d) {
    const m = mesh(parent,sphere,material,x,y,z);
    m.scale.set(w,h,d); return m;
  }
  // The chest between 20 and 38 cm above the hip carries the bibs.
  const tee = L.top==='tee';
  const kit = dress(trunk(tee),L,ghost,shirt,shorts,weave);
  const twistWaist = waistMotion(torso,kit.chest);
  mesh(torso,kit.chest,ghost ? shirt : [kit.top,shorts,limbSkin]);
  if (tee && !ghost && weave) {
    shirt.bumpMap = kit.top.bumpMap;
    shirt.bumpScale = kit.top.bumpScale;
    shirt.roughness = kit.top.roughness;
  }
  const width = L.build==='lean' ? 0.9 : L.build==='broad' ? 1.12 : 1;
  torso.scale.x = width;
  const { head, tail, blink } = makeHead(torso,L,width,ghost,{ mat, ell, mesh, skin:limbSkin, skinDetail, hair, shorts, trim, sole });
  if (!ghost) {
    const { geometry, material } = raceBib(L);
    for (const angle of [0,Math.PI]) mesh(torso,geometry,material,0,0.277).rotation.y = angle;
    const shadow = mesh(root,new THREE.PlaneGeometry(0.82,1.05),new THREE.MeshBasicMaterial({
      map:blobTex(0.08,0.32),transparent:true,depthWrite:false }),0,0.014);
    shadow.rotation.x = -Math.PI/2; shadow.castShadow = false; shadow.renderOrder = 2;
  }

  const contact = ghost || !footShadows ? null : blobTex(0.24,0.68);
  const footwear = shoeParts(L,ghost,{ shoes,sole,midsole,white,trim });
  const sockShape = contours([[-0.08,0.033,0.037],[-0.052,0.036,0.038],[-0.018,0.034,0.036],
    [0.025,0.036,0.038],[0.046,0.038,0.04],[0.049,0.039,0.041],[0.063,0.039,0.041],
    [0.065,0.036,0.038],[0.064,0.032,0.034]]);
  if (!ghost) {
    const band = 24*6;
    sockShape.addGroup(0,4*band,0);
    sockShape.addGroup(4*band,band,1);
    sockShape.addGroup(5*band,3*band,0);
  }
  function limb(side) {
    const x = side*0.09*width;
    const leg = mesh(root,legSkin(width,side),limbSkin,x), bendKnee = joint(leg,0.023);
    const fitShorts = shortsLeg(side,width,mesh,root,kit.legs,shirt,ghost);
    const sock = mesh(root,sockShape,ghost ? white : [white,shorts]);
    sock.scale.set(width,1,width);
    const shoe = new THREE.Group(); root.add(shoe);
    const shade = contact && mesh(root,new THREE.PlaneGeometry(0.24,0.47),
      new THREE.MeshBasicMaterial({ map:contact,transparent:true,depthWrite:false }));
    if (shade) {
      shade.rotation.x = -Math.PI/2;
      shade.castShadow = shade.receiveShadow = false; shade.renderOrder = 3;
    }
    for (const [geometry,material] of footwear) mesh(shoe,geometry,material);
    const arm = new THREE.Group(), forearm = new THREE.Group();
    torso.add(arm); arm.position.set(side*0.171,0.406,0);
    arm.add(forearm); forearm.position.y = -0.292;
    const biceps = mesh(arm,armSkin(side),limbSkin,0,forearm.position.y);
    const bendElbow = joint(biceps,0.019);
    const curlHand = makeHand(forearm,side,mesh,skin);
    const flex = shoulder(torso,arm,side,tee,ghost,{ mesh,shirt,shorts,skin:limbSkin,biceps });
    if (side<0 && L.watch!=='none') watchModel(forearm,L.watch,ghost,mesh,shorts,sole);
    return ({ y,z,hipY,hipZ,kneeY,kneeZ,pitch,swing,lift,arm:angle,armYaw,armSpread,elbow,shoulderY,shoulderZ },{ blend,sprint,hip,sway }) => {
      const thigh = Math.atan2(hipZ-kneeZ,hipY-kneeY), shin = Math.atan2(kneeZ-z,kneeY-y);
      // The loaded foot stays under the centre of mass. In recovery the
      // ankle drifts out to clear the opposite calf.
      const footX = x*(1-blend*(0.55-0.36*lift)), shift = (x+sway-footX)/0.89;
      leg.position.set(footX+0.445*shift,kneeY,kneeZ); bendKnee(thigh,shin,shift);
      fitShorts(sway,hip,thigh,side*0.18*shift,hipY-hip,hipZ);
      sock.position.set(footX+0.06*shift,y+0.06*Math.cos(shin),z+0.06*Math.sin(shin));
      sock.rotation.set(shin,0,-shift);
      shoe.position.set(footX,y,z); shoe.rotation.set(pitch,-side*0.065,0,'YXZ');
      // Keep the contact shadow on the ground and shorten it towards the
      // toe as the heel comes up. Fade it during recovery.
      if (shade) {
        const roll = THREE.MathUtils.smoothstep(-pitch,0,0.48);
        shade.position.set(footX,0.012,z-0.055-0.045*roll);
        shade.scale.y = 1-0.44*roll;
        shade.material.opacity = 1-THREE.MathUtils.smoothstep(y-ANKLE,0,0.16);
        shade.visible = shade.material.opacity>0;
      }
      // Drive the elbow back as the opposite foot pushes off. On the
      // forward swing the hand comes in towards the sternum.
      arm.position.set(side*0.171,0.406+shoulderY,shoulderZ);
      arm.rotation.set(angle,armYaw,armSpread);
      forearm.rotation.x = elbow;
      bendElbow(0,elbow); flex(shoulderY,shoulderZ);
      curlHand(blend,sprint,swing);
    };
  }
  const limbs = [limb(-1),limb(1)];
  // worn (0–1, run-session's strain): a spent runner leans further, sits lower, drops and swings the arms across
  // less tidily, lifts the knees less and takes shorter steps, rolling more from side to side.
  function pose(phase,speed,worn = 0,seconds = 0) {
    const gait = stridePose(phase,speed,root.scale.y,worn,width,1);
    const { blend, hip } = gait;
    const idle = idlePose(seconds,speed);
    // Lift and expand the rib cage from the waist up. Compensate at
    // the neck so breathing moves the head without stretching the face.
    torso.scale.y = 1+0.012*idle.breath;
    torso.scale.z = 1+0.028*idle.breath;
    head.scale.y = 1/torso.scale.y; head.scale.z = 1/torso.scale.z;
    blink(idle.blink);
    torso.position.set(gait.sway,hip,0);
    torso.rotation.set(0.008*idle.breath-blend*(0.055+0.016*speed+0.12*worn),0.12*blend*Math.cos(TAU*(phase+0.108)),(0.026+0.04*worn)*blend*Math.sin(TAU*phase)+0.045*(1-blend)**2);
    twistWaist(gait.pelvis,gait.tilt);
    head.rotation.x = -torso.rotation.x*0.85;
    head.rotation.y = -torso.rotation.y*0.8;
    head.rotation.z = -torso.rotation.z*0.75;
    if (tail) tail.rotation.x = -0.37-blend*(0.42+0.26*Math.sin(2*TAU*phase));
    limbs[0](gait.left,gait); limbs[1](gait.right,gait);
  }
  pose(0,0);
  // Free the runner's GPU resources (the start screen rebuilds it on every change).
  function dispose() {
    const resources = new Set();
    root.traverse(o => {
      if (!o.isMesh) return;
      resources.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        resources.add(m);
        if (m.map) resources.add(m.map);
        if (m.bumpMap) resources.add(m.bumpMap);
      }
    });
    for (const resource of resources) resource.dispose();
  }
  return { root,pose,dispose };
}
