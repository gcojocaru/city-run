// Race day: the goal race run against a field of rivals built on the runner's own physiology (run-session.js), each
// with bodies spread round the runner's level and their own way of pacing, raced as ghosts: each rival's whole race is
// run at once before the start, on the same course. Drafting behind one saves running cost; the place is counted on
// the race clock. The reasoning is in docs/runner-physiology.md#race-day.
import { newRun, toggleRun, runOut, effortSpeed, ghostOf, ghostAt, ghostGap } from './run-session.js';

export const FIELD = 9;
// Rivals by race distance (season.js DISTANCES keys): longer races draw bigger fields. Every rival's race is run before
// the start, so a marathon's 59 cost about two seconds.
export const FIELDS = { '5k':29, '10k':39, half:49, marathon:59 };
export const fieldSize = distance => FIELDS[distance] ?? FIELD;
// The field's middle runs `FIT` times the critical speed of the body it is built round (the runner's starting level):
// they have trained a block too, about four weeks of the plan's worth, so training is what moves you up the order.
export const FIT = 1.06;
// The share of the running cost saved right behind another runner at 6 m/s, after Pugh (1971); it goes with the air
// resistance, as the square of the speed.
export const DRAFT = 0.06;
// First names, one per rival (a field is at most as big as this list), each given a random initial.
const NAMES = ['Ana','Tomás','Lena','Kofi','Mei','Jonas','Sara','Diego','Ines','Yuki','Olga','Marco','Aisha','Liam','Nadia','Pavel',
  'Ruth','Omar','Elif','Hugo','Amara','Bruno','Chiara','Dmitri','Eva','Felix','Grace','Hamid','Ida','Jakub','Kira','Luca','Maya','Nils',
  'Oskar','Priya','Quinn','Rosa','Sven','Tariq','Una','Viktor','Wen','Xavi','Yara','Zoe','Adele','Bilal','Carmen','Daan','Esme','Farid',
  'Greta','Hiro','Irina','Joel','Katya','Leon','Mira','Noor','Otto','Paula','Rafael','Sana'];
const INITIALS = 'ABCDEFGHJKLMNOPRSTVZ';
// The lanes rivals keep, metres to the right of the course line (the runner is on it).
export const SIDES = [-0.75, 0.75, -1.4, 1.4, -2.05, 2.05];

// A seeded random from a string, so a race always has the same field.
export function seeded(text) {
  let h = 1779033703;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 3432918353), h = h << 13 | h >>> 19;
  return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0)/4294967296; };
}

// The field: `n` rivals round `body` (critical speed FIT times it, spread ±6%, D′ and top speed their own), each with a pacing
// style: `bold` (how far ahead of an even spend of the reserve they run, ±0.12) and `kick` (how early they sprint).
export function raceField(body, seed, n = FIELD) {
  const rand = seeded(seed), names = NAMES.slice(), first = Math.floor(rand()*899);
  return Array.from({ length:n }, (_, i) => {
    const spread = n > 1 ? 2*i/(n-1)-1 : 0;
    const name = names.splice(Math.floor(rand()*names.length), 1)[0]+' '+INITIALS[Math.floor(rand()*INITIALS.length)]+'.';
    // Bibs 101–999, none twice: 37 and 899 share no factor, so the steps never land on the same number.
    return { name, number:101+(first+37*i)%899, side:SIDES[i%SIDES.length],
      body:{ ...body, fresh:1, cs:body.cs*FIT*(1+0.06*spread+0.01*(rand()-0.5)), dPrime:body.dPrime*(0.75+0.55*rand()), vmax:body.vmax*(0.93+0.14*rand()) },
      bold:0.24*(rand()-0.5), kick:0.8+0.3*rand() };
  });
}

// How a rival (or auto pace) picks its effort: sprint once the reserve left would last to the line at Sprint (times
// `kick`), else Push while the reserve is above an even spend down to 30% at the line (lowered by `bold`), else Steady.
export const racePick = ({ bold = 0, kick = 1 } = {}) => run => {
  const left = run.goal-run.distance, b = run.body, sprint = effortSpeed(b, 3);
  if (left <= kick*sprint*run.reserve/Math.max(0.1, sprint-b.cs)) return 3;
  return run.reserve > (0.3+0.7*left/run.goal-bold)*b.dPrime ? 2 : 1;
};

// A rival's whole race on the course (`slope`, as advanceRun takes it) in the day's `air` (as newRun takes it, the
// runner's own): the rival with its `ghost` ({ time, trace }).
export function raceRival(rival, goal, slope, air = null) {
  const run = newRun(goal, rival.body, air);
  toggleRun(run); runOut(run, slope, racePick(rival));
  return { ...rival, ghost:ghostOf(run) };
}

// The pack: the rest of a big race's field, too many to race one by one, so each runs at one even pace. Their finish
// times spread log-normally (mass-race finish times are skewed towards the slow end) round the rivals' median,
// e^PACK_MID slower, with PACK_SPREAD; the fastest start at the front of the pen, PER_METRE to each metre of its depth.
// The runner starts on the line.
export const PACKS = { '5k':400, '10k':1000, half:3000, marathon:8000 };
export const packSize = (distance, rivals) => Math.max(0, (PACKS[distance] ?? 0)-rivals-1);
// Everyone on the start line, the runner too.
export const starters = distance => Math.max(fieldSize(distance)+1, PACKS[distance] ?? 0);
export const PACK_MID = 0.22, PACK_SPREAD = 0.16, PER_METRE = 8;
export function racePack(rivals, goal, seed, n) {
  const rand = seeded(seed+':pack'), times = rivals.map(r => r.ghost.time).sort((a, b) => a-b), mid = times[times.length >> 1];
  const z = () => Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand());
  const t = Float64Array.from({ length:n }, () => mid*Math.exp(PACK_MID+PACK_SPREAD*z())).sort();
  return { n, goal, seed:Math.floor(rand()*64), v:t.map(x => goal/x), g:Float64Array.from({ length:n }, (_, i) => (i+1)/PER_METRE),
    side:Float32Array.from({ length:n }, () => (rand() < 0.5 ? -1 : 1)*(0.6+2*rand())) };
}
// Where pack runner i is at race time t: behind the line before they reach it, past the goal once they've finished
// (so the order holds: the distance falls with i at any time).
export const packAt = (pack, i, t) => pack.v[i]*t-pack.g[i];
// The first pack runner at or behind distance d at time t (all before it are ahead).
export function packBehind(pack, t, d) {
  let lo = 0, hi = pack?.n ?? 0;
  while (lo < hi) { const m = (lo+hi) >> 1; if (packAt(pack, m, t) > d) lo = m+1; else hi = m; }
  return lo;
}
// The pack runners within `span` metres of distance d and still racing, the nearest first, at most `most`.
export function packNear(pack, t, d, span, most) {
  const out = [], mid = packBehind(pack, t, d);
  for (let a = mid-1, b = mid; out.length < most;) {
    const da = a >= 0 ? packAt(pack, a, t)-d : Infinity, db = b < pack.n ? d-packAt(pack, b, t) : Infinity;
    if (Math.min(da, db) > span) break;
    if (da <= db) { if (packAt(pack, a, t) < pack.goal) out.push(a); a--; } else { out.push(b); b++; }
  }
  return out;
}
export const packName = (pack, i) => NAMES[(i*7+pack.seed)%NAMES.length]+' '+INITIALS[(i*3+pack.seed)%INITIALS.length]+'.';

// Where the runner stands: place (1 first) of the field and the runner, and the nearest one ahead and behind with
// the gap in seconds, all on the race clock at the runner's distance.
export function standing(rivals, run, pack = null) {
  let ahead = null, behind = null, place = 1;
  for (const r of rivals) {
    const gap = run.time > 0 || run.distance > 0 ? ghostGap(r.ghost, run) : 0;
    if (gap > 0) { place++; if (!ahead || gap < ahead.gap) ahead = { name:r.name, gap }; }
    else if (!behind || gap > -behind.gap) behind = { name:r.name, gap:-gap };
  }
  if (pack && run.time > 0) {
    const b = packBehind(pack, run.time, run.distance), a = b-1;
    place += b;
    const gapA = a >= 0 && (packAt(pack, a, run.time)-run.distance)/pack.v[a], gapB = b < pack.n && (run.distance-packAt(pack, b, run.time))/pack.v[b];
    if (gapA !== false && (!ahead || gapA < ahead.gap)) ahead = { name:packName(pack, a), gap:gapA };
    if (gapB !== false && (!behind || gapB < behind.gap)) behind = { name:packName(pack, b), gap:gapB };
  }
  return { place, of:rivals.length+1+(pack?.n ?? 0), ahead, behind };
}

// The share of the running cost the runner saves now: full from half a metre to two metres behind a rival or one of
// the pack, fading to nothing at three.
export function draftAt(rivals, run, pack = null) {
  const gaps = rivals.map(r => ghostAt(r.ghost, run.time).distance-run.distance);
  if (pack && run.time > 0) { const i = packBehind(pack, run.time, run.distance+0.3)-1; if (i >= 0) gaps.push(packAt(pack, i, run.time)-run.distance); }
  let best = 0;
  for (const d of gaps) if (d >= 0.3 && d <= 3) best = Math.max(best, d <= 2 ? 1 : 3-d);
  return best*DRAFT*Math.min(1, (run.speed/6)**2);
}

export const ordinal = n => n+(n%100 >= 11 && n%100 <= 13 ? 'th' : ['th','st','nd','rd'][n%10] || 'th');

// The finish order: every rival, the pack (on the race clock, from the gun) and the runner, `{ name, number, time, you }`,
// fastest first. Pack bibs start at 1000.
export const finishOrder = (rivals, run, you = 'You', pack = null) =>
  [...rivals.map(r => ({ name:r.name, number:r.number, time:r.ghost.time, you:false })), { name:you, number:0, time:run.time, you:true },
    ...Array.from({ length:pack?.n ?? 0 }, (_, i) => ({ name:packName(pack, i), number:1000+i, time:(pack.goal+pack.g[i])/pack.v[i], you:false }))]
    .sort((a, b) => a.time-b.time);
