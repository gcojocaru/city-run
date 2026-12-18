// Fabric prints and the soft transition between the swinging arm and the chest.
import * as THREE from 'three';
import { makeTex } from './world-kit.js';
import { paintMark } from './kit-art.js';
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

// Keep the weave separate from the colour print. The small repeating
// height map catches grazing light and filters out at race distances.
function knit() {
  const map = makeTex(64,64,ctx => {
    ctx.fillStyle = '#555'; ctx.fillRect(0,0,64,64);
    ctx.lineWidth = 1.5;
    for (let y=0;y<64;y+=4) for (let x=0;x<64;x+=4) {
      ctx.strokeStyle = y%8 ? '#eee' : '#ccc';
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+2,y+3); ctx.lineTo(x+4,y); ctx.stroke();
    }
  },false);
  map.repeat.set(24,12);
  return map;
}

function fabric(colour,brand,leg,trim,stitch,singlet) {
  const print = kitPrint(brand,colour);
  const map = makeTex(leg ? 512 : 1024,leg ? 256 : 512,(ctx,w,h) => {
    ctx.fillStyle = colour; ctx.fillRect(0,0,w,h);
    // Reinforced seams at the edges of the panels.
    const shade = ctx.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'#14233920'); shade.addColorStop(0.3,'#fff0');
    shade.addColorStop(0.86,'#fff0'); shade.addColorStop(1,'#121a2526');
    ctx.fillStyle = shade; ctx.fillRect(0,0,w,h);
    if (leg) {
      // Woven waistband, side tape, split hem and reflective stitch.
      ctx.fillStyle = '#0003'; ctx.fillRect(0,0,w,53);
      ctx.fillStyle = '#fff3'; ctx.fillRect(0,49,w,1);
      ctx.fillStyle = '#0004'; ctx.fillRect(0,236,w,2);
      ctx.fillStyle = '#ffffff18';
      for (let x=0;x<w;x+=5) ctx.fillRect(x,4,1,43);
      for (let x=0;x<w;x+=8) ctx.fillRect(x,232,5,1);
      const seam = ctx.createLinearGradient(220,0,292,0);
      seam.addColorStop(0,'transparent'); seam.addColorStop(0.42,'#0003');
      seam.addColorStop(0.48,'#fff2'); seam.addColorStop(1,'transparent');
      ctx.fillStyle = seam; ctx.fillRect(220,53,72,185);
      if (!print) return;
      ctx.fillStyle = print.ink;
      if (brand==='adidas') {
        for (const x of [233,250,267]) ctx.fillRect(x,40,10,211);
      } else if (brand==='asics') {
        ctx.fill(new Path2D('M239 251 Q295 140 260 35 Q312 133 249 251 Z'));
      } else if (brand==='nb') {
        ctx.fill(new Path2D('M214 256 L268 156 L238 256 Z M245 256 L280 174 L261 256 Z'));
      } else if (brand==='nike') {
        ctx.fill(new Path2D('M252 250 Q264 172 250 75 Q277 176 260 250 Z'));
      }
      paintMark(ctx,brand,print.ink,363,195,61,37);
      return;
    }
    // The first half faces the camera from the front. Leave the centre
    // of the chest clear for the bib and print a smaller mark at the nape.
    for (let i=0;i<2;i++) {
      ctx.save();
      if (print) ctx.fillStyle = print.ink;
      if (brand==='adidas' && singlet) {
        for (const side of [-1,1]) {
          ctx.save();
          ctx.translate(256,0); ctx.scale(side,1);
          for (let j=0;j<3;j++) {
            ctx.save();
            ctx.translate(78+10*j,0);
            ctx.fill(new Path2D('M0 0 H6 L19 94 L13 94 Z'));
            ctx.restore();
          }
          ctx.restore();
        }
      } else if (brand==='nike') {
        // Tonal, perforated side panels on a lightweight racing top.
        for (const x of [0,512]) {
          ctx.save(); ctx.translate(x,0); if (x) ctx.scale(-1,1);
          ctx.fillStyle = '#081b3225';
          ctx.fill(new Path2D('M0 115 Q135 208 75 419 L29 512 H0 Z'));
          for (let y=161;y<466;y+=7) for (let u=32+y%2*3;u<70+17*Math.sin((y-195)/70);u+=6)
            ctx.fillRect(u,y,2.5,3);
          ctx.restore();
        }
      } else if (brand==='asics') {
        // Swept lines run from the waist into the opposite side panel.
        for (let j=0;j<12;j++) {
          ctx.globalAlpha = 0.16+j*0.046;
          ctx.fill(new Path2D('M0 383 Q323 452 512 195 L512 208 Q326 453 0 387 Z'));
          ctx.translate(0,9);
        }
      } else if (brand==='nb') {
        ctx.globalAlpha = 0.9;
        ctx.fill(new Path2D('M0 225 L135 512 H96 L0 332 Z M512 225 L377 512 H416 L512 332 Z'));
        ctx.globalAlpha = 0.42;
        ctx.fill(new Path2D('M0 174 L160 512 H145 L0 209 Z M512 174 L352 512 H367 L512 209 Z'));
      }
      ctx.restore();
      if (print) {
        if (i) paintMark(ctx,brand,print.ink,256,93,52,35);
        else paintMark(ctx,brand,print.ink,185,130,58,37);
      }
      seams(ctx,trim);
      ctx.translate(512,0);
    }
  });
  return new THREE.MeshStandardMaterial({ map,roughness:0.88,bumpMap:stitch,bumpScale:0.072 });
}

// Keep the torso indexed so each point moves once per frame. Duplicate
// only the side seam, where the shirt print needs both U=0 and U=1.
function wrapPrint(chest,n) {
  const seam = n/4, count = chest.attributes.position.count, rows = count/n;
  for (const [name,attr] of Object.entries(chest.attributes)) {
    const expanded = new THREE.BufferAttribute(new Float32Array((count+rows)*3),3);
    expanded.array.set(attr.array);
    for (let j=0;j<rows;j++) expanded.copyAt(count+j,attr,j*n+seam);
    chest.setAttribute(name,expanded);
  }
  const indices = chest.index.array;
  // Each pair of triangles spans one interval of a ring.
  for (let i=0;i<indices.length;i+=6) {
    if (indices[i]%n!==seam-1) continue;
    for (let j=i;j<i+6;j++) {
      if (indices[j]%n===seam) indices[j] = count+Math.floor(indices[j]/n);
    }
  }
  const pos = chest.attributes.position, uv = [];
  for (let i=0;i<pos.count;i++) {
    // Project the chest mark from the front, blending back to the wrap
    // at the sides so narrow singlet straps cannot stretch the mark.
    const u = i>=count ? 1 : (i+n-seam)%n/n;
    const t = 1-THREE.MathUtils.smoothstep(Math.abs(u-0.25),0.115,0.22);
    const s = THREE.MathUtils.lerp(u,0.25-pos.getX(i),t);
    uv.push(s,THREE.MathUtils.clamp((pos.getY(i)-0.05)/0.45,0.005,0.995));
  }
  chest.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
}

export function dress(chest,look,ghost,shirt,shorts,weave,n) {
  // Diagonal folds gather at the waistband and fade below the bib.
  const pos = chest.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // Taper into the singlet straps outside the edges of the bib.
    if (look.top==='singlet' && y>=0.29 && y<0.408) {
      const edge = THREE.MathUtils.smoothstep(Math.abs(x),0.11,0.19);
      pos.setX(i,x-Math.sign(x)*edge*0.032*THREE.MathUtils.smoothstep(y,0.29,0.408));
    }
    if (y>=0.405) continue;
    // A few broad tension lines with narrower creases in the slack cloth.
    // Fade before the bib and across the reinforced hem.
    const a = Math.atan2(x,z);
    const gather = THREE.MathUtils.smoothstep(y,0.06,0.091)*(1-THREE.MathUtils.smoothstep(y,0.115,0.205));
    const phase = 121*y+2.6*Math.sin(2*a+0.3)+0.74*Math.cos(5*a);
    const wrinkle = Math.sin(phase)+0.45*Math.sin(phase*2+1.1)+0.45*Math.sin(168*y-6*a);
    const side = THREE.MathUtils.smoothstep(Math.abs(x),0.105,0.15);
    const tension = side*THREE.MathUtils.smoothstep(y,0.085,0.21)*(1-THREE.MathUtils.smoothstep(y,0.3,0.405));
    const pleat = Math.sin(12*a+11*y)+0.48*Math.sin(20*a-19*y);
    const rise = 0.006*Math.sin(4*a+0.4)*(1-THREE.MathUtils.smoothstep(y,0.05,0.18));
    const fold = 0.0045*gather*wrinkle+0.0035*tension*pleat;
    pos.setXYZ(i,pos.getX(i)+fold*Math.sin(a),y+rise,z+fold*Math.cos(a));
    const shade = 1+0.095*gather*wrinkle+0.065*tension*pleat-0.16*Math.exp(-(((y-0.052)/0.005)**2));
    chest.attributes.color.setXYZ(i,shade,shade,shade);
  }
  chest.computeVertexNormals();
  if (ghost) return { chest,top:shirt,legs:shorts };
  wrapPrint(chest,n);
  const stitch = weave ? knit() : null;
  const top = fabric(look.shirt,look.brand,false,look.shorts,stitch,look.top==='singlet');
  top.vertexColors = true;
  // The outside of each sleeve runs from collar to cuff. Use the same
  // material for both sides, keeping the lower edge plain for shorts trim.
  if (look.top==='tee' && look.brand==='adidas') {
    shirt.color.set('#fff');
    shirt.map = makeTex(256,256,ctx=>{
      ctx.fillStyle = look.shirt; ctx.fillRect(0,0,256,256);
      ctx.fillStyle = kitPrint(look.brand,look.shirt).ink;
      for (const x of [96,120,144]) ctx.fillRect(x,0,16,222);
    });
  }
  const legs = weave || kitPrint(look.brand,look.shorts) ? fabric(look.shorts,look.brand,true,null,stitch) : shorts;
  return { chest,top,legs };
}

// Blend the shirt from the rotating pelvis at the hem into the rib cage
// below the bib. Rotate the smooth normals too, preserving the UV seams.
export function waistMotion(torso,geometry) {
  const { position,normal } = geometry.attributes;
  const rest = position.array.slice(), normals = normal.array.slice();
  const weight = new Float32Array(position.count);
  for (let i=0;i<weight.length;i++) weight[i] = 1-THREE.MathUtils.smoothstep(position.getY(i),0.055,0.205);
  position.setUsage(THREE.DynamicDrawUsage); normal.setUsage(THREE.DynamicDrawUsage);
  const hips = new THREE.Euler(), turn = new THREE.Quaternion(), delta = new THREE.Quaternion();
  const point = new THREE.Vector3(), rotated = new THREE.Vector3();
  return (yaw,roll)=>{
    turn.setFromEuler(hips.set(0,yaw,roll));
    delta.copy(torso.quaternion).invert().multiply(turn);
    for (let i=0;i<weight.length;i++) {
      if (!weight[i]) continue;
      point.fromArray(rest,3*i);
      rotated.copy(point).multiply(torso.scale).applyQuaternion(delta).divide(torso.scale);
      point.lerp(rotated,weight[i]).toArray(position.array,3*i);
      point.fromArray(normals,3*i);
      rotated.copy(point).divide(torso.scale).applyQuaternion(delta).multiply(torso.scale);
      point.lerp(rotated,weight[i]).normalize().toArray(normal.array,3*i);
    }
    position.needsUpdate = normal.needsUpdate = true;
  };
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
  const n = 24, g = new THREE.BufferGeometry(), rest = [], indices = [], uv = [], tones = [];
  for (const [row,[inset,y,w,d,tilt]] of rows.entries()) {
    const taper = THREE.MathUtils.smoothstep(y,-0.102,-0.012);
    const allowance = tee ? 0 : 0.02-0.008*taper;
    for (let i=0;i<n;i++) {
      const a = i*2*Math.PI/n, j = rest.length/3, k = i===n-1 ? j-i : j+1;
      const r = Math.sin(a)*(w-allowance);
      const cuff = tee ? 0.014*side*Math.sin(a)*Math.max(0,(-y-0.072)/0.061) : 0;
      const cap = THREE.MathUtils.smoothstep(y,-0.102,-0.03);
      const deltoid = cap*Math.cos(tilt);
      // Three heads of the deltoid run down to a common insertion.
      const lateral = Math.max(0,side*Math.sin(a));
      const ridge = Math.cos(4*a+side*0.8*taper);
      const muscle = tee ? 0 : 0.003*deltoid*(0.45+Math.cos(2*a)-0.55*ridge);
      const outer = tee ? 0 : 0.0015*deltoid*lateral**4;
      if (!tee && !ghost) {
        const under = Math.max(0,-side*Math.sin(a));
        const shade = 1-0.5*under**2*cap+0.095*deltoid*(lateral-0.6*ridge);
        tones.push(shade,1.15*shade-0.15,1.24*shade-0.24);
      }
      const slope = Math.sin(tilt)*cap;
      // Fan the muscle into the sloping collar. Sleeves have extra room
      // over the arm and shallow folds that flatten over the shoulder.
      const fold = tee ? (1-taper)*(0.0025*Math.sin(6*a+21*y)+0.0015*Math.cos(10*a-12*y)) : 0;
      const reach = r+side*outer+fold*Math.sin(a);
      rest.push(-side*inset+reach*Math.cos(tilt),
        y+side*reach*Math.sin(tilt)+cuff+(tee ? 0.018 : 0.021)*slope,
        Math.cos(a)*(d-(tee ? 0 : 0.013)+muscle+fold));
      if (tee && !ghost) {
        const outside = side*Math.sin(a);
        const u = outside>0 ? 0.5+0.42*Math.cos(a) : (Math.cos(a)>0 ? 1 : 0);
        uv.push(u,outside<-0.1 ? 0.05 : 0.14+0.86*row/(rows.length-1));
      }
      if (j>=n) indices.push(j-n,k-n,j,j,k-n,k);
    }
  }
  const pos = new THREE.Float32BufferAttribute(rest,3);
  g.setAttribute('position',pos.setUsage(THREE.DynamicDrawUsage));
  g.setIndex(indices);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(),0.22);
  if (tee && !ghost) {
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.addGroup(0,6*n,0); g.addGroup(6*n,indices.length-6*n,1);
  }
  if (tones.length) g.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
  mesh(torso,g,tee && !ghost ? [shorts,shirt] : skin).position.copy(arm.position);
  const point = new THREE.Vector3(), normal = new THREE.Vector3(), rotation = new THREE.Quaternion();
  return (dy,dz) => {
    for (let j=0;j<rows.length;j++) {
      const weight = rows[j][5];
      const travel = 1-THREE.MathUtils.smoothstep(rows[j][0],0,0.095);
      rotation.identity().slerp(arm.quaternion,weight);
      for (let k=j*n;k<(j+1)*n;k++) {
        point.fromArray(rest,3*k).applyQuaternion(rotation);
        pos.setXYZ(k,point.x,point.y+travel*dy,point.z+travel*dz);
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
