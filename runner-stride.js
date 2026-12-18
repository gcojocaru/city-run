// Local metres, forward along -Z. A full cycle is two steps. The body and the
// replay share the speed and cadence used to advance the phase in run-session.
import { strideRate } from './run-session.js';

const TAU = 2*Math.PI;
const LEG = 0.89;
export const ANKLE = 0.096;
// Toe to heel in mm. Each station gives Z, sole lift, half width and upper
// height. The stride and rendered shoe share the same ground-facing edge.
export const OUTSOLE = [
  [-197,22,0,2],[-192,20,23,10],[-179,13,42,18],[-160,6,54,24],[-136,1,60,29],
  [-114,0,60,34],[-95,0,56,43],[-76,1,52,55],[-56,3,48,67],[-36,4,46,81],
  [-15,3,46,78],[6,1,47,71],[28,0,49,70],[46,0,49,78],[62,1,46,87],
  [75,4,38,71],[84,9,24,32],[89,13,0,6]
];
function pivotHeight(roll) {
  if (!roll) return ANKLE;
  const c = Math.cos(roll), s = Math.sin(roll);
  let height = 0;
  for (const [z,lift] of OUTSOLE) height = Math.max(height,(ANKLE-lift/1000)*c-z/1000*s);
  return height;
}

// Bend a continuous sleeve of skin around a knee or elbow. Work in the
// plane bisecting the bones. Beyond the tangent points each end is rigid.
// The outside rolls around the joint while the inside rounds into a fold.
// radius sets the bend of the centre line in metres, with Y along the bone.
export function bendSkin(rest,out,upper,lower,radius,shift = 0) {
  const axis = (upper+lower)/2, half = (upper-lower)/2;
  const c = Math.cos(axis), s = Math.sin(axis), direction = Math.sign(half) || 1;
  const cos = Math.cos(half), sin = Math.abs(Math.sin(half));
  const reach = radius*8, tangent = radius*sin/cos;
  const rigid = Math.max(reach,tangent);
  const upperCos = Math.cos(upper), upperSin = Math.sin(upper);
  const lowerCos = Math.cos(lower), lowerSin = Math.sin(lower);
  // Reuse the rotation and compression across each ring at the joint.
  let lastY, rigidY, rigidZ, alongZ, acrossZ, fold, compression;
  for (let k=0;k<rest.length;k+=3) {
    const y = rest[k+1], z = rest[k+2];
    out[k] = rest[k]+shift*y;
    // The palm turns about the wrist before this step. Its vertices and
    // the other rigid ends only need their bone rotation.
    if (Math.abs(y)>=rigid) {
      const ca = y>0 ? upperCos : lowerCos, sa = y>0 ? upperSin : lowerSin;
      out[k+1] = y*ca-z*sa;
      out[k+2] = y*sa+z*ca;
      continue;
    }
    const depth = direction*z;
    if (y!==lastY) {
      lastY = y;
      if (Math.abs(y)<tangent) {
        const arc = Math.abs(half)*y/tangent;
        alongZ = -Math.sin(arc); acrossZ = Math.cos(arc);
        rigidY = -radius*alongZ; rigidZ = radius*(1/cos-acrossZ);
      } else {
        alongZ = -Math.sign(y)*sin; acrossZ = cos;
        rigidY = y*cos; rigidZ = Math.abs(y)*sin;
      }
      const t = Math.max(-1,Math.min(1,y/reach));
      fold = t*(1+Math.abs(t)*(1-Math.abs(t)));
      compression = cos+(1-Math.abs(fold))*sin*sin/cos;
    }
    // Compress the inside along each bone, keeping the surface at its
    // original distance from the bone. Both sides meet on the bisector
    // at depth / cos(half), then ease back to rigid motion at reach.
    let along = y*cos-depth*sin*fold;
    let across = Math.abs(y)*sin+depth*compression;
    const roll = Math.min(1,sin*2)*Math.min(1,Math.max(0,0.68-depth/(2*radius)));
    along += roll*(rigidY+depth*alongZ-along);
    across += roll*(rigidZ+depth*acrossZ-across);
    out[k+1] = along*c-direction*across*s;
    out[k+2] = along*s+direction*across*c;
  }
}

// Let each clavicle carry its strap or sleeve. The collar stays against
// the neck and the centre of the chest stays still under the pinned bib.
// Cache the displacement weights and their slopes in the resting pose.
export function shoulderMotion(positions,normals) {
  const points = [];
  const smooth = t => t*t*(3-2*t);
  for (let i=0;i<positions.length;i+=3) {
    const x = positions[i], y = positions[i+1], z = positions[i+2];
    if (Math.abs(x)<=0.055 || y<=0.35) continue;
    const u = Math.min(1,(Math.abs(x)-0.055)/0.11);
    const v = Math.min(1,(y-0.35)/0.085);
    const weight = smooth(u)*smooth(v);
    const dx = Math.sign(x)*6*u*(1-u)*smooth(v)/0.11;
    const dy = 6*v*(1-v)*smooth(u)/0.085;
    points.push({ i,x,y,z,weight,dx,dy,nx:normals[i],ny:normals[i+1],nz:normals[i+2] });
  }
  return (left,right) => {
    for (const p of points) {
      const { shoulderY,shoulderZ } = p.x<0 ? left : right;
      positions[p.i+1] = p.y+p.weight*shoulderY;
      positions[p.i+2] = p.z+p.weight*shoulderZ;
      // Apply the inverse transpose of the local shear so the lighting
      // follows the fabric without splitting the duplicated print seam.
      const tilt = (p.ny*shoulderY+p.nz*shoulderZ)/(1+p.dy*shoulderY);
      const x = p.nx-tilt*p.dx, y = p.ny-tilt*p.dy;
      const inv = 1/(Math.sqrt(x*x+y*y+p.nz*p.nz) || 1);
      normals[p.i] = x*inv;
      normals[p.i+1] = y*inv;
      normals[p.i+2] = p.nz*inv;
    }
  };
}

// One breath every four footfalls. Inhale into the rib cage and part
// the lips a little further on the exhale. Both fade smoothly at rest.
export function runningBreath(phase,blend,sprint,worn) {
  const inhale = 0.5-0.5*Math.cos(Math.PI*phase);
  const effort = blend*Math.min(1,0.28+0.72*sprint+0.5*worn);
  return { lift:0.6*effort*inhale, expression:effort*(1-0.24*inhale) };
}

// Idle motion uses elapsed seconds. The stride clock stops when the feet
// are still. A zero time also provides the static reduced-motion pose.
export function idlePose(seconds,speed) {
  const rest = Math.max(0,1-speed/1.9);
  const breath = rest*(1-Math.cos(TAU*seconds/4.2))/2;
  // Faster lid closure than reopening, with alternating blink intervals.
  const t = seconds%8.8;
  const since = t-(t<5 ? 2.15 : 6.94);
  const blink = rest*Math.max(0,1-Math.abs(since)/(since<0 ? 0.075 : 0.125));
  return { breath,blink };
}

export function stridePose(phase,speed,scale,worn = 0,width = 1,stanceBias = 0) {
  const blend = Math.min(1,speed/1.9), sprint = Math.min(1,Math.max(0,(speed-2.5)/4));
  const rate = strideRate(speed);
  // Shorter runners and tired legs leave the ground earlier. During contact the
  // shoe travels one local stride per cycle, cancelling the runner's world speed.
  const stride = rate ? speed/(rate*scale)*Math.min(1,speed/1.25) : 0;
  const stance = Math.min(0.33,(0.61-0.09*worn)/Math.max(0.1,stride));
  const reach = stance*stride/2;
  const bounce = Math.cos(2*TAU*(phase-stance/2));
  // Settle over one leg at rest. Stagger the unloaded foot as the hip
  // drops, then blend into the symmetric gait on the first step.
  const rest = stanceBias*(1-blend)**2;
  const hip = 0.979-0.004*Math.abs(rest)-blend*(0.068+0.032*bounce+0.033*worn);
  // The pelvis leads with the advancing leg while the chest turns the
  // other way. The unloaded hip drops slightly in single-leg support.
  const support = Math.cos(TAU*(phase-stance/2));
  const pelvis = -blend*(0.10+0.055*sprint)*Math.cos(TAU*(phase+0.075));
  const tilt = -blend*(0.047+0.027*worn)*support+Math.asin(0.006*rest/(0.09*width));
  function step(offset,side) {
    const hipZ = -side*0.09*width*Math.sin(pelvis);
    const hipY = hip+side*0.09*width*Math.sin(tilt);
    const t = (phase+offset)%1;
    const swing = Math.max(0,(t-stance)/(1-stance));
    const lift = Math.sin(Math.PI*swing)**2;
    const back = Math.cos(Math.PI*swing);
    // Follow through behind the hip, then fold the leg and drive the knee forward.
    // Draw the foot back under the body before it lands. Match its
    // horizontal velocity to the stance foot at the instant of contact.
    const arc = blend*(0.13+0.06*sprint);
    const land = Math.max(0,1-(1-swing)/0.17);
    const pull = (stride*(1-stance)-arc*TAU*0.58)*(swing-1)*land**2;
    const start = Math.min(0,side*rest)*0.097;
    const z = start+(t < stance ? t*stride-reach
      : reach*back + arc*Math.sin(TAU*swing)*(1+0.42*back)+pull);
    // Roll over the toe late in stance and carry that angle into heel recovery.
    const toeOff = Math.max(0,1-(t < stance ? (stance-t)/Math.min(0.115,stance*0.48) : swing/0.36));
    const roll = blend*(0.31+0.18*sprint)*toeOff**2*(3-2*toeOff);
    // Let the toes rise as the shin swings through, then flatten the foot
    // for touchdown. The sole still rolls over its actual contact point.
    const toeUp = Math.sin(Math.PI*Math.max(0,(swing-0.63)/0.37))**2;
    const pitch = -roll-blend*lift*(0.85+0.35*sprint)*(1+0.6*back)+0.18*blend*toeUp;
    const rise = pivotHeight(roll)+blend*lift*(0.29+0.14*sprint+0.145*back)*(1-0.35*worn);
    // Limit extension before solving the two equal leg segments at the knee.
    const dz = z-hipZ;
    const limit = hipY-Math.sqrt((LEG-0.004)**2-dz*dz);
    // Ease into full extension in flight to avoid a snap at the knee.
    const ease = 0.04*blend*lift, overlap = Math.max(0,ease-Math.abs(rise-limit));
    const y = Math.max(rise,limit)+(ease ? overlap**2/(4*ease) : 0);
    const dy = y-hipY, length = Math.hypot(dy,dz);
    const bend = Math.sqrt(Math.max(0,LEG**2-length**2))/(2*length);
    const kneeZ = (hipZ+z)/2+dy*bend, kneeY = (hipY+y)/2-dz*bend;
    // The clavicle follows the upper arm. The elbow opens on the
    // backswing and folds as the hand rises towards the chest.
    const swingPhase = TAU*(t+0.108), armSwing = Math.cos(swingPhase);
    const drive = blend*armSwing*(1-0.25*worn);
    const shoulderZ = 0.022*drive;
    const shoulderY = 0.009*drive**2-0.006*drive-0.012*worn*blend;
    const arm = side*rest*0.081-0.10*(1-blend)-blend*(0.24-0.14*worn)-(0.53+0.22*sprint)*drive;
    const elbow = 0.25+blend*(1.49+0.09*sprint-0.27*Math.cos(swingPhase-0.34))*(1-0.27*worn);
    // Swing inward in front of the ribs and widen the path around the hip.
    const tBack = Math.min(1,Math.max(0,(armSwing+0.7)/1.16));
    const clearHip = tBack*tBack*(3-2*tBack)*blend;
    const armYaw = side*(0.32*blend-0.415*clearHip);
    const armSpread = side*(0.094+0.036*blend+0.057*clearHip+0.075*worn);
    return { z,y,pitch,lift:blend*lift, hipY,hipZ,kneeZ,kneeY,
      swing:armSwing,shoulderZ,shoulderY,arm,armYaw,armSpread,elbow };
  }
  // The pelvis crosses towards the planted foot at mid-stance.
  const sway = rest*0.028*width-(0.022-0.007*sprint)*blend*support;
  return { hip, blend, sprint, sway, pelvis, tilt, left:step(0,-1), right:step(0.5,1) };
}
