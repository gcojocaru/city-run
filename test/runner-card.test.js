import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_KEY, loadCard, COLLECTIONS, chooseCollection, LEVELS, SKIN, HAIR, HAIR_STYLES, KIT, FIXED, editCard, newCard, readCard, shuffleCard, cardBody, hrMaxAt, fiveK, bibOf, lookOf } from '../runner-card.js';
import { COMPLEXIONS, readComplexion } from '../runner-face.js';
import { RUNNER, newRun, advanceRun } from '../run-session.js';

test('the default card is the game\'s default runner, and the key is versioned', () => {
  assert.equal(CARD_KEY, 'sedan-runner-card-v8');
  assert.deepEqual(cardBody(newCard()), RUNNER);
  assert.deepEqual(cardBody(null), RUNNER, 'no card at all runs as the default runner');
  assert.deepEqual(readCard(newCard()), newCard());
});

test('complexion sliders clamp independently and use fresh defaults for missing fields', () => {
  for (const preset of Object.values(COMPLEXIONS)) assert.deepEqual(readComplexion(preset),preset);
  assert.deepEqual(readComplexion({ pores:-1, freckles:102, shine:12.7, lines:NaN, extra:5 }),
    { pores:0, freckles:100, shine:13, lines:COMPLEXIONS.natural.lines });
  const custom = readComplexion({ freckles:'99', shine:Infinity });
  assert.deepEqual(custom,COMPLEXIONS.natural);
  custom.pores = 0;
  assert.notEqual(newCard().complexion.pores,0);
});

test('a v6 runner can save skin detail without changing identity, face shape or performance', () => {
  const old = { v:6, name:'Sam', skin:SKIN[5], face:{ preset:'heart', brow:14 }, iris:'grey', level:'club' };
  const data = { 'sedan-runner-card-v6':old };
  const saved = loadCard(key=>data[key]);
  assert.deepEqual(saved.complexion,COMPLEXIONS.natural);
  const complexion = { ...COMPLEXIONS.weathered, pores:23, freckles:0 };
  data[CARD_KEY] = editCard(saved,{ ...saved, skin:SKIN[0], complexion });
  const edited = loadCard(key=>data[key]);
  assert.deepEqual(edited,{ ...saved, complexion });
  assert.deepEqual(lookOf(edited).complexion,complexion);
  assert.deepEqual(cardBody(edited),cardBody(saved));
  assert.deepEqual(shuffleCard(edited).complexion,complexion);
  assert.deepEqual(editCard(edited,{ ...edited,face:{ preset:'oval' } }).complexion,complexion);
});

test('a stored card is checked field by field', () => {
  assert.equal(readCard(null), null); assert.equal(readCard('x'), null); assert.equal(readCard({ v:9 }), null);
  const bad = readCard({ v:1, name:'  A very long runner name indeed ', number:0, age:3, height:400, level:'olympian',
    skin:'#00ff00', hair:7, hairStyle:'mohawk', cap:'yes', shirt:KIT[2], shorts:'red', shoes:KIT[5] });
  const d = newCard();
  assert.equal(bad.name, 'A very long runn', 'trimmed and cut to 16 characters');
  assert.equal(bad.number, d.number); assert.equal(bad.age, d.age); assert.equal(bad.height, d.height);
  assert.equal(bad.level, 'regular'); assert.equal(bad.skin, d.skin); assert.equal(bad.hair, d.hair);
  assert.equal(bad.hairStyle, 'short'); assert.equal(bad.cap, true);
  assert.equal(bad.shirt, KIT[2], 'good fields are kept'); assert.equal(bad.shorts, d.shorts); assert.equal(bad.shoes, KIT[5]);
  assert.equal(readCard({ ...d, age:40.6, height:181.2 }).age, 41);
});

test('starting levels order the body, sit in the Strava spread, and age sets the maximal heart rate', () => {
  const [n, r, c] = ['new','regular','club'].map(level => cardBody({ ...newCard(), level }));
  assert.ok(n.cs < r.cs && r.cs < c.cs && n.dPrime < r.dPrime && r.dPrime < c.dPrime && n.vmax < r.vmax && r.vmax < c.vmax);
  assert.ok(n.hrRest > r.hrRest && r.hrRest > c.hrRest);
  for (const b of [n, c]) assert.ok(Math.abs(b.cs - 3.69) < 2*0.57 && Math.abs(b.dPrime - 136) < 2*39, 'within two SD of the Strava means');
  assert.equal(hrMaxAt(40), 180);
  assert.equal(cardBody({ ...newCard(), age:60 }).hrMax, 166);
  assert.ok(Math.abs(fiveK(r) - 1403) < 1, 'the default runner races 5 km in about 23:23');
  assert.ok(fiveK(n) > 28*60 && fiveK(c) < 20*60);
  assert.equal(Object.keys(LEVELS).length, 3);
});

test('a fitter starting level runs further in the same time at the same effort', () => {
  const far = level => { const run = newRun(5000, cardBody({ ...newCard(), level })); run.phase = 'running'; run.effort = 1; advanceRun(run, 120, () => 0); return run.distance; };
  assert.ok(far('new') < far('regular') && far('regular') < far('club'));
});

test('shuffling changes only the look, and never matches shirt and shorts', () => {
  let seed = 7; const rand = () => (seed = (seed*16807) % 2147483647) / 2147483647;
  const base = { ...newCard(), name:'Ana', age:41, height:165, level:'club' };
  for (let i = 0; i < 200; i++) {
    const s = shuffleCard(base, rand);
    assert.deepEqual(readCard(s), s, 'every shuffle is a valid card');
    assert.equal(s.number, base.number); assert.equal(s.name, 'Ana'); assert.equal(s.age, 41); assert.equal(s.height, 165); assert.equal(s.level, 'club');
    assert.notEqual(s.shirt, s.shorts);
    assert.ok(SKIN.includes(s.skin) && HAIR.includes(s.hair) && HAIR_STYLES.includes(s.hairStyle));
  }
});

test('the look carries the bib and the height as a scale', () => {
  const card = { ...newCard(), number:7, height:198, name:'Ion' };
  assert.equal(bibOf(card), '007');
  const look = lookOf(card);
  assert.equal(look.bib, '007'); assert.equal(look.name, 'Ion'); assert.ok(Math.abs(look.scale - 1.125) < 1e-9);
  assert.equal(lookOf(null), null);
});

test('existing runners keep their identity and training base until and after an edit', () => {
  const old = { v:1, name:'Mo', number:8, level:'club', age:47, cap:false, hairStyle:'bun' };
  const data = { 'sedan-runner-card-v1':old };
  const card = loadCard(key => data[key]);
  assert.deepEqual(card, { ...newCard(), ...old, v:8 });
  const edit = { ...card, build:'broad', top:'singlet', shades:true };
  data[CARD_KEY] = edit;
  const saved = loadCard(key => data[key]);
  assert.deepEqual(saved, edit);
  assert.deepEqual(cardBody(saved), cardBody(old));
  const look = lookOf(saved);
  assert.equal(look.build,'broad'); assert.equal(look.top,'singlet'); assert.equal(look.shades,true);
  assert.deepEqual(readCard({ ...edit, build:'x', top:0, shades:'no' }),card);
});

test('saved runners can change height while keeping name, skin and starting level', () => {
  const fresh = editCard(null, { ...newCard(), level:'club', name:'Ion', height:190, skin:SKIN[0] });
  assert.deepEqual([fresh.level, fresh.name, fresh.height, fresh.skin], ['club', 'Ion', 190, SKIN[0]], 'a new runner takes any');
  const saved = { ...newCard(), level:'new', name:'Ion', height:190, skin:SKIN[5] };
  const edited = editCard(saved, { ...saved, level:'club', name:'Ana', height:160, skin:SKIN[1], shirt:KIT[3], age:50, number:9 });
  assert.deepEqual([edited.level, edited.name, edited.height, edited.skin], ['new', 'Ion', 160, SKIN[5]], 'height remains editable');
  assert.equal(edited.shirt, KIT[3]); assert.equal(edited.age, 50); assert.equal(edited.number, 9, 'the look, age and bib still change');
  assert.equal(editCard(saved, shuffleCard(saved, () => 0.99)).skin, SKIN[5], 'shuffling keeps the skin');
  assert.deepEqual(FIXED, ['name', 'skin', 'level']);
});

test('running collections carry through saves without changing identity, shoes or performance', () => {
  const old = { v:2, name:'Bo', skin:SKIN[1], top:'singlet', shades:true, number:15, shirt:KIT[6] };
  const data = { 'sedan-runner-card-v2':old };
  const card = loadCard(key => data[key]);
  assert.deepEqual(card,{ ...newCard(), ...old, v:8 });
  for (const brand of Object.keys(COLLECTIONS)) {
    const outfit = editCard(card,{ ...card, ...chooseCollection(brand) });
    data[CARD_KEY] = outfit;
    assert.deepEqual(loadCard(key => data[key]),outfit);
    assert.equal(lookOf(outfit).brand,brand);
    assert.deepEqual(cardBody(outfit),cardBody(card));
    assert.equal(outfit.shoes,card.shoes);
    assert.equal(outfit.top,'singlet');
    for (const field of FIXED) assert.equal(outfit[field],card[field]);
    assert.equal(outfit.shirt,COLLECTIONS[brand].shirt ?? old.shirt);
  }
  assert.equal(readCard({ ...card, brand:'unknown' }).brand,'plain');
});

test('shape edits survive saving and reach the renderer without changing athletic performance', () => {
  const shape = { shoulders:11, chest:9, waist:-12, hips:5, arms:13, thighs:6, calves:-7, definition:62 };
  const old = readCard({ v:3, name:'Jo', build:'broad', level:'club' });
  assert.deepEqual(old.shape,newCard().shape);
  const edited = editCard(old,{ ...old, height:154, shape });
  const saved = loadCard(key=>key===CARD_KEY ? JSON.parse(JSON.stringify(edited)) : null);
  assert.deepEqual(lookOf(saved).shape,shape);
  assert.equal(lookOf(saved).scale,154/176);
  assert.deepEqual(cardBody(saved),cardBody(old));
  assert.deepEqual(shuffleCard(saved).shape,newCard().shape,'rivals get a fresh preset');
});

test('old cards and partial or corrupt measurements are safe to render', () => {
  const shape = { shoulders:99, chest:-99, waist:NaN, hips:'9', arms:Infinity, thighs:2.9, unknown:1 };
  const clean = readCard({ v:3, shape });
  assert.deepEqual(clean.shape,{ shoulders:12, chest:-15, waist:0, hips:0, arms:0, thighs:3, calves:0, definition:0 });
  for (const v of [1,2,3,4,5,6,7,8]) assert.deepEqual(readCard({ v,shape:null }).shape,newCard().shape);
});

test('a v7 card gets neutral definition and a saved edit takes precedence', () => {
  const data = { 'sedan-runner-card-v7':{ v:7,name:'Alex',shape:{ arms:9 },face:{ preset:'oval' } } };
  const old = loadCard(key=>data[key]);
  assert.equal(old.shape.definition,0);
  data[CARD_KEY] = editCard(old,{ ...old,shape:{ ...old.shape,definition:120 } });
  const saved = loadCard(key=>data[key]);
  assert.deepEqual(saved,{ ...old,shape:{ ...old.shape,definition:100 } });
  assert.equal(saved.shape.arms,9);
  assert.equal(saved.face.preset,'oval');
  assert.deepEqual(cardBody(saved),cardBody(old));
});
