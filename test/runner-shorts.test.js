import test from 'node:test';
import assert from 'node:assert/strict';
import { shortsPattern, hem, inseam, rows } from '../runner-shorts.js';
import { stridePose } from '../runner-stride.js';

test('the shorts stay joined from the waistband to the inseam through the stride', () => {
  for (const width of [0.9,1,1.12]) for (const n of [20,48]) for (const offset of [-1,0,1]) {
    const hips = width*(1+0.1*offset), shape = { width, thighs:-0.14*offset };
    const legs = [-1,1].map(side=>({
      side, fit:shortsPattern(side,hips,n,n===48,shape), points:new Float32Array(3*(n+1)*rows)
    }));
    function joined(a,b,row,i,j) {
      const start = 3*(n+1)*row;
      for (let k=start;k<start+3;k++) assert.ok(Math.abs(a[k+3*i]-b[k+3*j])<1e-7);
    }
    for (const speed of [0,2.6,6.5]) for (let i=0;i<32;i++) {
      const gait = stridePose(i/32,speed,1,i/32,hips,1);
      for (const { side,fit,points } of legs) {
        const leg = side<0 ? gait.left : gait.right;
        const angle = Math.atan2(leg.hipZ-leg.kneeZ,leg.hipY-leg.kneeY);
        fit(points,angle,side*0.012,gait.pelvis,gait.tilt);
        assert.ok(points.every(Number.isFinite));
        for (let j=inseam;j<rows;j++) joined(points,points,j,0,n);
      }
      for (let j=0;j<=inseam;j++) for (const k of [0,n]) joined(legs[0].points,legs[1].points,j,k,k);
    }
  }
});

test('the folded edge stays inside the cuff and follows the thigh without stretching', () => {
  const n = 40, fit = shortsPattern(1,1,n), points = new Float32Array(3*(n+1)*rows);
  const edge = 3*((n+1)*hem+n/2), turn = edge+3*(n+1);
  for (const angle of [-0.7,0,0.9,1.2]) {
    fit(points,angle,0,0,0);
    assert.ok(points[turn]<points[edge]);
    for (const k of [edge,turn]) {
      const depth = points[k+2]*Math.cos(angle)-points[k+1]*Math.sin(angle);
      assert.ok(Math.abs(depth)<1e-7);
    }
    assert.ok(Math.abs(Math.hypot(points[edge+1],points[edge+2])-0.136)<1e-7);
  }
});

test('the inner lining reaches the thigh all the way around each cuff', () => {
  const n = 40, points = new Float32Array(3*(n+1)*rows);
  for (const side of [-1,1]) for (const width of [0.9,1,1.12]) {
    const fit = shortsPattern(side,width,n);
    for (const angle of [-0.7,0,1.2]) {
      fit(points,angle,0,0,0);
      for (let i=0;i<=n;i++) {
        const k = 3*((n+1)*(rows-1)+i);
        const x = points[k]-side*width*0.09;
        const z = points[k+2]*Math.cos(angle)-points[k+1]*Math.sin(angle);
        assert.ok(Math.hypot(x,z)<0.063*width);
      }
    }
  }
});

test('the waistband turns as a rigid ellipse with the shirt hem', () => {
  const n = 20, out = new Float32Array(3*(n+1)*rows);
  for (const width of [0.9,1,1.12]) for (const side of [-1,1]) {
    const fit = shortsPattern(side,width,n);
    for (let i=0;i<32;i++) {
      const { pelvis,tilt } = stridePose(i/32,6.5,1,0.7,width);
      fit(out,0.9,0.01,pelvis,tilt);
      for (let j=0;j<=n;j++) {
        const a = Math.PI*j/n, x = side*width*0.134*Math.sin(a), z = 0.078*Math.cos(a);
        const across = x*Math.cos(tilt)-0.084*Math.sin(tilt);
        const expected = [across*Math.cos(pelvis)+z*Math.sin(pelvis),
          x*Math.sin(tilt)+0.084*Math.cos(tilt),z*Math.cos(pelvis)-across*Math.sin(pelvis)];
        expected.forEach((v,k)=>assert.ok(Math.abs(v-out[3*j+k])<1e-7));
      }
    }
  }
});

test('shorts gather on the moving thigh without pulling apart the seams or lining', () => {
  const n = 48;
  for (const side of [-1,1]) for (const width of [0.9,1,1.12]) {
    const fit = shortsPattern(side,width,n,true);
    const down = new Float32Array(3*(n+1)*rows), up = down.slice();
    for (const angle of [-0.7,0,1.25]) {
      fit(down,angle,0.012,0.15,0.045,-1);
      fit(up,angle,0.012,0.15,0.045,1);
      let max = 0;
      for (let j=0;j<rows;j++) for (let i=0;i<=n;i++) {
        const k = 3*(j*(n+1)+i);
        const travel = Math.hypot(up[k]-down[k],up[k+1]-down[k+1],up[k+2]-down[k+2]);
        if (j<=3 || j>hem || !i || i===n) assert.equal(travel,0);
        max = Math.max(max,travel);
      }
      assert.ok(max>0.005 && max<0.009);
      fit(up,angle,0.012,0.15,0.045,-1);
      assert.deepEqual(up,down);
    }
  }
});
