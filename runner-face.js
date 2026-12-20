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
  const bridge = 11.5*bump(0,-10,10.1,29)+4.4*bump(0,-21,9.4,14);
  const tip = 14.2*bump(0,-30,10.5,10.3)+1.25*bump(3.8,-31,5.1,6);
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

// Blend the nose bridge, cheekbones, brow, eye sockets and chin into one surface.
export function faceRelief(x,y) {
  const bump = (cx,cy,w,h) => Math.exp(-(((Math.abs(x)-cx)/w)**2+((y-cy)/h)**2));
  // Set the globe inside the orbit, with raised eyelid rims beneath the brow.
  const a = Math.abs(x);
  const brow = 16-0.007*(a-31)**2;
  const orbit = -8.7*bump(32,1,24,16)+6.2*bump(32,0,15,9)
    +6.6*bump(29,brow,24,9)+1.7*bump(12,14,13,14)-4.3*bump(62,10,14,21)
    +1.35*bump(32,-6,14,3)+1.15*bump(32,5,15,2.8)-1.1*bump(32,8,16,2.2);
  // The lower rim sweeps up to the cheekbone. The cheek pad lies
  // between the tear trough and the fold running down from the nose.
  const trough = -12+0.014*(a-32)**2;
  const cheek = 8.6*bump(47,-18,22,16)+4.3*bump(30,-31,15,16)
    +1.2*bump(35,trough+3,17,2.8)-0.65*bump(44,-8,11,2)
    -1.8*bump(24,trough,15,4.6)-3.6*bump(47,-47,16,17);
  const crease = 18-0.52*(y+36)-0.009*(y+36)**2;
  const fold = -1.96*bump(crease,-47,4.7,13)+1.9*bump(crease+6,-43,7,13);
  // The masseter runs from the cheek arch to the angle of the jaw.
  const jaw = 5.2*bump(56,-61,14,23)-1.45*bump(32,-71,10,16);
  // Paired philtrum columns and a central tubercle break up the lip
  // edge. Recess the corners and roll the lower lip into the chin.
  const mouth = 8.4*bump(0,-58,34,22)
    +0.94*bump(6,-54.4,4,2.1)-0.73*bump(0,-54,3.8,2.8)
    +0.8*bump(8,-65.2,7,3.1)-0.68*bump(0,-65.8,3,2.5)+1.75*bump(4,-48,2.8,8)-0.8*bump(0,-48,2.6,6)
    + 3.7*bump(7,-56,10,3.6)+1.65*bump(0,-59,5,2.6)-1.8*bump(0,lipLine(x),20,1.85)
    + 4.45*bump(0,-64.7,17,4.2)-2.9*bump(24,-60,5,6)-0.94*bump(0,-71,15,3.6);
  const chin = 6.9*bump(0,-89,26,15)+1.9*bump(13,-87,10,12)
    -1.1*bump(0,-86,4,9)-2.6*bump(0,-74,19,5);
  // Small left/right differences soften the mirror line at the nose,
  // brow, cheeks and jaw.
  const asymmetry = Math.tanh(x/12)*(1.38*bump(43,-21,21,20)
    -0.87*bump(7,-28,9,12)+0.92*bump(24,-60,12,8)
    +0.94*bump(30,18,20,9)-1.28*bump(48,-68,19,16)+0.86*bump(13,-89,20,12));
  return orbit+cheek+fold+jaw+noseRelief(x,y)+mouth+chin+asymmetry;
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

// Relative muscle displacements in millimetres. The jaw breathes
// independently of the brow, so panting need not pump the eyebrows.
export function breathMotion(x,y,z,lower) {
  const [dx,dy,dz] = jawMotion(x,y,z,lower);
  const a = Math.abs(x);
  const nose = Math.exp(-(((a-12)/6)**2+((y+34)/6)**2));
  const fold = Math.exp(-(((a-18+0.42*(y+37))/3.4)**2+((y+46)/12)**2));
  return [dx+Math.sign(x)*1.7*nose,dy+0.78*nose,dz-0.6*nose+0.95*fold];
}

// Pull the corners up and back, rolling both lip edges together. The
// cheek rises under the lower lid and gathers beside the nose. Fade at
// the lid margin where the eye mesh takes over the movement.
export function smileMotion(x,y) {
  if (y>=-6 || y<=-100) return [0,0,0];
  const a = Math.abs(x), side = Math.sign(x);
  const pad = (u,v,w,h)=>Math.exp(-(((a-u)/w)**2+((y-v)/h)**2));
  const corner = pad(25,-58,15,16)*smooth(a,1,24);
  const lip = pad(0,-60,25,10);
  const cheek = pad(39,-31,21,23);
  const fold = pad(18-0.48*(y+37),-45,4.1,14);
  const rim = pad(37,-14,18,7);
  const weight = smooth(-y,6,19)*smooth(y,-100,-79)*(1+0.07*Math.tanh(x/18));
  return [
    weight*side*(4.4*corner+1.2*cheek+0.11*a*lip),
    weight*(5.6*corner+3*cheek+(1.05-0.15*(y+60))*lip+0.55*rim),
    weight*(3.9*corner+1.2*lip-3.1*cheek+1.25*fold-0.55*rim)
  ];
}

// A lowered brow leaves less skin between it and the upper lid.
// Reserve that space when adding the expression to the edited face.
export function browWeight(brow,focus) {
  return focus*(1-0.8*smooth(-brow,0,100));
}

// Corrugator pulls inward, procerus lowers the inner brow and gathers
// the skin over the bridge. Leave the lower face and hairline alone.
export function focusMotion(x,y) {
  if (y<=1 || y>=48) return [0,0,0];
  const a = Math.abs(x), weight = smooth(y,1,18)*(1-smooth(y,31,48));
  const pad = (u,v,w,h)=>Math.exp(-(((a-u)/w)**2+((y-v)/h)**2));
  const brow = pad(16,17,20,17), ridge = pad(9,20,4,12);
  const furrow = pad(4+0.09*(y-16),19,2.2,10);
  const temple = pad(45,13,13,12);
  return [-3.4*weight*Math.tanh(x/10)*brow,weight*(-4.65*brow+1.35*temple),
    weight*(-1.8*brow-1.12*ridge+1.18*furrow+0.7*temple)];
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
    const lower = smooth(-y,8,108)*(1-smooth(z,0,36));
    const jaw = smooth(-y,15,76)*(1-smooth(-y,77,115))*(1-smooth(z,0,26));
    const cheek = (1-smooth(Math.abs(y+23),0,34))*smooth(a,22,59)*smooth(-z,3,47);
    // Carry cheek fullness towards the nasolabial fold and vary the
    // breadth of the chin with the jaw, leaving the lip seam alone.
    const pad = smooth(a,19,36)*(1-smooth(a,43,61))*front*(1-smooth(Math.abs(y+32),2,21));
    const chin = smooth(-y,69,91)*front;
    let dx = a*(0.00155*jaw+0.00095*chin)*face.jaw+0.074*face.cheeks*cheek;
    let dy = -0.11*face.length*lower;
    let dz = -face.cheeks*(0.045*cheek+0.035*pad)-0.07*face.chin*chin;

    if (front>0) {
      const orbit = smooth(a,0,17)*(1-smooth(a,47,68))*(1-smooth(Math.abs(y),6,24))*front;
      const brow = (1-smooth(Math.abs(y-16),2,13))*smooth(a,3,18)*(1-smooth(a,46,64))*front;
      const shift = orbit*(0.039*face.spacing+0.0013*face.size*(a-32));
      dx += shift;
      dy += orbit*(0.0013*face.size*y+0.0015*face.tilt*(a-32))+0.046*face.brow*brow;
      // The outer socket recedes as it wraps round the head.
      dz += 0.42*shift+0.016*face.brow*brow;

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
