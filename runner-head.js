// Local forward is -Z. Sculpt and paint in millimetres relative to eye level.
import * as THREE from 'three';
import { shadeSkin, skinSurface, faceU, shade } from './runner-skin.js';
import { seeded } from './geom.js';
import { makeTex } from './world-kit.js';
import { paintMark } from './kit-art.js';
import { kitPrint } from './runner-card.js';

// Height, half width, depth in front of and behind the ears.
const skull = [
  [-110,0,72,-72],[-107,19,88,-46],[-101,30,95,-20],[-90,44,96,1],
  [-76,56,95,21],[-62,63,97,39],[-40,69,99,65],[-19,75,99,86],[0,76,98,97],
  [21,76,101,103],[47,76,98,103],[69,73,88,95],[91,62,69,82],
  [109,43,42,62],[118,25,19,42],[121,14,4,27],[122,0,-12,12]
];
function section(y) {
  y = Math.min(122,y);
  const i = Math.max(1,skull.findIndex(row => row[0]>=y));
  const a = skull[i-1], b = skull[i], t = (y-a[0])/(b[0]-a[0]);
  // Cubic Hermite interpolation avoids a visible crease between slices.
  const prev = skull[Math.max(0,i-2)], next = skull[Math.min(skull.length-1,i+1)];
  return [1,2,3].map(k => {
    const dy = b[0]-a[0];
    const slopeA = dy*(b[k]-prev[k])/(b[0]-prev[0]);
    const slopeB = dy*(next[k]-a[k])/(next[0]-a[0]);
    return THREE.MathUtils.lerp(a[k],b[k],t*t*(3-2*t)) + t*(1-t)*((1-t)*slopeA-t*slopeB);
  });
}

// Blend the nose bridge, cheekbones, brow, eye sockets and chin into one surface.
function relief(x,y) {
  const bump = (cx,cy,w,h) => Math.exp(-(((Math.abs(x)-cx)/w)**2+((y-cy)/h)**2));
  // Set the globe inside the orbit, with raised eyelid rims beneath the brow.
  const orbit = -5*bump(32,1,22,14)+3.5*bump(32,0,14,8)
    + 3.9*bump(31,15,24,10)+1.1*bump(32,-7,14,3)-0.9*bump(31,-11,18,4);
  const cheek = 5.5*bump(46,-20,23,21)-2*bump(49,-46,19,17)+2*bump(58,-64,18,20);
  // The bridge tapers into a rounded tip with separate wings and a septum.
  const nose = 9*bump(0,-11,10,28)+14*bump(0,-29,12,12)
    + 6.5*bump(11,-34,7,7)+4*bump(0,-37,4,6)-0.7*bump(9,-39,4,3);
  const mouth = 7*bump(0,-58,32,21)+1.1*bump(4,-48,3,8)
    + 2.3*bump(6,-56,13,4)+3.2*bump(0,-65,17,5)-1.6*bump(25,-61,6,8);
  const chin = 5*bump(0,-92,23,14)-1.2*bump(0,-75,19,5);
  return orbit+cheek+nose+mouth+chin;
}

// Height of the join between the upper and lower lip.
function lipLine(x) {
  return -59.15-1.95*Math.exp(-((x/8)**2));
}

// The denser front half carries the features. Paint is projected from the
// front so the landmarks on the texture coincide with the sculpted surface.
function faceGeometry(n,rows,expressive = false) {
  const vertices = [], uv = [], indices = [], frontCount = n*3/4, stride = n+1;
  // Keep a few closely spaced rings along the lip line on the detailed
  // face. They separate as the jaw opens without stretching the cheeks.
  let levels = Array.from({length:rows+1},(_,i)=>THREE.MathUtils.lerp(skull[0][0],skull.at(-1)[0],i/rows));
  if (expressive) levels = levels.filter(y=>Math.abs(y+60)>3)
    .concat([-63,-61.5,-60.6,-60,-59.4,-58.5,-57]).sort((a,b)=>a-b);
  for (const [row,level] of levels.entries()) {
    const [w,front,back] = section(level);
    for (let i=0;i<=n;i++) {
      const arc = i<=frontCount ? i/frontCount : 1+(i-frontCount)/(n-frontCount);
      const a = arc*Math.PI;
      const x = -w*Math.cos(a), f = Math.sin(a);
      const lip = expressive && i<frontCount ? 1-THREE.MathUtils.smoothstep(Math.abs(x),23,43) : 0;
      const y = level+lip*(60+lipLine(x))*Math.exp(-(((level+60)/7)**2));
      const z = (back-front-(front+back)*f)/2 - (i<=frontCount ? f*relief(x,y) : 0);
      vertices.push(x/1000,y/1000,z/1000);
      uv.push(faceU(x,w,arc),0.5+y/256);
      const j = row*stride+i;
      if (row && i<n) indices.push(j-stride,j,j+1-stride,j,j+1,j+1-stride);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices); g.computeVertexNormals();
  joinNormals(g,n,stride);
  if (expressive) exertion(g,n,stride);
  return g;
}

// A single blend shape keeps the same texture, including the eyelids.
// Let the jaw drop and recede, flare the nostrils and lower the inner brow.
// Coordinates and displacements are in millimetres.
function exertion(face,n,stride) {
  const target = face.clone(), pos = target.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const x = 1000*pos.getX(i), y = 1000*pos.getY(i), z = 1000*pos.getZ(i);
    if (z>=0) continue;
    const side = Math.sign(x), lateral = Math.abs(x);
    const bump = (cx,cy,w,h) => Math.exp(-(((lateral-cx)/w)**2+((y-cy)/h)**2));
    const depth = THREE.MathUtils.smoothstep(-z,0,65);
    const brow = bump(19,15,21,10), lid = bump(33,5,16,4);
    const nose = bump(12,-34,6,6);
    const line = y-lipLine(x);
    const opening = 1-THREE.MathUtils.smoothstep(lateral,7,24);
    const lips = opening*Math.exp(-((line/11)**2));
    const split = THREE.MathUtils.smoothstep(-line,-0.75,0.75);
    const jaw = THREE.MathUtils.smoothstep(-y,55,86);
    const dx = side*(1.5*nose-1.6*brow+0.6*bump(22,-60,10,10));
    const dy = -2.7*brow-0.95*lid-4.7*jaw+lips*(0.8-5.7*split)-2.3*bump(21,-60,10,8);
    const dz = 2.2*jaw-1.3*brow+2.3*opening*Math.exp(-((line/1.1)**2));
    pos.setXYZ(i,(x+depth*dx)/1000,(y+depth*dy)/1000,(z+depth*dz)/1000);
  }
  target.computeVertexNormals();
  joinNormals(target,n,stride);
  for (const name of ['position','normal']) face.morphAttributes[name] = [target.attributes[name]];
}

// Both copies of a UV seam need the same lighting normal.
function joinNormals(g,end,step) {
  const normal = g.attributes.normal, v = new THREE.Vector3(), other = new THREE.Vector3();
  for (let i=0,j=end;j<normal.count;i+=step,j+=step) {
    v.fromBufferAttribute(normal,i).add(other.fromBufferAttribute(normal,j)).normalize();
    normal.setXYZ(i,v.x,v.y,v.z);
    normal.copyAt(j,normal,i);
  }
}

// A soft brow under individual hairs. Keep their pattern fixed through blinks.
function brow(ctx,colour,side) {
  const random = seeded(82+side);
  shade(ctx,33,-16,25,7,'#23161b98');
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = colour; ctx.globalAlpha = 0.54;
  ctx.fill(new Path2D('M15 -11 Q35 -17 53 -10 Q36 -22 16 -17 Z'));
  ctx.globalAlpha = 0.58;
  for (let i=0;i<85;i++) {
    const t = i/85, x = 15+34*t;
    const y = -13-3*Math.sin(Math.PI*t)+2*t*t;
    const length = 1-t*t;
    const root = y+(random()*4-1)*length;
    ctx.lineWidth = 0.45+0.7*random();
    ctx.beginPath(); ctx.moveTo(x,root);
    ctx.quadraticCurveTo(x+2,root-4*length,x+2+4*t,root-4*length+2*t);
    ctx.stroke();
  }
  ctx.restore();
}

function complexion(ctx,L,closed) {
  ctx.save();
  ctx.fillStyle = L.skin; ctx.fillRect(0,0,384,512);
  ctx.translate(192,256); ctx.scale(2,2);
  function fill(path,colour) {
    ctx.fillStyle = colour; ctx.fill(new Path2D(path));
  }
  // Keep the chosen complexion under the flush on the nose and cheeks.
  ctx.globalCompositeOperation = 'soft-light';
  shade(ctx,0,28,22,25,'#d6574338');
  shade(ctx,0,-31,54,30,'#ffc58048');
  for (const side of [-1,1]) {
    shade(ctx,side*43,24,35,29,'#ce604737');
    shade(ctx,side*51,55,28,26,'#60475550');
  }
  ctx.globalCompositeOperation = 'source-over';
  shade(ctx,0,38,18,6,'#42170e38');
  shade(ctx,0,76,24,7,'#5a201038');
  shade(ctx,0,59,31,14,'#8e383639');
  const lip = ctx.createLinearGradient(0,54,0,70);
  lip.addColorStop(0,'#79353362'); lip.addColorStop(0.4,'#77322fad');
  lip.addColorStop(0.7,'#ae554c52'); lip.addColorStop(1,'#9a504435');
  fill('M-25 59 Q-18 58 -6 54 L0 55 L6 54 Q18 58 25 59 Q0 79 -25 59',lip);
  fill('M-25 59 Q-12 59 -7 59 Q0 61 7 59 Q12 59 25 59 Q13 60 6 61 Q0 63 -6 61 Q-13 60 -25 59','#290f10f4');
  shade(ctx,0,66,12,3,'#fff1de32');
  for (const side of [-1,1]) {
    ctx.save(); ctx.scale(side,1);
    shade(ctx,44,27,29,22,'#b9574815');
    shade(ctx,32,-5,26,14,'#411b1152');
    shade(ctx,32,7,22,7,'#79321b38');
    shade(ctx,27,10,15,4,'#51232124');
    shade(ctx,20,47,8,15,'#63251a13');
    shade(ctx,10,38,5,3,'#34171055');
    fill('M6 39 Q9 35 14 38 Q13 40 6 39','#240e0a94');
    shade(ctx,16,36,3,6,'#4d211843');
    shade(ctx,24,60,5,4,'#34171268');
    shade(ctx,4,48,3,7,'#ffd1ab23');
    // At full closure the lid traces the lower rim exactly.
    const lid = 'M17 1 Q'+(29+6*closed)+' '+(-12+20*closed)+' 47 -1';
    const opening = new Path2D(lid+' Q35 8 17 1');
    const white = ctx.createRadialGradient(32,2,4,32,2,16);
    white.addColorStop(0,'#e1d5c9'); white.addColorStop(1,'#956d5d');
    ctx.fillStyle = white; ctx.fill(opening);
    ctx.save(); ctx.clip(opening);
    const iris = ctx.createRadialGradient(32,-1,0,32,-1,6);
    iris.addColorStop(0.45,'#130f12'); iris.addColorStop(0.54,'#54311e');
    iris.addColorStop(0.79,'#8e5d39'); iris.addColorStop(1,'#251716');
    ctx.fillStyle = iris; ctx.beginPath(); ctx.arc(32,-1,6,0,Math.PI*2); ctx.fill();
    shade(ctx,32,-5,22,5,'#210f0acd');
    shade(ctx,32-side*2,-2,1.7,1.7,'#ffffff');
    shade(ctx,32+side*2,1,0.9,0.9,'#ffffffaa');
    ctx.restore();
    ctx.lineWidth = 1.6; ctx.strokeStyle = '#2c1917'; ctx.stroke(new Path2D(lid));
    ctx.strokeStyle = '#54271985'; ctx.lineWidth = 0.75;
    ctx.stroke(new Path2D('M18 -4 Q31 -13 48 -4'));
    ctx.strokeStyle = '#ffe1c448';
    ctx.stroke(new Path2D('M19 2 Q33 9 45 1'));
    brow(ctx,L.hair,side);
    ctx.restore();
  }
  ctx.restore();
}

// Follow the temples and the nape. Ridge height fades towards the crown.
function hairGeometry(short,cap,n = 144,rows = 22) {
  const vertices = [], colours = [], indices = [], uv = [];
  const swept = short && !cap;
  const stop = [[0,64],[0.49,68],[0.87,57],[1.07,30],[1.22,24],[1.34,-4],
    [1.44,16],[1.72,17],[1.96,-13],[2.15,-45],[2.65,-66],[Math.PI,-72]];
  for (let i=0;i<=n;i++) {
    const a = 2*Math.PI*i/n-Math.PI, u = Math.abs(a);
    const k = Math.max(1,stop.findIndex(([x])=>x>=u)), [lo,h] = stop[k-1], [hi,l] = stop[k];
    const fringe = Math.max(0,Math.cos(a));
    const roots = 0.68*Math.sin(45*a)+0.55*Math.sin(33*a);
    const start = THREE.MathUtils.lerp(h,l,(u-lo)/(hi-lo))+roots
      -(swept ? (3+7*Math.sin(4*a))*fringe : 0);
    for (let j=0;j<=rows;j++) {
      const t = Math.sin(Math.PI*j/(rows*2)), y = start+(122-start)*t;
      const [w,front,back] = section(y);
      // Sweep the front locks to one side, tapering to a common crown.
      const comb = a+(swept ? 0.71*fringe : 0.1*Math.sin(a))*t;
      const wave = Math.sin(16*comb+0.55*Math.sin(7*comb))+0.34*Math.sin(41*comb+2*t);
      const part = swept ? Math.exp(-(((comb+0.45)/0.105)**2)) : 0;
      const lock = (1-t**4)*Math.min(1,t*12);
      const lift = swept ? 11+fringe*(11+9*Math.sin(a)) : 6;
      const pad = lock*(5+(lift-3)*fringe*t+(0.98*wave-4*part)*fringe);
      vertices.push(((w+pad)*Math.sin(a)+(swept ? 9*t*t : 0))/1000,
        (y+(swept ? 12 : 6)*t*t+(lift-4+wave-4*part)*t*lock)/1000,
        ((back-front)/2-((front+back)/2+pad)*Math.cos(a))/1000);
      const tone = 1+lock*(0.18*wave-0.36*part+0.13*Math.sin(57*comb));
      colours.push(tone,tone,tone);
      uv.push(comb/Math.PI+1,t);
      const p = i*(rows+1)+j, q = p+rows+1;
      if (j && i<n) indices.push(p-1,p,q-1,p,q,q-1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices); g.computeVertexNormals();
  joinNormals(g,n*(rows+1),1);
  return g;
}

// Fine strands follow the same sweep as the sculpted locks.
function strands(ctx,w,h) {
  const random = seeded(735);
  ctx.fillStyle = '#d2d2d2'; ctx.fillRect(0,0,w,h);
  for (let i=0;i<w*3;i++) {
    const x = random()*w, y = random()*h;
    ctx.strokeStyle = random()<0.5 ? '#0004' : '#ffffff7d';
    ctx.lineWidth = 0.5+random();
    ctx.beginPath(); ctx.moveTo(x,y-0.6*h);
    ctx.quadraticCurveTo(x+6*random()-3,y,x,y+0.6*h);
    ctx.stroke();
  }
}

// Height, half width, half depth and centre behind the ears or hair tie
// in millimetres. Bury the top of the loose hair inside the crown.
const profiles = {
  long:[[89,41,47,17],[70,63,70,22],[42,75,76,30],[15,81,75,39],
    [-17,84,70,48],[-53,85,61,65],[-94,89,53,88],[-128,94,46,105],
    [-164,96,37,117],[-188,90,22,126],[-198,87,0,128]],
  bun:[[52,0,0,0],[48,24,22,0],[37,39,37,1],[18,49,47,2],[0,51,50,3],
    [-18,49,47,2],[-37,39,37,1],[-48,24,22,0],[-52,0,0,0]],
  ponytail:[[28,0,0,-23],[19,33,28,-15],[4,33,30,3],[-10,25,24,14],
    [-16,24,24,17],[-24,28,28,20],[-44,36,35,22],[-73,38,36,20],
    [-105,35,32,13],[-149,28,26,14],[-184,21,18,24],[-207,13,10,39],[-223,0,0,53]]
};

function locks(style,detail) {
  const rings = profiles[style], n = detail ? 96 : 32;
  const points = [], uv = [], colours = [], indices = [];
  for (const [j,[y,w,d,z]] of rings.entries()) {
    const t = j/(rings.length-1);
    for (let i=0;i<=n;i++) {
      const a = 2*Math.PI*i/n;
      const comb = a+(style==='bun' ? 1.8*t : 0.12*Math.sin(5*t+2*a));
      const wave = Math.sin(13*comb)+0.6*Math.cos(21*comb+1);
      // Close the tip on a point or on a shared wavy edge for loose hair.
      const spread = 1+(d ? 0.038*wave : 0);
      const tips = style==='long' ? (7*Math.sin(13*a)+6*Math.sin(5*a))*t**4 : 0;
      points.push(w*spread*Math.sin(a)/1000,(y+tips)/1000,(z-d*spread*Math.cos(a))/1000);
      uv.push(comb/Math.PI,1-t);
      const tone = 0.94+0.18*wave;
      colours.push(tone,tone,tone);
      const k = j*(n+1)+i;
      if (i && j) indices.push(k-n-2,k-n-1,k-1,k-1,k-n-1,k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(indices); g.computeVertexNormals();
  joinNormals(g,n,n+1);
  return g;
}

// A single neutral face texture for the pack. Each instance supplies
// its skin colour. Use fewer cross sections than the close-up model.
export function packHead() {
  const map = makeTex(384,512,ctx => complexion(ctx,{ skin:'#ffffff',hair:'#382624' },0));
  return { geometry:faceGeometry(16,16),hair:hairGeometry(true,false,20,6),map };
}

// The cap follows the temples and sits lower at the nape. The crown has
// one seam at the back so the front panel can carry the collection print.
function runningCap(head,L,ghost,mesh,shorts) {
  const n = 56, points = [], uv = [], indices = [];
  const rings = [[49,85,107],[54,87,109],[68,88,110],[86,87,109],
    [101,83,104],[116,75,95],[128,62,80],[138,45,60],[144,25,34],[146,0,0]];
  for (const [y,w,d] of rings) {
    for (let i=0;i<=n;i++) {
      const a = 2*Math.PI*i/n, back = Math.cos(a), j = points.length/3;
      const dip = (5+12*back)*(146-y)/97;
      points.push(w*Math.sin(a)/1000,(y-dip)/1000,(d*back+4)/1000);
      uv.push(i/n,(y-49)/97);
      if (i && j>n) indices.push(j-n-2,j-n-1,j-1,j-1,j-n-1,j);
    }
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  crown.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  crown.setIndex(indices); crown.computeVertexNormals();
  const cloth = ghost ? shorts : new THREE.MeshStandardMaterial({ roughness:0.92,
    map:makeTex(512,128,ctx => {
      const print = kitPrint(L.brand,L.shorts);
      ctx.fillStyle = L.shorts; ctx.fillRect(0,0,512,128);
      ctx.fillStyle = '#0003'; ctx.fillRect(0,115,512,13);
      for (const x of [0,102,190,322,410,511]) {
        ctx.fillStyle = '#0004'; ctx.fillRect(x,0,2,116);
        ctx.fillStyle = '#ffffff26'; ctx.fillRect(x+2,0,1,116);
      }
      ctx.fillStyle = '#0005';
      for (let y=16;y<96;y+=6) for (let x=12+y%12/3;x<186;x+=6) {
        ctx.fillRect(x,y,2,3); ctx.fillRect(512-x,y,2,3);
      }
      ctx.fillStyle = print?.ink ?? '#dbff5d';
      ctx.fillRect(0,103,62,4); ctx.fillRect(450,103,62,4);
      if (print) paintMark(ctx,L.brand,print.ink,256,78,59,45);
      else ctx.fill(new Path2D('M235 94 L251 71 H263 L247 94 Z M252 94 L268 71 H277 L261 94 Z'));
    }) });
  mesh(head,crown,cloth);

  // Sweep the visor between a curved headband and a rounded leading edge.
  const brim = new THREE.BoxGeometry(2,0.004,1,32,1,5);
  const pos = brim.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const x = Math.sin(pos.getX(i)*Math.PI/2), t = 0.5-pos.getZ(i);
    const z = THREE.MathUtils.lerp(-0.092+0.069*x*x,-0.111-0.074*Math.sqrt(1-x*x),t);
    pos.setXYZ(i,0.083*x*(1-0.056*t),0.062+pos.getY(i)-0.014*x*x-0.019*t,z);
  }
  brim.computeVertexNormals();
  mesh(head,brim,shorts);
}

// Sculpt the rim, inner fold and lobe in the same surface as the outer ear.
function earShape(side) {
  const g = new THREE.SphereGeometry(1,28,24), pos = g.attributes.position, colours = [];
  for (let i=0;i<pos.count;i++) {
    const x = side*pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const radius = Math.hypot(y,z);
    const rim = Math.exp(-(((radius-0.8)/0.14)**2))*Math.max(0,x);
    const hollow = Math.exp(-(((z+0.16)/0.52)**2+(y/0.59)**2))*Math.max(0,x);
    const fold = Math.exp(-(((z-0.26)/0.21)**2+((y-0.24)/0.6)**2))*Math.max(0,x);
    const tone = 1-0.44*hollow+0.13*rim;
    colours.push(tone,tone*0.94,tone*0.93);
    pos.setXYZ(i,side*(0.076+0.011*x+0.006*rim-0.006*hollow+0.003*fold),
      0.029*y-0.012,0.016*z*(1+0.18*y)+0.005*y);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.computeVertexNormals();
  return g;
}

export function makeHead(torso,L,width,ghost,{ mat, ell, mesh, skin, skinDetail, hair, shorts, trim, sole }) {
  const head = new THREE.Group();
  torso.add(head); head.position.set(0,0.621,-0.048); head.scale.x = 1/width;
  const face = ghost ? skin : shadeSkin(new THREE.MeshStandardMaterial({
    map:makeTex(384,512,ctx => complexion(ctx,L,0)),roughness:0.55
  }));
  if (!ghost && skinDetail) {
    face.bumpMap = face.roughnessMap = makeTex(384,512,skinSurface,false);
    face.bumpScale = 0.085;
    face.roughness = 1;
  }
  // Keep the same GPU texture and only repaint on a change of lid position.
  let lastLid = 0;
  function blink(amount) {
    const lid = Math.round(amount*6);
    if (ghost || L.shades || lid===lastLid) return;
    lastLid = lid;
    complexion(face.map.image.getContext('2d'),L,lid/6);
    face.map.needsUpdate = true;
  }
  const detailed = skinDetail && !ghost;
  const features = mesh(head,detailed ? faceGeometry(128,112,true) : faceGeometry(80,72),face);
  function expression(closed,effort) {
    blink(closed);
    if (detailed) features.morphTargetInfluences[0] = effort;
  }
  for (const side of [-1,1]) mesh(head,earShape(side),skin);
  if (!ghost && L.shades) {
    const lens = mat('#ffffff'); lens.metalness = 0.16; lens.roughness = 0.24;
    lens.map = makeTex(64,64,ctx => {
      const glass = ctx.createLinearGradient(0,0,0,64);
      for (const [at,c] of [[0,'#182940'],[0.36,'#508695'],[0.5,'#1d394e'],[0.53,'#0d1829'],[1,'#1e2941']]) {
        glass.addColorStop(at,c);
      }
      ctx.fillStyle = glass; ctx.fillRect(0,0,64,64);
    });
    ell(head,sole,0,0.007,-0.112,0.028,0.005,0.006);
    for (const side of [-1,1]) {
      ell(head,lens,side*0.041,0,-0.096,0.046,0.024,0.013).rotation.y = -side*0.55;
      ell(head,shorts,side*0.078,0.012,-0.037,0.005,0.006,0.046).rotation.y = -side*0.04;
    }
  }
  let tail;
  if (L.hairStyle !== 'shaved') {
    if (!ghost) {
      hair.vertexColors = true;
      hair.roughness = 0.71;
      if (skinDetail) {
        hair.map = hair.bumpMap = makeTex(512,128,strands,false);
        hair.bumpScale = 0.16;
      }
    }
    mesh(head,hairGeometry(L.hairStyle==='short',L.cap,skinDetail ? 144 : 72),hair);
    if (L.hairStyle==='long') mesh(head,locks('long',skinDetail),hair);
    if (L.hairStyle==='bun') mesh(head,locks('bun',skinDetail),hair,0,L.cap?0.034:0.088,L.cap?0.113:0.095);
    if (L.hairStyle==='ponytail') {
      tail = new THREE.Group(); head.add(tail); tail.position.set(0,0.022,0.105);
      mesh(tail,locks('ponytail',skinDetail),hair);
      const band = new THREE.TorusGeometry(0.025,0.005,8,36);
      mesh(tail,band,trim,0,-0.015,0.017).rotation.x = Math.PI/2-0.3;
    }
  }
  if (L.cap) runningCap(head,L,ghost,mesh,shorts);
  return { head, tail, expression };
}
