// One curved patch for each exposed eye plus a narrow upper lash line.
// Project the colour map in head space so lids slide over a fixed iris.
import * as THREE from 'three';
import { sculptFace } from './runner-face.js';
import { seeded } from './seeded.js';
import { makeTex } from './canvas-texture.js';
import { corneaNormal, eyeRim, restingGaze, shade, shadeEye, shadeSkin } from './runner-skin.js';

function iris(ctx,w,h,[inner,colour,edge]) {
  const random = seeded(932);
  ctx.translate(w/2,h/2); ctx.scale(w/36,h/18);
  ctx.fillStyle = '#ab766f'; ctx.fillRect(-18,-9,36,18);
  shade(ctx,0,1,24,15,'#fcf2e8');
  shade(ctx,0,2,21,12,'#ded9d4');
  // Fine vessels extend from the corners, stopping short of
  // the cornea. Keep their random sequence independent of the iris.
  const veins = seeded(739);
  for (const side of [-1,1]) for (let i=0;i<21;i++) {
    const y = 10*veins()-5, x = side*(7+5*veins());
    ctx.lineWidth = 0.046+0.072*veins();
    ctx.strokeStyle = '#9d483d42';
    ctx.beginPath(); ctx.moveTo(side*15,y);
    ctx.bezierCurveTo(side*12,y+2*veins()-1,x+side*1.8,y-2*veins(),x,y+veins()-0.5);
    ctx.stroke();
  }
  // A dark limbal ring, a scalloped inner boundary and fine fibres.
  ctx.translate(0,-0.95);
  const ring = ctx.createRadialGradient(0,0,0,0,0,6.45);
  for (const [at,tint] of [[0,inner],[0.4,inner],[0.59,colour],
    [0.73,colour],[0.875,edge],[0.91,edge+'d9'],[1,edge+'00']]) ring.addColorStop(at,tint);
  ctx.fillStyle = ring;
  ctx.beginPath(); ctx.arc(0,0,6.45,0,Math.PI*2); ctx.fill();
  for (let i=0;i<410;i++) {
    const a = random()*Math.PI*2, bend = 0.1*(random()-0.5);
    const r = 2.05+0.8*random()+0.22*Math.sin(14*a);
    const end = 5.82-1.1*random()**2;
    ctx.strokeStyle = random()<0.52 ? '#160e194f' : '#f7db9e23';
    ctx.lineWidth = 0.045+random()*0.115;
    ctx.beginPath(); ctx.moveTo(r*Math.cos(a),r*Math.sin(a));
    ctx.quadraticCurveTo(3.7*Math.cos(a+bend),3.7*Math.sin(a+bend),
      end*Math.cos(a-bend),end*Math.sin(a-bend)); ctx.stroke();
  }
  const pupil = ctx.createRadialGradient(0,0,1.95,0,0,2.7);
  pupil.addColorStop(0,'#08070a'); pupil.addColorStop(0.6,'#100d10');
  pupil.addColorStop(1,'#20151600');
  ctx.fillStyle = pupil; ctx.fillRect(-3,-3,6,6);
  shade(ctx,0,3.2,4.8,2.4,'#ffd69935');
  // The lash strip samples a solid swatch outside the eye projection.
  ctx.fillStyle = '#643d2d'; ctx.fillRect(-18,-7.65,36,1.4);
}

// Fan lashes outwards along the lid. Keep both sides of each tapered
// strand visible as it rotates down through a blink.
function lashes(n,rows) {
  const random = seeded(1007), roots = [];
  for (const side of [-1,1]) for (const top of [true,false]) {
    const count = top ? 65 : 26;
    for (let i=0;i<count;i++) {
      const t = 0.12+0.86*(i+random())/count;
      const tuft = 0.12*Math.sin(53*t);
      const row = (side>0 ? rows+3 : 0)+(top ? rows+1 : 0);
      const length = (top ? 5.5 : 2.35)*(0.56+0.5*random())*Math.sqrt(4*t*(1-t))/1000;
      roots.push({ start:row*(n+1)+Math.floor(t*n), f:t*n%1, top, length,
        width:(top ? 0.000095 : 0.000055)*(0.65+0.7*random()),
        spread:side*(0.76*t-0.23+tuft+0.29*(random()-0.5)),
        lift:top ? 0.16+0.29*random() : -0.46-0.32*random() });
    }
  }
  return roots;
}

function fitLashes(position,start,roots,closed) {
  let j = start;
  for (const { start:k, f, top, length, width, spread, lift } of roots) {
    const x = THREE.MathUtils.lerp(position.getX(k),position.getX(k+1),f);
    const y = THREE.MathUtils.lerp(position.getY(k),position.getY(k+1),f);
    const z = THREE.MathUtils.lerp(position.getZ(k),position.getZ(k+1),f);
    const dx = length*spread, dy = length*(lift-(top ? 0.86*closed : 0));
    const mid = y+dy*0.37-length*(top ? 0.08 : 0.12);
    position.setXYZ(j++,x-width,y,z);
    position.setXYZ(j++,x+width,y,z);
    position.setXYZ(j++,x+dx*0.4-width*0.65,mid,z-length*0.48);
    position.setXYZ(j++,x+dx*0.4+width*0.65,mid,z-length*0.48);
    position.setXYZ(j++,x+dx,y+dy,z-length*0.85);
  }
}

export function makeEyes(head,mesh,depth,complexion,colours) {
  const n = 32, rows = 8, stride = n+1, grid = 2*stride*(rows+3);
  const roots = lashes(n,rows), count = grid+5*roots.length;
  const g = new THREE.BufferGeometry(), indices = [];
  const position = new THREE.Float32BufferAttribute(new Float32Array(count*3),3);
  const normal = new THREE.Float32BufferAttribute(new Float32Array(count*3),3);
  const uv = new THREE.Float32BufferAttribute(new Float32Array(count*2),2);
  const colour = new THREE.Float32BufferAttribute(new Float32Array(count*3),3);
  g.setAttribute('position',position.setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal',normal.setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv',uv.setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color',colour);
  const lidCoord = new THREE.Float32BufferAttribute(new Float32Array(count*2),2);
  g.setAttribute('lidCoord',lidCoord);
  // Keep the fold and film off the lashes, including individual strands.
  for (let j=grid;j<count;j++) lidCoord.setXY(j,1,1);
  // Cache the curved horizontal profile of the socket on the face.
  const profile = [];
  // Roll each lid over the eye, then bury the outer edge in the socket.
  // Each pair gives the distance from the eye edge in mm and its tint.
  const bands = [[0,0.76],[0.38,1.04],[1.16,0.86],[2.46,1],[4.6,1]];
  const lids = new THREE.BufferGeometry(), triangles = [], tones = [];
  const rim = new THREE.Float32BufferAttribute(new Float32Array(4*bands.length*stride*3),3);
  const lidUV = new THREE.Float32BufferAttribute(new Float32Array(rim.count*2),2);
  lids.setAttribute('uv',lidUV.setUsage(THREE.DynamicDrawUsage));
  lids.setAttribute('position',rim.setUsage(THREE.DynamicDrawUsage));
  for (let strip=0;strip<4;strip++) for (const [row,[,tone]] of bands.entries()) {
    for (let i=0;i<=n;i++) {
      const j = (strip*bands.length+row)*stride+i, k = j+stride;
      const tint = row<2 ? 0.69 : 0.98;
      const value = tone*(strip%2 && row<3 ? 0.78 : 1);
      tones.push(value,value*tint,value*tint);
      if (i===n || row===bands.length-1) continue;
      if (strip===0 || strip===3) triangles.push(j,k,j+1,j+1,k,k+1);
      else triangles.push(j,j+1,k,j+1,k+1,k);
    }
  }
  lids.setIndex(triangles);
  lids.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
  for (let i=0;i<=n;i++) {
    const x = eyeRim(i/n,0,0).x;
    profile.push(Array.from({length:29},(_,k)=>depth(x,k-14)));
  }
  for (let eye=0;eye<2;eye++) for (let row=0;row<rows+3;row++) {
    for (let i=0;i<=n;i++) {
      const j = (eye*(rows+3)+row)*stride+i;
      const corner = Math.abs(i/n-0.5)*2;
      // The upper lid casts a soft shadow.
      const h = row/rows;
      lidCoord.setXY(j,row>rows ? 1 : i/n,Math.min(1,h));
      const light = row>rows ? 0.68 : (1-0.92*h**3.1-0.22*(1-h)**5)*(1.04-0.41*corner**2);
      colour.setXYZ(j,light,light,light);
      if (i===n || row===rows || row===rows+2) continue;
      const k = j+stride;
      if (eye) indices.push(j,k,j+1,j+1,k,k+1);
      else indices.push(j,j+1,k,j+1,k+1,k);
    }
  }
  for (let j=grid;j<count;j+=5) {
    const tint = roots[(j-grid)/5].top ? 1.28 : 3.2;
    for (let i=j;i<j+5;i++) {
      uv.setXY(i,0.5,0.96);
      normal.setXYZ(i,0,-1,0);
      colour.setXYZ(i,tint,tint,tint);
    }
    for (const [a,b,c] of [[j,j+1,j+2],[j+1,j+3,j+2],[j+2,j+3,j+4]]) indices.push(a,b,c,c,b,a);
  }
  g.setIndex(indices);
  const eyePositions = position.array.subarray(0,grid*3);
  const socketNormal = new THREE.Vector3(), lidNormal = new THREE.Vector3();
  let lastClosed, lastFocus, lastShape, lastSmile;
  function pose(closed,focus,shape,idleTime,smile) {
    // Both eyes share the same projection. Shift colour only, leaving
    // the eyelids and reflections in place between blinks.
    const gaze = restingGaze(idleTime);
    surface.map.offset.set(-gaze/36,-0.18*Math.abs(gaze)/18);
    if (closed===lastClosed && focus===lastFocus && shape===lastShape && smile===lastSmile) return;
    lastSmile = smile;
    lastShape = shape;
    lastClosed = closed; lastFocus = focus;
    for (let i=0;i<=n;i++) {
      const t = i/n, {x,lower,upper} = eyeRim(t,closed,focus,smile);
      const arch = 4*t*(1-t);
      const socket = profile[i];
      const duct = 0.42*Math.exp(-(((t-0.0625)/0.042)**2));
      for (let row=0;row<rows+3;row++) {
        const lash = row>rows, h = row/rows;
        const y = lash ? upper+(row-rows-1)*(0.34+0.63*t)*Math.sqrt(arch) : lower+(upper-lower)*h;
        // Round the inner fold, returning to the globe at both lid
        // margins. The lash strip grows out of the upper margin.
        const lift = lash ? (row-rows-1)*0.32*arch : duct*4*h*(1-h)*(1-closed);
        const z = socket[14]-0.65-arch*(1-0.026*y*y)-lift;
        for (let eye=0;eye<2;eye++) {
          const j = (eye*(rows+3)+row)*stride+i, side = 2*eye-1;
          position.setXYZ(j,side*x/1000,y/1000,z/1000);
          const dx = side*(x-31.5);
          uv.setXY(j,0.5+dx/36,lash ? 0.96 : 0.5+y/18);
          // Light the cornea as a convex surface facing down the track.
          // Its reflection follows the light, independent of lid motion.
          if (lash) normal.setXYZ(j,0,-1,0);
          else corneaNormal(dx,y-0.95,normal.array,3*j);
        }
      }
      for (let strip=0;strip<4;strip++) {
        const top = strip%2, edge = top ? upper : lower;
        const start = socket[14]-0.65-arch*(1-0.026*edge*edge);
        for (let row=0;row<bands.length;row++) {
          const dist = bands[row][0], t = dist/4.6;
          const y = edge+(top ? 1 : -1)*dist*Math.sqrt(arch);
          const k = Math.floor(y);
          const face = THREE.MathUtils.lerp(socket[k+14],socket[k+15],y-k);
          const roll = Math.sin(Math.sqrt(t)*Math.PI)*arch;
          const z = THREE.MathUtils.lerp(start,face+1,t)-roll*(top ? 0.69 : 0.54);
          const j = (strip*bands.length+row)*stride+i;
          const lateral = strip<2 ? -x : x;
          rim.setXYZ(j,lateral/1000,y/1000,z/1000);
          lidUV.setXY(j,0.5+lateral/192,0.5+y/256);
        }
      }
    }
    // Every pose starts from the unmodified eye surface above. Preserve
    // iris coordinates as the eyelids slide and the sockets change shape.
    sculptFace(eyePositions,eyePositions,shape);
    fitLashes(position,grid,roots,closed);
    sculptFace(rim.array,rim.array,shape);
    rim.needsUpdate = lidUV.needsUpdate = true;
    lids.computeVertexNormals();
    // Match the socket normal where the outer bands meet the face.
    const normals = lids.attributes.normal;
    for (let j=0;j<rim.count;j++) {
      const row = Math.floor(j/stride)%bands.length;
      if (row<2) continue;
      const i = j%stride, k = Math.round(256*(lidUV.getY(j)-0.5))+14;
      const a = Math.max(0,i-1), b = Math.min(n,i+1);
      const dx = (profile[b][k]-profile[a][k])*n/((b-a)*30);
      const dy = (profile[i][k+1]-profile[i][k-1])/2;
      socketNormal.set(Math.sign(rim.getX(j))*dx,dy,-1).normalize();
      lidNormal.fromBufferAttribute(normals,j).lerp(socketNormal,row===2 ? 0.54 : 1).normalize();
      normals.setXYZ(j,lidNormal.x,lidNormal.y,lidNormal.z);
    }
    position.needsUpdate = normal.needsUpdate = uv.needsUpdate = true;
  }
  const surface = new THREE.MeshStandardMaterial({
    map:makeTex(384,192,(ctx,w,h)=>iris(ctx,w,h,colours)),vertexColors:true,roughness:0.19
  });
  mesh(head,g,shadeEye(surface)).name = 'eyes';
  const skin = shadeSkin(new THREE.MeshStandardMaterial({ map:complexion,vertexColors:true,roughness:0.63 }));
  mesh(head,lids,skin).name = 'eyelids';
  return pose;
}
