// The run's sound, synthesised with Web Audio (nothing to download): footfalls in time with the stride on the
// surface underfoot, breathing that rises with effort, the air past the ears and the street's far-off hum.
// No audio until runSound().play(true) is called from a click or key press.
import { strideRate, strain } from './run-session.js';
import { groundOf } from './weather.js';

// How the runner breathes at an effort (0 resting … 1 at maximum heart rate or spent): steps a breath and how loud.
// Runners lock breathing to the stride and take fewer steps a breath the harder they go (Bramble & Carrier 1983):
// 3:3 easy, 2:2 steady, 2:1 hard.
export function breathing(effort) {
  const e = Math.max(0,Math.min(1,effort||0));
  return { steps:e<0.6 ? 6 : e<0.82 ? 4 : 3, level:0.12+0.88*e*e };
}

// Each surface's footfall: the noise band, its length and loudness, and the heel's low thud under it.
export const FOOT = {
  paved:{ f:2400, q:0.9, len:0.06, gain:0.45, thud:0.55 },
  dirt:{ f:3800, q:0.45, len:0.15, gain:0.6, thud:0.25 },
  grass:{ f:650, q:0.7, len:0.1, gain:0.4, thud:0.3 },
  wet:{ f:3000, q:0.5, len:0.14, gain:0.6, thud:0.4 }, // a splash on wet paving
};

export const SOUND_KEY = 'sedan-run-sound-v1';

export function runSound(muted = false) {
  let ctx, out, white, wind, rain, steps = 0, breath = -Infinity, pour = 0, wet = 0;
  function loop(buffer, type, f, q, level) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = buffer; src.loop = true; filter.type = type; filter.frequency.value = f; filter.Q.value = q;
    gain.gain.value = level; src.connect(filter).connect(gain).connect(out); src.start();
    return gain;
  }
  function open() {
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.8; out.connect(ctx.destination);
    const n = 2*ctx.sampleRate;
    white = ctx.createBuffer(1,n,ctx.sampleRate);
    const brown = ctx.createBuffer(1,n,ctx.sampleRate), w = white.getChannelData(0), b = brown.getChannelData(0);
    for (let i=0, last=0; i<n; i++) { w[i] = Math.random()*2-1; b[i] = last = (last+0.02*w[i])/1.02; }
    loop(brown,'lowpass',320,0.5,0.35); // the street: traffic and the city a few streets away
    wind = loop(white,'bandpass',900,0.6,0); // the air past the ears, louder with speed
    rain = loop(white,'bandpass',5000,0.35,0.06*pour); // rain's hiss on the street
  }
  // A burst of noise through a band, shaped by a quick rise and a fall to silence.
  function burst(at, f, q, peak, rise, len, pan = 0) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), side = ctx.createStereoPanner();
    src.buffer = white; src.playbackRate.value = 0.85+0.3*Math.random();
    filter.type = 'bandpass'; filter.frequency.value = f*(0.9+0.2*Math.random()); filter.Q.value = q;
    gain.gain.setValueAtTime(0.0001,at); gain.gain.linearRampToValueAtTime(peak,at+rise);
    gain.gain.exponentialRampToValueAtTime(0.0001,at+len); side.pan.value = pan;
    src.connect(filter).connect(gain).connect(side).connect(out); src.start(at,Math.random()*1.5,len+0.05);
  }
  function footfall(kind, level, pan) {
    const s = FOOT[kind] || FOOT.paved, at = ctx.currentTime;
    burst(at,s.f,s.q,level*s.gain,0.004,s.len,pan);
    const heel = ctx.createOscillator(), gain = ctx.createGain();
    heel.frequency.setValueAtTime(95,at); heel.frequency.exponentialRampToValueAtTime(42,at+0.07);
    gain.gain.setValueAtTime(level*s.thud,at); gain.gain.exponentialRampToValueAtTime(0.0001,at+0.08);
    heel.connect(gain).connect(out); heel.start(at); heel.stop(at+0.1);
  }
  // Out through the mouth over the first half of the breath, in over the second.
  function breathe(level, period) {
    const at = ctx.currentTime;
    burst(at,850,1.1,0.22*level,0.3*0.45*period,0.45*period);
    burst(at+0.5*period,1500,1.3,0.13*level,0.4*0.4*period,0.4*period);
  }
  return {
    // Sound while the run is going, silence otherwise; the first call with true must come from a click or key.
    play(on) {
      if (on && !ctx) open();
      if (ctx) on ? ctx.resume() : ctx.suspend();
    },
    // The day's weather (weather.js kinds): rain's hiss, and footfalls that splash on wet paving.
    weather(w) {
      pour = w.kind === 'rain' || w.kind === 'storm' ? w.amount || 0.5 : 0; wet = groundOf(w).wet;
      if (rain) rain.gain.setTargetAtTime(0.06*pour,ctx.currentTime,1);
    },
    mute(on) { muted = on; if (out) out.gain.setTargetAtTime(on ? 0 : 0.8,ctx.currentTime,0.05); },
    // Each frame of a running run: a footfall for each new step (two a stride cycle), a breath every few steps.
    update(run, under) {
      const n = Math.floor(2*run.stride), v = run.speed;
      if (!ctx || ctx.state !== 'running') { steps = n; return; }
      if (n > steps && v > 0.3) {
        const kind = under();
        footfall(kind==='paved' && wet>0.5 ? 'wet' : kind,Math.min(1,0.35+v/7),n%2 ? 0.12 : -0.12);
        const effort = Math.max((run.hr-run.body.hrRest)/(run.body.hrMax-run.body.hrRest),strain(run));
        const b = breathing(effort);
        if (n-breath >= b.steps || n < breath) { breath = n; breathe(b.level,b.steps/(2*strideRate(v))); }
      }
      steps = n;
      wind.gain.setTargetAtTime(Math.min(0.16,0.0045*v*v),ctx.currentTime,0.4);
    },
  };
}
