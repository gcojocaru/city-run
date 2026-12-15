// Local metres, forward along -Z. A full cycle is two steps. The body and the
// replay share the speed and cadence used to advance the phase in run-session.
import { strideRate } from './run-session.js';

const TAU = 2*Math.PI;
const LEG = 0.89, SOLE = 0.096;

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
    const z = t < stance ? t*stride-reach
      : reach*back + blend*(0.13+0.06*sprint)*Math.sin(TAU*swing)*(1+0.42*back);
    // Roll over the toe late in stance and carry that angle into heel recovery.
    const toeOff = Math.max(0,1-(t < stance ? (stance-t)/Math.min(0.115,stance*0.48) : swing/0.36));
    const roll = blend*(0.31+0.18*sprint)*toeOff**2*(3-2*toeOff);
    const pitch = -roll-blend*lift*(0.85+0.35*sprint)*(1+0.6*back);
    const rise = 0.165*Math.sin(roll)+blend*lift*(0.30+0.14*sprint+0.16*back)*(1-0.35*worn);
    // Limit extension before solving the two equal leg segments at the knee.
    const y = Math.max(SOLE+rise,hip-Math.sqrt((LEG-0.004)**2-z*z));
    const dy = y-hip, length = Math.hypot(dy,z);
    const bend = Math.sqrt(Math.max(0,LEG**2-length**2))/(2*length);
    return { z,y,pitch,lift:blend*lift, kneeZ:z/2+dy*bend, kneeY:(hip+y)/2-z*bend,
      swing:Math.cos(TAU*(t+0.108)) };
  }
  // The pelvis crosses towards the planted foot at mid-stance.
  const sway = -0.018*blend*Math.cos(TAU*(phase-stance/2));
  return { hip, blend, sprint, sway, left:step(0), right:step(0.5) };
}
