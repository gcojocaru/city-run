import test from 'node:test';
import assert from 'node:assert/strict';
import { ANKLE, OUTSOLE, stridePose } from '../runner-stride.js';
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

test('the curved sole stays grounded through push-off and clears the ground during recovery', () => {
  for (const speed of [1.9,2.6,4.5,7.8]) for (const scale of [145/176,1,210/176]) for (const worn of [0,1]) {
    let rolled = false;
    for (let i=0;i<200;i++) {
      const { y,pitch,lift } = stridePose(i/200,speed,scale,worn).left;
      const clearance = Math.min(...OUTSOLE.map(([z,h]) =>
        y+(h/1000-ANKLE)*Math.cos(pitch)-z/1000*Math.sin(pitch)));
      if (lift===0) {
        near(clearance,0);
        if (pitch<-0.15) rolled = true;
      } else assert.ok(clearance>0);
    }
    assert.ok(rolled);
  }
});

test('the foot is already travelling at ground speed as it lands', () => {
  const dt = 1e-7;
  for (const speed of [2.6,4.5,7.8]) for (const scale of [145/176,1,210/176]) {
    const before = stridePose(1-dt,speed,scale).left;
    const landing = stridePose(0,speed,scale).left;
    const velocity = (landing.z-before.z)/dt*scale*strideRate(speed);
    assert.ok(Math.abs(velocity-speed)<0.001);
  }
});

test('shoulders alternate with the arm drive and elbows fold on the forward swing', () => {
  const still = stridePose(0,0,1);
  near(still.left.shoulderY,0); near(still.left.shoulderZ,0);
  for (const speed of [2.6,6.5]) {
    const { left,right } = stridePose(0.4,speed,1);
    assert.ok(left.shoulderZ<0 && left.shoulderY>right.shoulderY);
    assert.ok(left.arm>right.arm && left.elbow>right.elbow);
    for (const key of ['arm','elbow','shoulderZ','shoulderY']) near(right[key],stridePose(0.9,speed,1).left[key]);
    assert.ok(stridePose(0.4,speed,1,1).left.shoulderY<left.shoulderY);
  }
});
