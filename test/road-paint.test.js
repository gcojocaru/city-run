import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareRoads } from '../road-layout.js';
import { clearCrossings, busOffsets, busMarks, stopBays, cycleCrossings } from '../road-paint.js';
import { crossingSigns } from '../road-signs.js';

function street(t={}, side='right') {
  const r = { hw:7,g:[[-60,0],[60,0]],type:'primary',t:{highway:'primary',lanes:'4',...t} };
  prepareRoads([r],side);
  const drv = { ax:-60,az:0,dx:120,dz:0,l2:14400,hw:7,r };
  return { r, roadAt:(x,z) => ({ drv, de:Math.abs(z)-7 }) };
}

test('BUS lettering follows the designated lane and driving side, away from the ends', () => {
  const { r } = street({'bus:lanes:forward':'yes|designated','psv:lanes:backward':'designated|yes'});
  const [f,b] = busOffsets(r);
  assert.ok(f.dir === 1 && f.off > 4 && b.dir === -1 && b.off > -2 && b.off < 0);
  const strokes = busMarks([r]);
  assert.ok(strokes.length > 20 && strokes.every(([x,z])=>Math.abs(x)<55 && Math.abs(z)<6.6));
  assert.deepEqual(busOffsets(street({'bus:lanes:forward':'yes|yes'}).r),[]);
  assert.deepEqual(busOffsets(street({'bus:lanes:forward':'designated'}).r),[]);
  assert.ok(busOffsets(street({oneway:'yes','bus:lanes':'designated|||'},'left').r)[0].off < -4);
  assert.equal(busOffsets(street({busway:'lane'}).r).length,2);
});

test('stop zigzags fit the correct kerb, avoid crossings, duplicate stops and bike strips', () => {
  const { r,roadAt } = street();
  const stops = [{point:[0,8]},{point:[1,8]}], bays = stopBays(stops,roadAt,[]);
  assert.equal(bays.length,1);
  assert.ok(bays[0].every(([x,z])=>Math.abs(x)<8 && z<7 && z>4));
  assert.deepEqual(stopBays(stops,roadAt,[[3,0]]),[]);
  assert.deepEqual(stopBays([{point:[59,-8]}],roadAt,[]),[]);
  r.bike = {sides:[false,true]};
  assert.deepEqual(stopBays(stops,roadAt,[]),[]);
});

test('cycle paint and crossing signs respect marked crossings, direction and elevation', () => {
  const { r,roadAt } = street();
  const path = {type:'cycleway',g:[[0,-20],[0,20]],t:{cycleway:'crossing'}};
  const [line] = cycleCrossings([path],roadAt);
  assert.ok(line.length > 10 && line.every(([,z])=>Math.abs(z)<=7));
  for (const t of [{},{crossing:'no'},{crossing:'marked',bridge:'yes'},{crossing:'unmarked'}])
    assert.deepEqual(cycleCrossings([{...path,t}],roadAt),[]);
  assert.deepEqual(cycleCrossings([{...path,g:[[-25,1],[25,1]]}],roadAt),[]);
  const zebra = Object.assign([0,1],{zebra:true});
  const signs = crossingSigns([zebra,[0,0]],roadAt);
  assert.equal(signs.length,2);
  assert.ok(signs.every(s=>s.spots.every(([x,z])=>x*s.dx>0 && Math.abs(z)>7)));
  r.lanes.one = -1;
  assert.equal(crossingSigns([zebra],roadAt).length,1);
  r.t.bridge = 'yes';
  assert.deepEqual(crossingSigns([zebra],roadAt),[]);
  assert.deepEqual(cycleCrossings([path],roadAt),[]);
});

test('a crossing interrupts paint only, leaving the underlying road intact', () => {
  const {r,roadAt} = street();
  const [paint] = clearCrossings([r],[[0,0]],[[[12,0]]],roadAt);
  assert.equal(r.markSections.length,1);
  assert.equal(paint.markSections.length,3);
  assert.ok(paint.markSections[0].at(-1)[0] < -1.5 && paint.markSections[1][0][0] > 1.5);
  assert.ok(paint.markSections[1].at(-1)[0] < 11 && paint.markSections[2][0][0] > 13);
});
