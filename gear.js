// The runner's gear: real shoes that wear out with distance, a watch and a heart-rate strap that decide what the HUD can
// measure. Stored as sedan-runner-gear-v1. Pure: no DOM, no storage. Sources: docs/runner-physiology.md (Gear).

export const GEAR_KEY = 'sedan-runner-gear-v1';

// Shoes as RunRepeat's lab measured them (men's size, grams; stack and drop in mm; forefoot energy return in %).
// `kind`: daily trainer, super trainer (plate or super foam for daily and tempo runs) or super shoe (carbon and PEBA,
// for racing). `life`: kilometres before the midsole is worn out.
export const SHOES = {
  ghost18:{ name:'Brooks Ghost 18', kind:'daily', g:289, heel:37.3, drop:12.2, er:58.1, life:700 },
  clifton11:{ name:'HOKA Clifton 11', kind:'daily', g:266, heel:41.4, drop:11.7, er:50.1, life:700 },
  novablast6:{ name:'ASICS Novablast 6', kind:'daily', g:249, heel:39.2, drop:7.1, er:69.1, life:650 },
  evosl2:{ name:'adidas Adizero EVO SL 2', kind:'daily', g:213, heel:37.8, drop:9.4, er:75.4, life:600 },
  speed6:{ name:'Saucony Endorphin Speed 6', kind:'trainer', g:238, heel:38, drop:5.9, er:74.6, life:600 },
  superblast3:{ name:'ASICS Superblast 3', kind:'trainer', g:235, heel:45.8, drop:8.1, er:67.5, life:650 },
  vaporfly4:{ name:'Nike Vaporfly 4', kind:'super', g:166, heel:34.1, drop:8.6, er:74.5, life:400 },
  adiospro4:{ name:'adidas Adizero Adios Pro 4', kind:'super', g:200, heel:36.6, drop:8.1, er:80.3, life:400 },
  alphafly3:{ name:'Nike Alphafly 3', kind:'super', g:201, heel:38.1, drop:8.5, er:73.9, life:450 }
};
export const KINDS = { daily:'Daily trainer', trainer:'Super trainer', super:'Super shoe' };

// Running economy against a 250 g daily trainer: about 1% of the energy per 100 g of shoe (Frederick 1984, Hoogkamer
// et al. 2016), plus the plate and foam: super shoes save 2.7–4.2% in lab studies at the same mass (Hoogkamer et al.
// 2018 and later), taken as 3%; super trainers 1% (tuning). The plate and foam's share fades as the foam ages:
// whole for `FRESH` km, half by `HALF`, none by `GONE` (tuning: the research on how fast is thin).
export const REF_G = 250, PER_100G = 0.01, PLATE = { daily:0, trainer:0.01, super:0.03 };
export const FRESH = 160, HALF = 500, GONE = 800;
export const SPEED_SHARE = 0.75; // how much of an economy gain shows as speed at the same effort (Kipp et al. 2019)
// Past its life a shoe's worn cushioning makes each run harder on the legs: the training load grows to `WORN_LOAD` more
// as the shoe goes on to half a life again (a game rule, not a measured figure).
export const WORN_LOAD = 0.15;

// Watches and the strap: what each lets the HUD show. A wrist sensor reads the pulse late and less well at hard
// efforts; a chest strap reads it as it is but needs a watch that can show it.
export const WATCHES = {
  none:{ name:'No watch', shows:[] },
  stopwatch:{ name:'Stopwatch', shows:['time'] },
  gps:{ name:'GPS watch', shows:['time','distance'] },
  gpsHr:{ name:'GPS watch with wrist heart rate', shows:['time','distance','wrist'] }
};

export const newGear = () => ({ v:1, shoes:'novablast6', pairs:{ novablast6:0 }, watch:'gps', strap:false });

const km = x => Number.isFinite(x) && x >= 0 ? x : 0;
// A stored set of gear, each field checked on its own, or a new one.
export function readGear(raw) {
  const d = newGear();
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return d;
  const pairs = {};
  for (const [id, k] of Object.entries(raw.pairs || {})) if (Object.hasOwn(SHOES,id)) pairs[id] = km(k);
  const shoes = Object.hasOwn(SHOES,raw.shoes) ? raw.shoes : d.shoes;
  if (!(shoes in pairs)) pairs[shoes] = 0;
  return { v:1, shoes, pairs, watch:Object.hasOwn(WATCHES,raw.watch) ? raw.watch : d.watch, strap:raw.strap === true };
}

// Put on a pair (a pair worn before keeps its kilometres), or a new pair of the same model.
export const wearShoes = (gear, id) => Object.hasOwn(SHOES,id) ? { ...gear, shoes:id, pairs:{ ...gear.pairs, [id]:gear.pairs[id] ?? 0 } } : gear;
export const newPair = gear => ({ ...gear, pairs:{ ...gear.pairs, [gear.shoes]:0 } });
// Metres run in the shoes on now.
export const addDistance = (gear, metres) => ({ ...gear, pairs:{ ...gear.pairs, [gear.shoes]:km(gear.pairs[gear.shoes])+km(metres)/1000 } });

export const shoeKm = gear => km(gear.pairs[gear.shoes]);
// What is left of a pair, 1 new to 0 worn out.
export const condition = (id, k) => Math.max(0,1-k/SHOES[id].life);

// The plate and foam's share of the saving at a pair's kilometres.
export function freshness(k) {
  if (k <= FRESH) return 1;
  if (k <= HALF) return 1-0.5*(k-FRESH)/(HALF-FRESH);
  return Math.max(0,0.5*(1-(k-HALF)/(GONE-HALF)));
}
// The share of running energy a pair saves (negative: costs) at its kilometres.
export const economy = (id, k = 0) => (REF_G-SHOES[id].g)/100*PER_100G+PLATE[SHOES[id].kind]*freshness(k);

// The body a run uses in this gear: better economy is more speed at the same effort, at critical speed and at the top.
export function gearBody(body, gear) {
  const k = 1+SPEED_SHARE*economy(gear.shoes,shoeKm(gear));
  return { ...body, cs:body.cs*k, vmax:body.vmax*k };
}

// How much more a run takes out of the legs in these shoes (1 while they have life left).
export function loadShare(gear) {
  const life = SHOES[gear.shoes].life, past = (shoeKm(gear)-life)/(0.5*life);
  return 1+WORN_LOAD*Math.max(0,Math.min(1,past));
}

// What the HUD can show: `time`, `distance` (and with it pace, splits, cadence and the ghost's gap) and `heart`:
// 'strap' (true), 'wrist' (late and rough) or null.
export function readout(gear) {
  const shows = WATCHES[gear.watch].shows, gps = shows.includes('distance');
  return { time:shows.includes('time'), distance:gps, heart:gps && gear.strap ? 'strap' : shows.includes('wrist') ? 'wrist' : null };
}

// A wrist sensor's reading: it follows the heart rate about `LAG` seconds late, and wanders off it by up to 2 bpm at
// rest and 10 more at the hardest efforts (optical sensors do worst at high intensity), smoothly over time `t`.
export const LAG = 8;
export function wristHr(reading, hr, effort, dt, t) {
  const r = reading === null || !Number.isFinite(reading) ? hr : reading+(hr-reading)*(1-Math.exp(-dt/LAG));
  const off = (2+10*Math.max(0,Math.min(1,effort)))*Math.sin(t/7+1.3*Math.sin(t/3.1));
  return { reading:r, shown:r+off };
}

// How worn the shoes look: dirt on the upper and sole, 0 new to 1 worn out.
export const shoeWear = gear => 1-condition(gear.shoes,shoeKm(gear));
