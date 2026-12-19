// Fit the shorts in hip space. Rows run from waist to cuff. Each side
// starts as half an ellipse and closes around its own leg at the inseam.
export const inseam = 9, hem = 15, rows = hem+3;
const front = [[-0.01,-0.112],[-0.03,-0.111],[-0.053,-0.102],
  [-0.075,-0.083],[-0.093,-0.047],[-0.103,0.008]];
const back = [[-0.011,0.129],[-0.031,0.131],[-0.053,0.126],
  [-0.075,0.108],[-0.095,0.068],[-0.103,0.008]];
function smooth(x) {
  x = Math.min(1,Math.max(0,x));
  return x*x*(3-2*x);
}

export function shortsPattern(side,width,n,detail = false,shape) {
  // The hip sets the leg centre. The cuff follows the thigh with room
  // for the inseam between the legs.
  const base = shape?.width ?? width, scale = 1+(shape?.thighs ?? 0);
  const thigh = base*scale, depthScale = Math.max(base,0.97)*scale;
  const pattern = [], folds = [];
  for (let j=0;j<rows;j++) for (let i=0;i<=n;i++) {
    const a = Math.PI*i/n;
    // Both edges land exactly on the centre seam even at maximum hip roll.
    const edge = i===0 || i===n;
    const outside = edge ? 0 : Math.sin(a), depth = edge ? 0 : Math.sin(2*a);
    const along = Math.cos(a), across = -Math.cos(2*a);
    const seat = 0.171*outside;
    if (j<=3) {
      const t = j/3;
      pattern.push([width*outside*(0.134+0.037*t*(1.5-0.5*t*t)),0.084-0.075*t,
        along*(0.078+0.038*t*(1.32-0.32*t))+0.007*t,0,0,0,0]);
      continue;
    }
    const t = Math.min(1,(j-3)/(hem-3)), split = smooth(2*t);
    const seam = (along>0 ? back : front)[j-4];
    const away = smooth(outside/0.54);
    const follow = seam ? away : 1;
    // The side split rises towards the outside. Small folds run down
    // from the waistband and flatten as the cloth turns under the cuff.
    const fold = (0.0035*Math.sin(16*a+3*t)+0.002*Math.sin(26*a-4*t))*outside*Math.sin(Math.PI*t);
    const inside = Math.max(0,-across)**4;
    const length = 0.168-0.032*outside**12-0.015*inside+0.004*depth;
    const tuck = 0.009*inside*smooth((j-inseam)/5);
    // Turn the last ring back under the hem to meet the thigh. This
    // keeps the opening solid when seen from below on the forward swing.
    const turn = j===hem+2 ? 0.046 : j===hem+1 ? 0.014 : 0;
    // Keep both halves pinned to x=0 down to the fork. A slimmer
    // inner thigh only pulls the inseam apart below that shared vertex.
    const inner = width+Math.min(0,thigh-width)*smooth((j-inseam)/(hem-inseam));
    const radius = thigh+(inner-thigh)*inside;
    const x = width*(seat+(0.09-seat)*split+tuck)+radius*(0.09+fold-turn)*across*split;
    const dz = (0.102+fold-turn)*depth*depthScale;
    const h = length*t+0.026*inside*Math.sin(Math.PI*t)-0.5*turn;
    // Ease from the rounded seat to a rigid cuff. The back stays over
    // the glutes for longer, while the front follows the lifting thigh.
    const lift = smooth(t/(0.76+0.11*depth));
    // Below the fork, both ends of the ring share the same inner leg.
    const seatZ = 0.116*along*(seam ? 1 : away)+0.007+0.051*Math.max(0,depth)**2*split;
    const y = (seam ? seam[0]*(1-follow) : 0)+follow*(0.009-h)*(1-lift);
    const z = (seam ? seam[1]*(1-follow) : 0)+follow*seatZ*(1-lift);
    if (detail && !edge && j<=hem) {
      // The cloth above the lifting knee compresses in front while the
      // seat stretches. Keep the lining, centre seams and waistband fixed.
      const free = outside*follow*Math.sin(Math.PI*t)*(1-0.63*outside**10);
      const ridge = 15*t+3.8*depth+0.85*Math.sin(6*a);
      const crease = free*(0.005*Math.sin(ridge)+0.0012*Math.sin(2*ridge+0.7));
      const hemLift = 0.006*outside*t**3;
      folds.push([3*pattern.length,across,depth,crease,hemLift]);
    }
    pattern.push([x,y,z,h*lift*follow,dz*lift*follow,t*follow,smooth((j-inseam)/3)]);
  }
  return (out,angle,inset,yaw,roll,recoil = 0) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
    const hip = side*width*0.09;
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let k=0;k<pattern.length;k++) {
      const [x,y,z,h,d,drift,leg] = pattern[k];
      // The waistband rotates with the pelvis in all three axes. Ease
      // into the solved hip centre as each side splits into its own cuff.
      const offset = side*x-inset*drift;
      const across = offset*cr-y*sr;
      const beltX = across*cy+z*sy, beltY = y*cr+offset*sr, beltZ = z*cy-across*sy;
      out[3*k]   = beltX+leg*(offset-beltX);
      out[3*k+1] = beltY+leg*(y+hip*sr-beltY)-h*c-d*s;
      out[3*k+2] = beltZ+leg*(z-hip*sy-beltZ)-h*s+d*c;
    }
    for (const [i,across,depth,crease,hemLift] of folds) {
      const bunch = Math.max(0,-s*depth);
      const dr = crease*(0.42+1.15*bunch+0.26*recoil);
      const dy = hemLift*(bunch+0.55*recoil);
      out[i] += side*across*dr;
      out[i+1] += c*dy-s*depth*dr;
      out[i+2] += s*dy+c*depth*dr;
    }
  };
}
