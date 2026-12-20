// Portable appearance data. No scene, browser or game state is needed.
import { IRIS, readFace, readComplexion } from './runner-face.js';
export { FACE_GROUPS, FACE_PRESETS, COMPLEXIONS, IRIS } from './runner-face.js';

export const HEIGHT = [145,210];
export const SKIN = ['#f3d2b6','#e3b08c','#c98d64','#b96f4c','#8d5536','#5b3826'];
export const HAIR = ['#281f20','#5a3a24','#a5652e','#dcb46e','#b9b3ab','#8b2c1c'];
export const BEARDS = ['clean','shadow','stubble','trimmed','moustache','goatee','full'];
export const BODY_HAIR = ['smooth','light','natural','dense'];
export const HAIR_STYLES = ['short','buzz','fade','curls','long','ponytail','bun','shaved'];
export const BUILDS = ['lean','classic','broad'];
// Percentage adjustments around each build. Older cards use the neutral fit.
export const SHAPE_LIMITS = { shoulders:12, chest:15, waist:14, hips:10, arms:18, thighs:14, calves:18, definition:100 };
export function bodyShape(values) {
  const shape = {};
  for (const [key,limit] of Object.entries(SHAPE_LIMITS)) {
    const value = values?.[key];
    shape[key] = Number.isFinite(value) ? Math.round(Math.max(-limit,Math.min(value,limit))) : 0;
  }
  return shape;
}
export const TOPS = ['tee','singlet'];

export const CHARACTER_VERSION = 1;

const choice = (value,options,fallback)=>options.includes(value) ? value : fallback;
const colour = (value,fallback)=>typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value)
  ? value.toLowerCase() : fallback;

// Only these visual fields cross the boundary. In particular, an appearance
// cannot provide model callbacks, scene transforms or game statistics.
export function readCharacter(raw = {}) {
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) throw new TypeError('Expected a character object');
  if (Object.hasOwn(raw,'version') && raw.version!==CHARACTER_VERSION) throw new RangeError('Unsupported character version');
  const height = Number.isFinite(raw.height) ? Math.round(raw.height) : 176;
  return {
    version:CHARACTER_VERSION,
    height:Math.max(HEIGHT[0],Math.min(HEIGHT[1],height)),
    build:choice(raw.build,BUILDS,'classic'),shape:bodyShape(raw.shape),
    face:readFace(raw.face),complexion:readComplexion(raw.complexion),
    skin:colour(raw.skin,SKIN[2]),iris:choice(raw.iris,Object.keys(IRIS),'brown'),
    hairStyle:choice(raw.hairStyle,HAIR_STYLES,'short'),hair:colour(raw.hair,HAIR[0]),
    beard:choice(raw.beard,BEARDS,'clean'),beardColour:colour(raw.beardColour,'match'),
    bodyHair:choice(raw.bodyHair,BODY_HAIR,'natural'),
    top:choice(raw.top,TOPS,'tee'),shirt:colour(raw.shirt,'#485f86'),
    shorts:colour(raw.shorts,'#242739'),shoes:colour(raw.shoes,'#f3ede2'),
    cap:raw.cap===true,shades:raw.shades===true
  };
}

// Setting a preset starts from that sculpt. A slider patch preserves
// every sibling including custom values on the current sculpt.
export function updateCharacter(previous,patch) {
  const current = readCharacter(previous);
  if (!patch || typeof patch!=='object' || Array.isArray(patch)) throw new TypeError('Expected a character patch');
  return readCharacter({ ...current,...patch,
    shape:{ ...current.shape,...patch.shape },
    face:patch.face?.preset!==undefined ? patch.face : { ...current.face,...patch.face },
    complexion:{ ...current.complexion,...patch.complexion }
  });
}

export function serializeCharacter(value) {
  return JSON.stringify(readCharacter(value),null,2);
}

export function parseCharacter(json) {
  const raw = JSON.parse(json);
  if (!raw || !Object.hasOwn(raw,'version')) throw new TypeError('Missing character version');
  return readCharacter(raw);
}
