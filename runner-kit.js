// Fabric prints and the soft transition between the swinging arm and the chest.
import * as THREE from 'three';
import { makeTex } from './world-kit.js';
import { kitPrint } from './runner-card.js';

// Sew the side insets into the print so they follow the cloth at the hem.
function seams(ctx,trim) {
  for (const side of [-1,1]) {
    ctx.save();
    if (side<0) { ctx.translate(512,0); ctx.scale(-1,1); }
    ctx.fillStyle = trim;
    ctx.fill(new Path2D('M0 94 Q65 185 30 335 L17 512 H0 Z'));
    ctx.strokeStyle = '#ffffff54'; ctx.lineWidth=2;
    ctx.stroke(new Path2D('M4 93 Q69 185 34 335 L21 512'));
    ctx.strokeStyle = '#0003'; ctx.lineWidth=3;
    ctx.stroke(new Path2D('M20 168 Q101 108 123 8'));
    ctx.restore();
  }
  ctx.strokeStyle = '#0004'; ctx.lineWidth=2;
  ctx.setLineDash([5,2]);
  ctx.stroke(new Path2D('M0 483 H512 M0 489 H512'));
}

function fabric(colour,brand,leg,trim) {
  const print = kitPrint(brand,colour);
  const map = makeTex(leg ? 512 : 1024,leg ? 256 : 512,(ctx,w,h) => {
    ctx.fillStyle = colour; ctx.fillRect(0,0,w,h);
    // Fine knit under the screen print. The dots merge at race distance.
    ctx.fillStyle = '#0002';
    for (let y=0;y<h;y+=6) for (let x=y%12/2;x<w;x+=6) ctx.fillRect(x,y,2,2);
    if (print) ctx.fillStyle = print.ink;
    ctx.textAlign = 'center';
    ctx.font = (brand==='adidas' ? '' : 'italic ')+'900 38px sans-serif';
    if (leg) {
      ctx.fillText(print.word,384,192,89);
      const stripes = brand==='adidas' ? 3 : 1;
      for (let i=0;i<stripes;i++) ctx.fillRect(252+15*(i-(stripes-1)/2),0,8,h);
      return;
    }
    // One turn around the torso, starting under the arm. Both prints
    // sit above the race bib, including in the chase camera.
    for (let i=0;i<2;i++) {
      ctx.save();
      if (print) ctx.fillText(print.word,256,113,140);
      if (brand==='adidas') {
        for (let j=0;j<3;j++) {
          ctx.fillRect(93+j*14,0,7,120);
          ctx.fillRect(412-j*14,0,7,120);
        }
      } else if (brand==='nike') {
        ctx.fill(new Path2D('M0 375 L512 238 L512 249 L0 422 Z'));
        ctx.globalAlpha=0.23;
        ctx.fill(new Path2D('M0 435 L512 261 L512 340 L0 452 Z'));
      } else if (brand==='asics') {
        ctx.globalAlpha=0.75;
        for (let j=0;j<10;j++) {
          ctx.fill(new Path2D('M0 390 Q280 438 512 230 L512 248 Q280 442 0 394 Z'));
          ctx.translate(0,11);
        }
      } else if (brand==='nb') {
        ctx.fill(new Path2D('M0 270 L168 512 L129 512 L0 345 Z M512 110 L386 512 L457 512 L512 270 Z'));
      }
      ctx.restore();
      seams(ctx,trim);
      ctx.translate(512,0);
    }
  });
  return new THREE.MeshStandardMaterial({ map,roughness:0.81 });
}

export function dress(chest,look,ghost,shirt,shorts) {
  // Diagonal folds gather at the waistband and fade below the bib.
  const pos = chest.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // Taper into the singlet straps outside the edges of the bib.
    if (look.top==='singlet' && y>=0.29 && y<0.408) {
      const edge = THREE.MathUtils.smoothstep(Math.abs(x),0.11,0.19);
      pos.setX(i,x-Math.sign(x)*edge*0.032*THREE.MathUtils.smoothstep(y,0.29,0.408));
    }
    if (y>=0.22) continue;
    const a = Math.atan2(x,z);
    const fold = Math.sin(81*y+2*Math.sin(3*a))+0.55*Math.sin(122*y-5*a);
    const gather = Math.max(0,1-Math.abs(y-0.112)/0.105);
    pos.setXYZ(i,x*(1+0.021*gather*fold),y+0.004*Math.sin(4*a)*(1-y/0.22),
      z*(1+0.028*gather*fold));
  }
  chest.computeVertexNormals();
  if (ghost) return { chest,top:shirt,legs:shorts };
  // Duplicate seam vertices for the print while keeping the original smooth normals.
  const g = chest.toNonIndexed(), uv = [];
  const indices = chest.index.array, n = 24;
  for (let i=0;i<indices.length;i+=3) {
    const u = Array.from(indices.subarray(i,i+3),k => ((k+n*0.75)%n)/n);
    const wrap = Math.max(...u)>0.5;
    for (let j=0;j<3;j++) uv.push(wrap && !u[j] ? 1 : u[j],(g.attributes.position.getY(i+j)-0.05)/0.45);
  }
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const legs = kitPrint(look.brand,look.shorts) ? fabric(look.shorts,look.brand,true) : shorts;
  return { chest:g,top:fabric(look.shirt,look.brand,false,look.shorts),legs };
}

// Rings sweep from biceps over deltoid into the trapezius. The cuff moves
// with the arm, the innermost ring stays fixed relative to the collar.
// Inset, height, radius, depth, tilt and share of the arm rotation.
const rings = [
  [0,-0.133,0.061,0.063,0,1],[0,-0.126,0.062,0.064,0,1],
  [0,-0.102,0.063,0.068,0,1],[0,-0.072,0.065,0.072,0,1],
  [0,-0.048,0.066,0.076,0.05,0.89],[0.003,-0.025,0.067,0.081,0.18,0.65],
  [0.014,-0.007,0.065,0.084,0.54,0.39],[0.037,0.005,0.057,0.083,1.05,0.15],
  [0.065,0.012,0.052,0.078,1.4,0],[0.095,0.015,0.043,0.066,1.57,0]
];

// Round the cap with a single corner-cutting pass. Preserve the cuff and
// the exact ring shared by the bare shoulder and the upper arm.
function roundCap(rows) {
  const rounded = [rows[0]];
  for (let i=1;i<rows.length;i++) {
    for (const t of [0.25,0.75]) rounded.push(rows[i].map((v,k) => THREE.MathUtils.lerp(rows[i-1][k],v,t)));
  }
  rounded.push(rows.at(-1));
  return rounded;
}
const sleeve = [rings[0],...roundCap(rings.slice(1))], bare = roundCap(rings.slice(2));

export function shoulder(torso,arm,side,tee,ghost,{ mesh,shirt,shorts,skin,biceps }) {
  const rows = tee ? sleeve : bare;
  const n = 24, g = new THREE.BufferGeometry(), rest = [], indices = [];
  for (const [inset,y,w,d,tilt] of rows) {
    const allowance = tee ? 0 : 0.015-0.008*THREE.MathUtils.smoothstep(y,-0.102,-0.034);
    for (let i=0;i<n;i++) {
      const a = i*2*Math.PI/n, j = rest.length/3, k = i===n-1 ? j-i : j+1;
      const r = Math.sin(a)*(w-allowance);
      const cuff = tee ? 0.014*side*Math.sin(a)*Math.max(0,(-y-0.072)/0.061) : 0;
      rest.push(-side*inset+r*Math.cos(tilt),y+side*r*Math.sin(tilt)+cuff,
        Math.cos(a)*(d-allowance));
      if (j>=n) indices.push(j-n,k-n,j,j,k-n,k);
    }
  }
  const pos = new THREE.Float32BufferAttribute(rest,3);
  g.setAttribute('position',pos.setUsage(THREE.DynamicDrawUsage));
  g.setIndex(indices);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(),0.22);
  if (tee && !ghost) {
    g.addGroup(0,6*n,0); g.addGroup(6*n,indices.length-6*n,1);
  }
  mesh(torso,g,tee && !ghost ? [shorts,shirt] : skin).position.copy(arm.position);
  const point = new THREE.Vector3(), normal = new THREE.Vector3(), rotation = new THREE.Quaternion();
  return (dy,dz) => {
    for (let j=0;j<rows.length;j++) {
      const weight = rows[j][5];
      rotation.identity().slerp(arm.quaternion,weight);
      for (let k=j*n;k<(j+1)*n;k++) {
        point.fromArray(rest,3*k).applyQuaternion(rotation);
        pos.setXYZ(k,point.x,point.y+weight*dy,point.z+weight*dz);
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    if (!tee) {
      // The bare arm and shoulder meet on the same ring in different
      // coordinate frames. Share the lighting normal across that seam.
      const upper = biceps.geometry.attributes.normal, lower = g.attributes.normal;
      rotation.copy(arm.quaternion).invert();
      for (let i=0;i<n;i++) {
        const j = upper.count-n+i;
        point.fromBufferAttribute(upper,j).applyQuaternion(arm.quaternion);
        point.add(normal.fromBufferAttribute(lower,i)).normalize();
        lower.setXYZ(i,point.x,point.y,point.z);
        point.applyQuaternion(rotation);
        upper.setXYZ(j,point.x,point.y,point.z);
      }
    }
  };
}
