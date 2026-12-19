import test from 'node:test';
import assert from 'node:assert/strict';
import { BEARDS, HAIR, HAIR_STYLES, BODY_HAIR, CARD_KEY, cardBody, editCard, loadCard, lookOf, newCard, readCard } from '../runner-card.js';
import { beardDensity, beardFlow, beardLength, beardShadow, hairlineMask, beardU, beardX, shapeBeard, growth, hairUV, looseHairs,
  fibreAxes, hairline, hairShadow, shadeHair } from '../runner-grooming.js';
import { shadeSkin } from '../runner-skin.js';
import { BufferAttribute, Color, MeshStandardMaterial, ShaderLib, Texture } from '../vendor/three-0.184.0/build/three.module.js';

test('v4 faces and body shapes survive grooming edits and the new card takes precedence', () => {
  const old = { v:4, name:'Toni', level:'club', hair:'#5a3a24', iris:'blue',
    face:{ preset:'heart',mouth:28 }, shape:{ arms:5 } };
  const data = { 'sedan-runner-card-v4':old };
  const before = loadCard(key=>data[key]);
  assert.equal(before.face.mouth,28);
  assert.equal(before.shape.arms,5);
  assert.equal(before.beard,'clean');
  assert.equal(before.bodyHair,'natural');
  for (const beard of BEARDS) for (const bodyHair of BODY_HAIR) {
    const edited = editCard(before,{ ...before,beard,bodyHair });
    data[CARD_KEY] = JSON.parse(JSON.stringify(edited));
    const after = loadCard(key=>data[key]);
    assert.deepEqual(after,{ ...before,beard,bodyHair });
    assert.deepEqual(lookOf(after),{ ...lookOf(before),beard,bodyHair });
    assert.deepEqual(cardBody(after),cardBody(old));
  }
  assert.deepEqual(readCard({ ...newCard(), beard:'__proto__', bodyHair:['dense'] }),newCard());
});

test('hair coverage tapers at the wrist, inner arm, shoulder and knee', () => {
  const outer = growth(0.04,-0.11,0,1,true);
  assert.ok(outer>0.9);
  assert.equal(outer,growth(-0.04,-0.11,0,-1,true));
  assert.ok(growth(-0.04,-0.11,0,1,true)<outer/2);
  assert.ok(growth(0.04,0.06,0,1,true)<outer/2);
  for (const y of [-0.28,-0.235,0.19,0.33]) assert.equal(growth(0.04,y,0,1,true),0);
  assert.ok(growth(0,0,-0.05,1,false)<growth(0,-0.15,-0.05,1,false));
  const pos = new BufferAttribute(new Float32Array([0,-0.17,0.05,0,0,0.04]),3);
  const left = hairUV(pos,-1,false), right = hairUV(pos,1,false);
  assert.notEqual(left[0],right[0]);
  assert.equal(left[1],right[1]);
  assert.ok(left[1]>left[3]);
});

test('the whisker map wraps behind the ears and keeps the lips, nose and eyes clear', () => {
  assert.equal(beardU(0.5),0.5);
  assert.equal(beardU(2)-beardU(0),1);
  for (const x of [0,8,20,32,67,85,110,142]) for (let y=-100;y<120;y++) {
    const weight = beardDensity(x,y);
    assert.equal(weight,beardDensity(-x,y));
    assert.ok(weight>=0 && weight<=1);
    if (x>=130 || (x<68 && y<40) || (x<=20 && y>=59 && y<=68)) assert.equal(weight,0);
  }
  assert.ok(beardDensity(93,22)>0.65);
  assert.ok(beardDensity(0,91)>0.9);
  assert.ok(beardDensity(15,49)>0.9);
});

test('facial hair grows away from the upper lip and inwards along the jaw', () => {
  for (const side of [-1,1]) {
    for (let x=4;x<=25;x++) assert.ok(side*beardFlow(side*x,49)>0);
    for (let x=60;x<=95;x++) assert.ok(side*beardFlow(side*x,70)<0);
    for (const style of BEARDS) {
      for (let x=0;x<=20;x++) for (let y=59;y<=68;y++) assert.equal(beardDensity(side*x,y,style),0);
      for (let x=0;x<68;x++) assert.equal(beardDensity(side*x,39,style),0);
    }
  }
});

test('the hairline mask has broken edges, a bare lower row and an opaque crown', () => {
  const w = 512, h = 33;
  let pixels;
  const ctx = {
    createImageData:()=>({ data:new Uint8ClampedArray(w*h*4) }),
    putImageData:image=>{ pixels=image.data; }
  };
  hairlineMask(ctx,w,h);
  function covered(row) {
    let count = 0;
    for (let i=0;i<w;i++) if (pixels[4*(w*row+i)+1]>=255*0.45) count++;
    return count;
  }
  assert.equal(covered(0),w);
  assert.ok(covered(16)>w/4 && covered(16)<3*w/4);
  assert.equal(covered(h-1),0);
});

test('hairline and contact shadow wrap at the nape and fade clear of the forehead', () => {
  for (const style of HAIR_STYLES) for (const cap of [false,true]) {
    if (style==='shaved') continue;
    const left = hairline(-Math.PI,style,cap), right = hairline(Math.PI,style,cap);
    assert.ok(Math.abs(left-right)<1e-8);
    for (let i=-108;i<=108;i++) {
      const angle = Math.PI*i/108;
      const height = hairline(angle,style,cap);
      assert.ok(height>-50 && height<80);
      const light = d=>hairShadow(d,angle,style,cap);
      assert.ok(light(0)>0 && light(0)<light(4) && light(4)<light(14));
      assert.equal(light(14),1);
    }
  }
  assert.ok(hairShadow(2,0,'curls',false)<hairShadow(2,0,'buzz',false));
  assert.ok(hairShadow(2,0,'fade',false)<hairShadow(2,1.5,'fade',false));
});

test('strand axes follow a bent lock, averaging both sides of the fold at shared vertices', () => {
  const positions = [0,0,0, 1,0,0, 0,1,0, 1,1,1];
  const uv = [0,0, 1,0, 0,1, 1,1], triangles = [0,1,2, 2,1,3];
  const axes = fibreAxes(positions,uv,triangles);
  assert.deepEqual(Array.from(axes.slice(0,3)),[0,-127,0]);
  assert.deepEqual(axes.slice(3,6),axes.slice(6,9));
  assert.ok(axes[5]<0 && axes[5]>axes[11]);
  for (let i=0;i<axes.length;i+=3) {
    assert.ok(Math.abs(Math.hypot(axes[i],axes[i+1],axes[i+2])-127)<1);
  }
  assert.deepEqual(fibreAxes(positions,uv.fill(0),triangles),new Int8Array(positions.length));
});

test('the strand shader uses the mapped fibre grain and leaves other materials unchanged', () => {
  const hair = new MeshStandardMaterial(), plain = new MeshStandardMaterial();
  shadeHair(hair);
  const shader = { ...ShaderLib.standard };
  hair.onBeforeCompile(shader);
  assert.notEqual(hair.customProgramCacheKey(),plain.customProgramCacheKey());
  assert.match(shader.vertexShader,/attribute vec3 hairAxis/);
  assert.match(shader.fragmentShader,/#define RE_Direct RE_Direct_Hair[\s\S]*#include <lights_fragment_begin>/);
  assert.doesNotMatch(ShaderLib.standard.vertexShader,/hairAxis/);
});

test('loose hairs use valid scalp vertices, colours and texture coordinates', () => {
  const n = 216, rows = 32, count = (n+1)*(rows+1);
  const points = Array(3*count).fill(0.05), colours = Array(3*count).fill(1);
  const uv = Array(2*count).fill(0.5), indices = [];
  looseHairs(points,colours,uv,indices,n,rows,true);
  assert.ok(points.length>3*count);
  assert.equal(points.length,colours.length);
  assert.equal(uv.length/2,points.length/3);
  assert.ok(points.every(Number.isFinite) && uv.every(Number.isFinite));
  assert.ok(indices.every(i=>i>=count && i<points.length/3));
});

test('hair shading keeps separate programs for skin, limb hair and both face detail levels', () => {
  const keys = new Set();
  const colour = new Color('#5a3a24'), beard = new Texture(), sweat = { value:0.5 };
  for (const detail of [false,true]) for (const facial of [false,true]) {
    const face = new MeshStandardMaterial({ bumpMap:detail ? new Texture() : null });
    shadeSkin(face,detail ? sweat : null,false,facial ? { colour,beard } : null);
    const shader = { ...ShaderLib.standard,uniforms:{} };
    face.onBeforeCompile(shader);
    assert.equal(shader.uniforms.beardMap?.value,facial ? beard : undefined);
    assert.equal(shader.vertexShader.includes('beardUV'),facial);
    keys.add(face.customProgramCacheKey());
  }
  for (const hairy of [true,false]) {
    const body = shadeSkin(new MeshStandardMaterial(),sweat,false,hairy ? { colour } : null);
    const shader = { ...ShaderLib.standard,uniforms:{} };
    body.onBeforeCompile(shader);
    assert.equal(shader.uniforms.hairColour?.value,hairy ? colour : undefined);
    assert.equal(shader.fragmentShader.includes('coverage *= vMapUv.y'),hairy);
    keys.add(body.customProgramCacheKey());
  }
  assert.equal(keys.size,6);
});

test('v5 runners keep matching hair until a separate facial hair colour is saved', () => {
  const old = { v:5, hair:HAIR[2], hairStyle:'bun', beard:'stubble', face:{ preset:'oval', jaw:18 } };
  const data = { 'sedan-runner-card-v5':old };
  const base = loadCard(key=>data[key]);
  assert.equal(base.beardColour,'match');
  assert.equal(base.beard,'stubble');
  assert.equal(base.face.jaw,18);
  for (const hairStyle of HAIR_STYLES) for (const beard of BEARDS) {
    const edit = editCard(base,{ ...base, hairStyle, beard, beardColour:HAIR[4] });
    data[CARD_KEY] = JSON.parse(JSON.stringify(edit));
    const saved = loadCard(key=>data[key]);
    assert.deepEqual(saved,{ ...base,hairStyle,beard,beardColour:HAIR[4] });
    assert.equal(lookOf(saved).beardColour,HAIR[4]);
    assert.equal(lookOf(saved).hair,old.hair);
    assert.equal(editCard(saved,{ ...saved,beardColour:'match' }).beardColour,'match');
  }
  for (const invalid of ['unknown',null,['#281f20']]) {
    assert.equal(readCard({ ...base,beardColour:invalid }).beardColour,'match');
  }
});

test('moustache, goatee and full beard follow different growth areas and spare the lips', () => {
  for (const style of ['moustache','goatee','full']) {
    assert.ok(beardDensity(15,49,style)>0.9);
    assert.equal(beardDensity(6,60,style),0);
    assert.equal(beardDensity(32,0,style),0);
  }
  assert.equal(beardDensity(0,90,'moustache'),0);
  assert.ok(beardDensity(0,90,'goatee')>0.9);
  // Above the chin, the widening goatee must not collapse to a zero-width fade.
  assert.ok(Number.isFinite(beardDensity(32,74-12/0.53,'goatee')));
  assert.equal(beardDensity(94,44,'goatee'),0);
  assert.ok(beardDensity(94,44,'full')>0.9);
});

test('beard volume changes the chin silhouette and keeps both copies of the head seam together', () => {
  function displacement(style,u,y) {
    const point = new Float32Array(3);
    shapeBeard(point,[u,0.8-y/160],style);
    return point;
  }
  assert.equal(beardX(beardU(0)),beardX(beardU(2)));
  for (const style of BEARDS) {
    for (const y of [31,64,83,99,110]) {
      assert.deepEqual(displacement(style,beardU(0),y),displacement(style,beardU(2),y));
    }
    assert.deepEqual(displacement(style,0.5,0),new Float32Array(3));
    assert.deepEqual(displacement(style,0.5,110),displacement(style,0.75,110));
  }
  const drop = style=>-displacement(style,0.5,102)[1];
  for (const style of ['clean','shadow','stubble','moustache']) assert.ok(drop(style)===0);
  assert.ok(drop('full')>drop('goatee') && drop('goatee')>drop('trimmed') && drop('trimmed')>0);
});

test('moustache tips taper along the lip and can grow longer at the corners', () => {
  for (const side of [-1,1]) {
    for (let y=40;y<=58;y++) {
      const height = beardLength(side*6,y,9);
      assert.ok(height>=0 && height<=9);
      if (height>0) assert.ok(y+height<57);
      assert.ok(beardLength(side*22,y,9)>=height);
    }
    assert.equal(beardLength(side*34,53,7),7);
    assert.equal(beardLength(side*10,78,10),10);
  }
  assert.equal(beardLength(0,48,1.5),1.5);
});

test('full beard fills the chin beside the soul patch and joins the moustache', () => {
  for (const side of [-1,1]) {
    assert.ok(beardDensity(side*18,78,'full')>beardDensity(side*18,78,'stubble'));
    for (let y=53;y<=78;y++) assert.ok(beardDensity(side*31,y,'full')>0.3);
    for (let x=0;x<=20;x++) for (let y=59;y<=68;y++) assert.equal(beardDensity(side*x,y,'full'),0);
  }
});

test('longer beards shade the throat while the collar and nape stay clear', () => {
  for (const style of BEARDS) {
    assert.equal(beardShadow(style,0.46,1),1);
    assert.equal(beardShadow(style,0.55,0),1);
    assert.ok(beardShadow(style,0.51,1)>=beardShadow(style,0.54,1));
  }
  for (const style of ['clean','stubble','shadow','moustache']) assert.equal(beardShadow(style,0.54,1),1);
  assert.equal(beardShadow('goatee',0.54,0.5),1);
  assert.ok(beardShadow('full',0.54,0.5)<beardShadow('trimmed',0.54,0.5));
  assert.ok(beardShadow('goatee',0.54,1)<beardShadow('trimmed',0.54,1));
});
