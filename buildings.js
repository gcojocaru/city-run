// Buildings from OSM footprints. Walls and roofs are generated per footprint (no ExtrudeGeometry). A pitched roof
// (roof:shape, or the house default) is the lower envelope of a few planes over the footprint's oriented bounding box:
// walls rise to that roof line, which makes gable ends on their own, and each plane's roof face is the footprint
// clipped to where that plane is the lowest. Also building:part pieces, ground-floor shopfronts and entrances, lit
// windows, and inBuilding(x, z, y) for the car, camera, trees and lamps. Roofs, parapets and awnings take rain and snow.
import { matchShopfronts, shopDoor } from './shopfronts.js'; import { roofClutter } from './rooftops.js'; import { churchPortal, clockHands } from './church-fronts.js';
import { churchTowers, isChurch } from './church-towers.js';
import { applyGlass, windowGlass } from './window-glass.js';
import { doorBays, entranceParts, displayFrames } from './entrances.js';
import { drawShopfronts } from './shopfront-mesh.js';
import { coolingRate, facadeParts, facadePlan, buildingAge, weathering, WEATHER_CAP } from './facade-parts.js'; import { facadeInstances } from './facade-mesh.js';
import * as THREE from 'three';
import { RELIEF, packNormals, applyRelief } from './building-relief.js';
import { wallRain } from './weather.js';
import { inPoly, bbox, seeded, openRing, signedArea, obb, clipHalf, tri3, quad3, gkey, segDist, offsetRing, buildingOnRoad } from './geom.js';
import { eachTri, makeTex, num, tagColor, matColor, WALL_MAT, SHADE_GLSL, flowUniforms } from './world-kit.js';
import { loadingBay, facadeWalls, onOutline, planFronts, shopBays, isRetail, displayTile, STAIR_DOOR, FRONT_TILES, facadeAtlas, HOUSE_T, PLAIN_T, FACADES, FACADE, apartmentSlab, facadeStyle, houseFront, WORK_STYLES, floorGrid, bayCoords, wallAtlas, ATLAS_CELL, SURFACES, WALL_SURFACES, DRAWN, wallLayer, roofLayer, levelPhoto, regionOf, WINDOW, LOGGIA, mansardRoof, isMonument } from './building-fronts.js';

function innerPt(r) { // a point inside the ring (centroid, or the middle of its largest triangle)
  let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } x /= r.length; z /= r.length;
  if (inPoly(x, z, r)) return [x, z];
  let best = r[0], ba = -1;
  eachTri(openRing(r), [], (a, b, c) => { const ar = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])); if (ar > ba) { ba = ar; best = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]; } });
  return best;
}
function bDefaultH(type, r) { // typical total height (m) when a building has no height or level tags
  const d = { house: 7, detached: 7.5, semidetached_house: 8, terrace: 9, residential: 10, apartments: 16, bungalow: 4.5, garage: 3, garages: 3, carport: 2.6, shed: 2.8, hut: 3, cabin: 3.5, commercial: 12, retail: 7, supermarket: 7, industrial: 9, warehouse: 9, office: 18, school: 10, university: 14, hospital: 18, church: 15, cathedral: 30, bell_tower: 30, campanile: 30, tower: 30, hotel: 20, train_station: 12, kiosk: 3, service: 3.5, static_caravan: 3, roof: 4, farm: 7, barn: 7, farm_auxiliary: 5 };
  return (d[type] || 8) * (0.85 + r() * 0.35);
}
// roof:shape → the shapes we can build; anything else falls back to the house/flat defaults
const ROOF_SHAPE = { flat: 'flat', gabled: 'gabled', gambrel: 'gabled', side_mansard: 'gabled', saltbox: 'gabled', round: 'gabled', hipped: 'hipped', 'half-hipped': 'hipped', side_hipped: 'hipped', mansard: 'mansard', quadruple_saltbox: 'hipped', pyramidal: 'pyramidal', cone: 'pyramidal', skillion: 'skillion', sloped: 'skillion', lean_to: 'skillion', dome: 'dome', onion: 'onion' };
const WALLS = [ // wall colours per facade style (FACADES order) when the tags give none
  ['#e4ddd0', '#d8cfc0', '#cbbfae', '#b59c82', '#c4b39b', '#ddd6cb', '#e8e2d6', '#b8866a', '#d2c6b0', '#e6d3b3', '#cfd3c5'], // house
  ['#cfcac0', '#bdb8ae', '#d8d2c4', '#c2c6c4', '#e0d7c2', '#c9c0b0', '#d6cbb8'], // panel
  ['#e2d6bf', '#d9c4a0', '#e8dcc8', '#cbb595', '#e0cdb4', '#c9b8a6', '#d8b9a0', '#d6c7b0', '#a9725c'], // classic
  ['#c8c4bc', '#a9adb1', '#d6d0c4', '#8f9499', '#b7b2a8'], ['#9aa3a8'], // office, glass (only the frames take it)
  ['#c9ccce', '#9fb0bd', '#d9d6cf', '#7f8f84', '#b9a58a', '#a8aeb3'], // industrial
  ['#a0583f', '#8e4b37', '#b36b4f', '#7d4a3a', '#b98a68', '#9c6a52'], // brick
  ['#d8d1c4', '#c9c0b0', '#bdb6aa', '#ddd6cb', '#9f948a'], // blank
  ['#5c6882'], ['#e2d8c3']]; // mansard (the roof colour is used), monument: one limestone, so the pieces of one agree
const ROOFS = ['#5f5c58', '#6e6a64', '#4f4d4b', '#77736c'], TILES = ['#9c4f34', '#8b5a44', '#a5603f', '#7a5040', '#8f4a36', '#6d4c41', '#55585d'], DOMES = ['#6f9a86', '#7d8287', '#a58a4e'];
const ZINC = ['#6b7588', '#727b8a', '#666f7e', '#7a8290', '#606a7a']; // mansards
const METALS = ['#7b8287', '#5d6a72', '#8a3b2e', '#4e5d4f', '#6c6f73', '#9a9c9a'], METAL_R = new Set(['metal', 'metal_sheet', 'copper', 'tin', 'zinc', 'steel', 'aluminium']);
const CAP = new THREE.Color('#c9c5bd'); // parapet coping
const ROOF_MAT = { roof_tiles: '#a0553a', tile: '#a0553a', tiles: '#a0553a', slate: '#4c5059', metal: '#7b8287', metal_sheet: '#7b8287', copper: '#6f9a86', concrete: '#8e8c87', tar_paper: '#3f3f42', asphalt: '#3f3f42', glass: '#8fa7b8', thatch: '#8a7448', grass: '#6f8d4a', gravel: '#9a958c', wood: '#6b5038', stone: '#8e877c', eternit: '#7d7d78' };
const COMPASS = { N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5, S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5 };

function findBuildingParts(bPolys) {
  const PG = 20, pgrid = new Map(), hidden = new Set(), parentOutline = new Map(), cover = new Map();
  for (const part of bPolys) if (part.kind === 'part') {
    const p = innerPt(part.outer), key = gkey(Math.floor(p[0] / PG), Math.floor(p[1] / PG));
    if (!pgrid.has(key)) pgrid.set(key, []);
    pgrid.get(key).push({p, part});
  }
  if (pgrid.size) for (const b of bPolys) if (b.kind === 'building') {
    const B = bbox(b.outer);
    for (let ix = Math.floor(B.x0 / PG); ix <= Math.floor(B.x1 / PG); ix++) for (let iz = Math.floor(B.z0 / PG); iz <= Math.floor(B.z1 / PG); iz++) {
      for (const {p, part} of pgrid.get(gkey(ix, iz)) || []) {
        if (inPoly(p[0], p[1], b.outer) && !b.holes.some(h => inPoly(p[0], p[1], h))) {
          parentOutline.set(part, b); cover.set(b, (cover.get(b) || 0) + Math.abs(signedArea(part.outer)));
        }
      }
    }
  }
  for (const [b, a] of cover) if (a >= 0.5 * Math.abs(signedArea(b.outer))) hidden.add(b); // (parts mapped for only some of it leave the outline drawn)
  return {hidden, parentOutline};
}

function createFrontages(entranceNodes, hidden, parentOutline, roadAt, businesses) {
  const fronts = new Map(), panels = { p: [], n: [], c: [], uv: [] };
  function footprintWalls(outer, holes) {
    return [outer, ...holes].flatMap((ring, i) =>
      facadeWalls(ring, Math.sign(signedArea(ring)) * (i ? -1 : 1), i > 0));
  }
  function collectEntrances(doors, rings) {
    for (const ring of rings) for (const p of ring) {
      const key = p.join(',');
      if (entranceNodes.has(key)) doors.set(key, p);
    }
  }
  function collectFronts(b, outer, holes, eave, type, wc, ground, addParts, fac) {
    const owner = parentOutline.get(b) || b;
    let group = fronts.get(owner);
    if (!group) {
      group = { parts: [], walls: [], doors: new Map(), outline: null };
      if (hidden.has(owner)) {
        group.outline = footprintWalls(openRing(owner.outer), owner.holes.map(openRing));
        collectEntrances(group.doors, [owner.outer, ...owner.holes]);
      }
      fronts.set(owner, group);
    }
    if (addParts) group.parts.push(addParts);
    collectEntrances(group.doors, [outer, ...holes]);
    for (const wall of footprintWalls(outer, holes)) {
      const exterior = !group.outline || onOutline(wall, group.outline);
      wall.exterior = exterior;
      wall.infer = exterior && !PLAIN_T.has(type);
      wall.retail = exterior && (isRetail(b.t) || isRetail(owner.t));
      wall.height = eave;
      wall.ground = ground;
      wall.color = wc; wall.fac = fac;
      group.walls.push(wall);
    }
  }
  function streetScore(wall) {
    const x = (wall.a[0] + wall.b[0]) / 2, z = (wall.a[1] + wall.b[1]) / 2;
    const hit = roadAt(x,z);
    let best = Infinity;
    for (const seg of [hit.drv, hit.any]) {
      if (!seg) continue;
      const [distance, t] = segDist(x,z,seg);
      const facing = ((seg.ax + t * seg.dx - x) * wall.nx + (seg.az + t * seg.dz - z) * wall.nz) / (distance || 1);
      if (facing > 0.45) best = Math.min(best, distance / facing);
    }
    return best;
  }
  function render(PB, WB, mkMesh, instances, pavement, country) {
    const white = new THREE.Color(0xffffff);
    const awningColors = ['#286b64', '#924b3d', '#455d79', '#886b3e'].map(c => new THREE.Color(c));
    const commercial = new Set(), shops = matchShopfronts(fronts.keys(), businesses, commercial), yards = [], boards = [], shopLabels = new Map();
    for (const [building, group] of fronts) {
      const faces = planFronts(group.walls, [...group.doors.values()], streetScore);
      const portal = isChurch(building.t) && churchPortal(faces, FACADE.nave);
      const shop = shops.get(building), entrance = shopDoor(faces, shop);
      if (!entrance && commercial.has(building)) {
        const publicFace = faces.filter(f => f.wall.exterior && f.wall.infer && f.wall.length >= 4 &&
          !f.wall.courtyard && f.wall.height >= 2.9 && Number.isFinite(f.score) && f.doors.length).sort((a,b) => a.score-b.score)[0];
        if (publicFace) publicFace.shop = true;
      }
      if (entrance) {
        entrance.face.shop = true;
        entrance.face.kind = shop.kind;
        if (shop.name) {
          shopLabels.set(building.outer, shop.name);
          if (shop.point) shopLabels.set(shop.point, shop.name);
        }
        boards.push({ shop, wall: entrance.face.wall, door: entrance.u });
      }
      for (const addParts of group.parts) addParts(faces); // doors and shop windows now known across all parts
      for (const {wall, doors, shop, score, kind} of faces) {
        const n = [wall.nx, 0, wall.nz];
        const at = (u, y, depth, ground = wall.ground) => [wall.a[0] + wall.dx*u + wall.nx*depth, y + ground, wall.a[1] + wall.dz*u + wall.nz*depth];
        const height = Math.min(3.0, wall.height - 0.03);
        function panel(lo, hi, bottom, top, tile) {
          // Half-texel inset keeps the other atlas tiles out of the window frames.
          const u0 = (tile*128 + 1)/(FRONT_TILES*128), u1 = ((tile+1)*128 - 1)/(FRONT_TILES*128);
          quad3(panels, at(lo,bottom,0.038), at(hi,bottom,0.038), at(hi,top,0.038), at(lo,top,0.038),
            n, white, false, [[u0,0.01],[u1,0.01],[u1,0.99],[u0,0.99]]);
        }
        if (shop) {
          quad3(PB, at(0,0.02,0.02), at(wall.length,0.02,0.02), at(wall.length,height,0.02), at(0,height,0.02), n, wall.color);
          const bays = shopBays(wall.length, doors);
          if (instances) instances.add(displayFrames(wall,bays,doors,height,Math.abs(building.id || 0)%4), wall.color, {}, wall.ground);
          if (bays.length) {
            const litBay = Math.abs(building.id || 0) % Math.min(3, bays.length);
            bays.forEach(([lo, hi], i) => {
              panel(lo, hi, 0.25, height - 0.26, displayTile(kind,building.id || 0,i,i % 3 === litBay));
            });
          }
          const color = awningColors[Math.abs(building.id || 0) % awningColors.length];
          const w = wall.length;
          quad3(PB, at(0,height,0.02), at(w,height,0.02), at(w,height-0.12,0.6), at(0,height-0.12,0.6), [0,1,0], color);
          quad3(PB, at(0,height-0.25,0.6), at(w,height-0.25,0.6), at(w,height-0.12,0.6), at(0,height-0.12,0.6), n, color);
        }
        if (!shop && doors.length && wall.fac.style !== FACADE.panel) {
          const { style, layer, weather, floorH, top } = wall.fac, [name, , bay] = FACADES[style];
          if (instances && wall.exterior && !wall.courtyard && [FACADE.house, FACADE.clapboard, FACADE.casement, FACADE.brick].includes(style) &&
              ['house', 'detached', 'semidetached_house', 'terrace', 'bungalow', 'residential', 'villa'].includes(building.t.building))
            yards.push({ wall, doors, id: building.id });
          const rose = portal && portal.wall === wall;
          const opening = rose ? [0.9,0,3.2,7] : WINDOW[name];
          for (const [lo, hi] of doorBays(wall.length, bay, opening, doors, rose ? portal.w/2 : 0.7)) {
            // Use the strip between windows, preserving the siding, base course and surface UVs.
            const start = WB.p.length;
            const local = (x, y) => at(x, y, 0.014, 0);
            quad3(WB, local(lo, 0), local(hi, 0), local(hi, floorH), local(lo, floorH),
              n, wall.color, true, [[0.04, 0], [0.08, 0], [0.08, 1], [0.04, 1]]);
            for (let j = start; j < WB.p.length; j += 3) {
              WB.p[j+1] += wall.ground;
              WB.f.push(style, top, layer, weather);
            }
          }
        }
        function insert(style,center,width,h,row) {
          const l = center-width/2, r = center+width/2, start = WB.p.length;
          quad3(WB, at(l,0,0.02), at(r,0,0.02), at(r,h,0.02), at(l,h,0.02), n, wall.color, true,
            [[0,row+0.001],[1,row+0.001],[1,row+0.999],[0,row+0.999]]);
          for (let i=start; i<WB.p.length; i+=3) WB.f.push(style,row+1,wall.fac.layer,wall.fac.weather);
        }
        if (portal && portal.wall === wall && !shop) insert(FACADE.nave,portal.u,portal.w,portal.w*1.47,1);
        if (!shop && wall.fac.style === FACADE.industrial) {
          const bay = loadingBay(wall, doors, building.t.building, score);
          if (bay) insert(FACADE.loading,bay.center,bay.width,bay.h,0);
        }
        const doorTile = shop ? 1 : wall.fac.style === FACADE.panel ? STAIR_DOOR : 0;
        for (const door of doors) {
          if (instances && !shop && wall.exterior && !wall.courtyard) {
            const entry = entranceParts(wall, doors, door, pavement, roadAt, Math.abs(building.id || 0) % 4);
            instances.add({ boxes: entry.boxes, rails: [] }, wall.color, {}, wall.ground);
            panel(door - 0.55, door + 0.55, entry.bottom, entry.top, doorTile);
          } else panel(door - 0.55, door + 0.55, 0.03, Math.min(2.3, shop ? height - 0.26 : height), doorTile);
        }
      }
    }
    let frontMat;
    if (panels.p.length) {
      const atlas = emission => makeTex(FRONT_TILES*128, 128, ctx => facadeAtlas(ctx, emission));
      frontMat = new THREE.MeshStandardMaterial({ map: atlas(false), emissiveMap: atlas(true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.55 });
      mkMesh(panels, frontMat, true, false).name = 'ground_floor_frontages';
    }
    drawShopfronts(boards, mkMesh, country);
    return { frontMat, shopLabels, yards };
  }
  return { collect: collectFronts, render, streetScore };
}

// Photo surfaces from textures/, loaded once each: a 512 px canvas levelled to an average of 0.8 (see levelPhoto). One
// with no file (DRAWN) is drawn on the canvas instead, and levelled the same.
const photos = new Map();
function photo(key) {
  if (!photos.has(key)) photos.set(key, new Promise((ok, no) => {
    const [file, , contrast] = SURFACES[key], c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d', { willReadFrequently: true });
    const level = () => { const im = x.getImageData(0, 0, 512, 512); levelPhoto(im.data, 0.8, contrast); x.putImageData(im, 0, 0); ok(c); };
    if (!file) { DRAWN[key](x, 512); level(); return; }
    const img = new Image(); img.onload = () => { x.drawImage(img, 0, 0, 512, 512); level(); };
    img.onerror = no; img.src = new URL('./textures/' + file + '.jpg', import.meta.url).href;
  }));
  return photos.get(key);
}
// The buildings' photo surfaces as one texture array (WALL_SURFACES: the walls' layers and the roofs'), plain grey until
// the photos arrive. The walls take theirs from the facade attribute, the roofs from their surf attribute (roofMaterial).
function surfaceArray(aniso) {
  const S = 512, L = WALL_SURFACES.length, surf = mipmapped(new THREE.DataArrayTexture(new Uint8Array(S * S * 4 * L).fill(204), S, S, L), aniso);
  surf.wrapS = surf.wrapT = THREE.RepeatWrapping;
  WALL_SURFACES.forEach((key, i) => photo(key).then(c => { surf.image.data.set(c.getContext('2d').getImageData(0, 0, S, S).data, i * S * S * 4); surf.needsUpdate = true; }, () => { }));
  return surf;
}
// Shared by successive regions. Upload just the layer that arrived. Missing images stay flat.
let relief;
function reliefArray(aniso) {
  if (relief) { relief.anisotropy = aniso; return relief; }
  const S = 512, data = new Uint8Array(S * S * 2 * RELIEF.length).fill(128);
  const t = new THREE.DataArrayTexture(data, S, S, RELIEF.length);
  t.format = THREE.RGFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  mipmapped(t, aniso, THREE.NoColorSpace);
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let uploaded = false; t.onUpdate = () => { uploaded = true; };
  t.addEventListener('dispose', () => { uploaded = false; t.clearLayerUpdates(); });
  RELIEF.forEach((key, i) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, S, S);
      packNormals(ctx.getImageData(0, 0, S, S).data, data, i * S * S * 2);
      if (uploaded) t.addLayerUpdate(i); // the first upload must include the flat placeholders
      t.needsUpdate = true;
    };
    img.src = new URL('./textures/' + SURFACES[key][0] + '_nor.jpg', import.meta.url).href;
  });
  relief = t;
  return t;
}
const glslList = a => 'float[](' + a.map(v => v.toFixed(3)).join(', ') + ')', METRES = `const float sMetres[${WALL_SURFACES.length}] = ${glslList(WALL_SURFACES.map(k => SURFACES[k][1]))};`;
// A roof material (its roughness and metalness in o) worn by the weather and drawing its photo from the shared array by the
// layer each vertex names (attribute surf, from roofLayer; uv in metres). Every roof material has the same code, so the
// flat, tiled and metal roofs share one program.
function roofMaterial(surf, normals, wear, o) {
  const mat = wear(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), 'roof'), worn = mat.onBeforeCompile.bind(mat);
  if (normals) mat.defines.BUILDING_RELIEF = '';
  mat.onBeforeCompile = (s, r) => {
    worn(s, r); s.uniforms.roofSurf = { value: surf };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float surf;\nvarying vec3 vRoof;\n${METRES}`).replace('#include <uv_vertex>', '#include <uv_vertex>\nvRoof = vec3(vec2(uv.x, -uv.y) / sMetres[int(surf + 0.5)], surf);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray roofSurf;\nvarying vec3 vRoof;').replace('#include <map_fragment>', 'diffuseColor.rgb *= texture(roofSurf, vRoof).rgb;');
    applyRelief(s, normals, 'vRoof', 'wxUp * (1.0 - wxS)', 'wxWet');
  };
  return mat;
}
const mipmapped = (t, aniso, colorSpace = THREE.SRGBColorSpace) => { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.colorSpace = colorSpace; t.needsUpdate = true; return t; };

// One material for every wall. uv = (window bays, storeys), attribute facade = [style, storey above the top one, surface
// layer (wallLayer)]. The shader
// draws the style's atlas cell (ground floor or upper) in every bay and storey; the atlas alpha says what is wall (1), trim
// (½) and glass (0). Wall areas take the building colour and the style's photo surface, laid in metres along the wall;
// glass reflects and, by emissiveIntensity (set by the time of day), a random share of the windows lights up.
// depth (FACADE_DEPTH): the glass sits 0.2 m back in the wall, so the eye ray can meet the side of the opening first (the
// reveal, in shade), and behind the glass is a room about 4 m wide and 4 m deep (interior mapping: back wall with
// furniture, side walls, floor, ceiling, sometimes a blind), dim by day and lit in its own colours at night. The wall's
// frame per metre comes from screen derivatives, so it needs no tangents and works on mansard slopes too.
// litUniforms: how much of the night share of windows is lit at this hour, homes and workplaces (litShare, set by the page).
export const wallFilm = wallRain();
export const litUniforms = { hands: { value: clockHands(12) }, litHome: { value: 1 }, litWork: { value: 1 } };
// rooftop clutter (rooftops.js): colours, and how much machinery a flat roof carries by facade style
const BRICK = new THREE.Color('#8a5443'), POT = new THREE.Color('#b0643f'), AC = new THREE.Color('#c4c8cb'), VENT = new THREE.Color('#8f959a'), MAST = new THREE.Color('#5a5e62');
const PLANT = { [FACADE.office]: 1, [FACADE.glass]: 1, [FACADE.industrial]: 0.9, [FACADE.panel]: 0.7, [FACADE.classic]: 0.35, [FACADE.brick]: 0.3, [FACADE.house]: 0.25 };
// Facade weathering (FACADE_WEATHER, with the facade parts: Medium and High). The wall's cell in metres (the style's bay
// and storey, as the atlas draws it) says where the window and its sill are; vWeath says what else the building has
// (facade-parts.js weathering). Rain runs off each sill, ledge and balcony slab and streaks the wall under it, most at a
// sill's ends; a band of grime and splash at the foot of the wall; soot under a cornice, runoff from a parapet's coping,
// cleaner wall under sheltering eaves; all times the style's share (glass none) and the building's age. Up close the
// streaks are thin runs; where one would be under a pixel (far off) they average out to a soft band.
const WIN_CELL = FACADES.map(([name, cellH, bay]) => { const w = WINDOW[name]; return w ? [w[0], w[0] + w[2], cellH - w[1] - w[3], name === 'panel' ? 0 : 1] : [0, 0, 0, -1]; });
const WEATHER_SHARE = { house: 1, clapboard: 0.78, casement: 0.85, panel: 0.8, classic: 1, office: 0.35, glass: 0, industrial: 0.7, brick: 0.9, blank: 0.8, mansard: 0, monument: 0.6, loading: 0, nave: 0.6, belfry: 0.6 };
const v4 = a => 'vec4[](' + a.map(w => 'vec4(' + w.map(v => v.toFixed(3)).join(', ') + ')').join(', ') + ')';
const WEATHER_GLSL = `#ifdef FACADE_WEATHER
const vec4 wWin[${FACADES.length}] = ${v4(WIN_CELL)}; // the window's left and right, its bottom (cell metres), sills (1), none (-1)
const float wShare[${FACADES.length}] = ${glslList(FACADES.map(f => WEATHER_SHARE[f[0]]))}, wBay[${FACADES.length}] = ${glslList(FACADES.map(f => f[2]))}, wStorey[${FACADES.length}] = ${glslList(FACADES.map(f => f[1]))};
float wNoise(float x, float k) { float i = floor(x); return mix(fHash(vec2(i, k)), fHash(vec2(i + 1.0, k)), smoothstep(0.0, 1.0, x - i)); }
// streaks under a source across [a, b] (cell metres), t metres below it; xm: metres along the wall; ends: how much more
// runs off its ends; near: 1 where a run is wider than a pixel, 0 where they average out
float wStreak(float cx, float xm, float a, float b, float t, float q, float ends, float near) {
  if (t < 0.0 || cx < a || cx > b) return 0.0;
  float col = floor(xm * 12.0), h = mix(0.5, fHash(vec2(col, q * 7.3 + 1.0)), near), e = ends * (1.0 - smoothstep(0.0, 0.22, min(cx - a, b - cx)));
  float len = (0.3 + 1.3 * h * h) * (1.0 + 0.8 * e), k = mix(mix(0.3, 0.3 + 0.7 * step(0.72, h), near), 1.0, e);
  return k * (1.0 - smoothstep(0.0, len, t)) * mix(0.75, 0.55 + 0.45 * fHash(vec2(col, 3.7)), near);
}
uniform float wallWet, flowWind;
varying float vExposure;
vec3 fWeathered(out float film) {
  film = 0.0;
  int st = int(vFac.x + 0.5); float amt = wShare[st] * (0.25 + 0.75 * vWeath.y);
  if (amt <= 0.0) return vec3(1.0);
  vec2 cell = vec2(wBay[st], wStorey[st]); vec4 w = wWin[st];
  float s = floor(vFacUv.y), top = vFac.y, cx = fract(vFacUv.x) * cell.x, cy = fract(vFacUv.y) * cell.y, xm = vFacUv.x * cell.x;
  float near = (1.0 - smoothstep(0.035, 0.09, fwidth(xm))) * (1.0 - smoothstep(60.0, 180.0, length(vViewPosition)));
  int pat = int(mod(vWeath.x + 0.5, 4.0)), cap = int((vWeath.x + 0.5) / 4.0);
  float first = st == ${FACADE.classic} || st == ${FACADE.panel} ? 1.0 : 0.0, run = 0.0;
  if (w.w > -0.5) for (int j = 0; j < 2; j++) { // this storey's own sill or ledge, and the storey above's (or the balcony slab at its foot)
    float q = s + float(j); if (q < first || q >= top) continue;
    bool lng = pat == 1 && (q == 2.0 || (q == top - 1.0 && q > 3.0)), small = pat == 2 && q >= 1.0, logg = pat == 3;
    if (lng || small || logg) { if (j == 1) run = max(run, wStreak(cx, xm, lng ? 0.0 : small ? w.x - 0.25 : ${LOGGIA[0].toFixed(2)}, lng ? cell.x : small ? w.y + 0.25 : ${(LOGGIA[0] + LOGGIA[1]).toFixed(2)}, cell.y - cy, q, lng ? 0.0 : 1.0, near) * 0.8); }
    else if (w.w > 0.5) run = max(run, wStreak(cx, xm, w.x - 0.08, w.y + 0.08, float(j) * cell.y + w.z - 0.06 - cy, q, 1.0, near));
  }
  float dt = (top - vFacUv.y) * cell.y, yb = vFacUv.y * cell.y; // metres under the eaves (negative above: a parapet or gable), metres up from the foot
  float grime = 1.0 - smoothstep(0.0, 0.3 + 0.6 * mix(0.5, wNoise(xm * 1.7, 5.0), near), yb); // splash and grime at the foot
  float soot = 0.0, clean = 0.0;
  if (cap == 1) soot = step(0.0, dt) * (1.0 - smoothstep(0.0, 0.35 + 0.8 * wNoise(xm * 1.3, 9.0), dt)); // under the cornice
  else if (cap == 0) run = max(run, 0.6 * wStreak(0.5, xm, 0.0, 1.0, dt + 0.7, 19.0, 0.0, near)); // runoff from the coping
  else clean = step(0.0, dt) * (1.0 - smoothstep(0.3, 1.2, dt)); // sheltered by the eaves
  float d = clamp(amt * (0.5 * run + 0.45 * grime + 0.5 * soot), 0.0, 0.8);
  // Rain works down from the roof. Wind catches the exposed face, while the eaves shelter a narrow band.
  float down = clamp(1.0 - vFacUv.y / max(1.0, top), 0.0, 1.0);
  float exposure = 0.74 + flowWind * 0.26 * vExposure;
  float front = smoothstep(0.0, 0.45, wallWet * 1.3 - 0.73 * down + 0.16 * run);
  film = clamp(wallWet * (0.35 + 0.65 * front) * exposure * (1.0 - 0.42 * clean) + wallWet * run * 0.49, 0.0, 1.0);
  return mix(vec3(1.0), vec3(0.44, 0.41, 0.38), d) * (1.0 + 0.07 * amt * clean) * (1.0 - film * (0.42 + 0.18 * run));
}
#endif`;
function facadeMaterial(depth, shadeUniforms, aniso, surf, normals, weather = false) {
  const C = FACADES.length, W = C * ATLAS_CELL, H = 2 * ATLAS_CELL;
  const paint = layer => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); wallAtlas(x, layer); return x.getImageData(0, 0, W, H).data; };
  const col = paint('color'), mask = paint('mask'), px = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { // data row 0 is v = 0, the canvas bottom
    const i = (y * W + x) * 4, o = ((H - 1 - y) * W + x) * 4;
    px[o] = col[i]; px[o + 1] = col[i + 1]; px[o + 2] = col[i + 2]; px[o + 3] = 255 - (mask[i] + mask[i + 1]) / 2;
  }
  const atlas = mipmapped(new THREE.DataTexture(px, W, H), aniso);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, emissive: 0xffffff, emissiveIntensity: 0 });
  mat.streetGlass = windowGlass();
  mat.addEventListener('dispose', () => { atlas.dispose(); surf.dispose(); });
  mat.defines = { ...(depth && { FACADE_DEPTH: '' }), ...(weather && { FACADE_WEATHER: '' }) };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { facadeAtlas: { value: atlas }, facadeSurf: { value: surf } }, shadeUniforms, litUniforms, { wallWet: wallFilm, flowWind: flowUniforms.flowWind });
    const tables = `const float fLit[${C}] = ${glslList(FACADES.map(f => f[3]))};\n${METRES}`;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 facade;\nuniform float litHome, litWork;\nvarying vec2 vFacUv, vFac, vShade, vWeath;\nvarying vec3 vSurf;\nvarying float vLit, vFlood, vExposure;\n${tables}`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
vFacUv = uv; vFac = facade.xy; vWeath = vec2(floor(facade.w + 1e-4), fract(facade.w)); /* weathering: pattern + 4 * cap, age */ int fStyle = int(facade.x + 0.5); float fL = facade.z; /* the building's surface, wallLayer */ vLit = fLit[fStyle] * (${WORK_STYLES.map(i => `fStyle == ${i}`).join(' || ')} ? litWork : litHome); vFlood = float(fStyle == ${FACADE.monument} || fStyle == ${FACADE.nave} || fStyle == ${FACADE.belfry}) * (0.3 + 0.7 * pow(dot(normal.xz, vec2(0.6, 0.8)), 2.0)); // faces lit unevenly by direction, the undersides least, so an arch keeps its opening
vExposure = -dot(normal.xz, vec2(0.8, 0.6)); // wind direction matches the trees
vSurf = vec3(vec2(dot(position.xz, vec2(-normal.z, normal.x)), -position.y) / sMetres[int(fL + 0.5)], fL); // metres along the wall and down from the photo top
vShade = position.xz + normal.xz * 3.0; // the street in front of the wall, for its canyon shade`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D facadeAtlas;
uniform vec4 hands;
float handDistance(vec2 p, vec2 end) {
  return length(p - end * clamp(dot(p,end) / dot(end,end), 0.0, 1.0));
}
uniform highp sampler2DArray facadeSurf;
${SHADE_GLSL}
varying vec2 vFacUv, vFac, vShade, vWeath;
varying vec3 vSurf;
varying float vLit, vFlood;
float fHash(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
${WEATHER_GLSL}
vec4 fAtlas(vec2 uv, vec2 gx, vec2 gy) { // the atlas texel at wall uv; gx, gy: the uv's screen derivatives, for the mip level
  uv.y = max(uv.y, 0.0); // keep the base course below the ground floor on slopes
  float s = floor(uv.y), c = s > vFac.y - 0.5 ? ${FACADE.blank}.0 : vFac.x; // above the top storey: parapet or gable
  vec2 k = vec2(${1 / C}, 0.5); // (the mip level from the unwrapped uv, so cell edges don't flicker)
  return textureGrad(facadeAtlas, (vec2(c, s < 0.5 ? 0.0 : 1.0) + clamp(fract(uv), 0.002, 0.998)) * k, gx * k, gy * k);
}`)
      .replace('#include <map_fragment>', `
vec2 fGx = dFdx(vFacUv), fGy = dFdy(vFacUv);
vec4 fTex = fAtlas(vFacUv, fGx, fGy);
if (vFac.x == ${FACADE.belfry}.0 && vFacUv.y >= 1.0 && vFacUv.y < 2.0) {
  vec2 dial = (fract(vFacUv) * 256.0 - vec2(128.0,63.0)) * vec2(1.0,1.0/0.62);
  float aa = max(0.6, 140.0 * (length(fGx) + length(fGy)));
  float d = min(handDistance(dial,hands.xy) - 3.8, handDistance(dial,hands.zw) - 2.8);
  fTex.rgb *= mix(0.065,1.0,smoothstep(-aa,aa,d));
}
float fWall = clamp(2.0 * fTex.a - 1.0, 0.0, 1.0), fGlass = clamp(1.0 - 2.0 * fTex.a, 0.0, 1.0);
float fWin = fHash(floor(vFacUv) + vec2(vFac.x * 31.0, 7.0)); // one random number per window
// Keep the plinth's own paint but carry the wall texture down over exposed foundations.
vec3 fSurf = texture(facadeSurf, vSurf).rgb * 1.6, fGlow = vec3(1.0); // the photos average 0.8, about 0.62 linear; fGlow: a lit window's colour
float plinth = (1.0 - smoothstep(0.10, 0.15, vFacUv.y)) * (1.0 - fGlass) * (1.0 - fWall);
fTex.rgb *= mix(vec3(1.0), 0.84 * fSurf, plinth);
#ifdef FACADE_DEPTH
vec3 fdx = dFdx(vViewPosition), fdy = dFdy(vViewPosition); // (derivatives outside the branch below)
if (fGlass > 0.5 && vFac.x != ${FACADE.nave}.0 && vFac.x != ${FACADE.loading}.0) {
  vec3 fN = normalize(cross(fdx, fdy)), fV = normalize(-vViewPosition); // view space: the wall's normal, the eye ray
  float fDet = max(dot(fN, cross(fdx, fdy)), 1e-12), fIn = max(-dot(fN, fV), 0.05);
  vec3 gU = -(fGx.x * cross(fdy, fN) + fGy.x * cross(fN, fdx)) / fDet, gV = -(fGx.y * cross(fdy, fN) + fGy.y * cross(fN, fdx)) / fDet; // uv per metre
  vec2 fAt = vFacUv + vec2(dot(gU, fV), dot(gV, fV)) * min(0.2 / fIn, 2.5); // where the eye ray reaches the glass
  vec4 fBack = fAtlas(fAt, fGx, fGy);
  if (fBack.a > 0.25) { fTex = vec4(fBack.rgb * 0.5, fBack.a); fWall = clamp(2.0 * fBack.a - 1.0, 0.0, 1.0); fGlass = 0.0; } // the reveal
  else {
    fWin = fHash(floor(fAt) + vec2(vFac.x * 31.0, 7.0));
    float su = 1.0 / max(length(gU), 1e-4), sv = 1.0 / max(length(gV), 1e-4), k = max(1.0, floor(4.0 / su + 0.5)); // bay and storey (m); bays per room
    vec3 rd = vec3(dot(fV, gU) * su, dot(fV, gV) * sv, fIn); // the eye ray in the room: across, up, in
    rd = mix(rd, vec3(1e-4), step(abs(rd), vec3(1e-4)));
    vec3 rs = vec3(k * su, sv, 4.0), ro = vec3(mod(fAt.x, k) * su, fract(fAt.y) * sv, 0.0), tt = (step(0.0, rd) * rs - ro) / rd;
    float t = min(min(tt.x, tt.y), tt.z), r1 = fHash(floor(vec2(fAt.x / k, fAt.y)) + 17.3), r2 = fract(r1 * 13.7); vec3 h = ro + rd * t;
    vec3 paint = mix(vec3(0.86, 0.82, 0.74), vec3(0.45 + 0.45 * r1, 0.62, 0.4 + 0.5 * r2), 0.3); // a paint per room
    vec3 room = t == tt.z ? paint * (h.y < 0.85 && fract(h.x * 0.41 + r1) < 0.55 ? 0.4 : 1.0) // the back wall, furniture along it
      : t == tt.y ? (rd.y > 0.0 ? vec3(0.95) : vec3(0.42, 0.32, 0.24)) : paint * 0.75; // ceiling or floor, side walls
    room /= 1.0 + 0.12 * t; // deeper is darker
    if (r2 < 0.3 && ro.y > sv * (0.45 + 0.45 * r1)) room = vec3(0.86, 0.8, 0.7); // a blind part way down
    vec3 glass = vec3(0.30, 0.35, 0.41);
    #ifdef FACADE_WEATHER
      // Fabric hangs just inside the reveal. Vary the opening by bay and fade
      // the folds and blind slats before their spacing falls below two pixels.
      int style = int(vFac.x + 0.5);
      vec4 win = wWin[style];
      if (win.w >= 0.0) {
        float x = fract(fAt.x) * wBay[style], y = fract(fAt.y) * wStorey[style];
        float edge = min(x - win.x, win.y - x);
        float fine = 1.0 - smoothstep(0.012, 0.045, length((abs(fGx) + abs(fGy)) * vec2(su, sv)));
        float cloth = fract(fWin * 43.3);
        vec3 linen = mix(vec3(0.48, 0.56, 0.58), vec3(0.95, 0.79, 0.59), cloth);
        if (r2 < 0.3 && ro.y > sv * (0.45 + 0.45 * r1)) {
          room = linen * (0.86 + 0.19 * fine * sin(96.0 * y));
        } else if (r2 >= 0.3 && cloth < 0.78) {
          float draw = (win.y - win.x) * (0.07 + 0.34 * fWin);
          float fold = 0.75 + fine * (0.18 * sin(47.0 * x) + 0.07 * sin(95.0 * x));
          room = mix(linen * fold, room, smoothstep(draw - 0.018, draw + 0.018, edge));
        }
        room *= 0.66 + 0.34 * smoothstep(0.0, 0.22, min(edge, y - win.z));
      }
    #endif
    fTex.rgb = room * glass; fGlow = room * 1.7;
  }
}
#endif
diffuseColor.rgb *= fTex.rgb * mix(vec3(1.0 + (fWin - 0.5) * 0.6 * fGlass), fSurf, fWall); // curtains behind some windows
// Individual flats re-rendered over the original concrete, following the panel seams.
if (vFac.x == ${FACADE.panel}.0 && vFacUv.y >= 1.0 && vFacUv.y < vFac.y) {
  float patchId = fHash(floor(vFacUv) + vec2(21.0, 73.0));
  vec3 coat = patchId < 0.10 ? vec3(1.26,1.24,1.18) : vec3(1.18,1.04,0.86);
  diffuseColor.rgb *= mix(vec3(1.0), coat, fWall * step(patchId,0.17));
}
float fFilm = 0.0;
#ifdef FACADE_WEATHER
diffuseColor.rgb *= mix(vec3(1.0), fWeathered(fFilm), fWall);
fFilm *= fWall;
#endif`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, fWall);')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
float fShade = 1.0 - 0.6 * canyonShade(vShade) * (1.0 - smoothstep(0.0, 2.0, vFacUv.y)); // the sky's light, dimmer low down in a narrow street
// Less skylight reaches the base course and the underside of projecting trim.
fShade *= 0.64 + 0.36 * smoothstep(-0.03, 0.24, vFacUv.y);
#ifdef FACADE_WEATHER
  int trimStyle = int(vFac.x + 0.5);
  vec4 frame = wWin[trimStyle];
  float below = frame.z - fract(vFacUv.y) * wStorey[trimStyle] - 0.06;
  float side = abs(fract(vFacUv.x) * wBay[trimStyle] - (frame.x + frame.y) * 0.5);
  float span = (frame.y - frame.x) * 0.5 + 0.08;
  float recess = (1.0 - smoothstep(span, span + 0.16, side)) * (1.0 - smoothstep(0.0, 0.23, abs(below)));
  fShade *= 1.0 - 0.42 * recess * step(0.5, frame.w) * step(vFacUv.y, vFac.y) * fWall;
#endif
reflectedLight.indirectDiffuse *= fShade; reflectedLight.indirectSpecular *= fShade;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.23, fFilm), 0.12, fGlass);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.25, fGlass);')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= step(fWin, vLit) * fGlass * fGlow * mix(vec3(1.0, 0.68, 0.38), vec3(0.72, 0.84, 1.0), step(0.82, fract(fWin * 7.31))) * (0.35 + 0.4 * fract(fWin * 3.17)) * (0.75 + 0.35 * fract(vFacUv.y))
  + vFlood * diffuseColor.rgb * vec3(0.4, 0.29, 0.16); // (times emissive, the night's intensity) a monument is floodlit, warm`);
    applyRelief(s, normals, 'vSurf', 'fWall', 'fFilm');
    applyGlass(s, mat.streetGlass);
  };
  return mat;
}
// a photo surface's texture for uv in metres (roofs, and the ground in world.js), plain grey until its photo arrives;
// aniso: its anisotropic filtering (the tier's, quality.js)
export function photoTex(key, aniso = 4) {
  const t = makeTex(512, 512, x => { x.fillStyle = '#ccc'; x.fillRect(0, 0, 512, 512); }), m = SURFACES[key][1];
  t.repeat.set(1 / m, 1 / m); t.anisotropy = aniso; photo(key).then(c => { t.image = c; t.needsUpdate = true; }, () => { });
  return t;
}
// its bump map (SURFACES[key][3]), the same size
export function photoNormal(key, aniso = 4) {
  const [file, m] = SURFACES[key], t = new THREE.TextureLoader().load(new URL('./textures/' + file + '_nor.jpg', import.meta.url).href);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / m, 1 / m); t.anisotropy = aniso;
  return t;
}

// Party walls: footprint edges that another building shares (the same two nodes) get no windows, and mansards rise
// straight up from them; edges between the parts of one building don't count. Returns ring → [edge i is a party wall].
function partyWalls(bPolys, parentOutline) {
  const owner = new Map(), key = (a, b) => { const p = String(a), q = String(b); return p < q ? p + ' ' + q : q + ' ' + p; };
  for (const b of bPolys) {
    const own = parentOutline.get(b) || b;
    for (const r of [b.outer, ...b.holes].map(openRing)) for (let i = 0; i < r.length; i++) { const k = key(r[i], r[(i + 1) % r.length]), o = owner.get(k); owner.set(k, o === undefined || o === own ? own : true); }
  }
  return r => r.map((p, i) => owner.get(key(p, r[(i + 1) % r.length])) === true);
}

// A stone cornice along ring r at height y, into the buffer PB: a ledge 0.3 m out and 0.32 m deep (top, front, darker
// underside) along all but the party walls pw. s = 1 an outline, -1 a courtyard; k as in wallRing.
function cornice(PB, r, k, s, pw, y, wc) {
  const lip = offsetRing(r, pw.map(p => p ? 0 : s * 0.3)), stone = wc.clone().lerp(CAP, 0.5), under = wc.clone().multiplyScalar(0.55), y1 = y - 0.32;
  for (let i = 0; i < r.length; i++) {
    const j = (i + 1) % r.length, a = r[i], b = r[j], f = lip[i], g = lip[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (pw[i] || L < 1e-3) continue;
    const o = [k * (b[1] - a[1]) / L, 0, -k * (b[0] - a[0]) / L];
    quad3(PB, [a[0], y, a[1]], [b[0], y, b[1]], [g[0], y, g[1]], [f[0], y, f[1]], [0, 1, 0], stone);
    quad3(PB, [f[0], y1, f[1]], [g[0], y1, g[1]], [g[0], y, g[1]], [f[0], y, f[1]], o, stone);
    quad3(PB, [a[0], y1, a[1]], [b[0], y1, b[1]], [g[0], y1, g[1]], [f[0], y1, f[1]], [0, -1, 0], under);
  }
}

// A mansard roof over ring r (s = 1 an outline, -1 a courtyard; k as in wallRing; pw: its party walls), into the wall
// buffer WB and the plain one PB: a stone cornice at y0, then a zinc slope one storey high (to y1) leaning in by up to
// 0.35 of its height, about 70°, in zinc, with a dormer in each bay of the walls below (u0: their first bay). Along party
// walls it rises straight up, plain, in the walls' own surface (lay). Returns its top ring for the flat roof over it.
function mansard(WB, PB, r, k, s, pw, y0, y1, rc, wc, u0, lay) {
  const h = y1 - y0;
  cornice(PB, r, k, s, pw, y0, wc);
  let top; for (const lean of [0.35, 0.17, 0]) { // less lean where the slopes would fold over (narrow footprints)
    top = offsetRing(r, pw.map(p => p ? 0 : -s * lean * h));
    if (r.every((a, i) => { const b = r[(i + 1) % r.length], c = top[i], e = top[(i + 1) % r.length]; return (b[0] - a[0]) * (e[0] - c[0]) + (b[1] - a[1]) * (e[1] - c[1]) > 0 || Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-3; })) break;
  }
  const U = bayCoords(r, FACADES[FACADE.mansard][2], u0);
  for (let i = 0; i < r.length; i++) {
    const j = (i + 1) % r.length, a = r[i], b = r[j], c = top[i], e = top[j], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz; if (L2 < 1e-6) continue;
    const L = Math.sqrt(L2), nx = k * dz / L, nz = -k * dx / L, lean = ((a[0] - c[0] + b[0] - e[0]) * nx + (a[1] - c[1] + b[1] - e[1]) * nz) / 2, l = Math.hypot(h, lean);
    const [ua, ub] = U[i], u = p => ua + (ub - ua) * ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2, st = WB.p.length;
    quad3(WB, [a[0], y0, a[1]], [b[0], y0, b[1]], [e[0], y1, e[1]], [c[0], y1, c[1]], [nx * h / l, lean / l, nz * h / l], pw[i] ? wc : rc, false, [[ua, 1], [ub, 1], [u(e), 2], [u(c), 2]]);
    for (let q = st; q < WB.p.length; q += 3) WB.f.push(pw[i] ? FACADE.blank : FACADE.mansard, 2, pw[i] ? lay : FACADES[FACADE.mansard][4], 0);
  }
  return top;
}

export function buildingFootprints(polys, country = '', clocks = [], latitude) { // (ground: before the churches' towers are added, which stand inside them)
  const bPolys = polys.filter(p => p.kind === 'building' || p.kind === 'part');
  const { hidden, parentOutline } = findBuildingParts(bPolys);
  const ground = bPolys.filter(b => !hidden.has(b) && buildingBase(b.t) === 0);
  const { roofs, towers, nave } = churchTowers(bPolys, hidden, parentOutline, country, innerPt);
  return { bPolys: [...bPolys, ...towers], hidden, parentOutline, ground, roofs, nave, clocks, latitude };
}

function buildingBase(t) {
  const type = t.building && t.building !== 'yes' ? t.building : t['building:part'];
  return num(t.min_height) || num(t['building:min_level']) * 3.1 || (type === 'roof' ? 3 : 0);
}

// footprints: the result of buildingFootprints(polys); entranceNodes: 'x,z' keys of mapped entrances.
// roadAt finds the street a wall faces; mkMesh(buffer, material, uv, castShadow) adds a mesh to the scene;
// wear(material, kind) lets rain and snow onto a material (world-kit.js weatherLook); height(x, z): the ground;
// country: the ISO 3166-1 code the map data names (road-layout.js countryCode), which picks the region's look;
// depth: windows set back in the walls, with rooms behind them (facadeMaterial; quality.js facadeDepth). scene: where
// sills, balconies, railings and shutters go (facade-parts.js, facade-mesh.js; none without it); nearParts(x, z, reach)
// shows them only within reach of a point. pavement(x, z) includes kerb rise for entrance steps.
export function buildBuildings(footprints, entranceNodes, roadAt, mkMesh, wear = m => m, height = () => 0, country = '', depth = false, roads = [], shadeUniforms, businesses = [], aniso = 4, rooftops = true, scene = null, pavement = height) {
  const { bPolys, hidden, parentOutline, roofs = new Map(), nave = new Map() } = footprints, region = regionOf(country), FI = scene && facadeInstances(448);
  const party = partyWalls(bPolys, parentOutline);
  // how mappers here tag roofs decides whether untagged houses get pitched or flat roofs
  let nFlat = 0, nPitch = 0; for (const b of bPolys) { const s = b.t['roof:shape']; if (s) s === 'flat' ? nFlat++ : nPitch++; }
  const flatShare = (nFlat + 1) / (nFlat + nPitch + 2), UP = [0, 1, 0];
  const WB = { p: [], n: [], uv: [], c: [], f: [] }, PB = { p: [], n: [], c: [] }, blds = [];
  const RF = { p: [], n: [], uv: [], c: [], s: [] }, RT = { p: [], n: [], uv: [], c: [], s: [] }, RM = { p: [], n: [], uv: [], c: [], s: [] }; // flat, tiled and metal roofs (s: each vertex's surface layer)
  const roofF = (pl, p, clamp = true) => { let m = 1e9; for (const P of pl) { const f = P[0] + P[1] * p[0] + P[2] * p[1]; if (f < m) m = f; } return clamp ? Math.max(0, m) : m; };
  const flatTri = (B, A, Bv, C, y, col) => tri3(B, [A[0], y, A[1]], [Bv[0], y, Bv[1]], [C[0], y, C[1]], UP, col, false, [A, Bv, C]);
  // walls carry uv = (window bays, storeys) and facade = [style, top storey, surface, weathering]; see facadeMaterial. pw: party walls (blank)
  function wallRing(r, k, y0, eave, pl, col, fac, pw = party(r)) { // k = ±1 so that k*(dz, -dx) points out of the building
    const U = bayCoords(r, FACADES[fac.style][2], fac.u), v = y => (y - y0) / fac.floorH + fac.v0;
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 1e-3) continue;
      const n = [k * dz / L, 0, -k * dx / L], ts = [0, 1], [ua, ub] = U[i];
      const wallQuad = (p, q, ya0, yb0, ya1, yb1, u0, u1, style = fac.style) => {
        const c = WB.p.length; quad3(WB, [p[0], ya0, p[1]], [q[0], yb0, q[1]], [q[0], yb1, q[1]], [p[0], ya1, p[1]], n, col, true, [[u0, v(ya0)], [u1, v(yb0)], [u1, v(yb1)], [u0, v(ya1)]]);
        for (let j = c; j < WB.p.length; j += 3) WB.f.push(pw[i] ? FACADE.blank : style, fac.top, fac.layer, fac.weather);
      };
      const bells = fac.style === FACADE.belfry && !pw[i] && L > 1.6;
      if (bells) {
        // Leave the shaft in dressed stone. One louvred bay at the top of
        // each face, with a clock on the street side or on all mapped sides.
        const h = Math.min(eave-y0, L*1.61), sill = eave-h;
        if (sill > y0) wallQuad(a,b,y0,y0,sill,sill,0,2,FACADE.monument);
        const u = k > 0 ? 1 : 0; // clockwise from the street, independent of ring winding
        const row = fac.clock === true || fac.clock && n[0]*fac.clock.nx+n[2]*fac.clock.nz > 0.99 ? 1 : 0;
        const start = WB.p.length;
        quad3(WB,[a[0],sill,a[1]],[b[0],sill,b[1]],[b[0],eave,b[1]],[a[0],eave,a[1]],n,col,true,
          [[u,row+0.001],[1-u,row+0.001],[1-u,row+0.999],[u,row+0.999]]);
        for (let j=start; j<WB.p.length; j+=3) WB.f.push(fac.style,2,fac.layer,fac.weather);
        if (!pl) continue;
      }
      if (pl) for (let p = 0; p < pl.length; p++) for (let q = p + 1; q < pl.length; q++) { // where the roof line along this wall bends
        const A = pl[p], C = pl[q], ga = A[0] - C[0] + (A[1] - C[1]) * a[0] + (A[2] - C[2]) * a[1], gb = A[0] - C[0] + (A[1] - C[1]) * b[0] + (A[2] - C[2]) * b[1];
        if ((ga > 0) !== (gb > 0)) ts.push(ga / (ga - gb));
      }
      ts.sort((x, y) => x - y);
      for (let j = 0; j < ts.length - 1; j++) {
        if (ts[j + 1] - ts[j] < 1e-6) continue;
        const p0 = [a[0] + dx * ts[j], a[1] + dz * ts[j]], p1 = [a[0] + dx * ts[j + 1], a[1] + dz * ts[j + 1]], u0 = ua + (ub - ua) * ts[j], u1 = ua + (ub - ua) * ts[j + 1];
        if (eave > y0 + 0.01 && !bells) wallQuad(p0, p1, y0, y0, eave, eave, u0, u1);
        if (pl) { const h0 = eave + roofF(pl, p0), h1 = eave + roofF(pl, p1); if (h0 > eave + 0.01 || h1 > eave + 0.01) wallQuad(p0, p1, eave, eave, h0, h1, u0, u1); }
      }
    }
  }
  function parapet(r, out, y0, y1, col) { // r: an outline (out = 1) or a courtyard (out = -1); the coping overhangs the wall a little
    const lip = offsetRing(r, out * 0.05), inn = offsetRing(r, -out * 0.28), cap = col.clone().lerp(CAP, 0.6), side = col.clone().multiplyScalar(0.78);
    for (let i = 0; i < r.length; i++) {
      const j = (i + 1) % r.length, a = inn[i], b = inn[j], c = lip[i], d = lip[j], ox = c[0] + d[0] - a[0] - b[0], oz = c[1] + d[1] - a[1] - b[1], l = Math.hypot(ox, oz);
      if (l < 1e-6 || Math.hypot(r[j][0] - r[i][0], r[j][1] - r[i][1]) < 1e-3) continue;
      const o = [ox / l, 0, oz / l];
      quad3(PB, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [-o[0], 0, -o[2]], side);
      quad3(PB, [a[0], y1, a[1]], [b[0], y1, b[1]], [d[0], y1, d[1]], [c[0], y1, c[1]], UP, cap);
      quad3(PB, [c[0], y1 - 0.12, c[1]], [d[0], y1 - 0.12, d[1]], [d[0], y1, d[1]], [c[0], y1, c[1]], o, cap);
    }
  }
  function roofPlanes(o, shape, H, dir, rnd) { // planes [a, b, c]: roof height above the eaves = min(a + b*x + c*z)
    const { cx, cz, ux, uz, hl, hw } = o, vx = -uz, vz = ux;
    const pl = (nx, nz, half, k) => [k * (nx * cx + nz * cz + half), -k * nx, -k * nz]; // rises with slope k from the box side facing (nx, nz)
    if (shape === 'gabled') return o.across ? [pl(ux, uz, hl, H / hl), pl(-ux, -uz, hl, H / hl)] : [pl(vx, vz, hw, H / hw), pl(-vx, -vz, hw, H / hw)];
    if (shape === 'hipped') return [pl(vx, vz, hw, H / hw), pl(-vx, -vz, hw, H / hw), pl(ux, uz, hl, H / hw), pl(-ux, -uz, hl, H / hw)];
    if (shape === 'pyramidal') return [pl(vx, vz, hw, H / hw), pl(-vx, -vz, hw, H / hw), pl(ux, uz, hl, H / hl), pl(-ux, -uz, hl, H / hl)];
    const S = [[vx, vz, hw], [-vx, -vz, hw], [ux, uz, hl], [-ux, -uz, hl]]; // skillion: low edge on the side roof:direction faces
    let s = S[rnd() < 0.5 ? 0 : 1]; const a = COMPASS[String(dir || '').toUpperCase()] ?? parseFloat(dir);
    if (isFinite(a)) { const dx = Math.sin(a * Math.PI / 180), dz = -Math.cos(a * Math.PI / 180); s = S.reduce((m, q) => q[0] * dx + q[1] * dz > m[0] * dx + m[1] * dz ? q : m); }
    return [pl(s[0], s[1], s[2], H / (2 * s[2]))];
  }
  function roofBox(B, { x, z, y, w, d, h, a }, col) { // a box standing on a roof (rooftops.js): four sides and a top, the bottom is never seen
    const c = Math.cos(a), s = Math.sin(a), P = (u, v, yy) => [x + c * u - s * v, yy, z + s * u + c * v], K = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    for (let i = 0; i < 4; i++) { const [u0, v0] = K[i], [u1, v1] = K[(i + 1) % 4], nu = u0 + u1, nv = v0 + v1, l = Math.hypot(nu, nv); quad3(B, P(u0, v0, y), P(u1, v1, y), P(u1, v1, y + h), P(u0, v0, y + h), [(c * nu - s * nv) / l, 0, (s * nu + c * nv) / l], col); }
    quad3(B, ...K.map(([u, v]) => P(u, v, y + h)), UP, col);
  }
  function dome(o, eave, H, onion, col) {
    const { cx, cz, ux, uz, hl, hw } = o, N = 20, R = onion ? 9 : 7, ring = [];
    for (let r = 0; r <= R; r++) {
      const h = r / R, rho = Math.sqrt(Math.max(0, 1 - h * h)) * (onion ? 1 + 1.4 * h * (1 - h) : 1), pts = [];
      for (let s = 0; s < N; s++) { const a = s / N * Math.PI * 2, lu = Math.cos(a) * hl * rho, lv = Math.sin(a) * hw * rho; pts.push([cx + lu * ux - lv * uz, eave + h * H, cz + lu * uz + lv * ux]); }
      ring.push(pts);
    }
    for (let r = 0; r < R; r++) for (let s = 0; s < N; s++) {
      const a = ring[r][s], b = ring[r][(s + 1) % N], c = ring[r + 1][(s + 1) % N], d = ring[r + 1][s];
      const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], f = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
      let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n); if (l < 1e-9) continue;
      const out = (a[0] - cx) * n[0] + (a[1] - eave) * n[1] + (a[2] - cz) * n[2] < 0 ? -1 : 1; n = n.map(v => v * out / l);
      quad3(RF, a, b, c, d, n, col);
    }
  }
  const frontages = createFrontages(entranceNodes, hidden, parentOutline, roadAt, businesses);
  const foundations = new Map();
  function foundation(owner) {
    if (!foundations.has(owner)) {
      // All parts of a building share one level datum, including the frontage.
      const levels = owner.outer.map(([x,z]) => height(x,z));
      foundations.set(owner, levels.reduce((a,b) => a+b,0) / levels.length);
    }
    return foundations.get(owner);
  }
  for (const b of bPolys) {
    if (hidden.has(b)) continue;
    const t = b.t, rnd = seeded(b.id || b.outer[0][0] * 1000 + b.outer[0][1]), pick = a => a[Math.floor(rnd() * a.length)];
    const outer = openRing(b.outer), holes = b.holes.map(openRing).filter(h => h.length >= 3);
    if (outer.length < 3) continue;
    const area = Math.abs(signedArea(outer)); if (area < 1) continue;
    const bp = t['building:part'], type = t.building && t.building !== 'yes' ? t.building : bp && bp !== 'yes' ? bp : b.kind === 'part' ? 'part' : 'yes';
    let lv = num(t['building:levels']);
    const H = nave.get(b) ?? num(t.height), minH = buildingBase(t), def = roofs.get(b); // def: church-towers.js roofFor
    let shape = ROOF_SHAPE[t['roof:shape']] || def?.shape || 'auto', o = null, roofH = 0;
    const tagged = shape !== 'auto';
    const terraced = party(outer).some(Boolean);
    if (!tagged) shape = b.kind === 'building' && mansardRoof(t, type, lv, H, region, terraced) ? 'mansard' : b.kind === 'building' && !H && lv <= 4 && area < 600 && ((HOUSE_T.has(type) && flatShare < 0.75) || (['yes', 'residential'].includes(type) && area < 220 && lv <= 3 && flatShare < 0.55)) ? (rnd() < 0.55 ? 'gabled' : 'hipped') : 'flat';
    if (shape !== 'flat' && shape !== 'mansard') { // (a mansard follows any footprint)
      o = holes.length || outer.length > 80 ? null : obb(outer);
      if (!o || area / o.ar < (tagged ? 0.62 : 0.78) || o.hw < 1 || (!tagged && o.hw > 9)) shape = 'flat';
    }
    if (shape === 'mansard') roofH = Math.min(8, num(t['roof:height']) || num(t['roof:levels']) * 3 || 3.2);
    else if (shape !== 'flat') {
      o.across = shape === 'gabled' && t['roof:orientation'] === 'across';
      const span = o.across ? o.hl : o.hw, ang = num(t['roof:angle']) || (span > 9 ? 18 + rnd() * 8 : 30 + rnd() * 12);
      roofH = num(t['roof:height']) || num(t['roof:levels']) * 2.6 || (def?.k && shape === 'pyramidal' ? span * def.k : shape === 'skillion' ? span * 0.4 : shape === 'dome' ? span : shape === 'onion' ? span * 1.9 : span * Math.tan(ang * Math.PI / 180));
      roofH = Math.min(roofH, shape === 'dome' || shape === 'onion' ? 60 : def?.k ? (b.inferredBell ? 0.29 : 0.45) * (H || 100) : 16); // (a spire may rise past the usual cap)
    }
    const slab = shape === 'flat' && !minH && !holes.length && !terraced && !def && b.kind === 'building'
      ? apartmentSlab(t, type, outer, area, region, seeded((b.id || 0) * 53 + 7)()) : null;
    if (!lv && !H && slab?.levels) lv = slab.levels;
    let eave;
    if (H) { eave = H - roofH; if (eave < minH + 1.5) { roofH = Math.max(0, H - minH - 1.5); eave = H - roofH; } }
    else if (lv) eave = lv * 3.1 + (minH ? 0 : 0.5) + (shape === 'flat' ? num(t['roof:levels']) * 1.6 : 0);
    else eave = bDefaultH(type, rnd) * (shape === 'flat' ? 1 : 0.72);
    eave = Math.max(eave, minH + (shape === 'flat' ? 0.5 : 1.5));
    const roofOnly = type === 'roof'; // building=roof: render just the roof, no walls; a building on a higher floor (min_height / building:min_level>0) still renders its walls
    if (roofH < 0.3 || roofOnly) shape = 'flat';
    const mon = isMonument(t) || isMonument((parentOutline.get(b) || b).t) || !!def?.tower; // (bell towers in dressed stone, floodlit) // (a part of a monument too)
    const church = !def?.tower && (isChurch(t) || isChurch(parentOutline.get(b)?.t || {}));
    const baseStyle = def?.tower ? FACADE.belfry : church ? FACADE.nave : mon ? FACADE.monument : area < 12 ? FACADE.blank : facadeStyle(t, type, eave + roofH, rnd, region, terraced, slab);
    const style = baseStyle === FACADE.house ? houseFront(t, region, seeded((b.id || outer[0][0]) * 71317)()) : baseStyle;
    const rm = String(t['roof:material'] || def?.material || '').toLowerCase(), metal = METAL_R.has(rm) || (!rm && rnd() < region.metal);
    const wc = tagColor(t['building:colour']) || matColor(WALL_MAT, t['building:material']) || new THREE.Color(pick(region.walls?.[FACADES[baseStyle][0]] || WALLS[church || def?.tower ? FACADE.monument : baseStyle]));
    const rc = tagColor(t['roof:colour']) || matColor(ROOF_MAT, rm) || new THREE.Color(pick(shape === 'dome' || shape === 'onion' ? DOMES : shape === 'mansard' ? ZINC : shape === 'flat' ? ROOFS : metal ? METALS : region.roofs || TILES));
    const para = roofOnly ? 0 : shape !== 'flat' ? 0 : eave - minH < 4 ? 0.2 : style === FACADE.glass ? 1.1 : 0.45 + rnd() * 0.5; // parapet, inside the building's height
    const sacred = church || def?.tower;
    const v0 = minH > 0 && !sacred ? 1 : 0, { floors, floorH } = sacred ? {floors: 1, floorH: eave-minH} : floorGrid(style, eave - para, minH, lv), k = signedArea(outer) > 0 ? 1 : -1;
    const plain = style === FACADE.panel && slab ? slab.ends : party(outer);
    const fac = { style, floorH, v0, top: v0 + floors, u: Math.floor(rnd() * 400), layer: wallLayer(t, style, region, seeded((b.id || 0) * 13 + 5)) }; // u: a different run of lit windows per building; layer: its walls' photo (its own random, so the rest is as before)
    if (def?.tower) {
      const faces = facadeWalls(outer,k).sort((a,b) => frontages.streetScore(a) - frontages.streetScore(b));
      fac.clock = footprints.clocks?.some(([x,z]) => inPoly(x,z,outer)) ? true : faces[0];
    }
    if (FI) { // how its walls weather: from the parts facadeParts lays out (the same random), what tops them and its age
      const wr = seeded((b.id || 0) * 7 + 3), plan = mon || roofOnly ? null : facadePlan(style, region, fac.top, v0, wr);
      const cap = shape === 'flat' ? ((style === FACADE.classic || mon) && eave - minH > 6 ? WEATHER_CAP.cornice : WEATHER_CAP.coping) : shape === 'mansard' ? WEATHER_CAP.cornice : WEATHER_CAP.eaves;
      fac.weather = weathering(plan, cap, buildingAge(t, wr));
    } else fac.weather = 0;
    const ground = foundation(parentOutline.get(b) || b);
    const buffers = [WB, PB, RF, RT, RM], starts = buffers.map(B => B.p.length);
    // A building sitting on top of a road would be drawn over it: don't render it, and don't leave an invisible wall either.
    if (roads.length && !roofOnly && minH === 0 && buildingOnRoad(outer, holes, roads)) continue;
    let drainage, roofAt = null; // the pitched roof's height at a point, for what stands on it
    if (shape === 'flat') {
      if (!roofOnly) { // building=roof renders just the roof
        wallRing(outer, k, minH, eave, null, wc, fac, plain);
        for (const h of holes) wallRing(h, signedArea(h) > 0 ? -1 : 1, minH, eave, null, wc, fac);
      }
      eachTri(outer, holes, (A, B, C) => flatTri(RF, A, B, C, eave - para, rc));
      if (!roofOnly) {
        parapet(outer, 1, eave - para, eave, wc); for (const h of holes) parapet(h, -1, eave - para, eave, wc);
        if ((style === FACADE.classic || mon) && eave - minH > 6) { cornice(PB, outer, k, 1, party(outer), eave - para, wc); for (const h of holes) cornice(PB, h, signedArea(h) > 0 ? -1 : 1, -1, party(h), eave - para, wc); }
      }
    } else if (shape === 'mansard') {
      wallRing(outer, k, minH, eave, null, wc, fac);
      for (const h of holes) wallRing(h, signedArea(h) > 0 ? -1 : 1, minH, eave, null, wc, fac);
      const top = mansard(WB, PB, outer, k, 1, party(outer), eave, eave + roofH, rc, wc, fac.u, fac.layer), tops = holes.map(h => mansard(WB, PB, h, signedArea(h) > 0 ? -1 : 1, -1, party(h), eave, eave + roofH, rc, wc, fac.u, fac.layer));
      eachTri(top, tops, (A, B, C) => flatTri(RM, A, B, C, eave + roofH, rc));
    } else if (shape === 'dome' || shape === 'onion') {
      wallRing(outer, k, minH, eave, null, wc, fac);
      eachTri(outer, [], (A, B, C) => flatTri(RF, A, B, C, eave, rc));
      dome(o, eave, roofH, shape === 'onion', rc);
    } else {
      const pl = roofPlanes(o, shape, roofH, t['roof:direction'], rnd); roofAt = p => eave + roofF(pl, p); const RB = metal ? RM : RT, under = rc.clone().multiplyScalar(0.35), wide = offsetRing(outer, 0.45); // eaves and verges overhang the walls
      if (FI && !minH && !mon && !church && !roofOnly) {
        // At the overhang the roof planes continue below the nominal wall top.
        drainage = { lip: wide, height: p => eave + roofF(pl, p, false), pavement, ground };
      }
      wallRing(outer, k, minH, eave, pl, wc, fac);
      for (let i = 0; i < pl.length; i++) {
        let poly = wide;
        for (let j = 0; j < pl.length && poly.length >= 3; j++) if (j !== i) poly = clipHalf(poly, pl[i][0] - pl[j][0], pl[i][1] - pl[j][1], pl[i][2] - pl[j][2]);
        if (poly.length < 3) continue;
        // uv in metres: u along the eaves, v up the slope
        const P = pl[i], l = Math.hypot(P[1], 1, P[2]), n = [-P[1] / l, 1 / l, -P[2] / l], down = n.map(x => -x), g = Math.hypot(P[1], P[2]) || 1, s = Math.hypot(1, g);
        const lift = p => [p[0], eave + P[0] + P[1] * p[0] + P[2] * p[1], p[1]], uv = p => [(P[1] * p[1] - P[2] * p[0]) / g, (P[1] * p[0] + P[2] * p[1]) / g * s];
        eachTri(poly, [], (A, B, C) => tri3(RB, lift(A), lift(B), lift(C), n, rc, false, [uv(A), uv(B), uv(C)]));
        for (let e = 0; e < outer.length; e++) { // the underside only where it overhangs, beyond each wall: the rest is never seen
          const a = outer[e], b = outer[(e + 1) % outer.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 1e-3) continue;
          const nx = k * dz / L, nz = -k * dx / L, strip = clipHalf(poly, a[0] * nx + a[1] * nz, -nx, -nz);
          if (strip.length >= 3) eachTri(strip, [], (A, B, C) => tri3(RB, lift(A), lift(B), lift(C), down, under));
        }
      }
    }
    if (rooftops && !mon && !church && !roofOnly && style !== FACADE.blank && shape !== 'dome' && shape !== 'onion') { // chimneys, pots, AC units, vents, housings
      const flat = shape === 'flat', top = flat ? eave : eave + roofH, kind = flat ? 'flat' : shape === 'mansard' ? 'mansard' : 'pitched', home = [FACADE.house, FACADE.classic, FACADE.brick].includes(baseStyle);
      const stackCol = kind === 'pitched' ? BRICK.clone().lerp(wc, 0.25) : wc.clone().multiplyScalar(0.88), cols = { stack: stackCol, housing: wc.clone().multiplyScalar(0.92), pot: POT, ac: AC, vent: VENT, mast: MAST };
      for (const c of roofClutter({ shape: kind, outer, holes, party: party(outer), base: flat ? () => eave - para : kind === 'mansard' ? () => top : (x, z) => roofAt([x, z]), top, area, tall: eave,
        plant: PLANT[baseStyle] ?? 0.5, stacks: flat && terraced && home, rnd })) roofBox(PB, c, cols[c.kind]);
    }
    const rate = FI && coolingRate((parentOutline.get(b) || b).t, footprints.latitude);
    const split = rate && seeded((b.id || 0) * 31 + 123);
    const addParts = FI && !mon && !church && !roofOnly && (fronts => FI.add(facadeParts({ cooling: split && (() => split() < rate), drainage, fronts, ring: outer, k, party: plain, U: bayCoords(outer, FACADES[style][2], fac.u), style, region, y0: minH, v0, top: fac.top, floorH,
      rnd: seeded((b.id || 0) * 7 + 3) }), wc, region, ground)); // sills, balconies, railings, shutters (the outer walls only; their own random, so the rest of the building is as before)
    if (!mon && minH === 0 && eave >= 2.15 && type !== 'roof' && t.location !== 'underground') { // (no doors or shop windows in a monument)
      frontages.collect(b, outer, holes, eave, type, wc, ground, addParts, fac);
    } else if (addParts) addParts([]);
    for (let index = 0; index < buffers.length; index++) {
      const p = buffers[index].p;
      for (let j = starts[index]; j < p.length; j += 3) {
        // Extend the lowest wall vertices under the downhill side of the parcel.
        if (index === 0 && !minH && p[j+1] === 0) {
          p[j+1] = Math.min(ground, height(p[j], p[j+2]) - 0.1);
          // Keep window heads and sills level when only the foundation is extended downhill.
          WB.uv[j / 3 * 2 + 1] = (p[j+1] - ground) / floorH;
        }
        else p[j+1] += ground;
      }
    }
    const hsl = rc.getHSL({}), pitched = roofLayer(rm, metal, hsl.s < 0.16 && hsl.l < 0.5), Z = WALL_SURFACES.indexOf('zinc'); // each roof vertex's surface (a mansard's flat top is zinc)
    for (const [B, lay] of [[RF, WALL_SURFACES.indexOf('gravel')], [RT, pitched], [RM, shape === 'mansard' ? Z : pitched]]) while (B.s.length < B.p.length / 3) B.s.push(lay);
    blds.push({ outer: b.outer, holes: b.holes, h: ground + eave + roofH, g: ground, minH: minH ? ground + minH : -Infinity, mon, ...bbox(b.outer), t, ring: outer, pw: party(outer), e: ground + eave }); // (t … e: for wall-ads.js)
  }
  const { frontMat, shopLabels, yards } = frontages.render(PB, WB, mkMesh, FI, pavement, country);
  const surf = surfaceArray(aniso), normals = depth && (WB.p.length || RT.p.length || RM.p.length) ? reliefArray(aniso) : null;
  const wallMat = facadeMaterial(depth, shadeUniforms, aniso, surf, normals, !!FI);
  if (WB.p.length) mkMesh(WB, wallMat, true); // (WB.f: the facade attribute)
  if (PB.p.length) mkMesh(PB, wear(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 'roof'), false);
  for (const B of [RF, RT, RM]) if (B.p.length) mkMesh(B, roofMaterial(surf, normals, wear, { roughness: B === RM ? 0.55 : 0.9, metalness: B === RM ? 0.35 : 0 }), true);
  const BG = 20, bgrid = new Map();
  blds.forEach((b, i) => { for (let ix = Math.floor(b.x0 / BG); ix <= Math.floor(b.x1 / BG); ix++) for (let iz = Math.floor(b.z0 / BG); iz <= Math.floor(b.z1 / BG); iz++) { const k = gkey(ix, iz); let L = bgrid.get(k); if (!L) bgrid.set(k, L = []); L.push(i); } });
  function inBuilding(x, z, y) {
    y += height(x,z);
    const L = bgrid.get(gkey(Math.floor(x / BG), Math.floor(z / BG))); if (!L) return false;
    for (const i of L) { const b = blds[i]; if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1 || b.h < y || b.minH > y) continue; if (inPoly(x, z, b.outer) && !b.holes.some(h => inPoly(x, z, h))) return true; }
    return false;
  }
  const nearParts = FI ? FI.build(scene, surf, wallFilm) : () => {}; // facade depth, shown only near the camera
  return { blds, inBuilding, frontMat, wallMat, shopLabels, nearParts, normals, yards, feet: FI?.feet ?? [] };
}
