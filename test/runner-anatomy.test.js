import test from 'node:test';
import assert from 'node:assert/strict';
import { armProfile, legProfile, torsoFit, trunkWeights, armMuscles, jointWeights } from '../runner-anatomy.js';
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

test('the shirt follows the pelvis, waist and ribs while the bib stays on the ribs', () => {
  near(trunkWeights(0,0.055,0).hips,1);
  assert.ok(trunkWeights(0,0.125,0).lumbar>0.7);
  for (const z of [-0.12,0.12]) for (const x of [0,0.11,-0.11]) {
    for (const y of [0.2,0.277,0.345,0.35]) near(trunkWeights(x,y,z).ribs,1);
  }
  for (let i=0;i<=640;i++) for (const x of [0,0.08,0.14,0.17]) {
    const w = Object.values(trunkWeights(x,i/1000,0.037));
    assert.ok(w.every(a=>a>=-1e-10 && a<=1));
    near(w.reduce((a,b)=>a+b),1);
    assert.ok(w.filter(a=>a>0).length<=4);
  }
});

test('the front strap follows the clavicle and the back follows the shoulder blade', () => {
  for (const side of [-1,1]) {
    near(trunkWeights(side*0.17,0.44,-0.05).clavicle,1);
    near(trunkWeights(side*0.17,0.44,0.08).blade,1);
    near(trunkWeights(side*0.048,0.47,0).ribs,1);
    near(trunkWeights(side*0.05,0.58,-0.02).neck,1);
  }
});

test('the arm contracts on opposite faces with flexion and extension, clear of its attachments', () => {
  const front = armMuscles(0.115,0,1), rear = armMuscles(0.12,0,-1);
  assert.ok(front.flex[1]>0 && front.flex[2]<0);
  assert.ok(rear.extend[2]>0);
  assert.ok(armMuscles(-0.08,0.8,0.6).grip[0]>0);
  for (const y of [-0.235,-0.207,0,0.19]) {
    for (const delta of Object.values(armMuscles(y,0.8,0.6))) near(Math.hypot(...delta),0);
  }
});

test('the inner elbow keeps both sides of the crease apart at full flexion', () => {
  const angle = 2.1;
  for (const width of widths) for (const [y,...radius] of armProfile(width)) {
    const depth = radius[12];
    const [rigid,tip,crease] = jointWeights(y,depth,0.152,0.04);
    near(rigid+tip+crease,1);
    near(tip,0);
    if (Math.abs(y)>=0.152) near(rigid,1);
    const along = Math.abs(y)*Math.cos(angle/2)-rigid*depth*Math.sin(angle/2);
    if (y) assert.ok(along>0);
    else near(along,0);
  }
  near(jointWeights(0,-0.035,0.152,0.04)[1],1);
  near(jointWeights(0.19,-0.035,0.152,0.04)[0],1);
});
