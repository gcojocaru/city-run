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

export function stridePose(phase,speed,scale,worn = 0) {
  const blend = Math.min(1,speed/1.9), sprint = Math.min(1,Math.max(0,(speed-2.5)/4));
  const rate = strideRate(speed);
  // Shorter runners and tired legs leave the ground earlier. During contact the
  // shoe travels one local stride per cycle, cancelling the runner's world speed.
  const stride = rate ? speed/(rate*scale)*Math.min(1,speed/1.25) : 0;
  const stance = Math.min(0.33,(0.61-0.09*worn)/Math.max(0.1,stride));
  const reach = stance*stride/2;
  const bounce = Math.cos(2*TAU*(phase-stance/2));
  const hip = 0.979-blend*(0.068+0.032*bounce+0.033*worn);
  function step(offset) {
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
    const z = t < stance ? t*stride-reach
      : reach*back + arc*Math.sin(TAU*swing)*(1+0.42*back)+pull;
    // Roll over the toe late in stance and carry that angle into heel recovery.
    const toeOff = Math.max(0,1-(t < stance ? (stance-t)/Math.min(0.115,stance*0.48) : swing/0.36));
    const roll = blend*(0.31+0.18*sprint)*toeOff**2*(3-2*toeOff);
    const pitch = -roll-blend*lift*(0.85+0.35*sprint)*(1+0.6*back);
    const rise = pivotHeight(roll)+blend*lift*(0.29+0.14*sprint+0.145*back)*(1-0.35*worn);
    // Limit extension before solving the two equal leg segments at the knee.
    const y = Math.max(rise,hip-Math.sqrt((LEG-0.004)**2-z*z));
    const dy = y-hip, length = Math.hypot(dy,z);
    const bend = Math.sqrt(Math.max(0,LEG**2-length**2))/(2*length);
    // The clavicle follows the upper arm. The elbow opens on the
    // backswing and folds as the hand rises towards the chest.
    const swingPhase = TAU*(t+0.108), armSwing = Math.cos(swingPhase);
    const drive = blend*armSwing*(1-0.25*worn);
    const shoulderZ = 0.022*drive;
    const shoulderY = 0.009*drive**2-0.006*drive-0.012*worn*blend;
    const arm = -blend*(0.26-0.14*worn)-(0.53+0.22*sprint)*drive;
    const elbow = 0.12+blend*(1.73+0.06*sprint-0.21*Math.cos(swingPhase-0.34))*(1-0.27*worn);
    return { z,y,pitch,lift:blend*lift, kneeZ:z/2+dy*bend, kneeY:(hip+y)/2-z*bend,
      swing:armSwing,shoulderZ,shoulderY,arm,elbow };
  }
  // The pelvis crosses towards the planted foot at mid-stance.
  const sway = -0.018*blend*Math.cos(TAU*(phase-stance/2));
  return { hip, blend, sprint, sway, left:step(0), right:step(0.5) };
}
