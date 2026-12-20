// The runner you make on the start screen (Runner.html): a name and bib number, age and height, a starting level and a
// look (skin, hair, kit). Stored as sedan-runner-card-v7. The level and age give the body a first run starts from
// (`cardBody`); training (runner-body.js) grows from there. Sources: docs/runner-physiology.md.

import { FACE_PRESETS, IRIS, readComplexion, readFace } from './runner-face.js';

// Starting levels. Critical speed and D′ sit about the spread of ~25,000 recreational marathoners on Strava
// (CS 3.69 ± 0.57 m/s, D′ 136 ± 39 m, Smyth & Muniz-Pumares 2020): Regular is the game's default runner, New about
// 1.4 SD below on CS, Club about 1.4 SD above. Top speed and resting heart rate are tuned for play.
export const LEVELS = {
  new:{ name:'New to running', cs:2.9, dPrime:110, vmax:6.2, hrRest:70 },
  regular:{ name:'Regular runner', cs:3.6, dPrime:140, vmax:7, hrRest:60 },
  club:{ name:'Club runner', cs:4.4, dPrime:175, vmax:7.8, hrRest:50 }
};

// Maximal heart rate from age (Tanaka, Monahan & Seals, 2001: 208 − 0.7·age).
export const hrMaxAt = age => 208-0.7*age;

export const CARD_KEY = 'sedan-runner-card-v7';
export const BUILDS = ['lean','classic','broad'];
// Percentage adjustments around each build. Older cards use the neutral fit.
export const SHAPE_LIMITS = { shoulders:12, chest:15, waist:14, hips:10, arms:18, thighs:14, calves:18 };
export function bodyShape(values) {
  const shape = {};
  for (const [key,limit] of Object.entries(SHAPE_LIMITS)) {
    const value = values?.[key];
    shape[key] = Number.isFinite(value) ? Math.round(Math.max(-limit,Math.min(value,limit))) : 0;
  }
  return shape;
}
export const TOPS = ['tee','singlet'];

// Real running collections with game-specific colour combinations. Clothing
// changes appearance only. Shoes and their performance live in gear.js.
export const COLLECTIONS = {
  plain:{ name:'Unbranded', line:'Custom' },
  nike:{ name:'Nike', print:'NIKE', line:'Dri-FIT', shirt:'#dbff5d', shorts:'#172537' },
  adidas:{ name:'adidas', line:'Adizero', shirt:'#172537', shorts:'#172537' },
  asics:{ name:'ASICS', line:'METARUN', shirt:'#2f7fe0', shorts:'#172537' },
  nb:{ name:'New Balance', print:'NB', line:'Impact Run', shirt:'#c8102e', shorts:'#172537' }
};

export function kitPrint(brand,colour) {
  const collection = COLLECTIONS[brand];
  if (!collection?.shirt) return null;
  const light = ['#dbff5d','#eceeee','#ffbd2e','#ff6fa8','#1fb39a'].includes(colour);
  return { word:collection.print ?? collection.name, ink:light ? '#102038' : '#fff' };
}

export function chooseCollection(brand) {
  const { shirt,shorts } = COLLECTIONS[brand];
  return shirt ? { brand,shirt,shorts } : { brand };
}

// Read the original card until the player saves an edit. Leave training and personal bests alone.
export const loadCard = stored => readCard(stored(CARD_KEY)) ?? readCard(stored('sedan-runner-card-v6')) ??
  readCard(stored('sedan-runner-card-v5')) ??
  readCard(stored('sedan-runner-card-v4')) ?? readCard(stored('sedan-runner-card-v3')) ??
  readCard(stored('sedan-runner-card-v2')) ?? readCard(stored('sedan-runner-card-v1'));

export const SKIN = ['#f3d2b6','#e3b08c','#c98d64','#b96f4c','#8d5536','#5b3826'];
export const HAIR = ['#281f20','#5a3a24','#a5652e','#dcb46e','#b9b3ab','#8b2c1c'];
export const BEARDS = ['clean','shadow','stubble','trimmed','moustache','goatee','full'];
export const BODY_HAIR = ['smooth','light','natural','dense'];
export const HAIR_STYLES = ['short','buzz','fade','curls','long','ponytail','bun','shaved'];
export const KIT = ['#ff542c','#dbff5d','#2f7fe0','#eceeee','#172537','#c8102e','#7a4bd8','#1fb39a','#ffbd2e','#ff6fa8'];
export const KIT_NAMES = ['Flame','Volt','Royal','Chalk','Navy','Red','Violet','Teal','Sun','Pink'];
export const kitName = colour => KIT_NAMES[KIT.indexOf(colour)] || '';
export const AGE = [14,90], HEIGHT = [145,210], NAME_MAX = 16;

export const newCard = () => ({ v:7, shape:bodyShape(), face:readFace(), complexion:readComplexion(), iris:'brown', beard:'clean', beardColour:'match', bodyHair:'natural',
  brand:'plain', build:'classic', top:'tee', shades:false, name:'', number:24, age:29, height:176, level:'regular',
  skin:'#b96f4c', hair:'#281f20', hairStyle:'short', cap:true, shirt:'#ff542c', shorts:'#172537', shoes:'#dbff5d' });

const within = (x, [lo,hi]) => Number.isFinite(x) && x >= lo && x <= hi;
const one = (x, list, fallback) => list.includes(x) ? x : fallback;

// A stored card, each field checked on its own (a bad one falls back to the default), or null when there is none.
export function readCard(raw) {
  if (!raw || typeof raw !== 'object' || ![1,2,3,4,5,6,7].includes(raw.v)) return null;
  const d = newCard();
  return { v:7, shape:bodyShape(raw.shape), face:readFace(raw.face), complexion:readComplexion(raw.complexion), iris:one(raw.iris,Object.keys(IRIS),d.iris),
    beard:one(raw.beard,BEARDS,d.beard), beardColour:one(raw.beardColour,HAIR,'match'), bodyHair:one(raw.bodyHair,BODY_HAIR,d.bodyHair),
    brand:one(raw.brand,Object.keys(COLLECTIONS),d.brand),
    build:one(raw.build,BUILDS,d.build), top:one(raw.top,TOPS,d.top), shades:typeof raw.shades === 'boolean' && raw.shades,
    name:typeof raw.name === 'string' ? raw.name.trim().slice(0,NAME_MAX) : d.name,
    number:Number.isInteger(raw.number) && raw.number >= 1 && raw.number <= 999 ? raw.number : d.number,
    age:within(raw.age,AGE) ? Math.round(raw.age) : d.age,
    height:within(raw.height,HEIGHT) ? Math.round(raw.height) : d.height,
    level:Object.hasOwn(LEVELS,raw.level) ? raw.level : d.level,
    skin:one(raw.skin,SKIN,d.skin), hair:one(raw.hair,HAIR,d.hair), hairStyle:one(raw.hairStyle,HAIR_STYLES,d.hairStyle), cap:typeof raw.cap === 'boolean' ? raw.cap : d.cap,
    shirt:one(raw.shirt,KIT,d.shirt), shorts:one(raw.shorts,KIT,d.shorts), shoes:one(raw.shoes,KIT,d.shoes) };
}

// What is chosen only when the runner is made: who they are (name, skin) and the starting level training
// grows from. Everything else (the look, bib and age) can change later.
export const FIXED = ['name','skin','level'];

// A change to a card. Once a runner exists (`saved`), the FIXED fields keep their saved values.
export const editCard = (saved, card) => {
  const next = { ...card, v:7 };
  if (saved) for (const field of FIXED) next[field] = saved[field];
  return readCard(next);
};

// Shuffle appearance without changing the runner’s identity or performance.
export function shuffleCard(card, rand = Math.random) {
  const pick = list => list[Math.floor(rand()*list.length)];
  let shorts = pick(KIT); const shirt = pick(KIT);
  if (shorts === shirt) shorts = KIT[(KIT.indexOf(shirt)+4)%KIT.length];
  return { ...card, shape:bodyShape(), build:pick(BUILDS), top:pick(TOPS), shades:rand()<0.3, skin:pick(SKIN), hair:pick(HAIR), hairStyle:pick(HAIR_STYLES), cap:rand() < 0.6,
    shirt, shorts, shoes:pick(KIT), face:readFace({ preset:pick(Object.keys(FACE_PRESETS)) }), iris:pick(Object.keys(IRIS)) };
}

// The body a first run starts from: shaped like run-session.js's RUNNER.
export function cardBody(card) {
  const l = LEVELS[card?.level] || LEVELS.regular;
  return { cs:l.cs, dPrime:l.dPrime, vmax:l.vmax, hrRest:l.hrRest, hrMax:Math.round(hrMaxAt(card?.age ?? newCard().age)) };
}

// A 5 km race at that body's best: recreational runners race 5 km at about 99% of critical speed.
export const fiveK = body => 5000/(0.99*body.cs);

export const bibOf = card => String(card.number).padStart(3,'0');

// What runner-model.js needs to dress and size the runner.
export const lookOf = card => card && { face:card.face, complexion:card.complexion, iris:card.iris, beard:card.beard,
  beardColour:card.beardColour, bodyHair:card.bodyHair,
  shape:card.shape, brand:card.brand, build:card.build, top:card.top, shades:card.shades, skin:card.skin, hair:card.hair, hairStyle:card.hairStyle, cap:card.cap, shirt:card.shirt,
  shorts:card.shorts, shoes:card.shoes, bib:bibOf(card), name:card.name, scale:card.height/176 };
