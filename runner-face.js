// Signed slider values are relative to the original sculpt. Each preset
// fills in the same twelve controls that are available for fine tuning.
export const FACE_GROUPS = {
  shape:{ length:'Face length', cheeks:'Cheekbones', jaw:'Jaw width', chin:'Chin depth' },
  eyes:{ spacing:'Eye spacing', size:'Eye size', tilt:'Eye tilt', brow:'Brow height' },
  features:{ noseWidth:'Nose width', noseDepth:'Nose depth', mouth:'Mouth width', lips:'Lip fullness' }
};
export const FACE_PRESETS = {
  classic:{},
  oval:{ length:72, cheeks:-28, jaw:-48, chin:18, spacing:-15, size:22, tilt:14, brow:35,
    noseWidth:-32, noseDepth:28, mouth:-20, lips:18 },
  round:{ length:-82, cheeks:80, jaw:32, chin:-48, spacing:46, size:48, tilt:-12, brow:18,
    noseWidth:52, noseDepth:-55, mouth:18, lips:50 },
  square:{ length:8, cheeks:26, jaw:95, chin:72, spacing:12, size:-24, tilt:-28, brow:-44,
    noseWidth:40, noseDepth:44, mouth:60, lips:-30 },
  heart:{ length:-20, cheeks:65, jaw:-92, chin:36, spacing:32, size:30, tilt:65, brow:58,
    noseWidth:-46, noseDepth:-18, mouth:32, lips:74 }
};

// Surface detail is independent of the face proportions and skin tone.
export const COMPLEXIONS = {
  natural:{ pores:48, freckles:28, lines:32, shine:38 },
  smooth:{ pores:16, freckles:5, lines:9, shine:30 },
  freckled:{ pores:38, freckles:88, lines:24, shine:42 },
  weathered:{ pores:78, freckles:49, lines:86, shine:26 }
};

export function readComplexion(raw) {
  const result = { ...COMPLEXIONS.natural };
  for (const key of Object.keys(result)) {
    const value = raw?.[key];
    if (Number.isFinite(value)) result[key] = Math.max(0,Math.min(100,Math.round(value)));
  }
  return result;
}

// Inner iris, main colour and outer ring, shared by both detail levels.
export const IRIS = {
  brown:['#7b5331','#66432b','#281d1d'],
  hazel:['#a37639','#817039','#403628'],
  green:['#99934f','#568068','#213d37'],
  blue:['#89b4c2','#487fa6','#1e3449'],
  grey:['#a2b0aa','#768a98','#343f4e']
};

const keys = Object.values(FACE_GROUPS).flatMap(Object.keys);
export function readFace(raw) {
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) raw = {};
  const preset = typeof raw.preset==='string' && Object.hasOwn(FACE_PRESETS,raw.preset) ? raw.preset : 'classic';
  const face = { preset };
  for (const key of keys) {
    const x = raw[key];
    face[key] = Number.isFinite(x) ? Math.round(Math.max(-100,Math.min(100,x))) || 0 : FACE_PRESETS[preset][key] ?? 0;
  }
  return face;
}

function smooth(x,lo,hi) {
  const t = Math.min(1,Math.max(0,(x-lo)/(hi-lo)));
  return t*t*(3-2*t);
}

// Sculpt the pinna on a unit sphere with +X facing out, +Z towards
// the back of the head. Return millimetres from eye level and linear
// pigment multipliers so the cartilage keeps the runner's skin tone.
export function earPoint(x,y,z) {
  const outer = smooth(x,0,0.56);
  const bump = (cy,cz,h,w)=>Math.exp(-(((y-cy)/h)**2+((z-cz)/w)**2));
  // The helix rolls inwards over a narrow groove. Its front end
  // turns into the crus, which divides the upper and lower hollows.
  const r = Math.hypot(y-0.035,(z-0.04)*0.95);
  const curl = smooth(y,-0.84,-0.37)*smooth(0.9*z+y,-0.85,-0.33);
  const rim = curl*Math.exp(-(((r-0.8)/0.116)**2));
  const groove = curl*Math.exp(-(((r-0.625)/0.091)**2));
  const crus = bump(0.07-0.21*z,-0.42,0.084,0.37);
  const upper = bump(0.3,-0.27,0.19,0.36);
  const bowl = bump(-0.15,-0.16,0.32,0.42);
  // The antihelix rises from the lobe, then forks around the fossa.
  const arch = bump(-0.074,0.395-1.08*(y+0.02)**2,0.45,0.137);
  const fork = bump(0.38,0.56-0.84*y,0.24,0.14)+bump(0.19+0.24*z,0.08,0.091,0.31);
  const fossa = bump(0.44,0.01,0.14,0.16);
  const tragus = bump(-0.16,-0.565,0.153,0.18);
  const antitragus = bump(-0.42,-0.018,0.105,0.2);
  const canal = bump(-0.177,-0.303,0.135,0.159);
  const notch = bump(-0.39,-0.34,0.14,0.18);
  const lobe = bump(-0.74,-0.135,0.23,0.48);
  const fold = 5.2*rim-2.1*groove+3.6*crus-2*upper-4*bowl+4.1*arch+2.9*fork
    -1.6*fossa+5.2*tragus+3.3*antitragus-1.35*canal-1.7*notch+1.4*lobe;
  const shade = outer*(0.33*groove+0.23*upper+0.4*bowl+0.17*fossa+0.56*canal+0.21*notch);
  const tone = 1-shade+outer*(0.085*rim+0.07*arch+0.11*tragus);
  const warmth = 0.072+0.28*shade+0.06*lobe;
  return [75+9*x+outer*fold+5.2*z+2*y,31*y-13,
    17*z*(1+0.19*y)+5.7*y-2-1.8*lobe,tone,tone*(1-warmth),tone*(0.98-warmth)];
}

// Millimetres forward of the face. The bridge widens above the tip.
// A shallow groove separates each rounded wing from the cheek.
export function noseRelief(x,y) {
  const a = Math.abs(x);
  const bump = (cx,cy,w,h)=>Math.exp(-(((a-cx)/w)**2+((y-cy)/h)**2));
  const bridge = 10.8*bump(0,-10,10.8,29)+3.3*bump(0,-21,8.8,13);
  const tip = 15.7*bump(0,-30,10.8,9.8)+1.25*bump(3.8,-31,5.1,6);
  const wing = 9.6*bump(12.3,-34.6,6.3,6.6)+1.5*bump(12,-36,5.4,3.2);
  const crease = 2.25*bump(18.7-0.085*(y+34)**2,-34,2.9,5.8)+1.2*bump(11,-28,4,5);
  const septum = 6.1*bump(0,-38.2,3.5,5.3);
  return bridge+tip+wing+septum-crease;
}

// Tuck the skin up and back under the rim. The opening slopes down
// towards the cheek and narrows where it meets the septum.
export function nostrilOffset(x,y) {
  if (Math.abs(x)>28 || Math.abs(y+39)>14) return [0,0];
  const u = Math.abs(x)-9;
  const v = y+38.9+0.105*u-0.036*u*u;
  const r2 = (u/4.25)**2+(v/2.25)**2;
  const weight = Math.exp(-1.12*r2);
  return [0.69*weight,2.55*weight];
}

// Lip contact in millimetres from eye level, positive Y up.
export function lipLine(x) {
  return -59.55-1.28*Math.exp(-((x/6.3)**2))+0.55*Math.exp(-(((Math.abs(x)-10)/6)**2))
    +0.43*Math.sin(x/13);
}

// Hinge the mandible below the ears. The lower lip follows the chin,
// while the upper lip lifts and the corners stay joined in the cheek.
export function jawMotion(x,y,z,lower) {
  const a = Math.abs(x), seam = lipLine(x), line = y-seam;
  const opening = 1-smooth(a,9,23.5);
  const lip = opening*Math.exp(-((line/12)**2));
  const jaw = smooth(-y,43,79)*(1-lip)+lower*lip;
  const angle = 0.071*jaw, sn = Math.sin(angle), cs = Math.cos(angle)-1;
  const corner = Math.exp(-(((a-22)/8)**2+((y+60)/10)**2));
  const cheek = Math.exp(-(((a-40)/15)**2+((y+39)/19)**2));
  const dx = Math.sign(x)*(0.87*corner-0.86*cheek);
  const roll = (lower ? 0.8 : 0.52)*(-59.7-seam)+(lower ? 0 : 1.14);
  const dy = (y+18)*cs+(z+4)*sn+lip*roll+0.21*corner+1.4*cheek;
  const dz = (z+4)*cs-(y+18)*sn+1.1*corner+1.6*cheek-0.7*lip;
  return [dx,dy,dz];
}

// Apply the same deformation to the skin, eyeballs and eyelid rims in
// their original coordinates. UVs stay on the same vertices. Work in mm
// relative to eye level, with the nose pointing along negative Z.
export function sculptFace(source,out,face) {
  if (keys.every(key=>face[key]===0)) {
    if (source!==out) out.set(source);
    return;
  }
  for (let i=0;i<source.length;i+=3) {
    const x = source[i]*1000, y = source[i+1]*1000, z = source[i+2]*1000;
    const a = Math.abs(x), side = Math.sign(x);
    // Leave the scalp and the join to the ears in place.
    const front = smooth(-z,0,62);
    const lower = smooth(-y,23,107)*(1-smooth(z,0,36));
    const jaw = smooth(-y,15,76)*(1-smooth(-y,77,115))*(1-smooth(z,0,26));
    const cheek = (1-smooth(Math.abs(y+23),0,34))*smooth(a,22,59)*smooth(-z,3,47);
    let dx = a*0.0016*face.jaw*jaw+0.081*face.cheeks*cheek;
    let dy = -0.11*face.length*lower;
    let dz = -0.04*face.cheeks*cheek-0.07*face.chin*front*smooth(-y,68,95);

    if (front>0) {
      const orbit = smooth(a,0,17)*(1-smooth(a,47,68))*(1-smooth(Math.abs(y),6,24))*front;
      const brow = (1-smooth(Math.abs(y-16),2,13))*smooth(a,3,18)*(1-smooth(a,46,64))*front;
      const shift = orbit*(0.039*face.spacing+0.0013*face.size*(a-32));
      dx += shift;
      dy += orbit*(0.0013*face.size*y+0.0015*face.tilt*(a-32))+0.046*face.brow*brow;
      // The outer socket recedes as it wraps round the head.
      dz += 0.42*shift;

      const nose = (1-smooth(a,12,32))*(1-smooth(Math.abs(y+29),6,24))*front;
      dx += a*0.0026*face.noseWidth*nose;
      dz -= 0.065*face.noseDepth*nose*(1-smooth(a,0,16));

      const lip = (1-smooth(a,22,46))*(1-smooth(Math.abs(y+60),6,20))*front;
      dx += a*0.0021*face.mouth*lip;
      dy += (y+60)*0.0028*face.lips*lip;
      dz -= 0.021*face.lips*lip;
    }
    out[i] = (x+side*dx)/1000;
    out[i+1] = (y+dy)/1000;
    out[i+2] = (z+dz)/1000;
  }
}
