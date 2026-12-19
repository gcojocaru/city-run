// Articulated runner. Local forward is -Z. Stance moves the shoe back at ground speed,
// then the heel lifts, swings through and lands. Two fixed-length leg segments meet at the knee.
import { clothPose } from './runner-cloth.js';
import { shoulder, dress } from './runner-kit.js';
import { shortsPattern, hem, rows as shortsRows } from './runner-shorts.js';
import { armProfile, armGirth, proportions, torsoShape, torsoFit } from './runner-anatomy.js';
import { makeRig } from './runner-rig.js';
import { makeLeg } from './runner-leg.js';
import { shoeParts } from './runner-shoe.js';
import { hairField, hairUV } from './runner-grooming.js';
import { shadeSkin, bodySurfaceMap } from './runner-skin.js';
import { makeHand, palmRows, palmShape, wrist } from './runner-hand.js';
import { makeHead } from './runner-head.js';
import { ANKLE, idlePose, runningBreath, stridePose } from './runner-stride.js';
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
function trunk(tee,n,shape) {
  const body = [
    [0.054,0.151,0.107],[0.049,0.162,0.118],[0.052,0.166,0.121],
    [0.061,0.167,0.122],[0.067,0.166,0.121],[0.073,0.166,0.121],[0.079,0.165,0.12],
    [0.087,0.163,0.118],[0.095,0.161,0.117],[0.106,0.156,0.114],
    [0.117,0.152,0.111],[0.124,0.151,0.11],[0.131,0.149,0.108],[0.138,0.148,0.106],
    [0.146,0.146,0.105],[0.154,0.145,0.104],[0.162,0.145,0.104],[0.171,0.145,0.104],
    [0.18,0.146,0.104],[0.19,0.148,0.104],[0.2,0.15,0.105],
    [0.22,0.155,0.107],[0.24,0.16,0.11],[0.265,0.168,0.114],[0.29,0.177,0.118],
    [0.314,0.184,0.122],[0.335,0.187,0.125],[0.35,0.188,0.126],[0.365,0.187,0.126],
    [0.38,tee?0.19:0.18,0.125],[0.394,tee?0.19:0.171,0.124],[0.408,tee?0.188:0.158,0.122],
    [0.423,tee?0.181:0.147,0.119],[0.44,tee?0.168:0.139,0.113],
    [0.453,tee?0.149:0.133,0.105,-0.002],[0.464,0.128,0.097,-0.004],
    [0.474,0.115,0.092,-0.006],[0.481,0.102,0.088,-0.008],[0.486,0.094,0.085,-0.009]
  ];
  // Sample the moving gathers more closely than the pinned chest.
  if (n>24) for (let j=body.length-1;j>0;j--) {
    const a = body[j-1], b = body[j];
    if (b[0]<=0.2 && b[0]-a[0]>0.005) body.splice(j,0,b.map((v,k)=>(v+a[k])/2));
  }
  const binding = [[0.489,0.091,0.084,-0.009],[0.492,0.086,0.081,-0.009],[0.494,0.083,0.078,-0.009]];
  const neck = [
    [0.495,0.082,0.075,-0.009],[0.498,0.077,0.073,-0.01],
    [0.501,0.072,0.07,-0.011],[0.504,0.068,0.067,-0.012],[0.507,0.064,0.064,-0.013],
    [0.511,0.06,0.06,-0.014],[0.515,0.056,0.057,-0.015],[0.52,0.053,0.054,-0.017],
    [0.525,0.051,0.053,-0.018],[0.53,0.05,0.052,-0.019],[0.539,0.049,0.051,-0.02],
    [0.55,0.049,0.051,-0.023],[0.562,0.05,0.053,-0.025],[0.583,0.053,0.058,-0.03],
    [0.609,0.058,0.064,-0.036],[0.64,0.049,0.05,-0.04]
  ];
  const chest = contours([...body,...binding,...neck],n), pos = chest.attributes.position;
  const tones = new Float32Array(pos.count*3).fill(1);
  for (let i=0;i<pos.count;i++) {
    const y = pos.getY(i);
    const fit = torsoFit(pos.getX(i),y,pos.getZ(i),shape.width);
    const [x,z] = torsoShape(pos.getX(i)*fit,y,pos.getZ(i)*fit,shape);
    pos.setX(i,x);
    // The lower back curves inward above the waistband. Broaden behind
    // the shoulder blades while keeping both bib panels clear.
    const back = Math.max(0,Math.cos(TAU*(i%n)/n));
    const waist = Math.exp(-(((y-0.14)/0.059)**2));
    const blade = Math.exp(-(((Math.abs(x)-0.108)/0.048)**2+((y-0.386)/0.061)**2));
    const spine = Math.exp(-((x/0.031)**2+((y-0.402)/0.07)**2));
    pos.setZ(i,z+back*(0.009*blade*THREE.MathUtils.smoothstep(y,0.35,0.39)-0.005*spine-0.008*waist));
    if (y<0.335) continue;
    const front = Math.max(0,-Math.cos(TAU*(i%n)/n));
    const cut = THREE.MathUtils.smoothstep(y,0.335,0.486)*(1-THREE.MathUtils.smoothstep(y,0.494,0.54));
    const dip = cut*((tee?0.034:0.074)*front**2+0.01*(1-front));
    const trap = THREE.MathUtils.smoothstep(Math.abs(x),0.064,0.17)*THREE.MathUtils.smoothstep(y,0.335,0.455);
    const nape = THREE.MathUtils.smoothstep(y,0.494,0.63);
    const h = y-dip-0.023*trap-0.013*nape;
    // From the mastoid behind each ear down to the notch at the sternum.
    // Place the landmarks in body space after lowering the neckline.
    const lateral = Math.abs(x);
    const tendon = Math.exp(-(((lateral-0.013-0.34*(h-0.458))/0.01)**2))
      *THREE.MathUtils.smoothstep(h,0.449,0.49);
    const bone = h-0.453-0.33*lateral;
    const clavicle = Math.exp(-((bone/0.008)**2))*THREE.MathUtils.smoothstep(lateral,0.003,0.016);
    const hollow = Math.exp(-(((bone-0.014)/0.012)**2));
    const throat = Math.exp(-((x/0.013)**2+((h-0.498)/0.014)**2));
    const notch = Math.exp(-((x/0.011)**2+((h-0.455)/0.01)**2));
    const relief = front*(0.005*tendon+0.004*clavicle+0.003*throat-0.002*hollow-0.004*notch);
    const jaw = THREE.MathUtils.smoothstep(h,0.462,0.542)*Math.min(1,1.35*front);
    const tone = 1-0.22*Math.exp(-(((y-0.494)/0.004)**2))-0.54*jaw
      +front*(0.13*tendon+0.14*clavicle-0.12*hollow-0.18*notch);
    tones.set([tone,1.12*tone-0.12,1.22*tone-0.22],3*i);
    pos.setXYZ(i,x,h,pos.getZ(i)-relief-0.006*nape);
  }
  chest.setAttribute('color',new THREE.BufferAttribute(tones,3));
  const collar = (body.length-1)*n*6, skin = collar+binding.length*n*6;
  chest.addGroup(0,collar,0);
  chest.addGroup(collar,skin-collar,1);
  chest.addGroup(skin,chest.index.count-skin,2);
  return chest;
}

// Each half of the waistband opens into a leg. Both sides share the centre
// seam down to the crotch, then each cuff follows its own thigh.
function shortsLeg(side,shape,mesh,root,shorts,shirt,ghost,detail) {
  const n = detail ? 48 : 20, rows = shortsRows;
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
    for (let j=0;j<rows;j++) for (let i=0;i<=n;i++) uv.push(side>0 ? i/n : 1-i/n,1-Math.min(1,j/hem));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  }
  const band = 6*n*(hem-1);
  g.addGroup(0,band,0); g.addGroup(band,12*n,1);
  g.addGroup(band+12*n,6*n,0);
  const object = mesh(root,g,ghost ? shorts : [shorts,shirt]);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(),0.38);
  const fit = shortsPattern(side,shape.hips,n,detail,shape);
  return (x,hip,angle,inset,yaw,roll,recoil) => {
    object.position.set(x,hip,0);
    fit(pos.array,angle,inset,yaw,roll,recoil);
    pos.needsUpdate = true; g.computeVertexNormals();
  };
}

function armSkin(side,width,arms) {
  const sections = armProfile(width);
  const rows = [...palmRows,...sections.map(([y])=>[y,0,0]),[0.19,0.043,0.055]];
  const g = contours(rows), pos = g.attributes.position, colours = [];
  function shape(y,index,row) {
    const a = TAU*index/24, outside = side*Math.sin(a), front = -Math.cos(a);
    const bulge = (at,spread) => Math.exp(-(((y-at)/spread)**2));
    if (y<=Math.fround(wrist)) return palmShape(outside,front,bulge);
    // The uppermost ring shares its exact profile with the deltoid.
    if (y>=Math.fround(0.19)) return [0,0,1];
    const radius = sections[row-palmRows.length][1+(side*index+24)%24];
    const fade = 1-THREE.MathUtils.smoothstep(y,0.128,0.19);
    const biceps = bulge(0.115,0.062)*Math.max(0,front)**2*fade;
    const groove = bulge(0.094,0.054)*Math.max(0,outside)**6*fade;
    const brachialis = bulge(0.068,0.043)*Math.max(0,outside)**3;
    const forearm = bulge(-0.076,0.058);
    const triceps = bulge(0.143,0.073)*Math.max(0,-front)*fade;
    const elbow = bulge(0,0.022);
    // The outer forearm crosses toward the thumb. Keep the back edge
    // straighter along the ulna, ending in the bony tip of the elbow.
    const ridge = Math.max(0,0.8*outside+0.6*front)**6*bulge(-0.087,0.093);
    const tip = elbow*Math.max(0,-front)**6;
    const crease = bulge(0.001,0.014)*Math.max(0,front)**3;
    const tendon = bulge(0.035,0.048)*Math.max(0,-front)**8;
    return [outside*radius+0.003*brachialis-0.003*groove+0.002*forearm+0.002*outside*elbow+0.004*ridge,
      -front*radius-0.007*biceps+0.005*triceps-0.003*forearm*front+0.0045*tip-0.003*ridge+0.002*tendon+0.002*crease,
      1-0.15*groove-0.09*elbow+0.13*tip-0.21*crease+0.1*biceps+0.14*ridge+0.1*brachialis-0.28*Math.max(0,-outside)*bulge(0.17,0.08)*fade];
  }
  for (let i=0;i<pos.count;i++) {
    const [dx,dz,tone] = shape(pos.getY(i),i%24,Math.floor(i/24));
    const girth = armGirth(pos.getY(i),arms);
    pos.setXYZ(i,(pos.getX(i)+side*dx)*girth,pos.getY(i),(pos.getZ(i)+dz)*girth);
    colours.push(tone,1.3*tone-0.3,1.45*tone-0.45);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  return g;
}

// A ghost (the personal best replayed) is one pale see-through material, casting no shadow.
// `look` dresses and sizes the runner (runner-card.js `lookOf`): face, iris, skin, hair and its style, cap, shirt, shorts, shoes,
// the bib's number and name, and `scale` (height over 1.76 m). Anything left out keeps the default runner.
export const LOOK = { beard:'clean', bodyHair:'natural', skin:'#b96f4c', hair:'#281f20', hairStyle:'short', cap:true, shirt:'#ff542c', shorts:'#172537',
  shoes:'#dbff5d', bib:'024', name:'', scale:1, wear:0, build:'classic', top:'tee', brand:'plain', shades:false };
const worn = (colour, dirt, k) => '#'+new THREE.Color(colour).lerp(new THREE.Color(dirt),k).getHexString();
function bibMaterial(L) {
  const bib = makeTex(384,256,ctx => {
    ctx.fillStyle='#f6f5ea'; ctx.fillRect(0,0,384,256);
    ctx.fillStyle='#122733'; ctx.fillRect(0,0,384,68);
    ctx.textAlign='center'; ctx.font='bold 43px sans-serif'; ctx.fillStyle='#dcff59';
    ctx.fillText(L.name ? L.name.toUpperCase() : 'CITY RUN',192,49,315);
    ctx.fillRect(0,65,384,6);
    for (const x of [16,368]) for (const y of [16,240]) {
      const dimple = ctx.createRadialGradient(x,y,4,x,y,17);
      dimple.addColorStop(0,'#0009'); dimple.addColorStop(1,'transparent');
      ctx.fillStyle = dimple; ctx.fillRect(x-16,y-16,32,32);
      ctx.fillStyle = '#6a7175';
      ctx.beginPath(); ctx.arc(x,y,7,0,TAU); ctx.fill();
      ctx.fillStyle = '#ecf2ed';
      ctx.beginPath(); ctx.arc(x-1,y-2,4,0,TAU); ctx.fill();
    }
    ctx.fillStyle='#122733'; ctx.font='900 184px sans-serif'; ctx.fillText(L.bib,192,228,352);
  });
  return new THREE.MeshStandardMaterial({ map:bib });
}

// Follow the actual fabric on each side, including the different curves
// of the chest and back. Walk from the centre to the edge of each ring,
// then interpolate vertically between the two rings enclosing the pin.
function raceBib(chest,n,front) {
  const fabric = chest.attributes.position;
  const rows = chest.groups[0].count/(n*6)+1;
  function depth(x,y) {
    const direction = front ? -1 : 1;
    let prevY, prevZ;
    for (let row=0;row<rows;row++) {
      const base = row*n+(front ? n/2 : 0);
      let k = 1;
      while (k<n/4 && fabric.getX(base+direction*k)<x) k++;
      const end = base+direction*k, start = end-direction;
      const t = (x-fabric.getX(start))/(fabric.getX(end)-fabric.getX(start));
      const h = THREE.MathUtils.lerp(fabric.getY(start),fabric.getY(end),t);
      const z = direction*THREE.MathUtils.lerp(fabric.getZ(start),fabric.getZ(end),t);
      if (h>=y) return THREE.MathUtils.lerp(prevZ,z,(y-prevY)/(h-prevY));
      prevY = h; prevZ = z;
    }
    return prevZ;
  }
  const geometry = new THREE.PlaneGeometry(0.206,0.136,20,10);
  const pos = geometry.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const x = pos.getX(i), y = pos.getY(i);
    // Pin the corners close to the fabric and bow the paper between them.
    const slack = 1-Math.min(1,Math.abs(x*y)/0.00555);
    const ripple = slack*(0.0014+0.001*Math.sin(107*x+13*y)+0.0006*Math.cos(195*x-45*y));
    pos.setZ(i,depth(Math.abs(x),y+0.277)+0.0025+ripple);
  }
  geometry.computeVertexNormals();
  return geometry;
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
  const root = new THREE.Group();
  root.name = ghost ? 'ghost_runner' : 'runner';
  const pale = ghost && new THREE.MeshStandardMaterial({ color:'#c9f1ff', emissive:'#3f86a8', roughness:0.6,
    transparent:true, opacity:0.42 });
  const mat = color => pale || new THREE.MeshStandardMaterial({ color, roughness:0.81 });
  const hair = mat(L.hair), shirt = mat(L.shirt), shoes = mat(worn(L.shoes,'#8a8172',0.45*L.wear));
  const sweat = skinDetail && !ghost ? { value:0 } : null;
  const limbSkin = pale || shadeSkin(new THREE.MeshStandardMaterial({
    color:L.skin, roughness:sweat ? 0.64 : 0.53, vertexColors:true,
    roughnessMap:sweat ? makeTex(256,256,bodySurfaceMap,false) : null
  }),sweat);
  // Only the arms and legs sample the hair field. Torso, hands, ears
  // and lids keep the original skin material and share its sweat map.
  let limbsMaterial = limbSkin;
  if (sweat && L.bodyHair!=='smooth') {
    const material = limbSkin.clone();
    material.map = makeTex(512,768,(ctx,w,h)=>hairField(ctx,w,h,L.bodyHair),false);
    limbsMaterial = shadeSkin(material,sweat,false,{ colour:hair.color });
  }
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
  const detail = weave && !ghost;
  const segments = detail ? 64 : 24;
  const shape = proportions(L.build,L.shape);
  const { width,hips } = shape;
  const kit = dress(trunk(tee,segments,shape),L,ghost,shirt,shorts,weave,segments);
  const rig = makeRig(root,shape,ghost);
  const torso = rig.trunk(kit.chest,ghost ? shirt : [kit.top,shorts,limbSkin]);
  const { head, tail, expression, setFace } = makeHead(rig.neck,L,ghost,{ mat, ell, mesh, skin:limbSkin, skinDetail, sweat, hair, shorts, trim, sole });
  if (!ghost) {
    const paper = bibMaterial(L);
    mesh(rig.ribs,raceBib(kit.chest,segments,false),paper,0,0.277-rig.ribHeight);
    mesh(rig.ribs,raceBib(kit.chest,segments,true),paper,0,0.277-rig.ribHeight).rotation.y = Math.PI;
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
    const x = side*0.09*hips;
    const poseLeg = makeLeg(root,limbsMaterial,side,width,ghost,shape);
    const fitShorts = shortsLeg(side,shape,mesh,root,kit.legs,shirt,ghost,detail);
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
    const chain = side<0 ? rig.left : rig.right;
    const geometry = armSkin(side,width,shape.arms);
    const cap = shoulder(side,tee,geometry,detail,shape.arms);
    if (limbsMaterial.map) geometry.setAttribute('uv',new THREE.BufferAttribute(hairUV(geometry.attributes.position,side,true),2));
    const arm = rig.bindArm(chain,tee ? {geometry} : cap,limbsMaterial);
    const sleeve = tee && rig.bindArm(chain,cap,ghost ? shirt : [shorts,kit.sleeve]);
    const curlHand = makeHand(chain.hand,side,mesh,limbSkin,contours);
    if (side<0 && L.watch!=='none') watchModel(chain.forearm,L.watch,ghost,mesh,shorts,sole);
    return (step,{ blend,sprint,hip,sway,pelvis,tilt },recoil) => {
      const { y,z,hipY,hipZ,kneeY,kneeZ,pitch,swing,lift } = step;
      const thigh = Math.atan2(hipZ-kneeZ,hipY-kneeY), shin = Math.atan2(kneeZ-z,kneeY-y);
      // The loaded foot stays under the centre of mass. In recovery the
      // ankle drifts out to clear the opposite calf.
      const footX = x*(1-blend*(0.55-0.36*lift)), shift = (x+sway-footX)/0.89;
      poseLeg(footX+0.445*shift,kneeY,kneeZ,thigh,shin,shift,blend*(1-lift));
      fitShorts(sway,hip,thigh,side*0.18*shift,pelvis,tilt,recoil);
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
      const grip = curlHand(blend,sprint,swing);
      rig.swingArm(chain,arm,step,grip,blend);
      if (detail && sleeve) {
        const { drive } = step;
        sleeve.morphTargetInfluences[0] = Math.max(0,-drive);
        sleeve.morphTargetInfluences[1] = Math.max(0,drive);
      }
    };
  }
  const limbs = [limb(-1),limb(1)];
  // worn (0–1, run-session's strain): a spent runner leans further, sits lower, drops and swings the arms across
  // less tidily, lifts the knees less and takes shorter steps, rolling more from side to side.
  function pose(phase,speed,worn = 0,seconds = 0,moisture) {
    const gait = stridePose(phase,speed,root.scale.y,worn,hips,1);
    const { blend } = gait;
    if (sweat) sweat.value = moisture ?? blend*(0.28+0.72*gait.sprint);
    const idle = idlePose(seconds,speed);
    const breath = runningBreath(phase,blend,gait.sprint,worn);
    const lift = idle.breath+breath.lift;
    const lean = 0.008*idle.breath-blend*(0.062+0.019*speed+0.12*worn);
    const turn = (0.12+0.033*gait.sprint)*blend*Math.cos(TAU*(phase+0.108));
    const roll = (0.026+0.04*worn)*blend*Math.sin(TAU*phase)+0.045*(1-blend)**2;
    rig.posture(gait,head,lean,turn,roll,lift);
    expression(idle.blink,breath.expression,speed===0 ? seconds : 0);
    if (tail) tail.rotation.x = -0.37-blend*(0.42+0.26*Math.sin(2*TAU*phase));
    const cloth = detail ? clothPose(phase,gait,turn) : null;
    if (cloth) {
      torso.morphTargetInfluences[0] = Math.max(0,-cloth.twist);
      torso.morphTargetInfluences[1] = Math.max(0,cloth.twist);
      torso.morphTargetInfluences[2] = cloth.recoil;
    }
    limbs[0](gait.left,gait,cloth?.recoil); limbs[1](gait.right,gait,cloth?.recoil);
  }
  pose(0,0);
  // Free the runner's GPU resources (the start screen rebuilds it on every change).
  function dispose() {
    const resources = new Set();
    root.traverse(o => {
      if (!o.isMesh) return;
      resources.add(o.geometry);
      if (o.isSkinnedMesh) resources.add(o.skeleton);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        resources.add(m);
        if (m.map) resources.add(m.map);
        if (m.bumpMap) resources.add(m.bumpMap);
        if (m.alphaMap) resources.add(m.alphaMap);
        if (m.roughnessMap) resources.add(m.roughnessMap);
      }
    });
    for (const resource of resources) resource.dispose();
  }
  return { root,pose,setFace,dispose };
}
