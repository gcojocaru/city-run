import test from 'node:test';
import assert from 'node:assert/strict';
import { jawMotion, breathMotion, smileMotion, focusMotion, lipLine, readFace, sculptFace } from '../runner-face.js';
import { mouthInterior } from '../runner-mouth.js';

test('the jaw pivots back and down and the lip edges meet at both corners', () => {
  const [,dy,dz] = jawMotion(0,-92,-100,true);
  assert.ok(dy<-5 && dy>-8 && dz>4 && dz<7);
  for (const x of [-25,-24,24,25]) {
    const y = lipLine(x);
    assert.deepEqual(jawMotion(x,y,-98,false),jawMotion(x,y,-98,true));
  }
  for (let x=-23;x<=23;x++) {
    const y = lipLine(x);
    const bottom = jawMotion(x,y,-100,true), top = jawMotion(x,y,-100,false);
    assert.ok(top[1]>bottom[1]);
    if (Math.abs(x)<7) assert.ok(top[1]-bottom[1]>6 && top[1]-bottom[1]<10);
  }
});

test('the lining follows both lip edges through face edits and effort while the upper teeth stay fixed', () => {
  const columns = 25, lower = 0, upper = columns;
  const source = [], delta = [];
  for (const bottom of [true,false]) for (let x=-24;x<=24;x+=2) {
    const y = lipLine(x);
    source.push(x/1000,y/1000,-0.1);
    delta.push(...jawMotion(x,y,-100,bottom).map(v=>v/1000));
  }
  const { colours,indices,motion,fit } = mouthInterior({ lower,upper,columns },delta);
  const rest = new Float32Array(source), face = rest.slice(), out = new Float32Array(motion.length);
  assert.equal(colours.length,motion.length);
  assert.ok(indices.every(i=>Number.isInteger(i) && i>=0 && 3*i<out.length));
  const liningEnd = 8*columns*3;
  assert.ok(motion.length>liningEnd && motion.slice(liningEnd).every(v=>v===0));
  for (const amount of [-100,0,100]) {
    sculptFace(rest,face,readFace({ mouth:amount,lips:-amount,length:amount,jaw:amount }));
    fit(face,out);
    assert.ok(out.every(Number.isFinite));
    for (const effort of [0,0.3,0.8,1]) for (const row of [lower,upper]) {
      const start = row===lower ? 0 : liningEnd-3*columns;
      for (let k=0;k<columns*3;k++) {
        const j = 3*row+k;
        assert.equal(out[start+k]+effort*motion[start+k],face[j]+effort*delta[j]);
      }
    }
    const centre = 3*Math.floor(columns/2);
    assert.ok(out[centre+4*columns*3+2]>face[centre+2]+0.01);
    assert.ok(out[liningEnd+2]>face[centre+2]);
  }
});

test('a smile lifts both corners and cheeks while focus leaves the mouth alone', () => {
  const centre = smileMotion(0,lipLine(0));
  assert.equal(centre[0],0);
  for (const side of [-1,1]) {
    const x = side*23, y = lipLine(x);
    const [dx,dy,dz] = smileMotion(x,y);
    assert.ok(side*dx>3 && dy>centre[1]+3 && dz>2);
    assert.ok(smileMotion(side*39,-31)[1]>2);
    const [pull,lower] = focusMotion(side*17,17);
    assert.ok(side*pull<0 && lower<0);
    assert.deepEqual(focusMotion(x,y),[0,0,0]);
    assert.deepEqual(smileMotion(x,17),[0,0,0]);
  }
});

test('both edges of the mouth lining track a smile even as the jaw opens', () => {
  const columns = 33, jaw = [], smile = [];
  for (const lower of [true,false]) for (let i=0;i<columns;i++) {
    const x = (i-16)*1.5, y = lipLine(x);
    jaw.push(...breathMotion(x,y,-102,lower));
    smile.push(...smileMotion(x,y));
  }
  const { motion,track } = mouthInterior({ lower:0,upper:columns,columns },jaw);
  const grin = track(smile);
  const n = columns*3;
  assert.deepEqual(grin.slice(0,n),grin.slice(7*n,8*n));
  assert.ok(grin.slice(8*n).every(v=>v===0));
  for (const side of [0,1]) for (let i=0;i<n;i++) {
    const vertex = side*7*n+i, lip = side*n+i;
    assert.equal(motion[vertex]+0.7*grin[vertex],jaw[lip]+0.7*smile[lip]);
  }
});
