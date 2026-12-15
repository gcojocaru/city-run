import { obb } from './geom.js';
import { churchCell } from './church-fronts.js';
export const HOUSE_T = new Set(['house', 'detached', 'semidetached_house', 'terrace', 'bungalow', 'farm', 'farm_auxiliary', 'barn', 'cabin', 'hut', 'villa', 'chapel', 'stable', 'cowshed', 'shed', 'static_caravan', 'allotment_house']);
export const PLAIN_T = new Set(['garage', 'garages', 'shed', 'carport', 'hut', 'roof', 'service', 'storage_tank', 'silo', 'barn', 'farm_auxiliary', 'cowshed', 'stable', 'bunker', 'transformer_tower', 'greenhouse', 'ruins', 'column', 'steps']);
const OFFICE_T = new Set(['office', 'commercial', 'retail', 'supermarket', 'hotel', 'hospital', 'government', 'public', 'civic', 'bank', 'train_station', 'transportation', 'university', 'college']);
const INDUSTRY_T = new Set(['industrial', 'warehouse', 'factory', 'manufacture', 'hangar', 'storage', 'depot']);
const MONUMENT_T = new Set(['triumphal_arch', 'monument', 'memorial', 'obelisk']);
const OLD_T = new Set(['church', 'cathedral', 'chapel', 'mosque', 'synagogue', 'temple', 'monastery', 'school', 'kindergarten', 'museum', 'palace', 'castle', 'theatre']);

// Photo surfaces in textures/ (CC0, Poly Haven, 512 px): [file, metres per repeat, contrast boost after levelling, has a
// bump map (<file>_nor.jpg, OpenGL normals)]. Walls and roofs (buildings.js), and the ground: roads and parking
// (asphalt), sidewalks and paving (pavement), lawns and parks (grass), cobbled streets (cobbles) (world.js). A surface
// with no file is drawn instead (DRAWN: zinc, which no photo library has as a standing-seam sheet).
export const SURFACES = { plaster: ['plastered_wall_02', 2.23, 4.5, true], brick: ['red_bricks_04', 2.5, 1, true], concrete: ['concrete_wall_008', 2.71, 2.2],
  metal: ['corrugated_iron_02', 2.7, 1.3], tiles: ['clay_roof_tiles_02', 2.5, 1, true], gravel: ['tarred_gravel', 2.2, 1.2],
  plaster2: ['painted_plaster_wall', 2, 1.5, true], brick2: ['yellow_brick', 2, 1, true], stone: ['sandstone_blocks_04', 3, 0.8, true],
  slate: ['grey_roof_tiles_02', 1.5, 1, true], zinc: [null, 1.6, 1], cobbles: ['cobblestone_05', 2.4, 1, true],
  asphalt: ['asphalt_02', 3, 1.4, true], pavement: ['concrete_pavement_02', 1.8, 1.3, true], grass: ['grass_ground', 2.51, 1, true] };
// The buildings' texture array: its layers, for the walls (FACADES, wallLayer) and the roofs (roofLayer) alike.
export const WALL_SURFACES = ['plaster', 'brick', 'concrete', 'metal', 'plaster2', 'brick2', 'stone', 'zinc', 'gravel', 'tiles', 'slate'];
const LAYER = k => WALL_SURFACES.indexOf(k);
// Standing-seam zinc on a 2d context of S px a side (SURFACES.zinc: 1.6 m, four pans of 0.4 m): a grey pan between
// raised seams (a lit edge and its shadow), with faint runoff streaks down it. Levelled like the photos after.
export function zincSheet(x, S = 512) {
  const P = S / 4; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 4; i++) {
    const g = 196 + Math.round((r() - 0.5) * 18); x.fillStyle = `rgb(${g},${g},${g})`; x.fillRect(i * P, 0, P, S);
    for (let k = 0; k < 14; k++) { const v = (r() - 0.5) * 0.12; x.fillStyle = v < 0 ? `rgba(0,0,0,${-v})` : `rgba(255,255,255,${v})`; x.fillRect(i * P + 4 + r() * (P - 14), 0, 1 + r() * 6, S); }
  }
  for (let i = 0; i < 4; i++) { const e = i * P; x.fillStyle = 'rgb(236,236,236)'; x.fillRect((e - 3 + S) % S, 0, 3, S); x.fillStyle = 'rgb(118,118,118)'; x.fillRect(e, 0, 3, S); }
}
export const DRAWN = { zinc: zincSheet };
// Facade styles, one column of the wall atlas each: [name, storey height (m), window bay (m), share of windows lit at night,
// WALL_SURFACES layer, wallLayer varies it]. 'mansard' is the zinc slope of a mansard roof, a dormer per bay (the bay of 'classic' below it).
// 'monument': dressed stone with no windows, floodlit at night (buildings.js).
export const FACADES = [['house', 2.9, 3, 0.4, 0], ['panel', 2.75, 6.2, 0.5, 2], ['classic', 3.6, 2.7, 0.45, 0], ['office', 3.7, 1.8, 0.3, 2],
  ['glass', 3.8, 1.5, 0.35, 2], ['industrial', 4.5, 4.5, 0.15, 3], ['brick', 3, 3, 0.4, 1], ['blank', 3, 4, 0, 0], ['mansard', 3.2, 2.7, 0.3, 7],
  ['monument', 3.6, 3, 0, 0], ['clapboard', 2.9, 2.55, 0.42, 4], ['casement', 2.9, 3.65, 0.38, 0],
  ['nave', 11, 5, 0.62, 0], ['belfry', 12, 8, 0, 0], ['loading', 4, 4.5, 0, 3]];
export const FACADE = Object.fromEntries(FACADES.map((f, i) => [f[0], i]));
// The upper storeys' window in a style's atlas cell: [x, y down from the storey's top, w, h] in the cell's metres (FACADES
// bay × storey height), so sills, balconies and shutters (facade-parts.js) line up with the windows the atlas draws.
export const LOGGIA = [3.25, 2.8]; // a panel block's loggia parapet: x and width in its cell (balconies stand out in front of it)
export const WINDOW = { house: [0.95, 0.55, 1.1, 1.4], clapboard: [0.785, 0.42, 0.98, 1.57], casement: [0.875, 0.6, 1.9, 1.32], brick: [0.95, 0.55, 1.1, 1.45], classic: [0.78, 0.75, 1.14, 2.1], panel: [0.8, 0.6, 1.5, 1.45] };
// Which styles are workplaces: their windows follow office hours, the rest follow home life.
export const WORK_STYLES = [FACADE.office, FACADE.glass, FACADE.industrial];
// How much of each style's night share of windows is lit at this hour (0–1, local hour 0–24): homes fill up in the
// evening and empty after midnight, offices light up for the working day and empty after it, shopfronts close at night
// (a few displays stay lit). The share only matters while it's dark (the facades' emissiveIntensity).
const LIT_AT = { home: [[0, 0.55], [2, 0.2], [4.5, 0.1], [6, 0.3], [7.5, 0.6], [9, 0.35], [17, 0.6], [19, 1], [22.5, 1], [24, 0.55]],
  work: [[0, 0.06], [6, 0.06], [7.5, 0.5], [9, 1], [17, 1], [18.5, 0.6], [20, 0.2], [22, 0.08], [24, 0.06]],
  shop: [[0, 0.15], [7, 0.15], [8.5, 1], [20, 1], [21.5, 0.3], [24, 0.15]] };
export function litShare(hour) {
  const h = ((hour % 24) + 24) % 24, at = pts => { let i = 1; while (pts[i][0] < h) i++; const [a, u] = pts[i - 1], [b, v] = pts[i]; return u + (v - u) * (h - a) / (b - a); };
  return { home: at(LIT_AT.home), work: at(LIT_AT.work), shop: at(LIT_AT.shop) };
}

// How untagged buildings look by region, found from the country the map data lies in (road-layout.js countryCode): the
// facade mix under 9 m, from 9 to 14 m and over 14 m tall (free: over 14 m with no party wall, a modern block rather
// than one of a terrace); wall colours by style and pitched-roof colours to use instead of the defaults (buildings.js);
// the share of metal roofs; the share of classic blocks in dressed stone and of brick buildings in yellow brick
// (wallLayer); and whether terraced apartment blocks get mansard roofs (mansardRoof).
// Anywhere else keeps the generic mix, which builds panel blocks first.
const GENERIC = { low: { house: 0.75, brick: 0.25 }, mid: { classic: 0.55, panel: 0.225, brick: 0.225 }, tall: { panel: 0.65, classic: 0.35 }, metal: 0.3, stone: 0.25, yellow: 0.25 };
const OCHRE = ['#efe4cf', '#e8c99a', '#dcae78', '#f1e9da', '#d79a6a', '#e9cfa8', '#c98b5e', '#e5bf8f', '#f3efe6'];
export const REGIONS = [
  { name: 'Moldovan', countries: 'MD', panels: { balconies: 0.94, enclosed: 0.69, slabFloors: [5, 9] }, metal: 0.42, stone: 0.55, yellow: 0.65,
    low: { classic: 0.48, house: 0.42, brick: 0.1 }, mid: { classic: 0.73, panel: 0.17, brick: 0.1 }, tall: { panel: 0.72, classic: 0.28 },
    walls: { classic: ['#e7d8b9','#e8e3cf','#d6d4bb','#dfc4a5','#e9dfcf','#cdc2a8'], house: ['#efe1c6','#e6dac2','#d6c8b0','#c9d4cf'],
      panel: ['#d8d5ca','#c5c1b9','#dbccb4','#d5d8d4'] }, roofs: ['#686f6a','#814f42','#626668','#70655d','#694743'] },
  { name: 'French', countries: 'FR BE LU MC', mansard: true, metal: 0.05, stone: 0.85, yellow: 0.2, low: { house: 0.85, brick: 0.15 }, mid: { classic: 0.8, house: 0.1, brick: 0.1 }, tall: { classic: 1 }, free: { panel: 0.55, office: 0.3, classic: 0.15 },
    walls: { classic: ['#e8dcc6', '#e2d4ba', '#ded0b4', '#ece3d1', '#d6c8ac', '#e5d8bf', '#cfc0a2'], house: ['#eee8dc', '#e6dccb', '#ddd2bf', '#d6c7ad', '#efe9df', '#cdbfa8'] },
    roofs: ['#4c5059', '#55585d', '#5c6882', '#9c4f34', '#a5603f'] },
  { name: 'British', countries: 'GB IE IM JE GG', metal: 0.05, stone: 0.3, yellow: 0.4, low: { brick: 0.6, house: 0.4 }, mid: { brick: 0.55, classic: 0.35, panel: 0.1 }, tall: { panel: 0.35, classic: 0.3, office: 0.2, brick: 0.15 },
    walls: { classic: ['#ece6d8', '#e4dccb', '#d9cfbb', '#c9a77f', '#b98c66', '#a0583f'] }, roofs: ['#4c5059', '#555a61', '#4a4f57', '#5f5a55', '#8b5a44'] },
  { name: 'Mediterranean', countries: 'ES PT IT GR MT CY HR ME AL SM VA AD', metal: 0.05, stone: 0.2, yellow: 0.15, low: { house: 0.9, brick: 0.1 }, mid: { classic: 0.6, house: 0.25, panel: 0.15 }, tall: { classic: 0.55, panel: 0.4, office: 0.05 },
    walls: { classic: OCHRE, house: OCHRE, panel: OCHRE }, roofs: ['#a5603f', '#9c4f34', '#b2694a', '#8f4a36', '#b87650'] },
  { name: 'North American', countries: 'US CA', metal: 0.1, stone: 0.15, yellow: 0.15, low: { house: 0.75, brick: 0.25 }, mid: { brick: 0.55, office: 0.25, classic: 0.2 }, tall: { office: 0.45, brick: 0.3, glass: 0.25 },
    walls: { house: ['#efece4', '#e4d9c3', '#d6dde3', '#c4d0c0', '#f0d9b5', '#d8c3d6', '#b7c7d8', '#e9e2cf', '#cfc6b8'], classic: ['#7a5444', '#8a6250', '#a07a62', '#c8b79c', '#b5a48a'] },
    roofs: ['#4b4b4d', '#5a524b', '#3f4247', '#6a6259', '#55585c'] }];
export const regionOf = code => REGIONS.find(r => r.countries.split(' ').includes(code)) || GENERIC;

// Which layer of the buildings' texture array (WALL_SURFACES) a building's walls take: dressed stone for a monument, a
// stone building:material, or a region's share of classic blocks (Paris's ashlar); else the style's own surface (FACADES),
// half of the plastered buildings in the second plaster and a region's share of the brick ones in yellow brick, so the
// untagged buildings along a street don't all show one photo. rnd: the building's own random.
const STONE_M = new Set(['stone', 'sandstone', 'limestone', 'granite', 'marble']);
export function wallLayer(t, style, region = GENERIC, rnd = Math.random) {
  const mat = String(t['building:material'] || '').toLowerCase(), own = WALL_SURFACES[FACADES[style][4]];
  if (style === FACADE.nave || style === FACADE.belfry || style === FACADE.monument || (STONE_M.has(mat) && style !== FACADE.glass) || (style === FACADE.classic && !mat && rnd() < (region.stone ?? 0))) return LAYER('stone');
  if (own === 'plaster' && mat !== 'plaster') return LAYER(rnd() < 0.5 ? 'plaster2' : 'plaster');
  if (own === 'brick') return LAYER(rnd() < (region.yellow ?? 0) ? 'brick2' : 'brick');
  return FACADES[style][4];
}
// Which layer a pitched roof takes (its roof:material, lower case; metal: a metal roof; grey: its colour is grey): zinc
// and slate as tagged, metal sheet on any other metal roof, slate for stone slabs and for untagged grey roofs, else clay
// tiles. Flat roofs are tarred gravel and a mansard's flat top zinc (buildings.js).
export function roofLayer(rm, metal, grey) {
  return LAYER(rm === 'zinc' ? 'zinc' : rm === 'slate' || rm === 'stone' ? 'slate' : metal ? 'metal' : !rm && grey ? 'slate' : 'tiles');
}

// Whether a block without a roof:shape tag gets a mansard roof: where the region builds them, on 4- to 9-storey apartment
// blocks (14–34 m) in a terrace (sharing a wall), not on houses, offices, churches, sheds or industry, nor on concrete,
// glass or metal fronts.
export function mansardRoof(t, type, levels, height, region, terraced = true) {
  if (!region.mansard || !terraced || t['roof:levels'] === '0' || [PLAIN_T, HOUSE_T, OFFICE_T, INDUSTRY_T, OLD_T].some(s => s.has(type))) return false;
  if (['concrete', 'glass', 'mirror', 'metal'].includes(String(t['building:material'] || '').toLowerCase())) return false;
  return levels ? levels >= 4 && levels <= 9 : height ? height >= 14 && height <= 34 : type === 'apartments' || type === 'residential';
}

// A building that is all below the street: a metro or railway station's halls, an underground car park. Mapped with
// location=underground or as a tunnel, or on a negative layer with nothing said about storeys or a height above
// ground (a building under a bridge is put on layer -1 too, but says how tall it is). Such outlines aren't drawn.
export function isUnderground(t) {
  if (t.location === 'underground' || (t.tunnel && t.tunnel !== 'no')) return true;
  return Number(t.layer) < 0 && !(Number(t['building:levels']) > 0) && !(Number(t.height) > 0);
}

// A monument rather than a building people live or work in: a triumphal arch, an obelisk, a memorial. historic=monument
// counts only on a building of no particular type (it is sometimes put on listed palaces and churches), and a plaque on
// a house doesn't.
export function isMonument(t) {
  if (MONUMENT_T.has(t.building) || MONUMENT_T.has(t['building:part']) || t.man_made === 'obelisk') return true;
  return (t.historic === 'monument' || t.historic === 'memorial') && (!t.building || t.building === 'yes') && !/plaque/.test(t.memorial || '');
}

// Long, shallow residential slabs have repeating bays on their long faces and plain end walls.
// A nameless footprint needs a measured multi-storey height. Only fill missing levels for known homes.
export function apartmentSlab(t, type, ring, area, region, roll) {
  const use = t['building:use'] || type;
  const home = use === 'apartments' || use === 'residential';
  const year = parseInt(t.start_date || t['building:start_date']);
  if ((!home && use !== 'yes') || (!home && (t.amenity || t.shop || t.office || t.tourism)) ||
      t.historic || t.heritage || t['building:architecture'] || year < 1955 || year > 1999 ||
      (t['building:material'] && !['concrete','concrete_panels'].includes(t['building:material'])) ||
      area < 320 || ring.length > 80) return null;
  const levels = parseFloat(t['building:levels']), height = parseFloat(t.height);
  if (levels ? levels < 4 : height ? height < 11 : !home) return null;
  if (!region.panels && !['concrete','concrete_panels'].includes(t['building:material'])) return null;
  const box = obb(ring);
  if (!box || box.hl < 15 || box.hl < box.hw * 2 || box.hw < 4.5 || box.hw > 10.5 || area < 0.76 * box.ar) return null;
  const ends = ring.map(([x,z], i) => {
    const [a,b] = ring[(i+1)%ring.length];
    return Math.abs((a-x)*box.ux + (b-z)*box.uz) < Math.hypot(a-x,b-z)*0.25;
  });
  const floors = region.panels?.slabFloors;
  return { ends, levels: !height && !levels && floors ? floors[roll < 0.65 ? 0 : 1] : 0 };
}

// t: the building's tags; top: its height (m); rnd: its seeded random; region: regionOf(country); terraced: it shares a
// wall with another building. Tags decide first, then type, then height and the region's mix.
export function facadeStyle(t, type, top, rnd, region = GENERIC, terraced = true, slab = null) {
  const mat = String(t['building:material'] || '').toLowerCase();
  if (PLAIN_T.has(type) || t.windows === 'no') return FACADE.blank;
  if (mat === 'glass' || mat === 'mirror' || top > 60 || (OFFICE_T.has(type) && top > 30 && rnd() < 0.6)) return FACADE.glass;
  if (mat === 'metal' || INDUSTRY_T.has(type)) return FACADE.industrial;
  if (mat === 'brick') return FACADE.brick;
  if (HOUSE_T.has(type) || mat === 'wood' || mat === 'timber_framing') return FACADE.house;
  if (OFFICE_T.has(type)) return FACADE.office;
  if (OLD_T.has(type) || t.heritage || t.historic || t['building:architecture']) return FACADE.classic;
  if (mat === 'concrete' || mat === 'concrete_panels' || slab) return FACADE.panel;
  const year = parseInt(t.start_date || t['building:start_date']);
  if (region.panels && ['apartments','residential'].includes(type)) {
    if (year < 1955) return FACADE.classic;
    if (year <= 1999 && top >= 11) return FACADE.panel;
  }
  const mix = top < 9 ? region.low : top >= 14 ? (!terraced && region.free) || region.tall : region.mid, styles = Object.keys(mix);
  let x = rnd(); for (const s of styles) if ((x -= mix[s]) < 0) return FACADE[s];
  return FACADE[styles.at(-1)];
}

// Refine a house without changing its footprint, storey height or the random stream for its roof.
// Explicit masonry stays masonry. Only infer timber siding in regions where it is common.
export function houseFront(tags, region, roll) {
  const mat = String(tags['building:material'] || '').toLowerCase();
  if (['wood', 'weatherboard', 'clapboard', 'wood_panels'].includes(mat)) return FACADE.clapboard;
  if (!mat && region.name === 'North American' && roll < 0.52) return FACADE.clapboard;
  if (tags['building:architecture'] === 'modern' || roll > 0.65) return FACADE.casement;
  return FACADE.house;
}

// Storeys of window rows between y0 and top: tagged levels set the storey height, otherwise the style does.
export function floorGrid(style, top, y0, levels) {
  const floors = Math.max(1, Math.round((top - y0) / (levels ? top / levels : FACADES[style][1])));
  return { floors, floorH: (top - y0) / floors };
}

// Window bays along a ring: edges meeting at under ~25° form one run, and every run holds a whole number of bays, so a
// corner never cuts a window. Runs shorter than 0.6 bay get none (u stays put). Returns [u at start, u at end] per edge.
export function bayCoords(ring, bay, u = 0) {
  const n = ring.length, L = [], D = [];
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); L.push(l); D.push(l > 1e-6 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : null); }
  const corner = i => { if (!D[i]) return false; let p = (i + n - 1) % n; while (!D[p] && p !== i) p = (p + n - 1) % n; return D[p][0] * D[i][0] + D[p][1] * D[i][1] < 0.9; };
  let s = 0; while (s < n && !corner(s)) s++; if (s === n) s = 0; // a ring without corners (a round tower) is one run
  const out = [];
  for (let k = 0; k < n;) {
    let m = 0, len = 0; do len += L[(s + k + m++) % n]; while (k + m < n && !corner((s + k + m) % n));
    const f = len < 0.6 * bay ? 0 : Math.max(1, Math.round(len / bay)) / len;
    for (let j = 0; j < m; j++) { const i = (s + k + j) % n; out[i] = [u, u += L[i] * f]; }
    u = Math.round(u); k += m;
  }
  return out;
}

// Levels photo pixels (RGBA bytes, in place) so each channel averages target (0–1), with the spread around it scaled by
// contrast: the building colour then gives the hue and the photo only the surface.
export function levelPhoto(d, target, contrast = 1) {
  const m = [0, 0, 0], n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) { m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; }
  for (let c = 0; c < 3; c++) m[c] = m[c] / n || 1;
  for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, Math.round(target * 255 * (1 + contrast * (d[i + c] / m[c] - 1)))));
  return d;
}

// The wall atlas: one 256 px column per FACADES style, the ground floor in the bottom row and upper floors above it. Drawn
// twice: layer 'color' (wall areas light grey, multiplied by the building colour and the photo surface) and layer 'mask'
// (R: keeps its own colour, G: window glass, B: the style's share of lit windows).
export const ATLAS_CELL = 256;
export function wallAtlas(ctx, layer) {
  const S = ATLAS_CELL, color = layer === 'color';
  FACADES.forEach(([name, floor, bay, lit], col) => [true, false].forEach(ground => {
    ctx.save(); ctx.translate(col * S, ground ? S : 0);
    const sx = S / bay, sy = S / floor, B = Math.round(lit * 255);
    // kind 0: wall (grey level g, takes the building colour), 1: trim with its own colour, 2: glass. Metres, y down from the ceiling.
    const R = (kind, c, x, y, w, h) => { ctx.fillStyle = color ? (typeof c === 'number' ? `rgb(${c * 255},${c * 255},${c * 255})` : c) : `rgb(${kind ? 255 : 0},${kind === 2 ? 255 : 0},${B})`; ctx.fillRect(x * sx, y * sy, w * sx, h * sy); };
    const shade = (a, x, y, w, h) => { if (color) { ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(x * sx, y * sy, w * sx, h * sy); } };
    const fade = (a, x, y, w, h) => { if (!color) return; const g = ctx.createLinearGradient(0, y * sy, 0, (y + h) * sy); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x * sx, y * sy, w * sx, h * sy); };
    const glass = (x, y, w, h, top = '#8ea3b0', bottom = '#2c3942') => {
      if (!color) return R(2, 0, x, y, w, h);
      const g = ctx.createLinearGradient(0, y * sy, 0, (y + h) * sy); g.addColorStop(0, top); g.addColorStop(0.45, '#4d5f6b'); g.addColorStop(1, bottom);
      R(2, g, x, y, w, h); shade(0.25, x, y, w, 0.06);
    };
    // a framed window with mullions (cols lights across, a transom tr metres below its top) and a sill that streaks the wall below
    const win = (x, y, w, h, { frame = '#e9e8e3', f = 0.07, cols = 2, tr = 0, sill = '#cfcac0', streaks = true } = {}) => {
      R(0, 0.5, x, y, w, h); x += 0.06; y += 0.07; w -= 0.09; h -= 0.08; // the reveal: the frame sits back in a shaded opening
      R(1, frame, x, y, w, h); glass(x + f, y + f, w - 2 * f, h - 2 * f);
      for (let i = 1; i < cols; i++) R(1, frame, x + w * i / cols - f / 2, y, f, h);
      if (tr) R(1, frame, x, y + tr, w, f);
      if (sill) { R(typeof sill === 'number' ? 0 : 1, sill, x - 0.08, y + h, w + 0.16, 0.06); shade(0.18, x - 0.06, y + h + 0.06, w + 0.12, 0.04); }
      if (streaks) for (const sx0 of [x - 0.04, x + w - 0.02]) fade(0.13, sx0, y + h + 0.06, 0.07, floor - y - h);
    };
    const plinth = (h, c = 0.6, kind = 0) => { R(kind, c, 0, floor - h, bay, h); R(kind, typeof c === 'number' ? Math.min(1, c + 0.15) : c, 0, floor - h, bay, 0.04); fade(0.19, 0, floor - h, bay, -0.36); };
    R(0, 0.93, 0, 0, bay, floor);
    if (name === 'nave' || name === 'belfry') churchCell(ctx, S, color, name === 'belfry', !ground, B);
    else if (name === 'house') { win(...WINDOW.house, { tr: 0.38 }); if (ground) plinth(0.45); }
    else if (name === 'clapboard') {
      // The lip of the overlapping boards, a white casing and a double-hung sash.
      for (let i = 0; i < 19; i++) {
        const y = i * floor / 19;
        R(0, 0.69, 0, y, bay, 0.018); fade(0.25, 0, y + 0.018, bay, 0.052);
        R(0, 1, 0, y + 0.129, bay, 0.02);
      }
      R(1, '#ebe6d8', 0.69, 0.35, 1.17, 1.67);
      R(1, '#fff9e9', 0.62, 0.26, 1.31, 0.095); fade(0.46, 0.62, 0.355, 1.31, 0.092);
      win(...WINDOW.clapboard, { frame: '#f1eee4', cols: 1, tr: 0.68, f: 0.055 });
      for (const x of [1.15, 1.41]) R(1, '#e0ddcc', x, 0.53, 0.024, 0.65);
      R(1, '#e0ddcc', 0.89, 0.84, 0.8, 0.025);
      if (ground) plinth(0.43, '#989082', 1);
    } else if (name === 'casement') {
      // A broad three-light opening with a deep lintel, a dark frame and a projecting stone sill.
      R(0, 0.79, 0.76, 0.46, 2.13, 0.14); fade(0.38, 0.76, 0.6, 2.13, 0.09);
      win(...WINDOW.casement, { frame: '#354348', cols: 3, f: 0.062, sill: '#c7c2b4' });
      if (ground) plinth(0.57, '#837d72', 1);
    } else if (name === 'brick') {
      R(0, 0.97, 0, 0, bay, floor); R(0, 0.83, 0.85, 0.32, 1.3, 0.22); // soldier course over the window
      for (let i = 0; i < 16; i++) R(0, 0.93 + 0.06 * Math.sin(7 * i), 0.85 + i * 0.081, 0.33, 0.071, 0.2);
      win(...WINDOW.brick, { frame: '#efeee9', tr: 0.38, sill: '#bfb9ae' }); if (ground) plinth(0.4, '#8f8b84', 1);
    } else if (name === 'panel') {
      R(0, 0.72, 0, 0, bay, 0.03); R(0, 0.75, 0, 0, 0.03, floor); R(0, 0.75, 3.1, 0, 0.03, floor); // panel joints
      win(...WINDOW.panel, { cols: 3, f: 0.06 });
      if (ground) { plinth(0.6, '#9d9a94', 1); }
      else { // loggia: a dark recess, the balcony door and window behind a parapet panel
        R(0, 0.42, 3.35, 0.12, 2.6, 2.63); R(1, '#e4e3de', 3.6, 0.42, 0.85, 2.0); glass(3.66, 0.48, 0.73, 1.9); R(1, '#e4e3de', 4.6, 0.42, 1.15, 1.25); glass(4.66, 0.48, 1.03, 1.13);
        const [lx, lw] = LOGGIA; R(0, 0.86, lx, 1.6, lw, 1.15); R(0, 1, lx, 1.6, lw, 0.05); shade(0.12, lx, 2.7, lw, 0.05);
      }
    } else if (name === 'classic') {
      R(0, 0.86, 0, 0, bay, floor);
      if (ground) { for (let y = 0.4; y < floor - 0.5; y += 0.42) { R(0, 0.68, 0, y, bay, 0.035); R(0, 0.97, 0, y + 0.035, bay, 0.02); } win(0.78, 0.6, 1.14, 2.25, { frame: '#d8d3c8', f: 0.08, tr: 0.55, sill: 0.98 }); plinth(0.5, '#9b968c', 1); }
      else {
        R(0, 1, 0, 0, bay, 0.16); shade(0.25, 0, 0.16, bay, 0.035); // string course
        R(0, 0.98, 0.66, 0.63, 1.38, 2.36); shade(0.12, 0.66, 0.63, 0.06, 2.36); // surround
        R(0, 1, 0.56, 0.42, 1.58, 0.18); shade(0.3, 0.56, 0.6, 1.58, 0.04); // cornice over the window
        win(...WINDOW.classic, { frame: '#d8d3c8', f: 0.08, tr: 0.5, sill: 0.98 });
      }
    } else if (name === 'office') {
      R(0, 0.9, 0, 0, bay, floor);
      const top = ground ? 0.25 : 0.4, h = ground ? floor - 0.45 : 2.45;
      glass(0, top, bay, h, '#97abb6', '#26323a'); R(1, '#54595c', 0, top, 0.045, h); R(1, '#54595c', bay - 0.045, top, 0.045, h); R(1, '#54595c', 0, top + h - 0.05, bay, 0.05);
      if (ground) plinth(0.2, '#3d3d3f', 1); else shade(0.2, 0, top + h, bay, 0.04);
    } else if (name === 'glass') {
      glass(0, 0, bay, ground ? floor : floor - 0.4, '#7f9cab', '#2a3d49'); if (!ground) R(1, '#34414b', 0, floor - 0.4, bay, 0.4);
      R(1, '#8a9197', 0, 0, 0.04, floor); R(1, '#8a9197', bay - 0.04, 0, 0.04, floor); R(1, '#8a9197', 0, 0, bay, 0.03);
      if (ground) { R(1, '#8a9197', 0, 2.6, bay, 0.05); plinth(0.12, '#2f3133', 1); }
    } else if (name === 'loading') {
      R(1,'#454b4e',0,0,bay,floor);
      R(1,'#a1a6a4',0.21,0.21,bay-0.42,floor-0.29);
      for (let i=0; i<16; i++) {
        const y = 0.21 + i*0.23;
        R(1,'#656b6c',0.21,y,bay-0.42,0.036);
        R(1,'#c0c4ba',0.21,y+0.036,bay-0.42,0.021);
      }
      for (let i=0; i<4; i++) {
        const x=0.45+i*0.96;
        R(1,'#323b3c',x,1.17,0.73,0.33);
        glass(x+0.05,1.22,0.63,0.23);
      }
      for (const x of [0.04,bay-0.17]) for (let i=0;i<4;i++) R(1,'#d8a749',x,2.66+0.37*i,0.13,0.18);
      fade(0.6,0.21,0.21,bay-0.42,0.38);
    } else if (name === 'industrial') {
      if (ground) plinth(0.9, '#a09d97', 1);
      else { R(1, '#7d8287', 0.3, 0.4, 3.9, 0.8); for (let x = 0.36; x < 4.1; x += 0.63) glass(x, 0.46, 0.57, 0.68, '#b9c4c8', '#7d8a90'); fade(0.15, 0.3, 1.2, 3.9, 1.5); }
    } else if (name === 'mansard') { // zinc with standing seams, and a dormer with a stepped stone cap, its window low on the slope
      for (let x = 0.12; x < bay; x += 0.45) R(0, 0.78, x, 0, 0.025, floor);
      R(1, '#e4dfd4', 0.92, 0.36, 0.86, 0.1); R(1, '#e4dfd4', 0.74, 0.46, 1.22, 0.14); shade(0.35, 0.74, 0.6, 1.22, 0.05);
      R(0, 0.55, 0.82, 0.6, 1.06, 1.95); win(0.88, 0.72, 0.94, 1.6, { frame: '#ecebe6', tr: 0.42, sill: '#d9d4c9', streaks: false });
      shade(0.3, 0.82, 2.55, 1.06, 0.12);
    } else if (name === 'monument') { // ashlar: courses of 0.6 m, blocks 1.5 m long laid half over half; a deeper plinth
      for (let y = 0.6, i = 0; y < floor; y += 0.6, i++) { R(0, 0.74, 0, y - 0.02, bay, 0.025); R(0, 0.98, 0, y + 0.005, bay, 0.015); }
      for (let i = 0; i < 6; i++) for (let x = i % 2 ? 0.75 : 0; x < bay; x += 1.5) R(0, 0.78, x, i * 0.6, 0.025, 0.58);
      if (ground) plinth(1.2, 0.8);
    } else if (ground) plinth(0.35);
    ctx.restore();
  }));
}

// One face spans a straight run of the footprint, including nodes inserted to mark entrances.
export function facadeWalls(ring, winding, courtyard = false) {
  const corners = ring.filter((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length];
    const ax = p[0] - a[0], az = p[1] - a[1], bx = b[0] - p[0], bz = b[1] - p[1];
    return ax * bx + az * bz <= 0 || Math.abs(ax * bz - az * bx) > 0.015 * Math.hypot(b[0] - a[0], b[1] - a[1]);
  });
  const walls = [];
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i], b = corners[(i + 1) % corners.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 1.2) continue;
    const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
    walls.push({ a, b, dx, dz, nx: winding * dz, nz: -winding * dx, length, courtyard });
  }
  return walls;
}

function alongWall(wall, p) {
  const x = p[0] - wall.a[0], z = p[1] - wall.a[1];
  const along = x * wall.dx + z * wall.dz;
  if (along < -0.08 || along > wall.length + 0.08 || Math.abs(x * wall.nx + z * wall.nz) > 0.08) return null;
  return along;
}

export function onOutline(wall, outline) {
  return outline.some(edge => edge.nx * wall.nx + edge.nz * wall.nz > 0.99 &&
    alongWall(edge, wall.a) !== null && alongWall(edge, wall.b) !== null);
}

export function isRetail(tags) {
  return ['retail', 'supermarket', 'kiosk'].includes(tags['building:use']) ||
    ['retail', 'supermarket', 'kiosk'].includes(tags.building) ||
    ['retail', 'supermarket', 'kiosk'].includes(tags['building:part']) ||
    Boolean(tags.shop && !['no', 'vacant', 'closed', 'disused'].includes(tags.shop));
}

// The score is distance to a street in front of the wall. Lower scores are better.
export function planFronts(walls, entrances, streetScore) {
  const faces = walls.map(wall => ({
    wall, doors: [], score: wall.courtyard ? Infinity : streetScore(wall)
  }));
  for (const p of entrances) {
    let best = null, center = 0, bestClearance = -Infinity;
    for (const face of faces) {
      const along = alongWall(face.wall, p);
      if (along === null) continue;
      const clearance = Math.min(along, face.wall.length - along);
      if (clearance > bestClearance || (clearance === bestClearance && face.score < best.score)) {
        best = face;
        center = Math.max(0.59, Math.min(face.wall.length - 0.59, along));
        bestClearance = clearance;
      }
    }
    if (best && best.doors.every(d => Math.abs(d - center) >= 1.12)) best.doors.push(center);
  }
  if (!entrances.length) {
    let front;
    for (const f of faces) if (f.wall.infer && Number.isFinite(f.score) && (!front || f.score < front.score)) front = f;
    if (front) {
      const { length, fac, retail } = front.wall;
      if (fac?.style === FACADE.panel && !retail && length >= 26) {
        // Stairwells span roughly three bays. Put the door in the windowless half of its bay.
        const bays = Math.round(length / FACADES[FACADE.panel][2]), cores = Math.max(2, Math.round(bays / 3));
        for (let i = 0; i < cores; i++) {
          const bay = Math.floor((i + 0.5) * bays / cores);
          front.doors.push((bay + 0.74) * length / bays);
        }
      } else front.doors.push(length / 2);
    }
  }
  for (const face of faces) {
    face.shop = face.wall.retail && !face.wall.courtyard && (Number.isFinite(face.score) || face.doors.length > 0);
    face.doors.sort((a,b) => a-b);
  }
  return faces.filter(face => face.shop || face.doors.length);
}

// Store each bay separately so a mapped entrance can split a row of display windows.
export function shopBays(length, doors) {
  const bays = [];
  function fill(start, end) {
    const span = end - start;
    if (span < 1.2) return;
    const count = Math.min(40, Math.max(1, Math.round(span / 2.8)));
    for (let i = 0; i < count; i++) bays.push([start + span * i / count, start + span * (i + 1) / count]);
  }
  let start = 0.12;
  for (const door of doors) {
    fill(start, door - 0.58);
    start = door + 0.58;
  }
  fill(start, length - 0.12);
  return bays;
}

// House and shop doors, pairs of unlit and lit displays, then a shared stairwell door.
export const STAIR_DOOR = 12, FRONT_TILES = STAIR_DOOR + 1;
export function displayTile(kind, id, bay, lit) {
  const variant = kind === 'flowers' ? 3 : ['restaurant','bar','cafe'].includes(kind) ? 2 :
    ['books','grocery','pharmacy'].includes(kind) ? 1 : kind === 'bakery' ? 0 : (Math.abs(id) + Math.floor(bay/2)) % 3;
  // Break up long shopfronts with quieter panes of glass and a side curtain.
  const curtain = (bay + Math.abs(id)) % 4 === 3 && bay > 0;
  return 2*(curtain ? 4 : variant) + (lit ? 3 : 2);
}

function displayWindow(ctx, rect, variant, night) {
  function oval(color,x,y,w,h,angle=0) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(x,y,w,h,angle,0,2*Math.PI); ctx.fill();
  }
  const frame = night ? '#3d3027' : '#39484a';
  if (variant === 1) {
    // Two stocked shelves with a narrow band of labels.
    const goods = ['#a77e56','#9a6054','#baaa82','#5b706c','#8f8a6e'];
    for (const y of [64,90]) {
      rect(frame,5,y,118,4);
      for (let i=0; i<14; i++) {
        const h = 9 + (i*13+y)%11, x = 9+i*8;
        rect(night ? '#67513c' : goods[(i+y)%goods.length],x,y-h,6,h);
        rect(night ? '#ad8963' : '#cfbc96',x,y-h+3,6,2);
      }
    }
  } else if (variant === 2) {
    for (const x of [34,92]) {
      rect(frame,x,28,1,17);
      oval(night ? '#ffdf9e' : '#e4c584',x,47,8,3);
      oval(frame,x,45,8,4);
      rect(frame,x-22,80,44,4); rect(frame,x-2,84,5,22);
      rect(night ? '#6c533b' : '#d7c5a0',x-9,73,8,7);
      rect(frame,x+9,63,3,17);
      oval(night ? '#605441' : '#5f7958',x+10,63,5,3);
      oval(night ? '#605441' : '#5f7958',x+12,60,3,4,0.6);
    }
  } else if (variant === 3) {
    rect(frame,5,93,118,5);
    for (const x of [21,46,82,106]) {
      rect(night ? '#633921' : '#ae7350',x-7,78,14,15);
      for (let i=0; i<5; i++) {
        const y = 39 + (i*11+x)%27, u = x-9+i*4;
        rect(night ? '#443626' : '#476451',u,y,2,78-y);
        const petal = night ? '#824037' : ['#cd7477','#ecc391','#ede1bb'][(x+i)%3];
        oval(night ? '#403220' : '#456657',u+3,y+8,5,1.8,-0.6);
        oval(night ? '#403220' : '#55735c',u-2,y+14,5,2,0.6);
        for (let j=0; j<5; j++) oval(petal,u+2*Math.cos(j*1.26),y+2*Math.sin(j*1.26),2,2);
        oval(night ? '#663622' : '#e7ae52',u,y,1.5,1.5);
      }
    }
  } else if (variant === 4) {
    for (let i=0; i<7; i++) {
      rect(night ? '#604933' : '#536365',6+i*4,30,4,76);
      rect(night ? '#8e6746' : '#6d8080',6+i*4,30,2,76);
    }
    rect(frame,5,98,118,8);
  } else {
    for (const [x,y,w,h] of [[11,77,14,12],[29,67,9,22],[45,73,16,16],[76,70,12,19],[94,79,18,10]])
      rect(night ? '#504438' : '#74756b',x,y,w,h);
    rect(frame,5,89,118,4);
  }
  if (!night) for (let i=0; i<73; i++) {
    rect('rgba(192,222,237,0.14)',12+i*0.54,31+i,13,1);
    rect('rgba(192,222,237,0.09)',29+i*0.54,31+i,4,1);
  }
}

export function facadeAtlas(ctx, emissive) {
  const tile = 128;
  for (let index = 0; index < FRONT_TILES; index++) {
    ctx.save();
    ctx.translate(index * tile, 0);
    const rect = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
    rect(emissive ? '#000' : '#344348', 0, 0, tile, tile);
    if (index === STAIR_DOOR) {
      if (!emissive) {
        rect('#a6aba1', 2, 1, 124, 127);
        rect('#202c30', 9, 4, 110, 122);
        rect('#425656', 13, 7, 101, 116);
        rect('#2d4141', 18, 51, 90, 66);
        for (const x of [24,86]) rect('#506462', x, 55, 15, 58);
        rect('#151d22', 87, 63, 19, 17);
        rect('#c0c5bb', 90, 66, 10, 3);
        rect('#c2c6bc', 73, 64, 4, 20);
      }
      for (const x of [19,64]) rect(emissive ? '#bc8753' : '#78929b', x, 10, 41, 34);
    } else if (index === 0) {
      if (!emissive) {
        // Painted surround, recessed timber panels and a four-pane light above a brass handle.
        rect('#d6ccba', 3, 1, 122, 127);
        rect('#352721', 10, 5, 108, 123);
        rect('#694637', 14, 7, 101, 118);
        rect('#36261e', 21, 11, 87, 44);
        const glass = ctx.createLinearGradient(0, 12, 0, 54);
        glass.addColorStop(0, '#91aab4'); glass.addColorStop(1, '#394952');
        for (const x of [24, 66]) {
          for (const y of [13, 34]) rect(glass, x, y, 39, 19);
          rect('#96725a', x, 62, 39, 55);
          rect('#3a2924', x, 61, 37, 54);
          rect('#614131', x + 4, 64, 31, 50);
        }
        rect('#2d201b', 94, 69, 17, 3);
        rect('#d5b273', 94, 68, 17, 2);
        rect('#989087', 1, 124, 126, 4);
      }
    } else {
      const door = index === 1;
      const luminous = emissive && index % 2 === 1;
      if (!emissive || luminous) {
        const glass = ctx.createLinearGradient(0, 10, 0, 108);
        glass.addColorStop(0, emissive ? '#e8b983' : '#90aaab');
        glass.addColorStop(0.64, emissive ? '#c19365' : '#647a79');
        glass.addColorStop(1, emissive ? '#5b4837' : '#394c50');
        ctx.fillStyle = glass;
        ctx.fillRect(5, 6, 118, door ? 106 : 100);
        if (!door) displayWindow(ctx, rect, Math.floor((index-2)/2), emissive);
        const frame = emissive ? '#000' : '#314246';
        rect(frame, 5, 27, 118, 3);
        if (!door) rect(frame, 64, 5, 3, 102);
        else rect(emissive ? '#000' : '#bcc1b8', 101, 57, 4, 24);
      }
      if (!emissive && !door) rect('#b3a998', 1, 108, 126, 6);
    }
    ctx.restore();
  }
}

// Keep a loading bay beside the pedestrian door on the public face of a
// warehouse. Leave the back and any walls shared with a shop alone.
export function loadingBay(wall, doors, type, score) {
  if (!['warehouse','industrial','factory','depot','hangar'].includes(type) ||
      !wall.exterior || wall.courtyard || !Number.isFinite(score) || wall.height < 3.7 || wall.length < 8) return null;
  // The strip of clerestory glazing begins 73% of the way up the
  // second storey, leaving space for a truck door on low two-storey sheds.
  const width = Math.min(4.5, wall.length*0.4), h = Math.min(4.15, wall.height-0.25, wall.fac.floorH*1.22);
  if (h < 3.1) return null;
  for (const center of [wall.length*0.25,wall.length*0.75,wall.length*0.5]) {
    if (doors.every(u => Math.abs(u-center) > width/2+1.15)) return {center,width,h};
  }
  return null;
}
