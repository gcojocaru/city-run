import test from 'node:test';
import assert from 'node:assert/strict';
import { clothPose, inhaleShape, shirtFolds, sleeveFolds } from '../runner-cloth.js';
import { stridePose } from '../runner-stride.js';

const near = (x,y) => assert.ok(Math.abs(x-y)<1e-8,`${x} differs from ${y}`);

test('the hem follows both footfalls with a delay that depends on cadence', () => {
  let previous = 0;
  for (const speed of [0,1.2,3,5,6.5]) {
    const gait = stridePose(0,speed,1);
    const bounce = phase=>clothPose(phase,gait,0).recoil;
    const low = gait.stance/2;
    if (!speed) {
      for (const t of [0,0.17,0.36]) near(bounce(t),0);
      continue;
    }
    const depth = Math.max(...Array.from({length:100},(_,i)=>-bounce(low+i/200)));
    assert.ok(depth>previous && depth<=1);
    assert.ok(bounce(low+0.03)<bounce(low));
    previous = depth;
  }
});

test('opposite steps swap the diagonal folds and repeat the same vertical response', () => {
  for (const speed of [0,2.6,6.5,8.6]) for (const scale of [145/176,1,210/176]) {
    const at = phase=>{
      const gait = stridePose(phase,speed,scale,0.6);
      return clothPose(phase,gait,0.15*gait.blend*gait.left.swing);
    };
    for (let i=0;i<64;i++) {
      const t = i/64, a = at(t), b = at(t+0.5);
      near(a.twist,-b.twist);
      near(a.recoil,b.recoil);
      near(a.recoil,at(t+10).recoil);
      assert.ok(Math.abs(a.recoil)<=1 && Math.abs(a.twist)<=1);
    }
  }
});

test('folds move the sides and hem while leaving both bibs and neckline pinned', () => {
  for (const z of [-0.12,0.12]) for (const x of [-0.11,0,0.11]) {
    for (const y of [0.2,0.277,0.35,0.44]) {
      for (const delta of shirtFolds(x,y,z)) near(Math.hypot(...delta),0);
    }
  }
  const [left,right] = shirtFolds(0.165,0.276,0.04);
  assert.ok(left[1]*right[1]<0);
  const [,,hem] = shirtFolds(0,0.05,0.12);
  near(hem[1],0.012);
  for (const direction of [-1,1]) for (let i=0;i<64;i++) {
    const a = Math.PI*i/32, x = 0.15*Math.sin(a), z = 0.115*Math.cos(a);
    // Even at maximum recoil the outer hem overlaps the 84 mm waistband.
    const [l,r,bounce] = shirtFolds(x,0.055,z);
    assert.ok(0.055+Math.max(l[1],r[1])+direction*bounce[1]<0.084);
  }
});

test('sleeve creases switch sides with arm swing, keeping the cap and cuff width stable', () => {
  for (const side of [-1,1]) {
    const [front,back] = sleeveFolds(side,0,-0.133);
    near(front[1],0);
    near(back[1],0.008);
    for (let i=0;i<36;i++) {
      const a = Math.PI*i/18;
      for (const cap of sleeveFolds(side,a,0.01)) near(Math.hypot(...cap),0);
      for (const edge of sleeveFolds(side,a,-0.133)) near(Math.hypot(edge[0],edge[2]),0);
      const [forward] = sleeveFolds(side,a,-0.068);
      const [,reverse] = sleeveFolds(side,Math.PI-a,-0.068);
      near(forward[0],reverse[0]);
      near(forward[1],reverse[1]);
      near(forward[2],-reverse[2]);
    }
  }
});

test('inhaling widens the lower ribs and fills the abdomen clear of the bibs', () => {
  const side = x=>inhaleShape(x,0.244,0)[0];
  near(side(-0.16),-side(0.16));
  assert.ok(side(0.16)>0.005);
  assert.ok(inhaleShape(0,0.14,-0.1)[2]<-0.006);
  for (const x of [-0.11,0,0.11]) for (const z of [-0.12,0.12]) {
    for (const y of [0.056,0.2,0.271,0.35,0.446]) near(Math.hypot(...inhaleShape(x,y,z)),0);
  }
});
