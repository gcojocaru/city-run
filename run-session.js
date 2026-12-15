// Runner physiology from running science. Speeds in m/s, distances in metres, grade as rise/run.
// Fatigue is the critical speed model: above critical speed (CS) the runner spends a fixed reserve D′ (metres),
// below it D′ refills exponentially at a rate of (CS − v)/D′ (Skiba's differential form), which gives
// recovery time constants of about 2 to 6 minutes, as measured over ground. Hills change the cost of each
// metre: uphill by Minetti et al. (2002), downhill by the much smaller gain real runners show (Strava's
// heart-rate data: cheapest near −9%, back to the flat cost at −18%). Sources: docs/runner-physiology.md.

// A recreational runner: CS and D′ near the means of ~25,000 Strava marathoners (3.69 m/s, 136 m).
export const RUNNER = { cs:3.6, dPrime:140, vmax:7, hrRest:60, hrMax:188 };

// Efforts are shares of critical speed on the flat, so a fitter body is faster at every one.
// Sprint is a share of top speed.
export const EFFORTS = [
  { name:'Easy', cs:0.72 },
  { name:'Steady', cs:0.88 },
  { name:'Push', cs:1.04 },
  { name:'Sprint', top:0.93 }
];
const SPRINT = 3, TIRED = 0.88, RECOVERED = 0.2;

export const effortSpeed = (body, level) => {
  const e = EFFORTS[level];
  return e.top ? e.top*body.vmax : e.cs*body.cs;
};

// Energy cost per metre at grade g relative to the flat, clamped to the ±45% Minetti measured.
const minetti = i => ((((155.4*i-30.4)*i-43.3)*i+46.3)*i+19.5)*i+3.6;
export function gradeCost(g) {
  g = Math.max(-0.45,Math.min(0.45,g));
  return g >= 0 ? minetti(g)/minetti(0) : 1+14.8*g*(g+0.18);
}

// Daniels' oxygen cost of running (ml/kg/min) for a speed in m/s; never below rest (3.5).
export function oxygenCost(v) {
  const m = v*60;
  return Math.max(3.5,-4.6+0.182258*m+0.000104*m*m);
}
// A race at CS lasts about 25 min, and Daniels' curve says that holds 94% of VO2max.
export const vo2max = body => oxygenCost(body.cs)/0.94;

// Steps per minute. Matches self-selected stride frequency (about 158–164 at 2.4–2.9 m/s).
export const cadence = v => v>0.3 ? 120*(1.09+0.097*v) : 0;

// The air a run is in, { temp (°C), humidity (% relative) }, as the wet bulb globe temperature (°C), by the ACSM's
// approximation from air temperature and vapour pressure (it assumes moderate sun and wind).
export const wbgt = (temp, humidity) => 0.567*temp + 0.393*humidity/100*6.105*Math.exp(17.27*temp/(237.7+temp)) + 3.94;
// What the air does to a run, all 1 or 0 in the cool (WBGT 5–15 °C, Mantzios et al. 2022's best band): `cs`, the share of
// critical speed left (0.4% off per °C of WBGT above it, 0.2% per °C below 5 °C); `refill`, how fast D′ comes back
// (2% slower per °C above, at least 60%); `drift`, the heart rate reserve's share it creeps up each minute (cardiovascular
// drift). Sources and reasoning: docs/runner-physiology.md#heat-and-cold.
export const HOT = 15, COLD = 5;
export function heatOf(air) {
  const w = wbgt(air.temp, air.humidity), over = Math.max(0, w-HOT);
  return { wbgt:w, cs:Math.max(0.8, 1-0.004*over-0.002*Math.max(0, COLD-w)), refill:Math.max(0.6, 1-0.02*over), drift:0.0003*over };
}
// About how many seconds the air cost: times go as 1/critical speed, so the same run in the cool takes time·cs.
export const heatCost = run => run.heat ? run.time*(1-run.heat.cs) : 0;

// `air`: { temp, humidity } (climate.js dayWeather), or null for still, cool air. The body is the one the run is run
// with, critical speed lowered by the air, so every effort and target pace is too.
export function newRun(goal, body = RUNNER, air = null) {
  const fresh = body.fresh ?? 1, heat = air ? heatOf(air) : null;
  if (heat) body = { ...body, cs:body.cs*heat.cs };
  return { phase:'ready', goal, body, heat, effort:1, reserve:fresh*body.dPrime, energy:100*fresh, tired:false, hr:body.hrRest+15,
    distance:0, time:0, speed:0, stride:0, ascent:0, splits:[], load:0, hard:0, sprint:0, trace:[0], beats:0 };
}

export function toggleRun(run) {
  if (run.phase !== 'finished') run.phase = run.phase === 'running' ? 'paused' : 'running';
}

// Heart rate follows the share of VO2 reserve the effort asks for, rising towards its maximum as D′ is spent
// (the VO2 slow component), creeps up with time in the heat (heatOf drift), and lags: about 30 s rising, 60 s falling.
function heart(run, flatSpeed, t) {
  const { body } = run, max = vo2max(body);
  let share = Math.min(1,(oxygenCost(flatSpeed)-3.5)/(max-3.5));
  if (flatSpeed > body.cs) share += (1-share)*(1-run.reserve/body.dPrime);
  if (run.heat) share = Math.min(1, share+run.heat.drift*run.time/60);
  const target = body.hrRest + share*(body.hrMax-body.hrRest);
  run.hr += (target-run.hr)*(1-Math.exp(-t/(target>run.hr ? 30 : 60)));
}

// Banister's training impulse: minutes weighted by the heart rate reserve share and 0.64·e^(1.92·share).
export const trimp = (minutes, share) => minutes*share*0.64*Math.exp(1.92*share);

// Substeps keep stamina and the finish time consistent across refresh rates and slow map frames. `draft`: the share of
// the running cost saved in another runner's lee (race-day.js draftAt), 0 on your own.
export function advanceRun(run, dt, slope, boost = false, draft = 0) {
  const { body } = run;
  while (dt > 1e-9 && run.phase === 'running') {
    let t = Math.min(dt,1/60);
    const grade = slope(run.distance), cost = gradeCost(grade)*(1-draft);
    let effort = effortSpeed(body, boost ? SPRINT : run.effort);
    if (run.tired) effort = Math.min(effort,TIRED*body.cs);
    // Runners hold an effort over a hill rather than react to each metre: the speed answers the grade through
    // a cost that eases over FEEL seconds. The speed eases to its target over EASE seconds, the time constant of
    // Furusawa, Hill and Parkinson's sprint curve v = vmax·(1 − e^(−t/τ)).
    run.feel = run.feel ? run.feel + (cost-run.feel)*(1-Math.exp(-t/FEEL)) : cost;
    const target = Math.min(body.vmax,effort/run.feel);
    const v = run.speed + (target-run.speed)*(1-Math.exp(-t/EASE));
    const delta = Math.min(run.goal-run.distance,(run.speed+v)*0.5*t);
    if (delta + run.distance >= run.goal) t = 2*delta/(run.speed+v);
    const split = Math.min(run.goal, (run.splits.length+1)*1000);
    if (run.distance + delta >= split) run.splits.push(run.time+t*(split-run.distance)/delta);
    const flat = (run.speed+v)*0.5*cost;
    run.flat = flat;
    if (flat > body.cs) { run.reserve = Math.max(0,run.reserve-(flat-body.cs)*t); run.hard += (flat-body.cs)*t; }
    else run.reserve += (body.dPrime-run.reserve)*(1-Math.exp(-(body.cs-flat)*t/body.dPrime*(run.heat?.refill ?? 1)));
    if (!run.reserve) run.tired = true;
    else if (run.reserve >= RECOVERED*body.dPrime) run.tired = false;
    run.energy = 100*run.reserve/body.dPrime;
    heart(run,flat,t);
    for (let s=run.trace.length; s<=run.time+t; s++) run.trace.push(run.distance+delta*(s-run.time)/t);
    run.beats += run.hr*t; // heart rate × seconds: beats/time is the run's average heart rate
    run.load += trimp(t/60,Math.max(0,Math.min(1,(run.hr-body.hrRest)/(body.hrMax-body.hrRest))));
    if (v > 0.85*body.vmax) run.sprint += t;
    run.speed = v; run.time += t; run.distance += delta;
    run.ascent += Math.max(0,grade)*delta;
    run.stride += t * strideRate(v);
    if (run.distance >= run.goal) { run.phase = 'finished'; run.speed = 0; }
    dt -= t;
  }
}

export const FEEL = 3, EASE = 1.2;

// Run the rest at once, nothing drawn: `pick(run)` sets the effort for each next quarter second and `after(run, dt)`
// sees each one run. `most` seconds of race clock stop a run that can't finish.
export function runOut(run, slope, pick = r => r.effort, after = () => {}, most = 86400) {
  while (run.phase === 'running' && run.time < most) {
    run.effort = pick(run);
    const before = run.time;
    advanceRun(run, 0.25, slope); after(run, run.time-before);
  }
}

// The speed over the last `span` seconds from the run's trace, as a watch shows pace: steadier than run.speed.
export function recentSpeed(run, span = 5) {
  const k = Math.max(0,Math.min(run.trace.length-1,Math.floor(run.time-span)));
  return run.time-k > 0.5 ? (run.distance-run.trace[k])/(run.time-k) : run.speed;
}

// How worn the runner looks, 0 to 1: nothing while a third of the reserve is left, all of it when empty.
// Held to 0.88·CS, a runner who emptied it looks spent until a fifth is back.
export const strain = run => Math.max(0,Math.min(1,1-run.reserve/(STRAIN*run.body.dPrime)));
export const STRAIN = 0.33;

// Stride cycles a second for the animation, shared by the runner and its ghost (two steps a cycle).
export const strideRate = v => Math.min(1,v/1.6) * cadence(Math.max(v,0.31))/120;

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
export const metres = m => m >= 1000 ? (m/1000).toFixed(2)+' km' : Math.floor(m)+' m';
