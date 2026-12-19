// Local forward is -Z. Sculpt and paint in millimetres relative to eye level.
import * as THREE from 'three';
import { beardField, beardU, brow, hairlineMask, shapeBeard } from './runner-grooming.js';
import { shadeSkin, skinSurface, faceU, shade } from './runner-skin.js';
import { IRIS, jawMotion, lipLine, readFace, sculptFace } from './runner-face.js';
import { makeWhiskers } from './runner-beard.js';
import { hairGeometry, longGrain, blendLongHair, strands } from './runner-hair.js';
import { mouthInterior, paintLips } from './runner-mouth.js';
import { makeEyes } from './runner-eyes.js';
import { seeded } from './geom.js';
import { makeTex } from './world-kit.js';
import { paintMark } from './kit-art.js';
import { BEARDS, kitPrint } from './runner-card.js';

// Height, half width, depth in front of and behind the ears.
const skull = [
  [-110,0,72,-72],[-107,20,88,-46],[-101,32,96,-20],[-90,47,97,1],
  [-76,59,94,21],[-62,64,96,39],[-40,69,99,65],[-19,75,99,86],[0,75,98,97],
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
  const orbit = -8*bump(32,1,23,15)+6.2*bump(32,0,15,9)
    + 5.55*bump(29,15,25,10)+1.4*bump(32,-6,14,3)-1.5*bump(26,-10,16,5)
    + 1.0*bump(32,5,15,2.8)-0.75*bump(32,8,16,2.2)-2.5*bump(62,8,15,19);
  const cheek = 6.1*bump(47,-19,25,19)-2.1*bump(51,-46,19,19)+2.6*bump(58,-64,18,20);
  const fold = -1.6*bump(17-0.48*(y+36),-47,4.5,13);
  // The bridge tapers into a rounded tip with separate wings and a septum.
  const nose = 11.6*bump(0,-11,10,28)+16.3*bump(0,-29,10.4,9.8)
    + 9.6*bump(12,-34,6.1,6.4)+5.1*bump(0,-37,3.6,6)
    - 3.85*bump(9,-38.8,4.4,2.5)-1.7*bump(17,-34,2.8,6.2)
    + 1.35*bump(12,-36.4,4.5,1.8);
  // Paired philtrum columns and a central tubercle break up the lip
  // edge. Recess the corners and roll the lower lip into the chin.
  const mouth = 7.4*bump(0,-58,32,21)+1.75*bump(4,-48,2.8,8)-0.8*bump(0,-48,2.6,6)
    + 3.2*bump(7,-56,10,3.6)+1.65*bump(0,-59,5,2.6)-1.8*bump(0,lipLine(x),20,1.85)
    + 4.15*bump(0,-64.7,16.5,4.1)-2.3*bump(24,-60,5,6)-0.94*bump(0,-71,15,3.6);
  const chin = 6.5*bump(0,-91,24,14)-2.2*bump(0,-75,19,5);
  // Small left/right differences soften the mirror line at the nose,
  // cheek and corners of the mouth.
  const asymmetry = Math.tanh(x/12)*(0.85*bump(43,-21,21,20)
    -0.68*bump(7,-28,9,12)+0.75*bump(24,-60,12,8));
  return orbit+cheek+fold+nose+mouth+chin+asymmetry;
}

function faceDepth(x,y) {
  const [width,front,back] = section(y);
  const f = Math.sqrt(1-(x/width)**2);
  return (back-front-(front+back)*f)/2-f*relief(x,y);
}

// The denser front half carries the features. Paint is projected from the
// front so the landmarks on the texture coincide with the sculpted surface.
function faceGeometry(n,rows,expressive = false,beard = false) {
  const whiskers = [];
  const vertices = [], uv = [], indices = [], frontCount = n*3/4, stride = n+1;
  // Keep a few closely spaced rings along the lip line on the detailed
  // face. They separate as the jaw opens without stretching the cheeks.
  let levels = Array.from({length:rows+1},(_,i)=>THREE.MathUtils.lerp(skull[0][0],skull.at(-1)[0],i/rows));
  const upperLip = -59.84;
  if (expressive) levels = levels.filter(y=>Math.abs(y+60)>3)
    .concat([-63,-61.5,-60.78,-60.16,upperLip,-59.22,-58.5,-57]).sort((a,b)=>a-b);
  // The two innermost rings coincide only between the mouth corners.
  // They separate there under effort, leaving the cheeks continuous.
  const half = Math.round(frontCount*Math.asin(24/section(-60)[0])/Math.PI);
  const upperRow = levels.indexOf(upperLip);
  const upper = upperRow*stride+frontCount/2-half;
  const mouth = { lower:upper-stride,upper,columns:2*half+1 };
  for (const [row,level] of levels.entries()) {
    const seam = row===upperRow || row===upperRow-1;
    const [w,front,back] = section(seam ? -60 : level);
    for (let i=0;i<=n;i++) {
      const arc = i<=frontCount ? i/frontCount : 1+(i-frontCount)/(n-frontCount);
      const a = arc*Math.PI;
      const x = -w*Math.cos(a), f = Math.sin(a);
      const lip = expressive && i<frontCount ? 1-THREE.MathUtils.smoothstep(Math.abs(x),23,43) : 0;
      const y = seam && Math.abs(i-frontCount/2)<=half ? lipLine(x) : level+lip*(60+lipLine(x))*Math.exp(-(((level+60)/7)**2));
      const z = (back-front-(front+back)*f)/2 - (i<=frontCount ? f*relief(x,y) : 0);
      vertices.push(x/1000,y/1000,z/1000);
      uv.push(faceU(x,w,arc),0.5+y/256);
      if (beard) whiskers.push(beardU(arc),0.8+y/160);
      const j = row*stride+i;
      if (row===upperRow && j>=upper && j<upper+2*half) continue;
      if (row && i<n) indices.push(j-stride,j,j+1-stride,j,j+1,j+1-stride);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices); g.computeVertexNormals();
  joinNormals(g,n,stride);
  if (beard) g.setAttribute('beardUV',new THREE.Float32BufferAttribute(whiskers,2));
  if (expressive) {
    g.userData.mouth = mouth;
    exertion(g,n,stride);
  }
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
    const fold = bump(18-0.42*(y+37),-46,3.4,12);
    const [jawX,jawY,jawZ] = jawMotion(x,y,z,i<face.userData.mouth.upper);
    const dx = jawX+side*(1.7*nose-1.6*brow);
    const dy = jawY-2.7*brow-0.95*lid+0.78*nose;
    const dz = jawZ-1.3*brow-0.6*nose+0.95*fold;
    pos.setXYZ(i,(x+depth*dx)/1000,(y+depth*dy)/1000,(z+depth*dz)/1000);
  }
  target.computeVertexNormals();
  joinNormals(target,n,stride);
  // Keep effort as a relative displacement. The editor can change the
  // resting face without rebuilding Three's morph texture on every input.
  face.morphTargetsRelative = true;
  for (const name of ['position','normal']) {
    const delta = target.attributes[name], rest = face.attributes[name];
    for (let i=0;i<delta.array.length;i++) delta.array[i] -= rest.array[i];
    face.morphAttributes[name] = [delta];
  }
}

function makeMouth(head,mesh,face) {
  const { colours,indices,motion,fit } = mouthInterior(face.userData.mouth,face.morphAttributes.position[0].array);
  const g = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(motion.length),3);
  g.setAttribute('position',position);
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(indices);
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [new THREE.Float32BufferAttribute(motion,3)];
  const inside = mesh(head,g,new THREE.MeshLambertMaterial({ vertexColors:true }));
  inside.name = 'mouth';
  inside.castShadow = false;
  return {
    fit() {
      // Derive normals with the jaw open. The lining folds back on
      // itself at rest and would give degenerate normals there.
      fit(face.attributes.position.array,position.array);
      for (let i=0;i<motion.length;i++) position.array[i] += motion[i];
      g.computeVertexNormals();
      fit(face.attributes.position.array,position.array);
      position.needsUpdate = true;
      g.boundingSphere = null;
    },
    pose(effort) {
      inside.visible = effort>0;
      inside.morphTargetInfluences[0] = effort;
      inside.material.color.setScalar(0.1+0.9*effort);
    }
  };
}

// Both copies of a UV seam need the same lighting normal.
function joinNormals(g,end,step,limit = Infinity) {
  const normal = g.attributes.normal, v = new THREE.Vector3(), other = new THREE.Vector3();
  for (let i=0,j=end;j<normal.count && i<limit;i+=step,j+=step) {
    v.fromBufferAttribute(normal,i).add(other.fromBufferAttribute(normal,j)).normalize();
    normal.setXYZ(i,v.x,v.y,v.z);
    normal.copyAt(j,normal,i);
  }
}

function irisPalette(key) {
  return Object.hasOwn(IRIS,key) ? IRIS[key] : IRIS.brown;
}

function complexion(ctx,L,closed,separateEyes=false) {
  ctx.save();
  const {width,height} = ctx.canvas;
  ctx.fillStyle = L.skin; ctx.fillRect(0,0,width,height);
  ctx.translate(width/2,height/2); ctx.scale(width/192,height/256);
  const browColour = new THREE.Color(L.hair).lerp(new THREE.Color('#382522'),0.48).multiplyScalar(0.72);
  function fill(path,colour) {
    ctx.fillStyle = colour; ctx.fill(new Path2D(path));
  }
  // Keep the chosen complexion under the flush on the nose and cheeks.
  ctx.globalCompositeOperation = 'soft-light';
  shade(ctx,0,28,22,25,'#d6574346');
  shade(ctx,0,3,9,24,'#f3c39641');
  shade(ctx,0,67,29,19,'#a1483924');
  shade(ctx,0,-31,54,30,'#ffc58048');
  for (const side of [-1,1]) {
    shade(ctx,side*43,24,35,29,'#ce604758');
    shade(ctx,side*11,22,6,17,'#702e2929');
    shade(ctx,side*27,8,22,9,'#4024371b');
    shade(ctx,side*37,15,17,8,'#ffdab838');
    shade(ctx,side*51,55,28,26,'#60475550');
  }
  if (width>384) {
    // Small, deterministic patches of pigment break up the smooth
    // cheek and forehead gradients, with finer freckles under the eyes.
    const random = seeded(319);
    for (let i=0;i<1200;i++) {
      const x = 140*random()-70, y = 157*random()-61;
      const r = 0.55+4.7*random()**3;
      shade(ctx,x,y,r,r*0.8,random()<0.55 ? '#862a1e10' : '#ffd3900e');
    }
    ctx.fillStyle = '#451b13c2';
    for (let i=0;i<205;i++) {
      const x = 118*random()-59, y = 8+30*random()-5*Math.sin(x*0.1);
      ctx.globalAlpha = 0.13+0.29*random();
      ctx.beginPath(); ctx.arc(x,y,0.16+0.58*random()**3,0,Math.PI*2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Fine expression lines fade into the temples.
    for (const side of [-1,1]) {
      ctx.save(); ctx.scale(side,1);
      for (let i=0;i<3;i++) {
        const y = 1.6+2.1*i, reach = 5.5+6*random();
        ctx.lineWidth = 0.38+0.35*random();
        ctx.strokeStyle = '#541e1b23';
        ctx.beginPath(); ctx.moveTo(45,y);
        ctx.quadraticCurveTo(51,y-1,45+reach,y+2*i-2); ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  if (L.cap) shade(ctx,0,-49,90,47,'#30192844');
  shade(ctx,0,38,18,6,'#42170e38');
  shade(ctx,0,76,24,7,'#5a201038');
  shade(ctx,0,59,31,14,'#8e383639');
  paintLips(ctx,width>384);
  shade(ctx,0,66,13,2.2,'#fff1de24');
  shade(ctx,0,48,4.7,8,'#4317132e');
  for (const side of [-1,1]) {
    ctx.save(); ctx.scale(side,1);
    shade(ctx,44,27,29,22,'#b9574815');
    shade(ctx,32,-5,27,14,'#411b1169');
    shade(ctx,32,7,22,7,'#79321b34');
    shade(ctx,27,10,15,4,'#51232124');
    shade(ctx,20,47,8,15,'#63251a26');
    shade(ctx,16,3,6,4,'#762b204f');
    shade(ctx,49,1,6,4,'#491c1954');
    shade(ctx,34,5,19,2.4,'#6c352a3a');
    shade(ctx,31,-7,22,4,'#39171c40');
    shade(ctx,33,-5,14,1.6,'#ffe3be3b');
    shade(ctx,41,28,23,18,'#e7816524');
    shade(ctx,50,51,19,22,'#4b291c12');
    ctx.lineWidth = 0.62;
    ctx.strokeStyle = '#52211310';
    ctx.stroke(new Path2D('M18 36 Q24 42 27 51 M19 6 Q26 14 36 11'));
    shade(ctx,31,10,15,3.2,'#ffe1c21c');
    shade(ctx,10,38.4,6,3.3,'#34171082');
    shade(ctx,9,38.4,4.8,2.2,'#220e0b89');
    fill('M5 39 C6 37 10 35.9 14 38.4 Q12 40 5 39','#220c0b9c');
    shade(ctx,9,40,5.5,1,'#ffc09e2c');
    shade(ctx,13,32,5,4,'#ffc6a531');
    shade(ctx,20,35,4,7,'#36131728');
    shade(ctx,16,36,3,6,'#4d211843');
    shade(ctx,24,60,5,4,'#34171268');
    shade(ctx,4,48,3,7,'#ffd1ab23');
    if (!separateEyes) {
      // At full closure the lid traces the lower rim exactly.
      const lid = 'M17 1 Q'+(29+6*closed)+' '+(-12+20*closed)+' 47 -1';
      const opening = new Path2D(lid+' Q35 8 17 1');
      const white = ctx.createRadialGradient(32,2,4,32,2,16);
      white.addColorStop(0,'#e1d5c9'); white.addColorStop(1,'#956d5d');
      ctx.fillStyle = white; ctx.fill(opening);
      ctx.save(); ctx.clip(opening);
      const iris = ctx.createRadialGradient(32,-1,0,32,-1,6);
      const [inner,colour,edge] = irisPalette(L.iris);
      iris.addColorStop(0.45,'#130f12'); iris.addColorStop(0.54,inner);
      iris.addColorStop(0.79,colour); iris.addColorStop(1,edge);
      ctx.fillStyle = iris; ctx.beginPath(); ctx.arc(32,-1,6,0,Math.PI*2); ctx.fill();
      shade(ctx,32,-5,22,5,'#210f0acd');
      shade(ctx,32-side*2,-2,1.7,1.7,'#ffffff');
      shade(ctx,32+side*2,1,0.9,0.9,'#ffffffaa');
      ctx.restore();
      ctx.lineWidth = 1.6; ctx.strokeStyle = '#2c1917'; ctx.stroke(new Path2D(lid));
    }
    shade(ctx,31,-6.4,18,2.7,'#511e1777');
    ctx.strokeStyle = '#54271936'; ctx.lineWidth = 0.42;
    ctx.stroke(new Path2D('M18 -4 Q31 -13 48 -4'));
    shade(ctx,34,6,15,1.5,'#ffe1c42e');
    shade(ctx,32,-16,26,7,'#2a131995');
    shade(ctx,22,-15,11,4.8,'#331b1c69');
    brow(ctx,'#'+browColour.getHexString(),side);
    ctx.restore();
  }
  ctx.restore();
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
  const profile = profiles[style], long = style==='long';
  const n = detail ? (long ? 192 : 96) : 32;
  // Round the silhouette between the control rings, especially at
  // the bun and around the elastic where the ponytail narrows.
  let rings = profile;
  if (detail) {
    const curve = new THREE.CubicInterpolant(profile.map((_,i)=>i),profile.flat(),4);
    rings = Array.from({ length:(profile.length-1)*3+1 },(_,i)=>curve.evaluate(i/3).slice());
  }
  const points = [], uv = [], colours = [], indices = [];
  for (const [j,[y,w,d,z]] of rings.entries()) {
    const t = j/(rings.length-1);
    const fall = long ? THREE.MathUtils.smoothstep(-y,-19,43) : 1;
    for (let i=0;i<=n;i++) {
      const a = 2*Math.PI*i/n;
      const comb = a+(style==='bun' ? 1.8*t : 0.12*Math.sin(5*t+2*a));
      const wave = Math.sin(13*comb)+0.6*Math.cos(21*comb+1);
      // Close the tip on a point or on a shared wavy edge for loose hair.
      const spread = 1+(d ? (0.009+0.029*fall)*wave : 0);
      const tips = long ? (7*Math.sin(13*a)+6*Math.sin(5*a))*t**4 : 0;
      const x = w*spread*Math.sin(a), depth = z-d*spread*Math.cos(a);
      points.push(x/1000,(y+tips)/1000,depth/1000);
      let tone = 0.94+0.18*wave;
      if (long) {
        const [u,v,root] = longGrain(x,y,depth);
        tone = THREE.MathUtils.lerp(root,tone,fall);
        const wrap = a>Math.PI ? 2 : 0;
        uv.push(THREE.MathUtils.lerp(u+wrap,1+comb/Math.PI,fall),v);
      } else uv.push(comb/Math.PI,1-t);
      colours.push(tone,tone,tone);
      const k = j*(n+1)+i;
      if (i && j) indices.push(k-n-2,k-n-1,k-1,k-1,k-n-1,k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  if (detail) g.setAttribute('uv1',new THREE.BufferAttribute(new Float32Array(uv.length).fill(1),2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(indices); g.computeVertexNormals();
  if (long) blendLongHair(g);
  joinNormals(g,n,n+1);
  return g;
}

// A single neutral face texture for the pack. Each instance supplies
// its skin colour. Use fewer cross sections than the close-up model.
export function packHead() {
  const map = makeTex(384,512,ctx => complexion(ctx,{ skin:'#ffffff',hair:'#382624' },0));
  return { geometry:faceGeometry(16,16),hair:hairGeometry('short',false,20,6,null,section,joinNormals),map };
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
function earShape(side,detailed) {
  const g = new THREE.SphereGeometry(1,detailed ? 56 : 28,detailed ? 48 : 24), pos = g.attributes.position, colours = [];
  for (let i=0;i<pos.count;i++) {
    const x = side*pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // A rolled helix surrounds the Y-shaped antihelix and the deeper
    // bowl. The lobe hangs forward and the upper rim tips away from the head.
    const bump = (cy,cz,h,w)=>Math.exp(-(((y-cy)/h)**2+((z-cz)/w)**2));
    const outer = THREE.MathUtils.smoothstep(x,0,0.55);
    const radius = Math.hypot(y,0.94*z);
    const rim = Math.exp(-(((radius-0.8)/0.117)**2))*THREE.MathUtils.smoothstep(y,-0.78,-0.37);
    const groove = Math.exp(-(((radius-0.62)/0.11)**2));
    const bowl = bump(-0.12,-0.08,0.4,0.49);
    const arch = bump(0.01,0.36-0.58*y*y,0.5,0.14)+0.86*bump(0.4,0.59-1.08*y,0.23,0.16);
    const fork = bump(0.25,0.19-1.43*y,0.13,0.28);
    const tragus = bump(-0.13,-0.56,0.17,0.2)+0.65*bump(-0.41,-0.12,0.12,0.23);
    const canal = bump(-0.16,-0.29,0.144,0.18);
    const fold = outer*(0.0055*rim-0.0016*groove-0.004*bowl+0.0037*arch+0.0026*fork
      +0.004*tragus-0.0032*canal);
    const tone = 1+outer*(0.11*rim-0.26*groove-0.37*bowl+0.13*arch+0.12*tragus-0.48*canal);
    colours.push(tone,tone*0.91,tone*0.89);
    pos.setXYZ(i,side*(0.075+0.009*x+fold+0.005*z+0.002*y),
      0.031*y-0.013,0.017*z*(1+0.24*y)+0.006*y-0.002);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.computeVertexNormals();
  return g;
}

export function makeHead(neck,L,ghost,{ mat, ell, mesh, skin, skinDetail, sweat, hair, shorts, trim, sole }) {
  const head = new THREE.Group();
  head.name = 'head';
  neck.add(head); head.position.set(0,0.121,-0.03);
  const detailed = skinDetail && !ghost;
  const separateEyes = detailed && !L.shades;
  const face = ghost ? skin : new THREE.MeshStandardMaterial({
    map:makeTex(detailed ? 768 : 384,detailed ? 1024 : 512,ctx => complexion(ctx,L,0,separateEyes)),roughness:0.55
  });
  if (detailed) {
    face.bumpMap = face.roughnessMap = makeTex(384,512,skinSurface,false);
    face.bumpScale = 0.17;
    face.roughness = 1;
  }
  const beard = !ghost && BEARDS.includes(L.beard) && L.beard!=='clean';
  const beardColour = L.beardColour && L.beardColour!=='match' ? new THREE.Color(L.beardColour) : hair.color;
  if (beard) {
    const size = detailed ? 1024 : 512;
    const mask = makeTex(size,size/2,(ctx,w,h)=>beardField(ctx,w,h,L.beard),false);
    mask.wrapT = THREE.ClampToEdgeWrapping;
    face.addEventListener('dispose',()=>mask.dispose());
    shadeSkin(face,sweat,false,{ colour:beardColour,beard:mask });
  } else if (!ghost) shadeSkin(face,sweat);
  // The fallback face uses a painted blink. The detailed face never repaints.
  let lastLid = 0;
  function blink(amount) {
    const lid = Math.round(amount*6);
    if (ghost || L.shades || lid===lastLid) return;
    lastLid = lid;
    complexion(face.map.image.getContext('2d'),L,lid/6);
    face.map.needsUpdate = true;
  }
  const poseEyes = separateEyes && makeEyes(head,mesh,faceDepth,face.map,irisPalette(L.iris));
  const segments = detailed ? 128 : 80;
  const geometry = faceGeometry(segments,detailed ? 112 : 72,detailed,beard);
  const features = mesh(head,geometry,face);
  features.name = 'face';
  const pos = geometry.attributes.position, rest = pos.array.slice();
  if (beard) shapeBeard(rest,geometry.attributes.beardUV.array,L.beard);
  const mouth = detailed ? makeMouth(head,mesh,geometry) : null;
  const whiskers = detailed && ['trimmed','goatee','full','moustache'].includes(L.beard)
    ? makeWhiskers(head,mesh,geometry,L.beard,beardColour) : null;
  let shape;
  function setFace(settings) {
    shape = readFace(settings);
    sculptFace(rest,pos.array,shape);
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
    joinNormals(geometry,segments,segments+1);
    geometry.boundingSphere = null;
    mouth?.fit();
    whiskers?.fit();
  }
  setFace(L.face);
  function expression(closed,effort,idleTime) {
    if (poseEyes) poseEyes(closed,effort,shape,idleTime);
    else blink(closed);
    if (detailed) features.morphTargetInfluences[0] = effort;
    mouth?.pose(effort);
    whiskers?.pose(effort);
  }
  const ear = detailed ? shadeSkin(skin.clone(),sweat,true) : skin;
  for (const side of [-1,1]) mesh(head,earShape(side,detailed),ear);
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
      hair.roughness = L.hairStyle==='buzz' ? 0.86 : L.hairStyle==='curls' ? 0.79 : 0.7;
      if (skinDetail) {
        hair.map = hair.bumpMap = makeTex(1024,256,(ctx,w,h)=>strands(ctx,w,h,L.hairStyle),false);
        hair.bumpScale = 0.12;
        hair.alphaMap = makeTex(1536,64,hairlineMask,false);
        hair.alphaMap.channel = 1;
        hair.alphaMap.wrapT = THREE.ClampToEdgeWrapping;
        hair.alphaTest = 0.45;
      }
    }
    const tint = !ghost && new THREE.Color(L.skin);
    if (tint) {
      for (const c of ['r','g','b']) tint[c] /= Math.max(0.001,hair.color[c]);
    }
    mesh(head,hairGeometry(L.hairStyle,L.cap,detailed ? 216 : 72,detailed ? 32 : 22,tint,section,joinNormals),hair);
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
  return { head, tail, expression, setFace };
}
