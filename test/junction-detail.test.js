import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareRoads, junctionGuides } from '../road-layout.js';
import { cornerKerbs, kerbRise } from '../curb-block.js';

const street = (g,hw=4,t={}) => ({ g, hw, t, walk:true, type:'residential' });
function crossing(extra={}) {
  const a = street([[-70,0],[0,0],[70,0]],7,{lanes:'4',...extra});
  const b = street([[0,-40],[0,0],[0,40]]);
  return prepareRoads([a,b],'right');
}
test('the gutter follows the drivable arc and the raised corner returns to grade at both crossings', () => {
  const {corners} = crossing();
  const blocks = cornerKerbs(corners,[]), rise = kerbRise(blocks);
  assert.equal(blocks.length,4);
  for (const [i, {strips:[{sections}]}] of blocks.entries()) {
    const turn = corners[i];
    assert.equal(sections[0].rise,0);
    assert.equal(sections.at(-1).rise,0);
    for (const [j,q] of sections.entries()) {
      assert.deepEqual([q.x,q.z],turn.poly[j+1]);
      assert.ok(Math.abs(Math.hypot(q.x-turn.cx,q.z-turn.cz)-turn.radius)<1e-6);
      assert.ok(q.width<turn.radius);
    }
    const q=sections[Math.floor(sections.length/2)];
    assert.ok(rise(q.x+q.nx,q.z+q.nz)>0.14);
    assert.equal(rise(q.x-0.2*q.nx,q.z-0.2*q.nz),0);
    const path = { t: {footway:'crossing'}, g: [[q.x-4*q.nx,q.z-4*q.nz], [q.x+2*q.nx,q.z+2*q.nz]] };
    const crossed = cornerKerbs([turn],[],[path]);
    assert.equal(kerbRise(crossed)(q.x+q.nx,q.z+q.nz),0);
    const cut=cornerKerbs([turn],[[q.x,q.z]])[0];
    assert.equal(kerbRise([cut])(q.x+q.nx,q.z+q.nz),0);
  }
});
test('bridge and tunnel approaches get no street-level curb or guide paint', () => {
  for (const tags of [{bridge:'yes'},{tunnel:'yes'},{layer:'1'}]) {
    const {corners,junctions} = crossing(tags);
    assert.equal(cornerKerbs(corners,[]).length,0);
    assert.deepEqual(junctionGuides(junctions),[]);
  }
});
test('only matching through lane dividers continue, even on reversed ways with left-hand traffic', () => {
  const main = street([[-60,0],[0,0]],7,{lanes:'4'});
  const other = street([[40,0],[0,0]],7,{lanes:'4'});
  const side = street([[0,0],[0,40]]);
  const make = () => junctionGuides(prepareRoads([main,other,side],'left').junctions);
  const lines = make();
  assert.equal(lines.length,2);
  for (const [[x,z],[u,v]] of lines) {
    assert.ok(Math.abs(z-v)<1e-8);
    assert.ok(Math.abs(z)>3 && Math.abs(x-u)===8);
  }
  other.t.lanes='3';
  assert.deepEqual(make(),[]);
});

test('one-way guide marks follow through lanes and stop where traffic faces the other way', () => {
  const main=street([[-50,0],[0,0]],4,{lanes:'2',oneway:'yes'});
  const continuation=street([[50,0],[0,0]],4,{lanes:'2',oneway:'-1'});
  const cross=street([[0,0],[0,45]]);
  const marks=()=>junctionGuides(prepareRoads([main,continuation,cross],'right').junctions);
  assert.equal(marks().length,1);
  continuation.t.oneway='yes';
  assert.equal(marks().length,0);
});
