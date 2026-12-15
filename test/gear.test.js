import test from 'node:test';
import assert from 'node:assert/strict';
import { GEAR_KEY, SHOES, WATCHES, KINDS, newGear, readGear, wearShoes, newPair, addDistance, shoeKm, condition, freshness, economy,
  gearBody, loadShare, readout, wristHr, shoeWear, shoeStats, hudText, FRESH, HALF, GONE, WORN_LOAD } from '../gear.js';
import { RUNNER, newRun, advanceRun } from '../run-session.js';

test('the key is versioned and a new runner has daily trainers and a GPS watch', () => {
  assert.equal(GEAR_KEY, 'sedan-runner-gear-v1');
  const g = newGear();
  assert.equal(SHOES[g.shoes].kind, 'daily'); assert.equal(g.watch, 'gps'); assert.equal(g.strap, false);
  assert.deepEqual(readGear(g), g);
  for (const s of Object.values(SHOES)) assert.ok(KINDS[s.kind] && s.g > 100 && s.g < 350 && s.life >= 400 && s.name);
});

test('stored gear is checked field by field', () => {
  assert.deepEqual(readGear(null), newGear()); assert.deepEqual(readGear({ v:2 }), newGear());
  const g = readGear({ v:1, shoes:'moonboots', pairs:{ vaporfly4:120, clogs:4, ghost18:-3 }, watch:'sundial', strap:'yes' });
  assert.equal(g.shoes, newGear().shoes, 'an unknown shoe falls back, and gets a fresh pair');
  assert.deepEqual(g.pairs, { vaporfly4:120, ghost18:0, [newGear().shoes]:0 });
  assert.equal(g.watch, 'gps'); assert.equal(g.strap, false);
});

test('pairs keep their kilometres; a new pair starts again', () => {
  let g = addDistance(newGear(), 5000);
  assert.equal(shoeKm(g), 5);
  g = wearShoes(g, 'vaporfly4'); assert.equal(shoeKm(g), 0);
  g = addDistance(g, 42195); g = wearShoes(g, 'novablast6');
  assert.equal(shoeKm(g), 5, 'back in the first pair, its kilometres kept');
  g = wearShoes(g, 'vaporfly4'); assert.ok(Math.abs(shoeKm(g)-42.195) < 1e-9);
  assert.equal(shoeKm(newPair(g)), 0);
  assert.equal(wearShoes(g, 'clogs'), g, 'an unknown model changes nothing');
});

test('condition runs from new to worn out over a shoe\'s life', () => {
  assert.equal(condition('ghost18', 0), 1);
  assert.equal(condition('ghost18', 350), 0.5);
  assert.equal(condition('ghost18', 900), 0);
  assert.equal(shoeWear(newGear()), 0);
});

test('economy: lighter shoes and plates save energy, and the plate\'s share fades with the foam', () => {
  assert.equal(freshness(0), 1); assert.equal(freshness(FRESH), 1); assert.equal(freshness(HALF), 0.5); assert.equal(freshness(GONE), 0);
  assert.ok(economy('ghost18') < 0, 'a heavier-than-average trainer costs a little');
  const vf = economy('vaporfly4'), ap = economy('adiospro4'), sb = economy('superblast3');
  for (const e of [vf, ap]) assert.ok(e > 0.027 && e < 0.042, 'super shoes in the 2.7–4.2% the studies found');
  assert.ok(sb > 0 && sb < ap);
  assert.ok(economy('vaporfly4', 600) < vf && economy('vaporfly4', GONE) === economy('vaporfly4', 5000));
  assert.ok(Math.abs(economy('vaporfly4', GONE)-(250-166)/100*0.01) < 1e-12, 'a dead foam leaves only the weight');
});

test('the body in super shoes is faster at the same effort, and the run goes quicker', () => {
  const daily = gearBody(RUNNER, newGear()), fast = gearBody(RUNNER, wearShoes(newGear(), 'vaporfly4'));
  assert.ok(fast.cs > daily.cs && fast.vmax > daily.vmax);
  assert.ok(fast.cs/RUNNER.cs-1 < 0.035, 'under 3.5% faster');
  assert.equal(fast.dPrime, RUNNER.dPrime); assert.equal(fast.hrMax, RUNNER.hrMax);
  const time = body => { const run = newRun(1000, body); run.phase = 'running'; run.effort = 1;
    while (run.phase === 'running') advanceRun(run, 0.5, () => 0, false); return run.time; };
  assert.ok(time(fast) < time(daily));
});

test('worn-out shoes make runs harder on the legs, up to WORN_LOAD more', () => {
  const g = wearShoes(newGear(), 'ghost18');
  assert.equal(loadShare(g), 1);
  assert.equal(loadShare(addDistance(g, 700000)), 1, 'none at the end of its life');
  assert.ok(Math.abs(loadShare(addDistance(g, 875000))-(1+WORN_LOAD/2)) < 1e-12);
  assert.equal(loadShare(addDistance(g, 5e6)), 1+WORN_LOAD);
});

test('what the HUD can show follows the watch and the strap', () => {
  const on = (watch, strap = false) => readout({ ...newGear(), watch, strap });
  assert.deepEqual(on('none'), { time:false, distance:false, heart:null });
  assert.deepEqual(on('stopwatch', true), { time:true, distance:false, heart:null }, 'a stopwatch can\'t show a strap');
  assert.deepEqual(on('gps'), { time:true, distance:true, heart:null });
  assert.deepEqual(on('gps', true), { time:true, distance:true, heart:'strap' });
  assert.deepEqual(on('gpsHr'), { time:true, distance:true, heart:'wrist' });
  assert.equal(on('gpsHr', true).heart, 'strap', 'the strap wins over the wrist');
  assert.ok(Object.keys(WATCHES).includes('none'));
});

test('a wrist reading lags the heart and wanders more at hard efforts', () => {
  let r = wristHr(null, 100, 0, 0.1, 0);
  assert.equal(r.reading, 100, 'starts on the heart rate');
  for (let t = 0; t < 8; t += 0.1) r = wristHr(r.reading, 170, 0, 0.1, t);
  assert.ok(r.reading > 130 && r.reading < 160, 'about 63% of the way after LAG seconds');
  let easy = 0, hard = 0;
  for (let t = 0; t < 300; t += 0.5) {
    easy = Math.max(easy, Math.abs(wristHr(150, 150, 0, 0.5, t).shown-150));
    hard = Math.max(hard, Math.abs(wristHr(150, 150, 1, 0.5, t).shown-150));
  }
  assert.ok(easy <= 2.0001 && hard > 8 && hard <= 12.0001);
});

test('the gear window has each shoe\'s numbers as bars among the shoes on offer', () => {
  for (const id of Object.keys(SHOES)) {
    const stats = shoeStats(id);
    assert.deepEqual(stats.map(s => s.key), ['weight','heel','drop','er','economy']);
    for (const s of stats) assert.ok(s.share >= 0.1 && s.share <= 1 && s.text, id+' '+s.key);
    assert.ok(/^#[0-9a-f]{6}$/.test(SHOES[id].colour));
  }
  assert.equal(shoeStats('vaporfly4')[0].share, 0.1, 'the lightest shoe has the shortest weight bar');
  assert.equal(shoeStats('ghost18')[0].share, 1);
  assert.ok(shoeStats('vaporfly4', 5000).at(-1).share < 0.5, "a worn-out pair's economy bar falls");
  assert.equal(shoeStats('vaporfly4').at(-1).text, '+3.8%');
});

test('the HUD sentence follows the watch and the strap', () => {
  const g = newGear();
  assert.equal(hudText({ ...g, watch:'none' }), 'Your HUD shows only the course map.');
  assert.equal(hudText({ ...g, watch:'stopwatch', strap:true }), 'Your HUD shows time. The strap needs a GPS watch.');
  assert.match(hudText({ ...g, strap:true }), /heart rate from the strap\.$/);
  assert.match(hudText({ ...g, watch:'gpsHr' }), /from the wrist/);
});

test('the 3D runner wears the shoes on its feet in their own colour, as worn as the pair is', async () => {
  const { gearLook, newGear, wearShoes, addDistance, SHOES } = await import('../gear.js');
  const g = addDistance(wearShoes(newGear(), 'vaporfly4'), 200000);
  const look = gearLook(g);
  assert.equal(look.watch,g.watch);
  for (const [id,shoe] of Object.entries(SHOES)) {
    const fit = gearLook(wearShoes(newGear(),id));
    assert.equal(fit.shoeId,id);
    assert.deepEqual([fit.heel,fit.drop,fit.kind],[shoe.heel,shoe.drop,shoe.kind]);
  }
  assert.equal(gearLook({ ...g, watch:'none' }).watch,'none');
  assert.equal(look.shoes, SHOES.vaporfly4.colour);
  assert.ok(Math.abs(look.wear - 0.5) < 1e-9, '200 of 400 km');
});
