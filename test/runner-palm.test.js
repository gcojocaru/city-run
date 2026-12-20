import test from 'node:test';
import assert from 'node:assert/strict';
import { handQuads, openHand, looseHand, closedHand, nailBeds } from '../runner-palm.js';

test('the hand surface has one open wrist loop and consistent face winding', () => {
  const edges = new Set(), vertices = new Set();
  for (let i=0;i<handQuads.length;i+=4) {
    const quad = handQuads.slice(i,i+4);
    assert.equal(new Set(quad).size,4);
    for (let j=0;j<4;j++) {
      const a = quad[j], b = quad[(j+1)%4];
      vertices.add(a);
      assert.ok(a>=0 && 3*a<openHand.length);
      assert.ok(!edges.has(a+','+b));
      if (!edges.delete(b+','+a)) edges.add(a+','+b);
    }
  }
  assert.equal(vertices.size,openHand.length/3);
  assert.equal(edges.size,20);
  for (let i=0;i<20;i++) assert.ok(edges.has((i+1)%20+','+i));
});

test('grip poses share the wrist, fold the fingers inwards and keep a full palm', () => {
  assert.equal(nailBeds.length,openHand.length/3);
  assert.ok(nailBeds.every(v=>v>=0 && v<=100) && nailBeds.some(v=>v>80));
  let length = Infinity;
  for (const pose of [openHand,looseHand,closedHand]) {
    assert.equal(pose.length,openHand.length);
    assert.ok(pose.every(Number.isFinite));
    assert.deepEqual(pose.slice(0,60),openHand.slice(0,60));
    const reach = -Math.min(...pose.filter((_,i)=>i%3===1))/10;
    assert.ok(reach<length && reach>95);
    length = reach;
  }
});
