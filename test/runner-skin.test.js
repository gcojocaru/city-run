import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, ShaderChunk, ShaderLib, Texture, Vector4 } from '../vendor/three-0.184.0/build/three.module.js';
import { newRun, toggleRun, advanceRun } from '../run-session.js';
import { corneaNormal, eyeRim, faceU, restingGaze, shadeEye, shadeSkin, sweatLevel } from '../runner-skin.js';

test('skin hooks the vendored direct lighting only on the selected material', () => {
  const skin = shadeSkin(new MeshStandardMaterial()), shirt = new MeshStandardMaterial();
  const original = ShaderLib.standard.fragmentShader;
  const shader = { fragmentShader:original };
  skin.onBeforeCompile(shader);
  assert.notEqual(skin.customProgramCacheKey(),shirt.customProgramCacheKey());
  assert.match(ShaderChunk.lights_physical_pars_fragment, /#define RE_Direct\s+RE_Direct_Physical/);
  assert.match(ShaderChunk.lights_physical_pars_fragment, /material\.diffuseContribution/);
  assert.match(shader.fragmentShader, /RE_Direct_Physical\(source,/);
  assert.match(shader.fragmentShader, /#define RE_Direct RE_Direct_Skin[\s\S]*#include <lights_fragment_begin>/);
  const untouched = { fragmentShader:original };
  shirt.onBeforeCompile(untouched);
  assert.equal(untouched.fragmentShader,original);
});

test('face paint aligns at the nose and wraps around the scalp without crossing the eyes', () => {
  assert.equal(faceU(0,77,0.5),0.5);
  for (const width of [0,23,64,77]) {
    const left = faceU(-width,width,0), right = faceU(width,width,1);
    let previous = right;
    for (let i=1;i<=24;i++) {
      const u = faceU(width*Math.cos(Math.PI*i/24),width,1+i/24);
      assert.ok(u>=previous && u<=1+left);
      previous = u;
    }
    assert.equal(previous,1+left);
  }
});

test('a blink closes both lids on one curve without moving the eye corners', () => {
  for (const effort of [0,0.5,1]) for (let i=0;i<=32;i++) {
    const t = i/32, open = eyeRim(t,0,effort);
    let last = open;
    for (let frame=1;frame<=20;frame++) {
      const next = eyeRim(t,frame/20,effort);
      assert.equal(next.x,open.x);
      assert.ok(next.upper<=last.upper && next.lower>=last.lower);
      assert.ok(next.upper>=next.lower);
      if (i===0 || i===32) assert.deepEqual(next,open);
      last = next;
    }
    assert.equal(last.upper,last.lower);
  }
});

test('the eyes narrow with effort while the iris centre stays exposed', () => {
  let previous = Infinity;
  for (let i=0;i<=20;i++) {
    const {upper,lower} = eyeRim(0.5,0,i/20);
    assert.ok(upper>0.65 && lower<0.65);
    assert.ok(upper-lower<previous);
    previous = upper-lower;
  }
  assert.ok(previous>7 && previous<8);
});

test('corneal normals face forward, stay normalised and reflect symmetrically', () => {
  assert.deepEqual(corneaNormal(0,0),[0,0,-1]);
  for (let x=0.25;x<=16;x+=0.25) for (let y=-7;y<=7;y+=0.5) {
    const [nx,ny,nz] = corneaNormal(x,y);
    assert.ok(Math.abs(Math.hypot(nx,ny,nz)-1)<1e-12);
    assert.ok(nx>0 && nz<0);
    assert.deepEqual(corneaNormal(-x,y),[-nx,ny,nz]);
  }
});

test('resting gaze settles between small glances and loops without jumping', () => {
  assert.equal(restingGaze(0),0);
  assert.equal(restingGaze(8.8),0);
  assert.ok(restingGaze(1.4)>0 && restingGaze(4.7)<0);
  assert.equal(restingGaze(1.4),restingGaze(1.8));
  for (let i=0;i<880;i++) {
    const t = i/100, gaze = restingGaze(t);
    assert.ok(Math.abs(gaze)<0.8);
    assert.ok(Math.abs(gaze-restingGaze(t+0.01))<0.13);
    assert.ok(Math.abs(gaze-restingGaze(t+8.8))<1e-12);
  }
});

test('sweat builds with load and sprint time and persists during recovery and pause', () => {
  function start(effort) {
    const run = newRun(5000);
    assert.equal(sweatLevel(run),0);
    run.effort = effort;
    toggleRun(run);
    advanceRun(run,30,()=>0);
    return run;
  }
  const easy = start(0), hard = start(3), wet = sweatLevel(hard);
  assert.ok(sweatLevel(easy)>0 && sweatLevel(easy)<wet);
  assert.ok(wet>sweatLevel({ ...hard,sprint:0 }) && wet<1);
  hard.effort = 0;
  advanceRun(hard,30,()=>0);
  assert.ok(hard.speed<3 && sweatLevel(hard)>=wet);
  toggleRun(hard);
  const paused = sweatLevel(hard);
  advanceRun(hard,100,()=>0);
  assert.equal(sweatLevel(hard),paused);
  assert.ok(sweatLevel({ load:500,sprint:80 })<=1);
  assert.equal(sweatLevel(newRun(5000)),0);
});

test('detailed skin shares one sweat control across the face, limbs and ears only', () => {
  const sweat = { value:0 };
  function compile(material) {
    const { vertexShader,fragmentShader } = ShaderLib.standard;
    const shader = { vertexShader,fragmentShader,uniforms:{} };
    material.onBeforeCompile(shader);
    return shader;
  }
  const skin = new MeshStandardMaterial({ roughnessMap:new Texture() });
  const limb = shadeSkin(skin,sweat);
  const ear = shadeSkin(skin.clone(),sweat,true);
  const face = skin.clone();
  face.bumpMap = face.roughnessMap = new Texture();
  shadeSkin(face,sweat);
  const bodyShader = compile(limb), faceShader = compile(face), earShader = compile(ear);
  assert.notEqual(face.customProgramCacheKey(),limb.customProgramCacheKey());
  assert.equal(ear.customProgramCacheKey(),limb.customProgramCacheKey());
  assert.match(bodyShader.vertexShader,/skinPoint = position/);
  assert.match(faceShader.fragmentShader,/texelRoughness\.b/);
  assert.match(faceShader.fragmentShader,/texelRoughness\.a/);
  assert.doesNotMatch(bodyShader.fragmentShader,/texelRoughness\.a/);
  assert.match(ShaderChunk.roughnessmap_fragment,/vec4 texelRoughness/);
  assert.equal(bodyShader.uniforms.earTransmission.value,0);
  assert.equal(earShader.uniforms.earTransmission.value,1);
  sweat.value = 0.75;
  for (const s of [bodyShader,earShader,faceShader]) assert.equal(s.uniforms.sweat.value,0.75);
  const simple = compile(shadeSkin(new MeshStandardMaterial()));
  assert.equal(simple.uniforms.sweat,undefined);
  assert.doesNotMatch(simple.fragmentShader,/skinPoint|texelRoughness/);
});

test('complexion edits update a shared uniform on detailed faces with or without a beard', () => {
  for (const beard of [null,{ beard:new Texture(), colour:0 }]) {
    const controls = new Vector4(0.6,0.3,0.8,0.5);
    const face = new MeshStandardMaterial({ bumpMap:new Texture(), roughnessMap:new Texture() });
    shadeSkin(face,{ value:0 },false,beard,controls);
    const { vertexShader,fragmentShader } = ShaderLib.standard;
    const shader = { vertexShader,fragmentShader,uniforms:{} };
    face.onBeforeCompile(shader);
    controls.y = 0.9;
    assert.equal(shader.uniforms.complexion.value.y,0.9);
    assert.match(shader.fragmentShader,/texture2D\(bumpMap, vBumpMapUv\)/);
    assert.match(shader.fragmentShader,/dFdx\(relief\)/);
    assert.equal(!!shader.uniforms.beardMap,!!beard);
  }
});

test('eye lighting remaps the pupil and adds the reflection before tone mapping', () => {
  const surface = shadeEye(new MeshStandardMaterial({ map:new Texture() }));
  const shader = { vertexShader:ShaderLib.standard.vertexShader, fragmentShader:ShaderLib.standard.fragmentShader };
  surface.onBeforeCompile(shader);
  assert.notEqual(surface.customProgramCacheKey(),new MeshStandardMaterial().customProgramCacheKey());
  assert.match(shader.vertexShader,/vLid = lidCoord/);
  assert.match(shader.fragmentShader,/varying vec2 vLid/);
  assert.match(shader.fragmentShader,/directionalLights\[i\].color/);
  assert.match(shader.fragmentShader,/texture2D\(map,eyeUV\)/);
  assert.doesNotMatch(shader.fragmentShader,/#include <map_fragment>/);
  assert.match(shader.fragmentShader,/hemisphereLights\[0\].skyColor[\s\S]*#include <tonemapping_fragment>/);
});

test('a smile lifts the lower lid and preserves complete closure at every focus weight', () => {
  for (const focus of [0,0.5,1]) for (let i=0;i<=32;i++) {
    const t = i/32;
    const neutral = eyeRim(t,0,focus), smiling = eyeRim(t,0,focus,1);
    assert.equal(smiling.upper,neutral.upper);
    assert.ok(smiling.lower>=neutral.lower);
    if (i===16) assert.ok(smiling.lower>neutral.lower+0.8);
    assert.deepEqual(eyeRim(t,1,focus,1),eyeRim(t,1,focus));
  }
});
