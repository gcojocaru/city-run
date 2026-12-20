import test from 'node:test';
import assert from 'node:assert/strict';
import { proportions, torsoShape, torsoSurface, armGirth, armProfile, legProfile, torsoFit, trunkWeights, armMuscles, jointWeights, collarSurface, deltoid } from '../runner-anatomy.js';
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
  const arms = widths.map(width=>armProfile(width));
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

test('shape controls follow anatomical regions and leave neck, wrists and ankles in place', () => {
  const changes = { shoulders:12, chest:15, waist:-14, hips:10, arms:18, calves:18, thighs:-14 };
  for (const build of ['lean','classic','broad']) {
    const fit = proportions(build,changes);
    const at = y=>torsoShape(0.17,y,-0.12,fit);
    assert.ok(at(0.405)[0]>0.17);
    assert.ok(at(0.32)[1]<-0.12);
    assert.ok(at(0.15)[0]<0.17 && at(0.15)[1]>-0.12);
    near(at(0.05)[0]*fit.width,0.17*fit.hips);
    assert.deepEqual(at(0.52),[0.17,-0.12]);
    const leg = legProfile(1,fit.width,fit).rest;
    const original = legProfile(1,fit.width).rest;
    const index = y=>original.findIndex((v,i)=>i%3===1 && v===y)+1;
    near(leg[index(-0.445)],original[index(-0.445)]);
    assert.ok(leg[index(-0.15)]>original[index(-0.15)]);
    const thigh = original.findIndex((v,i)=>i%3===1 && v>0.14);
    assert.ok(thigh>0 && leg[thigh+1]<original[thigh+1]);
    assert.ok(armGirth(0.1,fit.arms)>1 && armGirth(-0.09,fit.arms)>1);
    for (const y of [-0.235,0,0.3]) near(armGirth(y,fit.arms),1);
  }
});

test('opposite shoulder and hip edits leave room for the arm to clear the waist', () => {
  const neutral = proportions('classic');
  near(neutral.spread,0);
  const narrow = proportions('classic',{ shoulders:-12,hips:10,arms:18 });
  assert.ok(narrow.shoulderX<neutral.shoulderX && narrow.spread>0);
  assert.ok(narrow.shoulderX+Math.sin(narrow.spread)*0.42>0.171*narrow.hips);
});

test('definition redistributes trunk volume and leaves the hem and collar on the pattern', () => {
  for (const build of ['lean','classic','broad']) {
    const fits = [-100,0,100].map(definition=>proportions(build,{ definition,hips:10,shoulders:-12 }));
    const depth = (x,y,z)=>fits.map(fit=>torsoSurface(x,y,z,fit)[1]);
    const [soft,rest,firm] = depth(0.08,0.34,-0.11);
    assert.ok(firm<rest && rest<soft);
    assert.ok(depth(0.098,0.366,0.1)[2]>depth(0.098,0.366,0.1)[0]);
    assert.ok(depth(0,0.16,-0.105)[0]<depth(0,0.16,-0.105)[1]);
    for (const fit of fits) {
      for (const y of [0.054,0.49,0.56]) {
        assert.deepEqual(torsoSurface(0.12,y,-0.06,fit),[...torsoShape(0.12,y,-0.06,fit),1]);
      }
      for (const z of [-0.075,0,0.075]) {
        const [x,d,shade] = torsoSurface(0.15,0.31,z,fit);
        assert.deepEqual(torsoSurface(-0.15,0.31,z,fit),[-x,d,shade]);
        assert.ok(shade>0 && shade<1.2);
      }
    }
  }
});

test('muscle definition changes calf and quadriceps contours without shifting the ankle', () => {
  for (const width of widths) {
    const [soft,firm] = [-1,1].map(definition=>legProfile(1,width,{ definition,thighs:0.14,calves:0.18 }));
    for (const key of ['rest','flexed','folded']) {
      const a = soft[key], b = firm[key];
      assert.deepEqual(a.slice(0,72),b.slice(0,72));
      assert.ok(b.every(Number.isFinite));
      const calf = a.findIndex((v,i)=>i%3===1 && v===-0.15);
      assert.ok(calf>0);
      // At peak flexion the calf spreads sideways against the hamstring.
      if (key==='folded') {
        near(b[calf+1],a[calf+1]);
        assert.ok(b[calf+2]>a[calf+2]);
      } else assert.ok(b[calf+1]>a[calf+1]);
      const thigh = a.findIndex((v,i)=>i%3===1 && v>0.14);
      assert.ok(thigh>0);
      const quad = thigh+3*10;
      assert.ok(b[quad+1]<a[quad+1]);
    }
  }
});

test('the two resolutions share every coarse limb landmark, weight and target', () => {
  for (const width of widths) {
    const coarse = armProfile(width), fine = armProfile(width,true);
    assert.equal(fine.length,2*coarse.length-1);
    for (const [j,[y,...radii]] of coarse.entries()) {
      const [h,...dense] = fine[2*j];
      assert.equal(dense.length,48);
      assert.equal(h,y);
      radii.forEach((r,i)=>near(r,dense[2*i]));
    }
    const fit = { definition:1,thighs:0.14,calves:0.18 };
    const leg = legProfile(-1,width,fit), detailed = legProfile(-1,width,fit,true);
    assert.equal(leg.segments,24);
    assert.equal(detailed.segments,48);
    const rings = leg.rest.length/(3*leg.segments);
    const rows = detailed.rest.length/(3*detailed.segments);
    // The two cap rings are added after sampling the source.
    assert.equal(rows,2*rings-3);
    for (const key of ['rest','flexed','folded','weights','colours']) {
      const stride = key==='weights' ? 4 : 3;
      assert.ok(detailed[key].every(Number.isFinite));
      for (let j=0;j<rings;j++) {
        const row = j===0 ? 0 : j===rings-1 ? rows-1 : 2*j-1;
        for (let i=0;i<leg.segments;i++) for (let k=0;k<stride;k++) {
          near(leg[key][stride*(j*leg.segments+i)+k],detailed[key][stride*(row*detailed.segments+2*i)+k]);
        }
      }
    }
  }
});

test('dense torso samples retain the original stations and garment boundaries', () => {
  for (let j=0;j<=16;j++) for (let i=0;i<=12;i++) {
    const angle = Math.PI*i/12, y = 0.06+j*0.02;
    const x = 0.14*Math.sin(angle), z = 0.14*Math.cos(angle);
    near(torsoFit(x,y,z,1),torsoFit(x,y,z,1,true));
  }
  assert.notEqual(torsoFit(0.105,0.27,-0.09,1),torsoFit(0.105,0.27,-0.09,1,true));
});

test('clavicles flank the sternal notch and soften under a shirt', () => {
  const surface = (x,h,skin=true)=>collarSurface(x,h,1,0,skin)[0];
  assert.ok(surface(0,0.443)<0);
  const shaft = surface(0.073,0.455);
  assert.ok(shaft>0.004 && shaft>surface(0.073,0.469));
  assert.ok(shaft>surface(0.073,0.455,false));
  near(shaft,surface(-0.073,0.455));
  near(collarSurface(0.073,0.455,0,1,true)[0],0);
});

test('opposite deltoid heads contract on the forward and backward swing', () => {
  const a = deltoid(0.04,0.239,-0.05,0), b = deltoid(0.04,0.239,0.049,0);
  assert.ok(a.forward[2]<-0.004 && Math.abs(a.backward[2])<0.0001);
  assert.ok(b.backward[2]>0.004 && Math.abs(b.forward[2])<0.0001);
  assert.ok(deltoid(0.04,0.239,-0.05,1).dz<a.dz);
  for (const y of [0.12,0.345]) {
    const { forward,backward } = deltoid(0.04,y,-0.05,0);
    near(Math.hypot(...forward,...backward),0);
  }
});

test('high detail contracts individual muscles and keeps the ankle fixed', () => {
  for (const side of [-1,1]) {
    const { rest,tension,segments } = legProfile(side,1,{},true);
    for (const target of Object.values(tension)) {
      assert.equal(target.length,rest.length);
      assert.ok(target.every(Number.isFinite));
      assert.deepEqual(target.slice(0,3*segments),rest.slice(0,3*segments));
    }
    const calf = rest.findIndex((v,i)=>i%3===1 && v===-0.15)+1;
    const rear = rest.findIndex((v,i)=>i%3===1 && v===0.18)+1;
    const front = rear+3*segments/2;
    assert.ok(tension.calf[calf]>rest[calf]);
    assert.ok(tension.quad[front]<rest[front]);
    assert.ok(tension.hamstring[rear]>rest[rear]);
    near(tension.quad[calf],rest[calf]);
    near(tension.hamstring[front],rest[front]);
  }
});
