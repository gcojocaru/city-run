// Articulated runner. Local forward is -Z. Stance moves the shoe back at ground speed,
// then the heel lifts, swings through and lands. Two fixed-length leg segments meet at the knee.
import { makeHead } from './runner-head.js';
import { stridePose } from './runner-stride.js';
import * as THREE from 'three';
import { blobTex, makeTex } from './world-kit.js';

const TAU = 2*Math.PI;
// Smooth oval cross sections, ordered from bottom to top. Each row sets
// height, half width, half depth, and an optional forward/back offset.
function contours(rows) {
  const vertices = [], indices = [], n = 24;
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

// A single skin spans each joint. Blend the bend angle across the soft
// tissue so a flexed elbow or knee keeps its volume and has no hard seam.
function joint(object,reach) {
  const g = object.geometry, pos = g.attributes.position;
  const rest = pos.array.slice();
  pos.setUsage(THREE.DynamicDrawUsage);
  g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(),0.5);
  return (upper,lower,shift = 0) => {
    let lastY, c, s;
    for (let i=0;i<pos.count;i++) {
      const y = rest[i*3+1], z = rest[i*3+2];
      if (lastY!==y) {
        const t = THREE.MathUtils.clamp(0.5+y/(2*reach),0,1);
        const angle = lower+(upper-lower)*t;
        c = Math.cos(angle); s = Math.sin(angle); lastY = y;
      }
      pos.setX(i,rest[i*3]+shift*y); pos.setY(i,y*c-z*s); pos.setZ(i,y*s+z*c);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
  };
}

function legSkin(width) {
  return contours([
    [-0.445,0.031,0.033],[-0.31,0.035,0.038],[-0.24,0.047,0.053,0.009],
    [-0.17,0.057,0.065,0.014],[-0.125,0.058,0.064,0.012],[-0.09,0.056,0.058,0.005],
    [-0.052,0.051,0.052],[-0.026,0.051,0.054,-0.003],[0,0.052,0.057,-0.004],
    [0.027,0.053,0.055,-0.004],[0.063,0.056,0.056,-0.006],[0.10,0.061,0.064,-0.007],
    [0.15,0.067,0.072,-0.009],[0.22,0.072,0.081,-0.006],[0.27,0.074,0.082],[0.285,0.074,0.081],[0.312,0.048,0.044],[0.324,0,0]
  ].map(([y,w,d,z]) => [y,w*width,d*width,z]));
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
  const band = 6*n*(rows-2);
  g.addGroup(0,band,0); g.addGroup(band,6*n,1);
  const object = mesh(root,g,ghost ? shorts : [shorts,shirt]);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(),0.38);
  const cuts = Array.from({length:n+1},(_,i) => {
    const angle = Math.PI*i/n;
    return { outside:Math.sin(angle), back:Math.cos(angle),
      across:-Math.cos(2*angle), depth:Math.sin(2*angle) };
  });
  return (x,hip,angle,inset) => {
    object.position.set(x,hip,0);
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let i=0;i<=n;i++) {
      const { outside,back,across,depth } = cuts[i];
      const waist = 0.146*outside, seat = 0.171*outside;
      const dx = 0.09+0.086*across, dz = 0.101*depth*Math.max(width,0.97);
      const length = 0.179-0.019*outside**6;
      for (let j=0;j<rows;j++) {
        const k = j*(n+1)+i;
        if (j<3) {
          const t = j/2;
          pos.setXYZ(k,side*width*(waist+(seat-waist)*t),0.084-0.075*t,
            back*(0.093+t*0.023)+0.007*t);
        } else {
          const t = j===rows-1 ? 1 : (j-2)*0.16;
          // Below the seat each arc closes on the inner thigh. Keep the
          // seam centred until the two legs separate at row five.
          const split = Math.min(1,(j-2)/3);
          const follow = Math.min(1,outside*3+Math.max(0,(j-5)/2));
          const h = length*t;
          const legY = -h*c-dz*s, legZ = -h*s+dz*c;
          const seatZ = 0.116*back+0.007;
          const mix = split*follow;
          const seatCurve = Math.max(0,back)*(j===3 ? 0.043 : j===4 ? 0.046 : j===5 ? 0.019 : 0);
          pos.setXYZ(k,side*(width*THREE.MathUtils.lerp(seat,dx,mix)-inset*t*follow),
            THREE.MathUtils.lerp(0.007-0.113*split,legY,follow),
            seatZ*(1-split)+mix*legZ + seatCurve*(1-0.55*follow));
        }
      }
    }
    pos.needsUpdate = true; g.computeVertexNormals();
  };
}

function armSkin() {
  return contours([
    [-0.267,0,0],[-0.25,0.021,0.028],
    [-0.235,0.024,0.028],[-0.197,0.026,0.03],[-0.105,0.037,0.042],
    [-0.067,0.042,0.046],[-0.04,0.041,0.044],[-0.02,0.038,0.04],
    [0,0.036,0.039,0.004],[0.024,0.036,0.037],[0.052,0.037,0.041],
    [0.08,0.04,0.046],[0.135,0.047,0.053],[0.19,0.048,0.053],
    [0.235,0.059,0.062],[0.275,0.064,0.068],[0.304,0.055,0.058],[0.325,0.033,0.035],[0.331,0,0]
  ]);
}

// A ghost (the personal best replayed) is one pale see-through material, casting no shadow.
// `look` dresses and sizes the runner (runner-card.js `lookOf`): skin, hair and its style, cap, shirt, shorts, shoes,
// the bib's number and name, and `scale` (height over 1.76 m). Anything left out keeps the default runner.
export const LOOK = { skin:'#b96f4c', hair:'#281f20', hairStyle:'short', cap:true, shirt:'#ff542c', shorts:'#172537',
  shoes:'#dbff5d', bib:'024', name:'', scale:1, wear:0, build:'classic', top:'tee', shades:false };
const worn = (colour, dirt, k) => '#'+new THREE.Color(colour).lerp(new THREE.Color(dirt),k).getHexString();
// Wrap both bibs around the shirt's elliptical cross section, just above the fabric.
function raceBib(L) {
  const bib = makeTex(384,256,ctx => {
    ctx.fillStyle='#f6f5ea'; ctx.fillRect(0,0,384,256);
    ctx.fillStyle='#122733'; ctx.fillRect(0,0,384,68);
    ctx.textAlign='center'; ctx.font='bold 43px sans-serif'; ctx.fillStyle='#dcff59';
    ctx.fillText(L.name ? L.name.toUpperCase() : 'CITY RUN',192,49,354);
    ctx.fillStyle='#122733'; ctx.font='900 184px sans-serif'; ctx.fillText(L.bib,192,228,352);
  });
  const geometry = new THREE.PlaneGeometry(0.222,0.148,20,4);
  const pos = geometry.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const radius = 0.155+0.035*(pos.getY(i)+0.302-0.20)/0.18;
    pos.setZ(i,0.68*Math.sqrt(radius**2-pos.getX(i)**2)+0.003);
  }
  geometry.computeVertexNormals();
  return { geometry, material:new THREE.MeshStandardMaterial({ map:bib }) };
}

function makeHand(forearm,side,mesh,ell,skin) {
  const hand = new THREE.Group();
  forearm.add(hand); hand.position.y = -0.233;
  // A narrow palm with relaxed fingers curving in towards the thumb.
  mesh(hand,contours([[-0.084,0.009,0.028],[-0.073,0.019,0.041],[-0.05,0.023,0.04],
    [-0.028,0.024,0.034],[0,0.025,0.029],[0.014,0.022,0.026]]),skin);
  const fingers = [];
  for (let i=0;i<4;i++) {
    const finger = new THREE.Group();
    finger.position.set(side*0.009,-0.069+0.004*i,0.018*i-0.027);
    hand.add(finger); fingers.push(finger);
    const length = [0.068,0.075,0.07,0.055][i];
    const digit = mesh(finger,contours([[-1,0,0],[-0.92,0.007,0.007],[-0.62,0.009,0.008],
      [-0.46,0.01,0.009],[-0.08,0.011,0.01],[0.12,0.008,0.009]]),skin);
    const points = digit.geometry.attributes.position;
    for (let j=0;j<points.count;j++) {
      const t = -points.getY(j);
      points.setX(j,points.getX(j)-side*0.028*t*t);
      points.setY(j,-length*t);
    }
    digit.geometry.computeVertexNormals();
  }
  ell(hand,skin,-side*0.019,-0.051,-0.031,0.013,0.04,0.014).rotation.x = 0.34;
  return (blend,sprint) => {
    hand.rotation.z = -side*(0.12+blend*0.08);
    for (const [i,finger] of fingers.entries()) {
      finger.rotation.z = -side*(0.05+0.07*i+blend*(0.82+0.18*sprint));
    }
  };
}

export function runnerModel(ghost = false, look = {}) {
  const L = { ...LOOK, ...look };
  const root = new THREE.Group(), torso = new THREE.Group();
  root.name = ghost ? 'ghost_runner' : 'runner'; root.add(torso);
  const pale = ghost && new THREE.MeshStandardMaterial({ color:'#c9f1ff', emissive:'#3f86a8', roughness:0.6,
    transparent:true, opacity:0.42 });
  const mat = color => pale || new THREE.MeshStandardMaterial({ color, roughness:0.81 });
  const skin = mat(L.skin), hair = mat(L.hair), shirt = mat(L.shirt), shoes = mat(worn(L.shoes,'#8a8172',0.45*L.wear));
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
  mesh(torso,contours([
    [0.056,0.15,0.113],[0.061,0.168,0.124],[0.079,0.169,0.124],[0.10,0.158,0.117],
    [0.165,0.15,0.106],[0.20,0.155,0.1054],[0.38,0.19,0.1292],
    [0.409,0.203,0.121],[0.437,0.2,0.108],[0.457,0.162,0.092],[0.475,0.111,0.081,-0.005],[0.493,0.082,0.076,-0.01],[0.49,0,0]
  ]),shirt);
  mesh(torso,contours([[0.489,0.093,0.08,-0.01],[0.501,0.073,0.071,-0.012]]),shorts);
  mesh(torso,contours([[0.47,0.084,0.075],[0.499,0.064,0.062,-0.009],[0.526,0.052,0.054,-0.015],[0.575,0.051,0.056,-0.024],[0.625,0.057,0.059,-0.037],[0.644,0.046,0.048,-0.04]]),skin);
  if (!ghost) {
    // Contrast side insets follow the waist and taper towards the armpit.
    for (const side of [-1,1]) {
      const panel = new THREE.BufferGeometry();
      const vertices = [], indices = [];
      for (const [y,x,d] of [[0.078,0.169,0.015],[0.1,0.158,0.017],[0.165,0.15,0.021],
        [0.20,0.155,0.026],[0.315,0.178,0.035],[0.38,0.19,0.01]]) {
        const i = vertices.length/3;
        vertices.push(side*(x+0.001-d*d/(0.92*x)),y,-d,side*(x+0.002),y,0,side*(x+0.001-d*d/(0.92*x)),y,d);
        if (i) for (let j=i;j<i+2;j++) indices.push(j-3,j-2,j,j,j-2,j+1);
      }
      panel.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      panel.setIndex(side<0 ? indices : indices.reverse()); panel.computeVertexNormals();
      mesh(torso,panel,shorts);
    }
  }
  const width = L.build==='lean' ? 0.9 : L.build==='broad' ? 1.12 : 1;
  torso.scale.x = width;
  const { head, tail } = makeHead(torso,L,width,ghost,{ mat, ell, mesh, skin, hair, shorts, trim, sole, contours });
  if (!ghost) {
    const { geometry, material } = raceBib(L);
    for (const angle of [0,Math.PI]) mesh(torso,geometry,material,0,0.302).rotation.y = angle;
    const shadow = mesh(root,new THREE.PlaneGeometry(0.85,1.05),new THREE.MeshBasicMaterial({
      map:blobTex(0.08,0.57),transparent:true,depthWrite:false }),0,0.014);
    shadow.rotation.x = -Math.PI/2; shadow.castShadow = false; shadow.renderOrder = 2;
  }

  function limb(side) {
    const x = side*0.09*width;
    const leg = mesh(root,legSkin(width),skin,x), bendKnee = joint(leg,0.105);
    const fitShorts = shortsLeg(side,width,mesh,root,shorts,shirt,ghost);
    const sock = mesh(root,new THREE.CylinderGeometry(0.039,0.035,0.121,20),white);
    sock.scale.set(width,1,width);
    if (!ghost) mesh(sock,new THREE.CylinderGeometry(0.04,0.04,0.008,20),shorts,0,0.045);
    const shoe = new THREE.Group(); root.add(shoe);
    // Heel cup, sloping instep and toe box. Rotate the sections along the foot.
    mesh(shoe,contours([
      [-0.188,0,0,0.048],[-0.176,0.04,0.016,0.043],[-0.133,0.056,0.026,0.038],
      [-0.088,0.052,0.031,0.032],[-0.046,0.049,0.047,0.019],[0.009,0.046,0.052,0.013],
      [0.065,0.044,0.053,0.012],[0.083,0.03,0.04,0.021],[0.09,0,0,0.023]
    ]),shoes).rotation.x = Math.PI/2;
    mesh(shoe,contours([
      [-0.096,0.045,0.113,-0.032],[-0.089,0.057,0.14,-0.043],[-0.061,0.06,0.148,-0.048],
      [-0.05,0.057,0.144,-0.047],[-0.049,0,0,-0.047]
    ]),midsole);
    ell(shoe,sole,0,-0.093,-0.032,0.047,0.003,0.116);
    if (!ghost) {
      for (let i=0;i<3;i++) ell(shoe,white,0,0.016-0.009*i,-0.062-0.015*i,0.031,0.003,0.004);
      ell(shoe,white,side*0.047,-0.027,-0.034,0.006,0.008,0.048).rotation.x = -0.36;
      ell(shoe,trim,0,0.012,0.079,0.011,0.024,0.005);
    }
    const arm = new THREE.Group(), forearm = new THREE.Group();
    torso.add(arm); arm.position.set(side*0.177,0.409,0);
    arm.add(forearm); forearm.position.y = -0.292;
    const bendElbow = joint(mesh(arm,armSkin(),skin,0,forearm.position.y),0.08);
    const curlHand = makeHand(forearm,side,mesh,ell,skin);
    if (L.top==='tee') {
      mesh(arm,contours([[-0.138,0.061,0.062],[-0.09,0.064,0.07],[-0.038,0.071,0.075],[0,0.068,0.073],[0.026,0.055,0.061],[0.041,0.033,0.036],[0.046,0,0]]),shirt);
      mesh(arm,contours([[-0.14,0.063,0.064],[-0.13,0.065,0.066]]),shorts);
    }
    if (side<0 && L.watch!=='none') {
      mesh(forearm,new THREE.CylinderGeometry(0.035,0.034,0.026,16),shorts,0,-0.207);
      ell(forearm,sole,-0.034,-0.207,0,0.009,0.024,0.024);
    }
    return ({ y,z,kneeY,kneeZ,pitch,swing,lift },{ blend,sprint,hip:hipY,sway },worn) => {
      const thigh = Math.atan2(-kneeZ,hipY-kneeY), shin = Math.atan2(kneeZ-z,kneeY-y);
      // The loaded foot stays under the centre of mass. In recovery the
      // ankle drifts out to clear the opposite calf.
      const footX = x*(1-blend*(0.55-0.36*lift)), shift = (x+sway-footX)/0.89;
      leg.position.set(footX+0.445*shift,kneeY,kneeZ); bendKnee(thigh,shin,shift);
      fitShorts(sway,hipY,thigh,side*0.18*shift);
      sock.position.set(footX+0.06*shift,y+0.06*Math.cos(shin),z+0.06*Math.sin(shin));
      sock.rotation.set(shin,0,-shift);
      shoe.position.set(footX,y,z); shoe.rotation.set(pitch,-side*0.065,0,'YXZ');
      // Drive the elbow back as the opposite foot pushes off. On the
      // forward swing the hand comes in towards the sternum.
      const drive = blend*swing*(1-0.25*worn);
      arm.rotation.set(-blend*(0.33-0.18*worn)-(0.58+0.21*sprint)*drive,
        side*(0.13-0.1*swing)*blend,side*(0.12+0.075*worn));
      forearm.rotation.x = 0.12+blend*(1.67+0.16*sprint-0.16*swing)*(1-0.34*worn);
      bendElbow(0,forearm.rotation.x);
      curlHand(blend,sprint);
    };
  }
  const limbs = [limb(-1),limb(1)];
  // worn (0–1, run-session's strain): a spent runner leans further, sits lower, drops and swings the arms across
  // less tidily, lifts the knees less and takes shorter steps, rolling more from side to side.
  function pose(phase,speed,worn = 0) {
    const gait = stridePose(phase,speed,root.scale.y,worn);
    const { blend, hip } = gait;
    torso.position.set(gait.sway,hip,0);
    torso.rotation.set(-blend*(0.055+0.016*speed+0.12*worn),0.12*blend*Math.cos(TAU*(phase+0.108)),(0.026+0.04*worn)*blend*Math.sin(TAU*phase));
    head.rotation.x = -torso.rotation.x*0.85;
    head.rotation.y = -torso.rotation.y*0.8;
    head.rotation.z = -torso.rotation.z*0.75;
    if (tail) tail.rotation.x = -0.37-blend*(0.42+0.26*Math.sin(2*TAU*phase));
    limbs[0](gait.left,gait,worn); limbs[1](gait.right,gait,worn);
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
      }
    });
    for (const resource of resources) resource.dispose();
  }
  return { root,pose,dispose };
}
