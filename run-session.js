// Arcade effort model. Speeds in m/s, energy in percentage points, grade as rise/run.
export const EFFORTS = [
  { name:'Easy', speed:2.3, drain:-3.2 },
  { name:'Steady', speed:3.35, drain:-0.45 },
  { name:'Push', speed:4.35, drain:0.95 },
  { name:'Sprint', speed:6.4, drain:4.7 }
];

export function newRun(goal) {
  return { phase:'ready', goal, effort:1, energy:100, tired:false, distance:0, time:0, speed:0, stride:0, ascent:0, splits:[], trace:[0] };
}

export function toggleRun(run) {
  if (run.phase !== 'finished') run.phase = run.phase === 'running' ? 'paused' : 'running';
}

// Substeps keep stamina and the finish time consistent across refresh rates and slow map frames.
export function advanceRun(run, dt, slope, boost = false) {
  while (dt > 1e-9 && run.phase === 'running') {
    let t = Math.min(dt,1/60);
    const grade = slope(run.distance), level = run.tired ? 0 : boost ? 3 : run.effort;
    const { speed,drain } = EFFORTS[level];
    const target = speed * Math.exp(-Math.max(-0.06,grade)*2.7);
    const v = run.speed + Math.max(-4*t,Math.min(2.8*t,target-run.speed));
    const delta = Math.min(run.goal-run.distance,(run.speed+v)*0.5*t);
    if (delta + run.distance >= run.goal) t = 2*delta/(run.speed+v);
    const split = Math.min(run.goal, (run.splits.length+1)*1000);
    if (run.distance + delta >= split) run.splits.push(run.time+t*(split-run.distance)/delta);
    run.energy = Math.max(0,Math.min(100,run.energy - (drain+Math.max(0,grade)*7)*t));
    if (!run.energy) run.tired = true;
    else if (run.energy >= 24) run.tired = false;
    for (let s=run.trace.length; s<=run.time+t; s++) run.trace.push(run.distance+delta*(s-run.time)/t);
    run.speed = v; run.time += t; run.distance += delta;
    run.ascent += Math.max(0,grade)*delta;
    run.stride += t * cadence(v);
    if (run.distance >= run.goal) { run.phase = 'finished'; run.speed = 0; }
    dt -= t;
  }
}

// Strides per second at a speed, shared by the runner and its ghost.
export const cadence = v => Math.min(1,v/1.6) * (1.09+0.097*v);

// A ghost is a finished run's distance at each whole second, ending at the goal on its finishing time.
export function ghostOf(run) {
  return { time:run.time, trace:run.trace.slice(0,Math.ceil(run.time)).map(d=>Math.round(d*100)/100).concat(run.goal) };
}
// Where the ghost is after t seconds, and how fast it goes there.
export function ghostAt(ghost, t) {
  const { trace, time } = ghost, n = trace.length-1;
  if (t >= time) return { distance:trace[n], speed:0 };
  const i = Math.max(0,Math.min(n-1,Math.floor(t))), span = Math.max(1e-6,(i+1 >= n ? time : i+1)-i);
  const speed = (trace[i+1]-trace[i])/span;
  return { distance:trace[i]+speed*(Math.max(0,t)-i), speed };
}
// Seconds the runner is behind the ghost (negative: ahead), compared at the runner's distance.
export function ghostGap(ghost, run) {
  const { trace, time } = ghost, n = trace.length-1;
  let i = 0;
  while (i < n-1 && trace[i+1] < run.distance) i++;
  const end = i+1 >= n ? time : i+1, span = trace[i+1]-trace[i];
  const at = span > 1e-9 ? i+(end-i)*Math.min(1,Math.max(0,(run.distance-trace[i])/span)) : end;
  return run.time-at;
}
export const validGhost = (g, goal) => !!g && Number.isFinite(g.time) && g.time > 0 && Array.isArray(g.trace) &&
  g.trace.length >= 2 && g.trace.length === Math.ceil(g.time)+1 && g.trace.at(-1) === goal &&
  g.trace.every((d,i) => Number.isFinite(d) && (!i || d >= g.trace[i-1]));

export function clock(seconds) {
  const s = Math.round(seconds);
  return Math.floor(s/60) + ':' + String(s%60).padStart(2,'0');
}
export const pace = speed => speed > 0.3 ? clock(1000/speed) : '–:––';
