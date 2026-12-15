import test from 'node:test';
import assert from 'node:assert/strict';
import { stridePose } from '../runner-stride.js';
import { strideRate } from '../run-session.js';

const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, a+' differs from '+b);

test('the legs stay connected and alternate over a full stride at all builds and speeds', () => {
  for (const scale of [145/176,1,210/176]) for (const speed of [0,0.4,1,2.6,4,8.6]) for (const worn of [0,1]) {
    for (let i=0;i<200;i++) {
      const phase = i/200;
      const { hip, left, right } = stridePose(phase,speed,scale,worn);
      near(right.z,stridePose(phase+0.5,speed,scale,worn).left.z);
      near(Math.hypot(hip-left.kneeY,left.kneeZ),0.445);
      near(Math.hypot(left.y-left.kneeY,left.z-left.kneeZ),0.445);
      assert.ok(left.y>=0.096);
      if (!speed) near(left.y,0.096);
    }
  }
});

test('foot contact cancels forward motion at different heights and speeds', () => {
  for (const scale of [145/176,1,210/176]) for (const speed of [2,3,4,7.8]) for (const worn of [0,1]) {
    const start = stridePose(0,speed,scale,worn).left;
    const after = stridePose(0.04,speed,scale,worn).left;
    near(start.y,0.096); near(after.y,0.096);
    near((after.z-start.z)*scale,speed*0.04/strideRate(speed));
  }
});

test('sprint lifts the heel higher and fatigue lowers the hips and heel', () => {
  const jog = stridePose(0.55,2.6,1), fast = stridePose(0.55,7,1), tired = stridePose(0.55,7,1,1);
  assert.ok(fast.left.y>jog.left.y && fast.left.y>tired.left.y);
  assert.ok(fast.hip>tired.hip);
});

test('weight shifts towards the planted leg and recovery alternates between sides', () => {
  const still = stridePose(0,0,1);
  near(still.sway,0); near(still.left.lift,0); near(still.right.lift,0);
  for (const speed of [2.6,6.5]) {
    const a = stridePose(0.1,speed,1), b = stridePose(0.6,speed,1);
    assert.ok(a.sway<0 && b.sway>0);
    near(a.sway,-b.sway);
    near(a.left.lift,0); near(b.right.lift,0);
    near(a.right.lift,b.left.lift);
    assert.ok(a.right.lift>0.7);
  }
});
