import test from 'node:test';
import assert from 'node:assert/strict';
import { earPoint, faceRelief, browWeight, focusMotion, FACE_GROUPS, FACE_PRESETS, IRIS, noseRelief, nostrilOffset, readFace, sculptFace } from '../runner-face.js';
import { CARD_KEY, loadCard, readCard, editCard, newCard, shuffleCard, lookOf, cardBody } from '../runner-card.js';

test('the nose tip, wings and septum project around two recessed nostrils', () => {
  assert.ok(noseRelief(0,-30)>noseRelief(0,-10)+8);
  for (const side of [-1,1]) {
    const wing = noseRelief(12*side,-34);
    assert.ok(wing>noseRelief(12*side,-27)+5);
    assert.ok(wing>noseRelief(19*side,-34)+8);
    assert.ok(noseRelief(0,-39)>noseRelief(9*side,-39)+4);
    assert.ok(nostrilOffset(9*side,-39)[1]>2.5);
    assert.ok(nostrilOffset(9*side,-34)[1]<0.05);
    assert.ok(nostrilOffset(13*side,-39)[1]<1.3);
  }
  assert.ok(nostrilOffset(0,-39)[1]<0.03);
});

test('the nostril recess tapers smoothly without folding the skin over the lip', () => {
  for (let x=0;x<=24;x+=0.25) {
    let last = -55;
    for (let y=-54;y<=-23;y+=0.25) {
      const [lift,depth] = nostrilOffset(x,y);
      assert.deepEqual([lift,depth],nostrilOffset(-x,y));
      assert.ok(depth>=0 && depth<3 && lift>=0 && lift<1);
      const height = y+lift;
      assert.ok(height>last);
      last = height;
    }
  }
});

test('the ear rim and fork stand above the groove, with a shaded canal behind the tragus', () => {
  const at = (y,z)=>earPoint(Math.sqrt(1-y*y-z*z),y,z);
  const arch = at(-0.1,0.39), groove = at(-0.1,0.68), rim = at(-0.1,0.86);
  for (const fold of [arch,rim]) {
    assert.ok(fold[0]>groove[0]+2);
    assert.ok(fold[3]>groove[3]);
  }
  const canal = at(-0.18,-0.3), tragus = at(-0.16,-0.565);
  assert.ok(canal[0]>76 && canal[0]<tragus[0]-2);
  assert.ok(canal[3]<0.25*tragus[3]);
  assert.ok(at(-0.72,-0.12)[2]<at(0.72,-0.12)[2]);
});

test('the ear stays attached to the head and preserves positive skin tones', () => {
  for (let i=0;i<=64;i++) {
    const a = Math.PI*i/64;
    for (let j=0;j<80;j++) {
      const b = 2*Math.PI*j/80;
      const [x,y,z,...colour] = earPoint(Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b));
      assert.ok(x>63 && x<93 && y>=-44 && y<=18 && Math.abs(z)<20);
      assert.ok(colour.every(c=>c>0 && c<1.1));
    }
  }
  assert.ok(earPoint(-1,0,0)[0]<75);
});

test('older runners keep the original face and training base until an edit is saved', () => {
  const old = { v:3, name:'Sam', build:'lean', age:41, level:'club', shape:{ waist:6 }, cap:true, shades:true };
  const data = { 'sedan-runner-card-v3':old };
  const before = loadCard(key=>data[key]);
  assert.deepEqual(before.face,readFace());
  assert.equal(before.iris,'brown');
  assert.equal(before.shape.waist,6);
  const face = readFace({ preset:'round', jaw:-17, tilt:37 });
  const saved = editCard(before,{ ...before,face,iris:'green' });
  data[CARD_KEY] = JSON.parse(JSON.stringify(saved));
  const after = loadCard(key=>data[key]);
  assert.deepEqual(after,{ ...before,face,iris:'green' });
  assert.deepEqual(lookOf(after).face,face);
  assert.equal(lookOf(after).iris,'green');
  assert.deepEqual(cardBody(before),cardBody(after));
});

test('a preset supplies defaults for missing or invalid sliders and limits custom values', () => {
  for (const preset of Object.keys(FACE_PRESETS)) {
    const face = readFace({ preset });
    assert.deepEqual(readFace(face),face);
    for (const fields of Object.values(FACE_GROUPS)) for (const key of Object.keys(fields)) {
      assert.equal(face[key],FACE_PRESETS[preset][key] ?? 0);
    }
  }
  const round = readFace({ preset:'round' });
  assert.deepEqual(readFace({ preset:'round', lips:'50', jaw:NaN, mouth:Infinity, tilt:-19.7,
    length:-211, spacing:109, chin:0, other:22 }),{ ...round, tilt:-20, length:-100, spacing:100, chin:0 });
  for (const bad of [null,'round',[2,3],{preset:['heart']},{preset:'__proto__'},{preset:'constructor'}]) {
    assert.deepEqual(readFace(bad),readFace());
  }
  assert.equal(readCard({ v:4,iris:'constructor' }).iris,'brown');
  const shuffled = shuffleCard(newCard(),()=>0.99);
  assert.ok(Object.hasOwn(IRIS,shuffled.iris));
  assert.deepEqual(shuffled.face,readFace({ preset:shuffled.face.preset }));
});

function sculpt(points,settings) {
  const source = Float32Array.from(points,v=>v/1000), out = new Float32Array(source.length);
  sculptFace(source,out,readFace(settings));
  return out;
}

test('each control moves its target landmark in the expected direction', () => {
  const landmarks = {
    length:[[0,-99,-70],1,-1], cheeks:[[53,-25,-51],0,1], jaw:[[48,-76,-42],0,1],
    chin:[[0,-95,-68],2,-1], spacing:[[32,0,-79],0,1], size:[[42,3,-70],0,1],
    tilt:[[42,0,-70],1,1], brow:[[30,16,-73],1,1], noseWidth:[[12,-29,-90],0,1],
    noseDepth:[[0,-29,-100],2,-1], mouth:[[21,-60,-78],0,1], lips:[[0,-56,-88],1,1]
  };
  for (const [key,[point,axis,sign]] of Object.entries(landmarks)) {
    const lo = sculpt(point,{ [key]:-100 }), hi = sculpt(point,{ [key]:100 });
    assert.ok(sign*(hi[axis]-lo[axis])>0.001,key);
  }
});

test('sculpting is symmetric, keeps the scalp fixed and supports in-place eye and lid edits', () => {
  const points = [35,4,-80, -35,4,-80, 49,-39,-66, -49,-39,-66, 12,85,-45, 0,0,90];
  const rest = sculpt(points,{});
  assert.deepEqual(rest,Float32Array.from(points,x=>x/1000));
  const keys = Object.values(FACE_GROUPS).flatMap(Object.keys);
  for (const settings of [...Object.keys(FACE_PRESETS).map(preset=>({ preset })),
    ...[-100,100].map(value=>Object.fromEntries(keys.map(key=>[key,value])))]) {
    const out = sculpt(points,settings);
    assert.ok(out.every(Number.isFinite));
    for (const i of [0,6]) {
      assert.equal(out[i],-out[i+3]);
      assert.deepEqual(out.slice(i+1,i+3),out.slice(i+4,i+6));
    }
    assert.deepEqual(out.slice(12),rest.slice(12));
    const eye = rest.slice(0,6);
    sculptFace(eye,eye,readFace(settings));
    assert.deepEqual(eye,out.slice(0,6));
  }
});

test('brow, cheek and chin project over the recessed parts of the face', () => {
  for (const side of [-1,1]) {
    const at = (x,y)=>faceRelief(side*x,y);
    assert.ok(at(32,16)>at(32,0)+2);
    assert.ok(at(45,-18)>at(45,-45)+4);
    assert.ok(at(32,-30)>at(24,-11)+4);
    assert.ok(at(0,-88)>at(0,-74)+2);
  }
});

test('cheekbone and jaw edits carry through to the cheek pad and chin', () => {
  const points = [36,-32,-80,18,-94,-79,0,-60,-100];
  const narrow = sculpt(points,{ cheeks:-100,jaw:-100 });
  const broad = sculpt(points,{ cheeks:100,jaw:100 });
  assert.ok(broad[2]<narrow[2]);
  assert.ok(broad[3]>narrow[3]);
  assert.deepEqual(narrow.slice(6),broad.slice(6));
});

test('the focused brow leaves space above the eyelid even at the lowest brow setting', () => {
  assert.equal(browWeight(0,1),1);
  assert.equal(browWeight(-100,0),0);
  for (const brow of [-100,-75,-50,-25,0,100]) {
    const weight = browWeight(brow,1);
    for (const x of [12,17,22,27,32]) {
      const points = [];
      for (let y=1;y<=30;y++) points.push(x,y,-84);
      const edited = sculpt(points,{ brow,tilt:-100,size:-100 });
      let last = -Infinity;
      for (let y=1;y<=30;y++) {
        const next = 1000*edited[3*(y-1)+1]+weight*focusMotion(x,y)[1];
        assert.ok(next>last,'fold near '+x+', '+y+' with brow '+brow);
        last = next;
      }
    }
  }
});
