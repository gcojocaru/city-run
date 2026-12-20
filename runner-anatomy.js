// Retarget sampled MakeHuman contours to the stride rig. All distances
// here are metres. The first sample is at the back on both sides.
import { legSections, armSections, trunkSections } from './runner-sculpt.js';

// The coarse mesh is an exact subset of the reference samples. Drop
// alternate sections and rays once, retaining the height in column zero.
const coarse = rows=>rows.filter((_,i)=>i%2===0).map(row=>row.filter((_,j)=>!j || j%2));
const lightArms = coarse(armSections), lightLegs = coarse(legSections);
const lightTrunk = coarse(trunkSections);
export const limbSegments = detail=>(detail ? armSections : lightArms)[0].length-1;
export const upperArmLength = 0.292;
const bump = (x,w) => Math.exp(-((x/w)**2));
function smooth(t) {
  t = Math.min(1,Math.max(0,t));
  return t*t*(3-2*t);
}

// Changes in breadth move the joint centres. Changes in girth taper
// away from joints to keep the elbow, wrist, knee and ankle aligned.
export function proportions(build,shape = {}) {
  const width = build==='lean' ? 0.9 : build==='broad' ? 1.12 : 1;
  const adjust = key=>(shape[key] ?? 0)/100;
  const hips = width*(1+adjust('hips')), shoulderX = 0.171*(1+adjust('shoulders'));
  const clearance = 0.17*adjust('hips')+0.04*adjust('arms')+0.171-shoulderX;
  return {
    width, hips, shoulderX, spread:Math.max(0,clearance)/0.39,
    waist:adjust('waist'), chest:adjust('chest'), arms:adjust('arms'),
    thighs:adjust('thighs'), calves:adjust('calves'), definition:adjust('definition')
  };
}

// Blend between the shorts, waist, ribs and collar. Most of the extra
// chest volume goes forward, with a smaller expansion across the back.
export function torsoShape(x,y,z,fit) {
  const belt = 1-smooth((y-0.058)/0.11);
  const waist = (1-belt)*(1-smooth((y-0.155)/0.165));
  const ribs = smooth((y-0.17)/0.14)*(1-smooth((y-0.336)/0.107));
  const shoulder = smooth((y-0.254)/0.15)*(1-smooth((y-0.422)/0.066));
  const lateral = smooth((Math.abs(x)-0.064)/0.095);
  const side = (fit.hips/fit.width-1)*belt+fit.waist*waist+0.44*fit.chest*ribs;
  const reach = (fit.shoulderX-0.171)*shoulder*lateral;
  const depth = fit.waist*waist+fit.chest*ribs*(z<0 ? 1 : 0.6);
  return [x*(1+side)+Math.sign(x)*reach,z*(1+depth)];
}

// Drape over the rib cage in the unscaled trunk frame. Use the original
// pattern coordinates so the landmarks travel with the chest and waist.
// A soft build fills the waist and smooths the muscle boundaries.
export function torsoSurface(x,y,z,fit) {
  const [px,pz] = torsoShape(x,y,z,fit);
  const fade = smooth((y-0.061)/0.052)*smooth((0.483-y)/0.068);
  if (!fade) return [px,pz,1];
  const a = Math.abs(x), angle = z/Math.max(0.001,Math.hypot(x,z));
  const front = Math.max(0,-angle), back = Math.max(0,angle);
  const pad = (u,v,w,h)=>bump(a-u,w)*bump(y-v,h);
  const { definition } = fit, relief = 1+0.69*definition;
  const soft = Math.max(0,-definition);
  const waist = bump(y-0.17,0.087);
  const belly = pad(0,0.155,0.106,0.089);
  const flank = pad(0.121,0.222,0.039,0.093);
  // The lower pectoral margin turns up towards the armpit.
  const edge = 0.292+2.9*(a-0.06)**2;
  const pectoral = pad(0.082,edge+0.047,0.073,0.068);
  const fold = pad(0.085,edge-0.008,0.065,0.019);
  const sternum = pad(0,0.366,0.023,0.084);
  const armpit = pad(0.17,0.305,0.032,0.065);
  const blade = pad(0.098,0.366,0.054,0.071);
  const spine = pad(0,0.361,0.028,0.106);
  const lat = pad(0.14,0.297,0.047,0.086);
  const chest = 0.005*pectoral+relief*(0.009*pectoral-0.003*fold-0.002*sternum+0.004*flank);
  const rear = 0.011*blade-0.007*spine+0.009*lat;
  const depth = back*(rear*relief-0.011*waist)-front*(chest+(0.005+0.018*soft)*belly);
  const side = (0.012*soft-0.005)*waist+0.005*lat*relief-0.007*armpit;
  const light = front*(0.086*pectoral-0.139*fold-0.063*sternum)+back*(0.055*blade-0.095*spine);
  return [px+fade*side*x/0.17,pz+fade*depth,1+fade*(relief*light-0.51*armpit)];
}

export function armGirth(y,arms) {
  const upper = smooth((y-0.014)/0.069)*(1-smooth((y-0.19)/0.105));
  const lower = smooth((-y-0.015)/0.056)*smooth((y+0.19)/0.103);
  return 1+arms*(upper+0.66*lower);
}

// Sample the torso between adjacent levels and around the rib cage.
// Ease into the existing hem and shoulder pattern at the two ends.
export function torsoFit(x,y,z,width,detail = false) {
  if (y<=0.06 || y>=0.38) return 1;
  const sections = detail ? trunkSections : lightTrunk;
  const half = sections[0].length-2;
  const row = (y-0.06)*(sections.length-1)/0.32, j = Math.min(sections.length-2,Math.floor(row));
  const angle = Math.atan2(Math.abs(x),z)*half/Math.PI, k = Math.min(half-1,Math.floor(angle));
  function radius(section) {
    return section[k+1]+(angle-k)*(section[k+2]-section[k+1]);
  }
  const lo = radius(sections[j]);
  const body = 0.0001*(lo+(row-j)*(radius(sections[j+1])-lo));
  const ease = smooth((y-0.06)/0.068)*smooth((0.38-y)/0.09);
  // Let the builds differ through the rib cage, leaving the belt and
  // collar attached. Width is already applied along X by the torso.
  const chest = (width-1)*0.048*bump(y-0.295,0.085);
  return 1+0.78*ease*((body+0.008+chest)/Math.hypot(x,z)-1);
}

export function armProfile(width,detail = false) {
  return (detail ? armSections : lightArms).map(([mm,...section])=>{
    const y = mm/1000;
    const wrist = smooth((-y-0.143)/0.092), cap = smooth((y-0.122)/0.068);
    const elbow = bump(y,0.037);
    const muscle = bump(y-0.103,0.06)+0.45*bump(y+0.084,0.062);
    const size = 1-0.075*elbow+0.06*bump(y+0.106,0.06)+0.083*muscle+(width-1)*0.92*muscle;
    return [y,...section.map((sample,i)=>{
      const a = 2*Math.PI*i/section.length, x = Math.sin(a), z = Math.cos(a);
      // Match the palm and the shared ring at the shoulder.
      const cuff = Math.hypot(x*0.023,z*0.028);
      const shoulder = Math.hypot(x*0.043,z*0.055);
      const r = 0.0001*sample*size;
      return r+(cuff-r)*wrist+(shoulder-r)*cap;
    })];
  });
}

// Along the spine each pair of neighbours overlaps. Leave the whole
// bib on the ribs, including the rows interpolated by the corner pins.
export function trunkWeights(x,y,z) {
  const hips = 1-smooth((y-0.06)/0.085);
  const ribs = smooth((y-0.105)/0.095);
  const neck = smooth((y-0.49)/0.086);
  const shoulder = smooth((Math.abs(x)-0.05)/0.113)*smooth((y-0.35)/0.08)*(1-neck);
  const blade = shoulder*smooth((z+0.012)/0.082);
  return { hips, lumbar:1-hips-ribs, ribs:ribs-neck-shoulder, neck,
    clavicle:shoulder-blade, blade };
}

// The crease follows the two bones for longer than the bony outer
// point. Positive depth is inside the bend, opposite for elbow and knee.
export function jointWeights(y,depth,reach,radius) {
  const inside = smooth((depth+0.38*radius)/radius);
  const t = Math.min(1,Math.abs(y)/reach);
  const crease = inside*(1-t)*(1-t*t);
  const cap = (1-inside)*(1-smooth(Math.abs(y)/(1.33*radius)));
  return [1-crease-cap,cap,crease,0];
}

// Deltas in the straight arm's frame. The muscle belly shortens towards
// the shoulder on flexion. Keep the cuff, elbow tip and wrist fixed.
export function armMuscles(y,outside,front) {
  const taper = smooth((0.19-y)/0.053)*smooth((y+0.194)/0.067);
  const upper = taper*smooth(y/0.047), lower = taper*smooth(-y/0.048);
  const biceps = upper*bump(y-0.115,0.05)*Math.max(0,front)**2;
  const triceps = upper*bump(y-0.12,0.062)*Math.max(0,-front)**2;
  const side = upper*bump(y-0.078,0.046)*Math.max(0,outside)**3;
  const forearm = lower*bump(y+0.08,0.058)*Math.max(0,0.8*outside+0.6*front)**4;
  return {
    flex:[0.003*side+0.004*outside*biceps,0.008*biceps,-0.008*biceps-0.0015*triceps],
    extend:[0.004*outside*triceps,0,0.005*triceps],
    grip:[0.003*forearm,0,-0.002*forearm]
  };
}

// The heel cord trails the ankle, the inside head of the calf ends
// lower, and the inner quadriceps tapers beside the patella.
export function legProfile(side,width,{ thighs=0,calves=0,hips=width,definition=0 } = {},detail = false) {
  const relief = 1+0.65*definition;
  const rest = [], flexed = [], folded = [], colours = [], weights = [];
  const tension = detail ? { quad:[],calf:[],hamstring:[] } : null;
  const n = limbSegments(detail);
  const rows = [[-445,...Array(n).fill(290)],...(detail ? legSections : lightLegs),[343,...Array(n).fill(0)]];
  for (const [mm,...section] of rows) {
    const y = mm/1000, knee = bump(y,0.057);
    const cuff = smooth((y-0.204)/0.106), sock = smooth((-y-0.303)/0.069);
    const calf = bump(y+0.15,0.082), thigh = bump(y-0.17,0.102);
    for (let i=0;i<n;i++) {
      const a = 2*Math.PI*i/section.length, x = Math.sin(a), z = Math.cos(a);
      const lateral = side*x, front = Math.max(0,-z), back = Math.max(0,z);
      const sample = section[(i*side+n)%n]*0.0001;
      // A broader build adds more muscle than bone at the joint.
      const girth = width+(width-1)*(0.33*calf+0.25*thigh-0.58*knee);
      const upper = smooth((y-0.025)/0.11);
      // Leave room for the opposite leg at the inner thigh, even with
      // a narrow pelvis and the fullest thigh setting.
      const clearance = smooth(-lateral)*smooth((y-0.13)/0.1);
      const mass = thighs*upper+calves*smooth((-y-0.04)/0.094)*smooth((y+0.342)/0.137);
      const size = girth*(1+mass*(1-clearance)+(hips/width-1)*clearance);
      const radius = sample*(1-0.042*knee-0.082*cuff)*(1-sock)*size+0.029*sock*width;
      // Two calf heads converge into the Achilles. The inner belly
      // descends farther, with a shallow valley between the heads.
      const head = bump(y+0.151-0.039*lateral,0.064)*back*(1-0.46*bump(lateral,0.22));
      const tibia = bump(y+0.145,0.11)*bump(lateral-0.52,0.34)*front;
      const notch = bump(y+0.041,0.023)*lateral**4;
      const soleus = bump(y+0.235,0.075)*Math.max(0,-lateral);
      const cord = bump(y+0.303,0.055)*back**7;
      const shin = bump(y+0.183,0.126)*front**10;
      const patella = bump(y-0.008,0.027)*front**6;
      const tendon = bump(y+0.034,0.021)*front**10;
      const condyle = bump(y-0.005,0.025)*lateral**6;
      // Patellar margins turn into the tendon. The sartorius crosses
      // obliquely from the outer thigh towards the inside of the knee.
      const margin = bump(Math.abs(lateral)-0.47,0.18)*front*bump(y-0.005,0.032);
      const strap = bump(lateral-4.9*(y-0.204),0.19)*front*bump(y-0.157,0.088);
      const cleft = bump(lateral+0.12,0.19)*back*bump(y+0.117,0.051);
      const crease = bump(y,0.016)*back**2;
      const quad = thigh*front;
      const inner = bump(y-0.078,0.049)*bump(lateral+0.7,0.4)*front;
      const hamstring = bump(y-0.205,0.091)*back;
      const ridge = bump(lateral-0.57,0.38)*quad;
      const outer = Math.max(0,lateral)*bump(y-0.171,0.094);
      const dx = (0.003*condyle-0.002*notch)*lateral+relief*(0.004*outer-0.012*inner
        -0.003*soleus+0.009*head*lateral+0.003*tibia);
      const dz = 0.016*calf+0.006*cord-0.004*shin-0.009*patella-0.002*tendon-0.005*crease
        -0.006*thigh+relief*(0.009*head-0.009*inner-0.008*ridge+0.006*hamstring-0.003*tibia+0.0022*margin-0.0024*strap-0.0035*cleft);
      const skin = smooth((y+0.445)/0.08)*smooth((0.343-y)/0.023);
      const px = x*radius+side*dx*skin, pz = z*radius+dz*skin;
      rest.push(px,y,pz);
      flexed.push(px+x*skin*(0.0035*head+0.003*quad),y,
        pz+skin*(0.004*head-0.004*quad-0.002*inner));
      if (tension) {
        const strength = skin*(1+0.32*definition);
        tension.quad.push(px+x*strength*0.004*quad,y+0.003*strength*quad,
          pz-strength*(0.005*quad+0.003*inner));
        tension.calf.push(px+x*strength*0.004*head,y+0.005*strength*head,
          pz+strength*(0.006*head+0.002*soleus));
        tension.hamstring.push(px+x*strength*0.003*hamstring,y,pz+0.005*strength*hamstring);
      }
      const shade = 1-0.22*cuff-0.18*sock-0.17*thigh*Math.max(0,-lateral)
        -0.18*knee+0.29*patella+0.14*condyle-0.2*crease+0.1*shin-0.08*notch
        +relief*(0.21*inner+0.15*ridge-0.1*soleus+0.1*head+0.07*tibia-0.12*quad-0.13*margin+0.085*strap-0.11*cleft);
      colours.push(shade,1.23*shade-0.23,1.36*shade-0.36);
      const bind = jointWeights(y,pz,0.19,0.052);
      weights.push(...bind);
      // At full heel lift the calf meets the hamstrings. In the plane
      // bisecting the knee the remaining clearance on either side is
      // |y| cos(half) - z sin(half) * rigidWeight. Limit the depth and
      // displace the soft tissue sideways where those surfaces meet.
      const limit = bind[0] ? 0.395*Math.abs(y)/bind[0] : Infinity;
      const contact = Math.max(0,pz-limit);
      folded.push(px+0.48*x*contact,y,pz-contact);
    }
  }
  return { rest, flexed, folded, tension, colours, weights, segments:n };
}

// The medial ends of the clavicles flank the sternum. Their shafts
// rise, flatten, then turn down towards the tips of the shoulders.
// Sample after draping the neckline so the bones stay in body space.
export function collarSurface(x,h,front,definition,skin) {
  const a = Math.abs(x), relief = 1+0.57*definition;
  const level = 0.438+0.017*smooth((a-0.006)/0.068)-0.019*smooth((a-0.085)/0.077);
  const shaft = smooth((a-0.003)/0.012)*smooth((0.152-a)/0.046);
  const bone = shaft*bump(h-level,0.0075);
  const hollow = shaft*bump(h-level-0.014,0.012);
  const notch = bump(x,0.011)*bump(h-0.443,0.014);
  // The two heads of the sternocleidomastoid meet below the ear.
  const rise = smooth((h-0.436)/0.024)*smooth((0.569-h)/0.041);
  const band = a-0.011-0.36*(h-0.442);
  const tendon = rise*(bump(band,0.008)+0.52*bump(band-0.015*smooth((0.52-h)/0.078),0.009));
  const throat = bump(x,0.013)*bump(h-0.499,0.015);
  const reliefAtFront = relief*front*(skin ? 1 : 0.27);
  const depth = reliefAtFront*(0.006*tendon+0.006*bone+0.003*throat-0.003*hollow-0.005*notch);
  const tone = reliefAtFront*(0.14*tendon+0.2*bone-0.15*hollow-0.23*notch);
  return [depth,tone];
}

// The middle head of the deltoid wraps the outer arm. The anterior
// and posterior heads take turns shortening during the arm swing.
export function deltoid(x,y,z,definition) {
  const relief = 1+0.62*definition;
  const lateral = smooth((x+0.012)/0.054);
  const height = smooth((y-0.127)/0.102)*smooth((0.342-y)/0.081);
  const middle = height*lateral*bump(z+0.006,0.029);
  const edge = lateral*bump(y-0.153-1.45*Math.abs(z),0.021)*smooth((0.3-y)/0.064);
  const fan = height*smooth((x+0.028)/0.061);
  const front = fan*bump(z+0.05,0.026), back = fan*bump(z-0.049,0.027);
  const groove = height*bump(x+0.009,0.014)*smooth((-z-0.023)/0.033);
  return {
    dx:relief*(0.004*middle-0.0025*edge+0.002*(front+back)),
    dz:relief*(0.004*(back-front)+0.003*groove),
    shade:1+relief*(0.15*middle-0.18*edge+0.1*(front+back)-0.2*groove),
    forward:[0.0025*front,0.005*front,-0.005*front],
    backward:[0.002*back,0.004*back,0.0045*back]
  };
}
