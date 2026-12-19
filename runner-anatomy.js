// Retarget sampled MakeHuman contours to the stride rig. All distances
// here are metres. The first sample is at the back on both sides.
import { legSections, armSections, trunkSections } from './runner-sculpt.js';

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
    thighs:adjust('thighs'), calves:adjust('calves')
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

export function armGirth(y,arms) {
  const upper = smooth((y-0.014)/0.069)*(1-smooth((y-0.19)/0.105));
  const lower = smooth((-y-0.015)/0.056)*smooth((y+0.19)/0.103);
  return 1+arms*(upper+0.66*lower);
}

// Sample the torso between adjacent levels and around the rib cage.
// Ease into the existing hem and shoulder pattern at the two ends.
export function torsoFit(x,y,z,width) {
  if (y<=0.06 || y>=0.38) return 1;
  const row = (y-0.06)/0.02, j = Math.floor(row);
  const angle = Math.atan2(Math.abs(x),z)*12/Math.PI, k = Math.min(11,Math.floor(angle));
  function radius(section) {
    return section[k+1]+(angle-k)*(section[k+2]-section[k+1]);
  }
  const lo = radius(trunkSections[j]);
  const body = 0.0001*(lo+(row-j)*(radius(trunkSections[j+1])-lo));
  const ease = smooth((y-0.06)/0.068)*smooth((0.38-y)/0.09);
  // Let the builds differ through the rib cage, leaving the belt and
  // collar attached. Width is already applied along X by the torso.
  const chest = (width-1)*0.048*bump(y-0.295,0.085);
  return 1+0.78*ease*((body+0.008+chest)/Math.hypot(x,z)-1);
}

export function armProfile(width) {
  return armSections.map(([mm,...section])=>{
    const y = mm/1000;
    const wrist = smooth((-y-0.143)/0.092), cap = smooth((y-0.122)/0.068);
    const elbow = bump(y,0.037);
    const muscle = bump(y-0.103,0.06)+0.45*bump(y+0.084,0.062);
    const size = 1-0.12*elbow+0.05*bump(y+0.13,0.06)+(width-1)*0.92*muscle;
    return [y,...section.map((sample,i)=>{
      const a = Math.PI*i/12, x = Math.sin(a), z = Math.cos(a);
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
export function legProfile(side,width,{ thighs=0,calves=0,hips=width } = {}) {
  const rest = [], flexed = [], folded = [], colours = [], weights = [];
  const rows = [[-445,...Array(24).fill(290)],...legSections,[343,...Array(24).fill(0)]];
  for (const [mm,...section] of rows) {
    const y = mm/1000, knee = bump(y,0.057);
    const cuff = smooth((y-0.204)/0.106), sock = smooth((-y-0.303)/0.069);
    const calf = bump(y+0.15,0.082), thigh = bump(y-0.17,0.102);
    for (let i=0;i<24;i++) {
      const a = Math.PI*i/12, x = Math.sin(a), z = Math.cos(a);
      const lateral = side*x, front = Math.max(0,-z), back = Math.max(0,z);
      const sample = section[(i*side+24)%24]*0.0001;
      // A broader build adds more muscle than bone at the joint.
      const girth = width+(width-1)*(0.33*calf+0.25*thigh-0.58*knee);
      const upper = smooth((y-0.025)/0.11);
      // Leave room for the opposite leg at the inner thigh, even with
      // a narrow pelvis and the fullest thigh setting.
      const clearance = smooth(-lateral)*smooth((y-0.13)/0.1);
      const mass = thighs*upper+calves*smooth((-y-0.04)/0.094)*smooth((y+0.342)/0.137);
      const size = girth*(1+mass*(1-clearance)+(hips/width-1)*clearance);
      const radius = sample*(1-0.12*knee-0.082*cuff)*(1-sock)*size+0.029*sock*width;
      const head = bump(y+0.16-0.026*lateral,0.068)*back;
      const soleus = bump(y+0.235,0.075)*Math.max(0,-lateral);
      const cord = bump(y+0.303,0.055)*back**7;
      const shin = bump(y+0.183,0.126)*front**10;
      const patella = bump(y-0.008,0.027)*front**6;
      const tendon = bump(y+0.034,0.021)*front**10;
      const condyle = bump(y-0.005,0.025)*lateral**6;
      const crease = bump(y,0.016)*back**2;
      const quad = thigh*front;
      const inner = bump(y-0.078,0.049)*bump(lateral+0.7,0.4)*front;
      const hamstring = bump(y-0.205,0.091)*back;
      const ridge = bump(lateral-0.57,0.38)*quad;
      const outer = Math.max(0,lateral)*bump(y-0.171,0.094);
      const dx = 0.005*outer-0.01*inner-0.005*soleus+(0.004*head+0.003*condyle)*lateral;
      const dz = 0.016*calf+0.006*head+0.006*cord-0.003*shin-0.009*patella-0.002*tendon-0.005*crease
        -0.008*thigh-0.006*inner-0.005*ridge+0.006*hamstring;
      const skin = smooth((y+0.445)/0.08)*smooth((0.343-y)/0.023);
      const px = x*radius+side*dx*skin, pz = z*radius+dz*skin;
      rest.push(px,y,pz);
      flexed.push(px+x*skin*(0.0035*head+0.003*quad),y,
        pz+skin*(0.004*head-0.004*quad-0.002*inner));
      const shade = 1-0.22*cuff-0.18*sock-0.17*thigh*Math.max(0,-lateral)
        -0.16*knee+0.24*patella+0.11*condyle-0.14*crease+0.08*shin+0.17*inner+0.12*ridge-0.09*soleus-0.07*head;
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
  return { rest, flexed, folded, colours, weights };
}
