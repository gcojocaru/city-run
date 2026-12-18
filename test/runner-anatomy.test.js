import test from 'node:test';
import assert from 'node:assert/strict';
import { armProfile, legProfile, torsoFit } from '../runner-anatomy.js';
import { stridePose } from '../runner-stride.js';

const widths = [0.9,1,1.12];
const near = (x,y) => assert.ok(Math.abs(x-y)<1e-8,`${x} differs from ${y}`);

test('the sculpt is mirrored at the midline and the leg weights form a partition of unity', () => {
  for (const width of widths) {
    const left = legProfile(-1,width), right = legProfile(1,width);
    const n = left.rest.length/3;
    assert.equal(n%24,0);
    assert.equal(left.weights.length,4*n);
    for (let i=0;i<n;i++) {
      const w = left.weights.slice(4*i,4*i+4);
      assert.ok(w.every(v=>v>=-1e-10 && v<=1));
      near(w.reduce((a,b)=>a+b),1);
      const j = i-i%24+(24-i%24)%24;
      for (const key of ['rest','flexed','folded']) {
        near(left[key][3*i],-right[key][3*j]);
        near(left[key][3*i+1],right[key][3*j+1]);
        near(left[key][3*i+2],right[key][3*j+2]);
      }
    }
  }
});

test('planting the foot changes muscle shape while keeping the ankle centred in the sock', () => {
  for (const width of widths) {
    const { rest,flexed,folded,weights } = legProfile(1,width);
    for (let i=0;i<24;i++) {
      near(weights[4*i],1);
      for (const shape of [rest,flexed,folded]) {
        near(shape[3*i+1],-0.445);
        near(Math.hypot(shape[3*i],shape[3*i+2]),0.029*width);
      }
    }
    const calf = rest.findIndex((v,i)=>i%3===1 && v===-0.15);
    assert.ok(calf>0 && flexed[calf+1]>rest[calf+1]);
  }
});

test('the calf and thigh stay on their own sides of the crease at peak heel lift', () => {
  for (const width of widths) {
    const { rest,folded,weights } = legProfile(1,width);
    let peak = 0;
    for (let i=0;i<200;i++) {
      const { hipZ,kneeZ,z,hipY,kneeY,y } = stridePose(i/200,8.6,145/176,0,width).left;
      peak = Math.max(peak,Math.atan2(hipZ-kneeZ,hipY-kneeY)-Math.atan2(kneeZ-z,kneeY-y));
    }
    assert.ok(peak>2.3);
    const clearance = (i,shape) => Math.abs(shape[3*i+1])*Math.cos(peak/2)
      -shape[3*i+2]*weights[4*i]*Math.sin(peak/2);
    for (let i=0;i<rest.length/3;i++) {
      if (rest[3*i+2]<=0.032 || rest[3*i+1]===0) continue;
      assert.ok(clearance(i,folded)>0);
    }
  }
});

test('build affects arm and chest volume but preserves the garment attachment points', () => {
  const arms = widths.map(armProfile);
  for (const arm of arms) {
    assert.ok(arm.every(([y,...r])=>y>-0.235 && y<0.19 && r.length===24 && r.every(v=>v>0 && v<0.08)));
  }
  const upper = arms.map(arm=>arm.find(([y])=>y===0.1)[1]);
  assert.ok(upper[0]<upper[1] && upper[1]<upper[2]);
  const fit = widths.map(w=>torsoFit(0,0.29,-0.118,w));
  assert.ok(fit[0]<fit[1] && fit[1]<fit[2]);
  for (const width of widths) {
    near(torsoFit(0.15,0.05,0,width),1);
    near(torsoFit(0.16,0.4,0,width),1);
  }
});
