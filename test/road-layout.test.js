import test from 'node:test';
import assert from 'node:assert/strict';
import { cityCountry, streetProfile, pathLayer, countryCode, drivingSide, laneLayout, laneSpawn, mappedStops, prepareRoads } from '../road-layout.js';
import { overpassQuery } from '../osm-query.js';

function street(g, opts = {}) {
  return { g, hw: 4, walk: true, name: 'Street', t: {}, ...opts };
}
function crossroads() {
  const main = street([[-40,0], [-13,0], [0,0], [40,0]], { nodes: [1,2,3,4] });
  const side = street([[0,-40], [0,0], [0,40]], { nodes: [5,3,6], hw: 5 });
  const layout = prepareRoads([main, side], 'right');
  return { main, side, layout };
}
function near(a, b) { assert.ok(Math.abs(a - b) < 1e-8, a + ' differs from ' + b); }

test('travel lanes track the regional side, road override and reset heading', () => {
  assert.equal(countryCode([{type:'area', tags:{'ISO3166-1':'FR', admin_level:'2'}}, {type:'way', tags:{}}]), 'FR');
  assert.equal(countryCode([]), '');
  for (const [country, sign] of [['RO', 1], ['GB', -1]]) {
    const side = drivingSide([{type:'area', tags:{'ISO3166-1':country}}]);
    const road = street([[-30,0],[30,0]]);
    const {spawnSegments} = prepareRoads([road], side);
    const forward = laneSpawn(spawnSegments, 0, 0, undefined, 500);
    const backward = laneSpawn(spawnSegments, 0, 0, Math.PI, 500);
    assert.equal(Math.sign(forward.z), sign);
    near(forward.z, -backward.z);
    near(Math.cos(backward.h), -1);
    assert.equal(laneLayout({...road, t:{driving_side:'left'}}, side).side, -1);
  }
});

test('one-way roads keep their legal heading and a one-lane road uses its centre', () => {
  for (const [tags, dir] of [[{oneway:'-1'},-1], [{oneway:'yes'},1], [{junction:'roundabout'},1]]) {
    const road = street([[-20,0],[20,0]], {t:tags});
    const {spawnSegments} = prepareRoads([road], 'right');
    const p = laneSpawn(spawnSegments, 0, 7, dir === 1 ? Math.PI : 0, 500);
    near(Math.cos(p.h), dir);
    near(p.z, 0);
  }
  assert.equal(laneLayout(street([], {t:{highway:'motorway',oneway:'no'}}), 'right').one, 0);
});

test('asymmetric lane counts put the direction divider and car in the correct lanes', () => {
  const road = street([[-20,0],[20,0]], {t:{lanes:'3','lanes:forward':'2','lanes:backward':'1'}});
  const {spawnSegments} = prepareRoads([road], 'right');
  const {dividers, width, edge} = road.lanes;
  near(dividers.find(line => line.boundary).offset, edge - 2 * width);
  near(laneSpawn(spawnSegments,0,0,0,500).z, edge-width/2);
  near(laneSpawn(spawnSegments,0,0,Math.PI,500).z, -edge+width/2);
});

test('junction corners, sidewalk and paint use the connected approaches and their widths', () => {
  const {main, side, layout} = crossroads();
  assert.equal(layout.junctions.length, 1);
  assert.equal(layout.corners.length, 4);
  assert.ok(layout.corners.every(c => c.poly.length > 4 && c.sidewalk?.length > 4));
  assert.equal(main.markSections.length, 2);
  assert.ok(main.markSections[0].at(-1)[0] < -side.hw);
  assert.ok(main.markSections[1][0][0] > side.hw);
  const p = laneSpawn(layout.spawnSegments, 0, 0, 0, 500);
  assert.ok(Math.hypot(p.x,p.z) > 9);
});

test('an overpass and split continuations retain their lane paint', () => {
  const lower = street([[-40,0],[0,0],[40,0]], {nodes:[1,2,3]});
  const bridge = street([[0,-40],[0,0],[0,40]], {nodes:[4,5,6],t:{bridge:'yes',layer:'1'}});
  const split = street([[40,0],[50,5]], {nodes:[3,7]});
  const layout=prepareRoads([lower,bridge,split], 'right');
  assert.equal(layout.junctions.length, 0);
  assert.deepEqual(lower.markSections, [lower.g]);
});

test('mapped stop bars cover only incoming lanes and all-way stops cover all four arms', () => {
  const {main,side,layout} = crossroads();
  const bars = tags => mappedStops([main,side], layout.junctions, tags);
  assert.equal(bars([]).length, 0);
  const [[a,b]] = bars([{id:2, p:[-13,0], tags:{highway:'stop'}}]);
  near(a[0], -13); near(b[0], -13); near(a[1], main.lanes.edge); near(b[1], 0);
  assert.equal(bars([{id:3,p:[0,0],tags:{highway:'stop',stop:'all'}}]).length, 4);
  assert.equal(bars([{id:3,p:[0,0],tags:{highway:'stop'}}]).length, 0);
  assert.ok(overpassQuery(44,26).includes('node["highway"="stop"]'));
});

test('spawn clips to the playable boundary and handles an empty road network', () => {
  const road = street([[0,0],[600,0]]);
  const {spawnSegments} = prepareRoads([road],'right');
  near(laneSpawn(spawnSegments,600,0,0,500).x, 497.5);
  assert.equal(laneSpawn([],0,0,0,500), null);
});

test('a blocked spawn finds a clear pose on the same lane', () => {
  const {spawnSegments} = prepareRoads([street([[-50,0],[50,0]])],'right');
  const occupied = x => Math.abs(x) < 6;
  const s = laneSpawn(spawnSegments,0,0,0,500,occupied);
  assert.ok(s && !occupied(s.x) && Math.abs(s.x) <= 8);
  assert.equal(laneSpawn(spawnSegments,0,0,0,500,()=>true),null);
});

test('the first start picks a long straight lane over a nearer stub that ends at a junction', () => {
  const main = street([[-80,0],[0,0],[80,0]], { nodes: [1,2,3] }), stub = street([[0,0],[0,-16]], { nodes: [2,4] });
  const { spawnSegments } = prepareRoads([main, stub], 'right');
  const p = laneSpawn(spawnSegments, 0, -12, undefined, 500);
  assert.ok(Math.abs(p.z) < 4 && Math.abs(Math.cos(p.h)) > 0.99, JSON.stringify(p));
  const seg = spawnSegments.find(s => s.road === main && s.dx > 0 && s.a[0] > 0);
  assert.ok(seg.run[0] > 60 && seg.run[1] > 60); // straight run across the whole arm
  // with only long lanes, the nearest point still wins
  const q = laneSpawn(prepareRoads([street([[-200,0],[200,0]])], 'right').spawnSegments, 10, 3, undefined, 500);
  assert.ok(Math.abs(q.x - 10) < 1e-6);
});

test('a reset keeps its heading but backs off a junction just ahead', () => {
  const { main, layout } = crossroads();
  const end = Math.max(...layout.spawnSegments.filter(s => s.road === main && s.a[0] < 0).map(s => s.a[0] + s.dx * s.length));
  const p = laneSpawn(layout.spawnSegments, end - 1, 0, 0, 500);
  near(Math.cos(p.h), 1);
  assert.ok(p.x < end - 4, p.x + ' vs ' + end);
  near(laneSpawn(layout.spawnSegments, -25, 0, 0, 500).x, -25);
});

test('Chișinău cross sections honor width, directions and explicit lane data before estimates', () => {
  const boulevard = { highway:'primary',name:'Bulevardul Ștefan cel Mare și Sfânt' };
  const profile = tags => streetProfile({...boulevard,...tags},11,true);
  const lanes = tags => laneLayout(profile(tags),'right');
  assert.equal(cityCountry(47.0255,28.831),'MD');
  assert.equal(cityCountry(48.2,28.831),'');
  assert.equal(lanes({}).total,4);
  assert.equal(lanes({width:'7'}).total,2);
  assert.equal(lanes({lanes:'3'}).total,3);
  assert.equal(lanes({'lanes:forward':'1','lanes:backward':'2'}).total,3);
  assert.equal(lanes({oneway:'-1'}).backward,2);
  assert.equal(lanes({oneway:'yes',width:'5'}).total,1);
  assert.equal(lanes({name:'Other'}).total,2);
  assert.equal(lanes({junction:'roundabout'}).total,1);
  assert.equal(profile({width:'17'}).hw,8.5);
  assert.equal(streetProfile({highway:'service',service:'driveway',width:'5'},4.6,true).hw,2.5);
  assert.equal(streetProfile({highway:'service',service:'driveway'},4.6,true).hw,1.8);
  assert.equal(pathLayer('pedestrian','unpaved'),'dirt');
  assert.equal(pathLayer('path','paving_stones'),'paved');
  assert.equal(pathLayer('footway'),'paved');
});
