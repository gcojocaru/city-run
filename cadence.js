// Steps per minute. Matches self-selected stride frequency (about 158–164 at 2.4–2.9 m/s).
export const cadence = v => v>0.3 ? 120*(1.09+0.097*v) : 0;

// Stride cycles a second for the animation, shared by the runner and its ghost (two steps a cycle).
export const strideRate = v => Math.min(1,v/1.6) * cadence(Math.max(v,0.31))/120;

// Absolute samples support replays. Incremental samples integrate the
// current speed over this frame only, so changing speed cannot rewind time.
const limited = (n,max)=>Number.isFinite(n) ? Math.max(0,Math.min(max,n)) : 0;
export function motionFrame({ seconds = 0,speed = 0,phase,fatigue = 0,moisture,smile = 0,focus } = {}) {
  seconds = limited(seconds,Number.MAX_SAFE_INTEGER);
  speed = limited(speed,10);
  const cycles = Number.isFinite(phase) ? phase : seconds*strideRate(speed);
  return { seconds,speed,phase:cycles%2,fatigue:limited(fatigue,1),
    smile:limited(smile,1),focus:focus===undefined ? undefined : limited(focus,1),
    moisture:moisture===undefined ? undefined : limited(moisture,1) };
}

export function advanceMotion(frame,delta,options = {}) {
  const { speed = frame.speed,fatigue = frame.fatigue,moisture = frame.moisture,smile = frame.smile } = options;
  const focus = Object.hasOwn(options,'focus') ? options.focus : frame.focus;
  const dt = limited(delta,Number.MAX_SAFE_INTEGER);
  const pace = limited(speed,10);
  return motionFrame({ seconds:frame.seconds+dt,speed:pace,phase:frame.phase+dt*strideRate(pace),fatigue,moisture,smile,focus });
}
