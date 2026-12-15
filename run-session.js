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

export function newRun(goal, body = RUNNER) {
  const fresh = body.fresh ?? 1;
  return { phase:'ready', goal, body, effort:1, reserve:fresh*body.dPrime, energy:100*fresh, tired:false, hr:body.hrRest+15,
    distance:0, time:0, speed:0, stride:0, ascent:0, splits:[], load:0, hard:0, sprint:0 };
}

export function toggleRun(run) {
  if (run.phase !== 'finished') run.phase = run.phase === 'running' ? 'paused' : 'running';
}

// Heart rate follows the share of VO2 reserve the effort asks for, rising towards its maximum as D′ is spent
// (the VO2 slow component), and lags: about 30 s rising, 60 s falling.
function heart(run, flatSpeed, t) {
  const { body } = run, max = vo2max(body);
  let share = Math.min(1,(oxygenCost(flatSpeed)-3.5)/(max-3.5));
  if (flatSpeed > body.cs) share += (1-share)*(1-run.reserve/body.dPrime);
  const target = body.hrRest + share*(body.hrMax-body.hrRest);
  run.hr += (target-run.hr)*(1-Math.exp(-t/(target>run.hr ? 30 : 60)));
}

// Banister's training impulse: minutes weighted by the heart rate reserve share and 0.64·e^(1.92·share).
export const trimp = (minutes, share) => minutes*share*0.64*Math.exp(1.92*share);

// Substeps keep stamina and the finish time consistent across refresh rates and slow map frames.
export function advanceRun(run, dt, slope, boost = false) {
  const { body } = run;
  while (dt > 1e-9 && run.phase === 'running') {
    let t = Math.min(dt,1/60);
    const grade = slope(run.distance), cost = gradeCost(grade);
    let effort = effortSpeed(body, boost ? SPRINT : run.effort);
    if (run.tired) effort = Math.min(effort,TIRED*body.cs);
    const target = Math.min(body.vmax,effort/cost);
    const v = run.speed + Math.max(-4*t,Math.min(2.8*t,target-run.speed));
    const delta = Math.min(run.goal-run.distance,(run.speed+v)*0.5*t);
    if (delta + run.distance >= run.goal) t = 2*delta/(run.speed+v);
    const split = Math.min(run.goal, (run.splits.length+1)*1000);
    if (run.distance + delta >= split) run.splits.push(run.time+t*(split-run.distance)/delta);
    const flat = (run.speed+v)*0.5*cost;
    if (flat > body.cs) { run.reserve = Math.max(0,run.reserve-(flat-body.cs)*t); run.hard += (flat-body.cs)*t; }
    else run.reserve += (body.dPrime-run.reserve)*(1-Math.exp(-(body.cs-flat)*t/body.dPrime));
    if (!run.reserve) run.tired = true;
    else if (run.reserve >= RECOVERED*body.dPrime) run.tired = false;
    run.energy = 100*run.reserve/body.dPrime;
    heart(run,flat,t);
    run.load += trimp(t/60,Math.max(0,Math.min(1,(run.hr-body.hrRest)/(body.hrMax-body.hrRest))));
    if (v > 0.85*body.vmax) run.sprint += t;
    run.speed = v; run.time += t; run.distance += delta;
    run.ascent += Math.max(0,grade)*delta;
    run.stride += t * Math.min(1,v/1.6) * cadence(Math.max(v,0.31))/120;
    if (run.distance >= run.goal) { run.phase = 'finished'; run.speed = 0; }
    dt -= t;
  }
}

export function clock(seconds) {
  const s = Math.round(seconds);
  return Math.floor(s/60) + ':' + String(s%60).padStart(2,'0');
}
export const pace = speed => speed > 0.3 ? clock(1000/speed) : '–:––';
