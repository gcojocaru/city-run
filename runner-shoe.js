// Cross sections from toe to heel. All dimensions here are millimetres.
import * as THREE from 'three';
import { makeTex } from './canvas-texture.js';
import { ANKLE, OUTSOLE } from './runner-stride.js';

// Art direction for each pair. Width adjustments and heel extensions are
// in mm, independent of the measured stack, drop and in-game economy.
const profiles = {
  ghost18:    { waist:1, heel:0, tail:2,  collar:0, design:'wave' },
  clifton11:  { waist:5, heel:5, tail:10, collar:6, design:'fan' },
  novablast6: { waist:2, heel:4, tail:9,  collar:1, design:'cross' },
  evosl2:     { waist:-3,heel:0, tail:6,  collar:-4,design:'bars' },
  speed6:     { waist:-2,heel:1, tail:4,  collar:-2,design:'wave' },
  superblast3:{ waist:4, heel:5, tail:12, collar:3, design:'cross' },
  vaporfly4:  { waist:-6,heel:-5,tail:15, collar:-7,design:'sweep' },
  adiospro4:  { waist:-5,heel:-3,tail:10, collar:-5,design:'bars' },
  alphafly3:  { waist:-4,heel:3, tail:14, collar:-4,design:'sweep' }
};

const panels = {
  wave:'M99 122 Q183 247 114 334 L125 263 L105 296 Q143 242 99 122 Z',
  fan:'M103 102 L159 211 L144 227 Z M99 150 L154 240 L139 260 Z M97 198 L149 271 L134 295 Z',
  cross:'M105 80 Q162 266 91 367 Q132 230 105 80 Z M91 122 Q142 166 172 313 Q127 211 91 161 Z M96 258 L176 205 L171 223 L99 281 Z',
  bars:'M92 146 L173 211 L170 239 L94 175 Z M93 197 L166 255 L163 282 L94 226 Z M93 248 L157 297 L154 323 L93 277 Z',
  sweep:'M164 345 Q91 305 111 244 L155 89 L132 242 Q124 280 164 345 Z'
};

// Join matching points along the length. Keep a UV seam under the foot.
function layer(rows,outline) {
  const vertices = [], uv = [], indices = [], n = outline.length;
  for (const [z,w,base,height,extension=0] of rows) {
    for (let i=0;i<n;i++) {
      const [x,y] = outline[i], j = vertices.length/3;
      vertices.push(x*w/1000,(base+y*height)/1000,(z+Math.min(1,y*1.4)*extension)/1000);
      uv.push(i/(n-1),(z+197)/286);
      if (j>=n && i) indices.push(j-n-1,j-n,j-1,j-1,j-n,j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices); g.computeVertexNormals();
  // At each tip both sides collapse to the same edge. They have separate
  // texture coordinates but share one normal to avoid a vertical crease.
  const normal = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const offset of [0,normal.count-n]) for (let i=1;i<(n-1)/2;i++) {
    const left = offset+i, right = offset+n-1-i;
    a.fromBufferAttribute(normal,left).add(b.fromBufferAttribute(normal,right)).normalize();
    normal.setXYZ(left,a.x,a.y,a.z); normal.setXYZ(right,a.x,a.y,a.z);
  }
  return g;
}

const baseProfile = [[0,0],[0.72,0],[0.94,0.08],[1,0.22],[0.98,0.76],[0.91,1],[0,1],
  [-0.91,1],[-0.98,0.76],[-1,0.22],[-0.94,0.08],[-0.72,0],[0,0]];
const upperProfile = [[0,0],[0.85,0],[1,0.13],[0.95,0.45],[0.79,0.72],[0.49,0.91],
  [0,1],[-0.49,0.91],[-0.79,0.72],[-0.95,0.45],[-1,0.13],[-0.85,0],[0,0]];

function knit(colour,design) {
  return makeTex(512,512,ctx => {
    ctx.fillStyle = colour; ctx.fillRect(0,0,512,512);
    ctx.fillStyle = '#0003';
    for (let y=0;y<512;y+=8) for (let x=y%16;x<512;x+=12) ctx.fillRect(x,y,5,3);
    // Tongue, padded ankle opening and eye stays follow the knit itself.
    ctx.fillStyle = '#16253840';
    ctx.fill(new Path2D('M200 199 L312 199 L291 340 Q256 356 221 340 Z'));
    ctx.fillStyle = '#122037';
    ctx.beginPath(); ctx.ellipse(256,139,79,85,0,0,Math.PI*2); ctx.fill();
    for (const side of [1,-1]) {
      ctx.save();
      if (side<0) { ctx.translate(512,0); ctx.scale(-1,1); }
      ctx.fillStyle = '#14223573';
      ctx.fill(new Path2D('M60 0 L178 0 L142 69 L94 198 Z M80 436 Q137 462 222 467 L256 512 L78 512 Z'));
      ctx.fillStyle = '#0003';
      ctx.fill(new Path2D('M193 205 L211 200 L225 337 L208 348 Z'));
      ctx.fillStyle = design==='bars' || design==='fan' ? '#15263b' : '#fafaf2';
      ctx.fill(new Path2D(panels[design]));
      // Reflective heel tab and eyelets.
      ctx.fillStyle = '#f0f6f0'; ctx.fillRect(124,18,54,8);
      ctx.fillStyle = '#132332';
      for (const [z] of OUTSOLE.slice(5,10)) {
        ctx.beginPath(); ctx.arc(202,(89-z)*512/286,7,0,Math.PI*2); ctx.fill();
      }
      ctx.restore();
    }
  });
}

// Build one pair's shared geometry and materials. The foam follows the gear's
// measured stack on the flat sections and rolls up at the toe and heel.
export function shoeParts(look,ghost,{ shoes,sole,midsole,white,trim }) {
  const { heel=39,drop=8,kind='daily' } = look;
  const profile = profiles[look.shoeId] ?? profiles.ghost18;
  const tread = [], foam = [], upper = [];
  for (const [z,lift,w,h] of OUTSOLE) {
    const y = -1000*ANKLE+lift;
    const stack = heel-drop*THREE.MathUtils.smoothstep(-z,0,130);
    const thickness = stack*(z < -160 ? 1-(z+160)**2*0.00009 : 1);
    const rear = THREE.MathUtils.smoothstep(z,-20,54);
    const arch = Math.exp(-(((z+26)/38)**2));
    const width = w*(1+(arch*profile.waist+rear*profile.heel)/46);
    const extension = profile.tail*THREE.MathUtils.smoothstep(z,52,89);
    tread.push([z,width*0.97,y,5]);
    foam.push([z,width,y+3,thickness-3,extension]);
    upper.push([z,Math.min(width*0.94,w*0.9),y+thickness-3,h+3+profile.collar*rear*w/46]);
  }
  if (!ghost) {
    const colour = '#'+shoes.color.getHexString();
    shoes.map = knit(colour,profile.design); shoes.color.set('#fff');
    // A coloured wedge follows the flared foam instead of intersecting it.
    midsole.map = makeTex(256,512,ctx => {
      ctx.fillStyle = '#fff'; ctx.fillRect(0,0,256,512);
      for (let side=0;side<2;side++) {
        ctx.fillStyle = kind==='super' ? '#19293c' : colour;
        ctx.fill(new Path2D('M54 0 L115 0 L81 256 L74 182 L74 328 Z'));
        ctx.fillStyle = kind==='super' ? '#'+trim.color.getHexString() : '#ffffff85';
        ctx.fill(new Path2D('M60 0 L73 0 L66 119 Z'));
        ctx.translate(256,0); ctx.scale(-1,1);
      }
    });
    sole = sole.clone();
    sole.map = makeTex(128,256,ctx => {
      ctx.fillStyle='#fff'; ctx.fillRect(0,0,128,256);
      ctx.fillStyle='#333'; ctx.fillRect(0,92,128,38);
      for (let i=0;i<256;i+=16) ctx.fillRect(0,i,128,4);
      ctx.fillRect(0,0,4,256); ctx.fillRect(124,0,4,256);
    });
  }
  const parts = [[layer(tread,baseProfile),sole],[layer(foam,baseProfile),midsole],[layer(upper,upperProfile),shoes]];
  if (ghost) return parts;
  for (const [,material] of parts) material.map.wrapT = THREE.ClampToEdgeWrapping;
  // Follow the rise of the instep, keeping both ends of each lace in the knit.
  const laces = [];
  function eyelet([z,w,y,h],side) {
    return new THREE.Vector3(side*0.57*w,y+0.85*h,z);
  }
  for (let j=6;j<=9;j++) {
    const start = upper[j-1], end = upper[j];
    for (const direction of [-1,1]) {
      const top = (start[2]+start[3]+end[2]+end[3])/2;
      const path = new THREE.CatmullRomCurve3([
        eyelet(start,direction),
        new THREE.Vector3(0,top+3+direction*1.4,(start[0]+end[0])/2),
        eyelet(end,-direction)
      ]);
      const tube = new THREE.TubeGeometry(path,8,2.1,5).toNonIndexed();
      laces.push(...tube.attributes.position.array);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(laces,3));
  g.scale(0.001,0.001,0.001); g.computeVertexNormals();
  parts.push([g,white]);
  return parts;
}
