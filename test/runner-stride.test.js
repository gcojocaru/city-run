import test from 'node:test';
import assert from 'node:assert/strict';
import { ANKLE, OUTSOLE, bendSkin, idlePose, runningBreath, shoulderMotion, stridePose } from '../runner-stride.js';
import { strideRate } from '../run-session.js';

const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, a+' differs from '+b);

test('the legs stay connected and alternate over a full stride at all builds and speeds', () => {
  for (const scale of [145/176,1,210/176]) for (const speed of [0,0.4,1,2.6,4,8.6]) for (const worn of [0,1]) {
    for (let i=0;i<200;i++) {
      const phase = i/200;
      const { left, right } = stridePose(phase,speed,scale,worn);
      near(right.z,stridePose(phase+0.5,speed,scale,worn).left.z);
      near(Math.hypot(left.hipY-left.kneeY,left.hipZ-left.kneeZ),0.445);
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

test('the advancing hip rotates forward and the supporting hip carries the weight', () => {
  for (const speed of [2.6,6.5]) for (const width of [0.9,1.12]) {
    const { left,right,hip } = stridePose(0,speed,1,0,width);
    assert.ok(left.hipZ<0 && right.hipZ>0);
    near(left.hipY+right.hipY,2*hip);
    const a = stridePose(0.1,speed,1,0,width), b = stridePose(0.6,speed,1,0,width);
    assert.ok(a.left.hipY>a.right.hipY && a.sway<0);
    near(a.left.hipY,b.right.hipY); near(a.left.hipZ,b.right.hipZ);
    near(a.left.kneeZ,b.right.kneeZ);
  }
});

test('breathing and blinking work with a stopped stride clock and fade out at speed', () => {
  assert.deepEqual(idlePose(0,0),{ breath:0, blink:0 });
  near(idlePose(2.1,0).breath,1);
  near(idlePose(4.2,0).breath,0);
  for (const time of [2.15,6.94,10.95]) {
    near(idlePose(time,0).blink,1);
    near(idlePose(time-0.08,0).blink,0);
    near(idlePose(time+0.13,0).blink,0);
    near(idlePose(time,0.95).blink,0.5);
    assert.deepEqual(idlePose(time,2.6),{ breath:0, blink:0 });
  }
});

test('a resting runner loads one leg with both feet flat and returns to an even stride', () => {
  for (const width of [0.9,1,1.12]) {
    const right = stridePose(0,0,1,0,width,1), left = stridePose(0,0,1,0,width,-1);
    assert.ok(right.sway>0 && right.right.hipY>right.left.hipY);
    near(right.sway,-left.sway); near(right.left.z,left.right.z);
    near(right.right.hipY-right.left.hipY,0.18*width*Math.sin(right.tilt));
    for (const leg of [right.left,right.right,left.left,left.right]) {
      near(leg.y,ANKLE); near(leg.pitch,0);
      near(Math.hypot(leg.z-leg.kneeZ,leg.y-leg.kneeY),0.445);
    }
    assert.deepEqual(stridePose(0.3,2.6,1,0,width,1),stridePose(0.3,2.6,1,0,width));
  }
});

test('the hands sweep inward in front and clear the hips on the backswing', () => {
  for (const speed of [2.6,6.5]) {
    const { left,right } = stridePose(0.392,speed,1);
    assert.ok(left.armYaw<0 && right.armYaw<0);
    assert.ok(Math.abs(left.armSpread)<Math.abs(right.armSpread));
    const opposite = stridePose(0.892,speed,1).right;
    near(opposite.armYaw,-left.armYaw);
    near(opposite.armSpread,-left.armSpread);
  }
});

test('the joint skin rolls between rigid ends without moving their attachments', () => {
  for (const [upper,lower,radius] of [[0,0,0.019],[0,2.1,0.019],[1.16,-1.18,0.023]]) {
    const input = [0.01,0.19,0.04, 0,0,-0.05, 0,-0.22,-0.03];
    const out = [];
    bendSkin(input,out,upper,lower,radius,0.05);
    assert.ok(out.every(Number.isFinite));
    for (const [k,a] of [[0,upper],[6,lower]]) {
      const y = input[k+1], z = input[k+2];
      near(out[k],input[k]+0.05*y);
      near(out[k+1],y*Math.cos(a)-z*Math.sin(a));
      near(out[k+2],y*Math.sin(a)+z*Math.cos(a));
    }
    if (upper===lower) near(out[5],input[5]);
  }
  const out = [];
  bendSkin([0,0,-0.05, 0,0,0.05],out,1,-1,0.023);
  assert.ok(out[2]<0 && out[5]>0 && out[5]-out[2]>0.075);
});

test('deep elbow and knee folds preserve muscle thickness and keep inner rings in order', () => {
  for (const [upper,lower,radius,depth] of [[0,2.1,0.019,-0.04],[1.16,-1.18,0.023,0.05]]) {
    const axis = (upper+lower)/2, rest = [], out = [];
    for (let i=-40;i<=40;i++) rest.push(0,i*0.005,depth);
    bendSkin(rest,out,upper,lower,radius);
    let previous = -Infinity;
    for (let i=0;i<out.length;i+=3) {
      const y = out[i+1], z = out[i+2];
      const along = y*Math.cos(axis)+z*Math.sin(axis);
      assert.ok(along>previous);
      previous = along;
      const bone = rest[i+1]>0 ? upper : lower;
      near(z*Math.cos(bone)-y*Math.sin(bone),depth);
    }
  }
});

test('a running breath lasts four steps and increases with pace and fatigue', () => {
  const at = (phase,speed,worn=0) => {
    const { blend,sprint } = stridePose(phase,speed,1,worn);
    return runningBreath(phase,blend,sprint,worn);
  };
  assert.deepEqual(at(1,0),{lift:0,expression:0});
  assert.ok(at(1,3).lift>at(0,3).lift && at(1,3).expression<at(0,3).expression);
  for (let i=0;i<40;i++) {
    const t = i/20, jog = at(t,2.6), sprint = at(t,6.5);
    assert.ok(jog.expression<at(t,2.6,1).expression && jog.expression<sprint.expression);
    assert.ok(at(t,6.5,1).expression<=1);
    near(sprint.lift,at(t+2,6.5).lift);
    near(sprint.expression,at(t+2,6.5).expression);
  }
});

test('the two straps follow their shoulders without shifting the collar or bib', () => {
  const points = [-0.17,0.44,0, 0.17,0.44,0, 0.048,0.47,0, 0.09,0.34,0.09];
  const normals = [0,0,1, 0,0,1, 0,0,1, 0,0,1];
  const rest = points.slice(), move = shoulderMotion(points,normals);
  for (let i=0;i<32;i++) {
    const { left,right } = stridePose(i/32,6.5,1,0.7);
    move(left,right);
    near(points[1],rest[1]+left.shoulderY); near(points[2],left.shoulderZ);
    near(points[4],rest[4]+right.shoulderY); near(points[5],right.shoulderZ);
    assert.deepEqual(points.slice(6),rest.slice(6));
  }
  const still = stridePose(0,0,1);
  move(still.left,still.right);
  assert.deepEqual(points,rest);
});

test('the moving shirt normal stays perpendicular to both fabric directions', () => {
  const eps = 1e-6;
  const points = [0.111,0.39,0, 0.111+eps,0.39,0, 0.111,0.39+eps,0];
  const normals = [0,0,1, 0,0,1, 0,0,1];
  const move = shoulderMotion(points,normals);
  const { left,right } = stridePose(0.4,6.5,1);
  move(left,right);
  near(Math.hypot(...normals.slice(0,3)),1);
  for (const k of [3,6]) {
    let dot = 0;
    for (let i=0;i<3;i++) dot += normals[i]*(points[k+i]-points[i])/eps;
    assert.ok(Math.abs(dot)<0.00001);
  }
});
