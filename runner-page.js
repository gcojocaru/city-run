// The runner creation screen (Runner.html): name, bib, age, height, starting level and look, with the runner turning
// on a small stage as you choose. Saves sedan-runner-card-v8 (runner-card.js) and goes on to the Season page (index.html).
import * as THREE from 'three';
import { showAppVersion } from './app-version.js';
import { stored, keep } from './storage.js';
import { COMPLEXIONS, FACE_GROUPS, FACE_PRESETS, IRIS, readFace } from './runner-face.js';
import { faceHistory } from './runner-face-history.js';
import { readCharacter } from './character.js';
import { runnerModel } from './runner-model.js';
import { strideRate, pace, clock } from './run-session.js';
import { GEAR_KEY, SHOES, KINDS, WATCHES, readGear, shoeKm, condition, economy, hudText, gearLook } from './gear.js';
import { openGear, shoeSvg } from './gear-window.js';
import { markSvg } from './kit-art.js';
import { openKit, kitSvg, kitText } from './kit-window.js';
import { CARD_KEY, loadCard, COLLECTIONS, chooseCollection, SHAPE_LIMITS, bodyShape, BUILDS, TOPS, LEVELS, SKIN, HAIR, HAIR_STYLES, BEARDS, BODY_HAIR, AGE, HEIGHT, newCard, editCard, shuffleCard, cardBody, fiveK, lookOf, bibOf } from './runner-card.js';

const $ = id => document.getElementById(id);
const saved = loadCard(stored);
let card = saved || newCard(), gear = readGear(stored(GEAR_KEY));

const edits = faceHistory(card);

// ---------------- The stage ----------------
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true });
renderer.setPixelRatio(Math.min(2,devicePixelRatio));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
stage.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30,1,0.1,50);
const sky = new THREE.HemisphereLight('#e1efff','#8a7770');
scene.add(sky);
const sun = new THREE.DirectionalLight();
sun.castShadow = true; sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{ left:-1.5, right:1.5, top:2.5, bottom:-0.5, near:1, far:12 });
sun.shadow.normalBias = 0.002;
scene.add(sun);
const rim = new THREE.DirectionalLight('#c7e5ff');
rim.position.set(-2,2,-3); scene.add(rim);
const fill = new THREE.DirectionalLight('#f8f6ff');
fill.position.set(-2,0,4); scene.add(fill);
const floor = new THREE.Mesh(new THREE.CircleGeometry(0.82,96),new THREE.MeshStandardMaterial({ color:'#233f42' }));
floor.rotation.x = -Math.PI/2; floor.receiveShadow = true; scene.add(floor);
for (const r of [0.77,0.81]) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(r,r+0.012,96),new THREE.MeshBasicMaterial({ color:'#d1fb56' }));
  ring.rotation.x = -Math.PI/2; ring.position.y = 0.002; scene.add(ring);
}

let framing = 'full', feature = 'shape', zoomed = false, daylight = false;
// The lighting and zoom only affect the preview. Keep the same angle
// and pose while inspecting details or comparing light sources.
function previewLight() {
  const outside = editingFace && daylight;
  sky.intensity = outside ? 1.85 : 1.55;
  sun.intensity = outside ? 3.25 : 2.08;
  sun.color.set(outside ? '#fff9ed' : '#fff3e7');
  if (outside) sun.position.set(-3,5,2.4);
  else sun.position.set(3.4,3.25,3.6);
  sun.shadow.radius = outside ? 1.6 : 3.6;
  sun.shadow.intensity = outside ? 0.92 : 0.74;
  fill.intensity = outside ? 0.36 : 1.02;
  rim.intensity = outside ? 0.72 : 1.82;
}
$('lighting').onclick = () => {
  daylight = !daylight;
  $('lighting').setAttribute('aria-pressed',String(daylight));
  $('lighting').querySelector('span').textContent = daylight ? 'Daylight' : 'Studio';
  previewLight();
};
$('zoom').onclick = () => {
  zoomed = !zoomed;
  $('zoom').setAttribute('aria-pressed',String(zoomed));
  $('zoom').querySelector('span').textContent = zoomed ? '1.6×' : '1×';
  fit();
};
// Close inspection holds the pose and remembers an independent angle.
const inspection = { shoes:Math.PI-1.08, arm:Math.PI-1.24, calves:Math.PI-0.3 };
const angles = { front:Math.PI, quarter:Math.PI-0.7, profile:Math.PI/2, back:0 };
const closeUp = () => editingFace || framing==='hair';
let editingFace = false, faceYaw = angles.front, hairYaw = angles.quarter, faceMotion = 'stand', pendingFace = false;
let pendingFit = false, head, forearm, detailDistance;
const focusPoint = new THREE.Vector3();
// Target height, camera rise and vertical span in metres. In the leg
// view leave room below the shoes for the motion buttons on phones.
const frames = {
  full:[1,0.16,2.5], upper:[1.25,0.06,1.35], lower:[0.4,0.08,1.46],
  arm:[1,0.025,0.415], calves:[0.33,0.05,0.57],
  hair:[1.55,0.028,0.425], face:[1.55,0.035,0.48], kit:[1.18,0.1,1.42], shoes:[0.078,0.25,0.46]
};
let runner, yaw = Math.PI-0.36, stride = 0, drag = null, last = performance.now();
function previewModel(settings) {
  return runnerModel(false,{ ...lookOf(settings),...gearLook(gear),...(closeUp() ? { cap:false,shades:false } : {}) });
}
function dress() {
  pendingFit = false;
  if (runner) scene.remove(runner.root);
  runner = previewModel(card);
  head = runner.root.getObjectByName('head');
  forearm = runner.root.getObjectByName('left_forearm');
  scene.add(runner.root);
}
// Use the same camera, pose, lights and framing on both sides. Only
// keep the second runner alive while the divider is visible.
let before;
function compare(on) {
  $('compare').setAttribute('aria-pressed',String(on));
  $('comparison').hidden = !on;
  $('compare').disabled = !on && !edits.changed;
  if (!on && before) {
    scene.remove(before.root);
    before.dispose();
    before = null;
  }
}
$('compare').onclick = () => compare($('comparison').hidden);
const split = $('split');
split.oninput = () => {
  $('comparison').style.setProperty('--split',split.value+'%');
  $('beforeLabel').hidden = split.valueAsNumber<28;
  $('afterLabel').hidden = split.valueAsNumber>72;
  split.setAttribute('aria-valuetext',split.value+'% before, '+(100-split.value)+'% after');
};
split.oninput();
function renderComparison(speed,time) {
  if (!before) {
    before = previewModel({ ...card,...edits.original });
    scene.add(before.root);
  }
  before.root.rotation.y = runner.root.rotation.y;
  before.pose(stride,speed,0,time);
  const { clientWidth:w, clientHeight:h } = canvas;
  const x = w*split.valueAsNumber/100;
  renderer.setScissorTest(true);
  runner.root.visible = false;
  before.root.visible = true;
  renderer.setScissor(0,0,x,h);
  if (x>0) renderer.render(scene,camera);
  before.root.visible = false;
  runner.root.visible = true;
  renderer.setScissor(x,0,w-x,h);
  if (x<w) renderer.render(scene,camera);
  renderer.setScissorTest(false);
}
function fit() {
  const { clientWidth:w, clientHeight:h } = renderer.domElement;
  renderer.setSize(w,h,false); camera.aspect = w/h;
  // Detail views follow the chosen height. The full view keeps a fixed
  // distance so the height slider still shows a real change in size.
  const scale = card.height/176;
  const [target,above,span] = frames[framing];
  const size = framing==='full' ? 1 : scale;
  const distance = (editingFace ? 0.39 : span)*size/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
  camera.position.set(0,(target+above)*size,distance*Math.max(1,(framing==='shoes' ? 1.45 : 0.75)/camera.aspect));
  detailDistance = camera.position.z;
  camera.lookAt(0,target*size,0);
  camera.zoom = editingFace && zoomed ? 1.6 : 1;
  camera.updateProjectionMatrix();
}
function turn(angle) {
  if (closeUp()) {
    if (editingFace) faceYaw += angle;
    else hairYaw += angle;
    const rotation = editingFace ? faceYaw : hairYaw;
    const key = Object.keys(angles).find(key=>Math.cos(rotation-angles[key])>0.99999);
    press(editingFace ? 'faceAngles' : 'hairAngles',key);
  }
  else if (framing in inspection) inspection[framing] += angle;
  else yaw += angle;
}
const canvas = renderer.domElement;
new ResizeObserver(fit).observe(canvas);
canvas.onpointerdown = e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); };
canvas.onpointermove = e => { if (drag === null) return; turn((e.clientX-drag)*0.012); drag = e.clientX; };
canvas.onlostpointercapture = () => { drag = null; };
$('left').onclick = () => turn(-Math.PI/4);
$('right').onclick = () => turn(Math.PI/4);
const speeds = { stand:0, jog:2.6, sprint:6.5 };
const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
let motion = reducedMotion.matches ? 'stand' : 'jog';
// Keep the other settings fixed across a strip of portraits. The
// active sliders are excluded from its key so a drag never redraws it.
let portraitKey;
function portraits() {
  const skin = feature==='skin';
  const key = [skin,daylight,card.skin,card.hair,card.hairStyle,card.iris,card.beard,card.beardColour,
    ...Object.values(skin ? card.face : card.complexion)].join('/');
  if (key===portraitKey) return;
  const viewport = renderer.getViewport(new THREE.Vector4());
  const buttons = [...$(skin ? 'skinPresets' : 'presets').children];
  const pixels = Math.min(144,Math.floor(canvas.width/buttons.length),canvas.height);
  if (!pixels) return;
  const size = pixels/renderer.getPixelRatio();
  // Render one strip before copying any pixels back from the GPU.
  renderer.autoClear = false;
  renderer.clear();
  runner.root.rotation.y = angles.front;
  const r = (skin ? 0.038 : 0.142)*runner.root.scale.y;
  const portrait = new THREE.OrthographicCamera(-r,r,r,-r,0.01,6);
  for (const [index,button] of buttons.entries()) {
    renderer.setViewport(index*size,0,size,size);
    if (skin) runner.setComplexion(COMPLEXIONS[button.dataset.value]);
    else runner.setFace({ preset:button.dataset.value });
    runner.pose(0,0);
    if (skin) head.localToWorld(focusPoint.set(0.028,-0.01,-0.09));
    else head.getWorldPosition(focusPoint);
    portrait.position.copy(focusPoint);
    portrait.position.z += 3;
    renderer.render(scene,portrait);
    renderer.shadowMap.autoUpdate = false;
  }
  renderer.shadowMap.autoUpdate = true;
  renderer.autoClear = true;
  renderer.setViewport(viewport);
  for (const [index,button] of buttons.entries()) {
    const tile = button.firstChild, ctx = tile.getContext('2d');
    ctx.clearRect(0,0,tile.width,tile.height);
    ctx.drawImage(canvas,index*pixels,canvas.height-pixels,pixels,pixels,0,0,tile.width,tile.height);
  }
  portraitKey = key;
  if (skin) runner.setComplexion(card.complexion);
  else runner.setFace(card.face);
}
renderer.setAnimationLoop(now => {
  // Let the new mesh acquire its shader programs before releasing the
  // previous one. This keeps the programs cached during a slider drag.
  const previous = pendingFit && runner;
  if (pendingFit) dress();
  if (pendingFace) {
    runner.setFace(card.face);
    pendingFace = false;
  }
  if (editingFace) portraits();
  const dt = Math.min(0.1,(now-last)/1000); last = now;
  const speed = framing in inspection ? 0 : speeds[closeUp() ? faceMotion : motion];
  // A full breath spans two strides.
  stride = (stride+dt*strideRate(speed))%2;
  runner.root.rotation.y = inspection[framing] ?? (editingFace ? faceYaw : framing==='hair' ? hairYaw : yaw);
  const idle = !(framing in inspection) && !reducedMotion.matches;
  const time = idle ? now/1000 : 0;
  runner.pose(stride,speed,0,time);
  if (framing==='face' || framing==='hair' || framing==='arm') {
    const scale = runner.root.scale.y;
    if (framing==='arm') {
      forearm.localToWorld(focusPoint.set(0,-0.11,0));
    } else if (editingFace && zoomed) {
      const y = feature==='eyes' ? 0.005 : feature==='features' ? -0.045 : -0.012;
      head.localToWorld(focusPoint.set(0,y,-0.055));
    } else {
      head.getWorldPosition(focusPoint);
      focusPoint.y -= (closeUp() ? 0.016 : 0.037)*scale;
    }
    camera.position.set(focusPoint.x,focusPoint.y+frames[framing][1]*scale,focusPoint.z+detailDistance);
    camera.lookAt(focusPoint);
  }
  if ($('comparison').hidden) renderer.render(scene,camera);
  else renderComparison(speed,time);
  if (previous) previous.dispose();
});

// ---------------- The form ----------------
function swatches(field, list, labels) {
  for (const [index,colour] of list.entries()) {
    const b = document.createElement('button');
    b.type = 'button'; b.style.background = colour; b.dataset.value = colour; b.title = labels[index]; b.setAttribute('aria-label',b.title);
    b.onclick = () => change({ [field]:colour });
    $(field).append(b);
  }
}
function press(group, value) {
  for (const b of $(group).children) b.setAttribute('aria-pressed',String(b.dataset.value === String(value)));
}
function choices(id, list, select, label = s => s[0].toUpperCase()+s.slice(1)) {
  for (const value of list) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.value = value; b.textContent = label(value);
    b.onclick = () => select(value);
    $(id).append(b);
  }
}
// Keep the motion choice when switching into and out of a still close-up.
function frame(value) {
  if ((value==='hair')!==(framing==='hair') && (card.cap || card.shades)) pendingFit = true;
  framing = value;
  $('hairAngles').hidden = value!=='hair';
  showHairNote();
  stage.classList.toggle('closeup',value!=='full');
  for (const id of ['focus','lookFocus','bodyFocus']) press(id,value);
  press('motion',value in inspection ? 'stand' : closeUp() ? faceMotion : motion);
  fit();
}
choices('focus',['full','kit','shoes'],frame,id => ({ full:'Full body',kit:'Outfit',shoes:'Shoes' })[id]);
choices('bodyFocus',['full','upper','arm','lower','calves'],frame,id=>({full:'Full',upper:'Torso',arm:'Arm',lower:'Legs',calves:'Calves'})[id]);
choices('lookFocus',['full','face','hair'],frame,id=>({full:'Full body',face:'Face',hair:'Hair'})[id]);
const angleLabel = key=>({ front:'Front',quarter:'¾ view',profile:'Profile',back:'Back' })[key];
choices('hairAngles',Object.keys(angles),key=>{
  hairYaw = angles[key];
  press('hairAngles',key);
},angleLabel);
press('hairAngles','quarter');
choices('faceAngles',['front','quarter','profile'],key=>{
  faceYaw = angles[key];
  press('faceAngles',key);
},angleLabel);
press('faceAngles','front');
const sections = ['profile','body','face','look','kit'];
function openSection(id) {
  const face = id==='face';
  if (face!==editingFace && (card.cap || card.shades)) pendingFit = true;
  editingFace = face;
  stage.classList.toggle('editFace',face);
  $('faceTools').hidden = !face;
  if (!face) compare(false);
  previewLight();
  // Keep one set of beard controls in the active section.
  if (face || id==='look') $(face ? 'faceGrooming' : 'lookGrooming').append($('beardPanel'));
  frame(face ? 'face' : id==='look' ? 'hair' : 'full');
  for (const section of sections) $(section).hidden = section !== id;
  $('fields').scrollTop = 0;
  press('sections',id);
}
choices('sections',sections,openSection);
openSection('profile');
$('number').oninvalid = () => openSection('profile');
choices('motion',Object.keys(speeds),value => {
  if (closeUp()) faceMotion = value;
  else motion = value;
  if (framing in inspection && motion!=='stand') {
    frame(framing==='arm' ? 'upper' : framing==='calves' ? 'lower' : 'full');
  }
  press('motion',value);
});
press('motion',motion);
swatches('skin',SKIN,['Light','Peach','Tan','Copper','Brown','Deep brown']);
const hairNames = ['Black','Brown','Auburn','Blond','Silver','Red'];
swatches('hair',HAIR,hairNames);
choices('beardColour',['match'],beardColour=>change({ beardColour }),()=>'Match hair');
swatches('beardColour',HAIR,hairNames);
for (const [brand,collection] of Object.entries(COLLECTIONS)) {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.value = brand;
  b.innerHTML = '<strong></strong><small></small>';
  b.firstChild.textContent = collection.name;
  b.lastChild.textContent = collection.line;
  if (collection.shirt) b.insertAdjacentHTML('beforeend','<svg viewBox="0 0 100 60" aria-hidden="true">'+
    markSvg(brand,collection.shirt==='#172537' ? 'currentColor' : collection.shirt,50,30,100)+'</svg>');
  b.onclick = () => change(chooseCollection(brand));
  $('brand').append(b);
}
const styles = { hairStyle:HAIR_STYLES, beard:BEARDS, bodyHair:BODY_HAIR, top:TOPS };
for (const [field,list] of Object.entries(styles)) choices(field,list,value => {
  if (field==='hairStyle' && framing!=='hair') frame('hair');
  change({ [field]:value });
});
choices('build',BUILDS,build=>change({ build }));
for (const [i,b] of [...$('build').children].entries()) {
  const spread = 0.79+0.17*i;
  b.insertAdjacentHTML('afterbegin','<svg viewBox="-17 0 34 42" aria-hidden="true">'+
    '<ellipse cx="0" cy="6" rx="4.4" ry="5.8"/><path transform="scale('+spread+' 1)" d="M-3 10 Q-3 13 -10 14 Q-14 15 -14 23 L-16 34 Q-15 36 -13 35 L-10 24 L-9 21 L-7 30 L-8 40 H8 L7 30 L9 21 L10 24 L13 35 Q15 36 16 34 L14 23 Q14 15 10 14 Q3 13 3 10 Z"/></svg>');
}
function addSlider(container,id,label,limit,onInput,min=-limit) {
  const row = document.createElement('div');
  row.className = 'range';
  row.innerHTML = '<label for="'+id+'">'+label+'</label>'+
    '<input type="range" id="'+id+'"><output for="'+id+'" id="'+id+'Out"></output>';
  $(container).append(row);
  const input = $(id);
  input.min = min; input.max = limit;
  let drag;
  input.onpointerdown = () => { drag = Symbol(); };
  input.onchange = input.onblur = input.onpointercancel = input.onpointerup = () => { drag = null; };
  input.oninput = () => onInput(+input.value,drag);
  return row;
}
function showSlider(id,value,suffix='') {
  const input = $(id), span = input.max-input.min;
  const start = -100*input.min/span, percent = 100*(value-input.min)/span;
  input.value = value;
  input.style.setProperty('--lo',Math.min(start,percent)+'%');
  input.style.setProperty('--hi',Math.max(start,percent)+'%');
  input.parentElement.classList.toggle('changed',value!==0);
  const label = (value>0 && start?'+':'')+value+suffix;
  $(id+'Out').value = label;
  input.setAttribute('aria-valuetext',label);
}
function showShape() {
  press('build',card.build);
  for (const key of Object.keys(SHAPE_LIMITS)) showSlider(key,card.shape[key],'%');
  $('resetShape').disabled = !Object.values(card.shape).some(Boolean);
}
for (const [key,limit] of Object.entries(SHAPE_LIMITS)) {
  addSlider('sliders',key,key[0].toUpperCase()+key.slice(1),limit,value=>{
    card = editCard(saved,{ ...card,shape:{ ...card.shape,[key]:value } });
    showShape();
    pendingFit = true;
  });
}
$('resetShape').onclick = () => change({ shape:bodyShape() });

function updateHistory(drag) {
  edits.record(card,drag);
  $('undoFace').disabled = !edits.canUndo;
  $('redoFace').disabled = !edits.canRedo;
  $('compare').disabled = !edits.changed && $('comparison').hidden;
}
function restoreFace(step) {
  const next = edits.move(step);
  if (!next) return;
  const redress = ['iris','beard','beardColour'].some(key=>card[key]!==next[key]);
  card = editCard(saved,{ ...card,...next });
  if (redress) pendingFit = true;
  else {
    pendingFace = true;
    runner.setComplexion(card.complexion);
  }
  showFace(); showSkin(); press('beard',card.beard);
  updateHistory();
}
$('undoFace').onclick = () => restoreFace(-1);
$('redoFace').onclick = () => restoreFace(1);
document.addEventListener('keydown',event=>{
  if (!editingFace || !(event.ctrlKey || event.metaKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key!=='z' && key!=='y') return;
  event.preventDefault();
  restoreFace(key==='y' || event.shiftKey ? 1 : -1);
});

// A preset replaces just the sliders. Keep the iris colour and the
// runner's other features when trying shapes or resetting the sliders.
function editFace(face,drag) {
  card = editCard(saved,{ ...card,face });
  updateHistory(drag);
  showFace();
  pendingFace = true;
}
choices('presets',Object.keys(FACE_PRESETS),preset=>editFace({ preset }));
function editSkin(complexion,drag) {
  card = editCard(saved,{ ...card,complexion });
  updateHistory(drag);
  runner.setComplexion(card.complexion);
  showSkin();
}
const skinFields = { pores:'Pores', freckles:'Freckles', lines:'Fine lines', shine:'Shine' };
for (const [key,label] of Object.entries(skinFields)) {
  addSlider('skinSliders','skin-'+key,label,100,(value,drag)=>editSkin({ ...card.complexion,[key]:value },drag),0);
}
function showSkin() {
  const preset = Object.keys(COMPLEXIONS).find(name=>
    Object.keys(skinFields).every(key=>card.complexion[key]===COMPLEXIONS[name][key]));
  press('skinPresets',preset);
  $('resetSkin').disabled = preset==='natural';
  for (const key of Object.keys(skinFields)) showSlider('skin-'+key,card.complexion[key]);
}
$('resetSkin').onclick = () => editSkin(COMPLEXIONS.natural);
choices('skinPresets',Object.keys(COMPLEXIONS),key=>editSkin(COMPLEXIONS[key]));
for (const b of document.querySelectorAll('#presets button,#skinPresets button')) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 144;
  tile.setAttribute('aria-hidden','true');
  b.prepend(tile);
}
$('resetFace').onclick = () => editFace({ preset:card.face.preset });
for (const [group,fields] of Object.entries(FACE_GROUPS)) {
  for (const [key,label] of Object.entries(fields)) {
    const row = addSlider('faceSliders','face-'+key,label,100,(value,drag)=>editFace({ ...card.face,[key]:value },drag));
    row.dataset.group = group;
  }
}
function faceGroup(group) {
  feature = group;
  press('faceGroups',group);
  $('presetLabel').textContent = group==='skin' ? 'Skin presets' : 'Face presets';
  for (const id of ['resetSkin','skinPresets','skinSliders']) $(id).hidden = group!=='skin';
  for (const id of ['resetFace','presets','faceSliders']) $(id).hidden = group==='skin';
  for (const row of $('faceSliders').children) row.hidden = row.dataset.group!==group;
  $('eyeColours').hidden = group!=='eyes';
}
choices('faceGroups',[...Object.keys(FACE_GROUPS),'skin'],faceGroup,
  key=>({ shape:'Shape',eyes:'Eyes',features:'Nose & lips',skin:'Skin' })[key]);
faceGroup('shape');
choices('iris',Object.keys(IRIS),iris=>change({ iris }));
for (const b of $('iris').children) {
  const [inner,colour,edge] = IRIS[b.dataset.value];
  b.style.setProperty('--inner',inner);
  b.style.setProperty('--iris',colour);
  b.style.setProperty('--edge-colour',edge);
  b.title = b.textContent;
  b.setAttribute('aria-label',b.title);
  b.textContent = '';
}
function showFace() {
  const { preset } = card.face, base = readFace({ preset });
  $('beardTint').hidden = card.beard==='clean';
  press('beardColour',card.beardColour);
  press('presets',preset);
  press('iris',card.iris);
  $('eyeColour').textContent = card.iris[0].toUpperCase()+card.iris.slice(1);
  $('faceNote').hidden = !card.cap && !card.shades;
  $('resetFace').disabled = Object.keys(base).every(key=>card.face[key]===base[key]);
  for (const fields of Object.values(FACE_GROUPS)) {
    for (const key of Object.keys(fields)) showSlider('face-'+key,card.face[key]);
  }
}
for (const field of ['cap','shades']) choices(field,[false,true],value => {
  if (framing==='hair') frame('face');
  change({ [field]:value });
},on => on?'On':'Off');
for (const [level,{ name }] of Object.entries(LEVELS)) {
  const body = cardBody({ level }), b = document.createElement('button');
  b.type = 'button'; b.dataset.value = level;
  b.innerHTML = '<span></span><small></small>';
  b.firstChild.textContent = name;
  b.lastChild.textContent = '5 km in about '+clock(Math.round(fiveK(body)/30)*30)+' · easy runs at '+pace(0.72*body.cs)+' / km';
  b.onclick = () => change({ level },false);
  $('levels').append(b);
}
// Gear: the summary of what's chosen; the gear window (gear-window.js) to change it.
const signed = x => (x >= 0 ? '+' : '−')+Math.abs(100*x).toFixed(1)+'%';
$('changeGear').onclick = () => openGear(gear).then(next => next && outfit(next));
function outfit(next) { gear = readGear(next); pendingFit = true; show(); }
function showGear() {
  const s = SHOES[gear.shoes], k = shoeKm(gear), left = condition(gear.shoes,k);
  $('sumShoe').innerHTML = shoeSvg(gear.shoes,1-left);
  $('sumShoeName').textContent = s.name;
  $('sumPair').textContent = KINDS[s.kind]+' · '+Math.round(k)+' of '+s.life+' km · economy '+signed(economy(gear.shoes,k));
  $('pairBar').style.width = 100*left+'%'; $('pairBar').style.background = left < 0.15 ? '#ff9b50' : '';
  $('sumWatch').textContent = WATCHES[gear.watch].name+(gear.strap ? ' · chest strap' : '');
  $('readout').textContent = hudText(gear);
}
// Kit: the summary of what's worn; the kit window (kit-window.js) to change it, as the gear window does the gear.
$('changeKit').onclick = () => openKit(card).then(kit => kit && change(kit));
Object.assign($('age'),{ min:AGE[0], max:AGE[1], step:1 });
Object.assign($('height'),{ min:HEIGHT[0], max:HEIGHT[1], step:1 });
$('name').oninput = () => change({ name:$('name').value });
$('number').oninput = () => { const n = +$('number').value; if (Number.isInteger(n) && n>=1 && n<=999) change({ number:n }); };
$('age').oninput = () => change({ age:+$('age').value },false);
$('height').oninput = () => { change({ height:+$('height').value },false); runner.root.scale.setScalar(lookOf(card).scale); fit(); };
$('studio').onclick = () => {
  const appearance = readCharacter({ ...card,shoes:gearLook(gear).shoes });
  window.open('./Character.html#'+encodeURIComponent(JSON.stringify(appearance)),'_blank','noopener');
};
$('shuffle').onclick = () => {
  compare(false);
  change({ ...shuffleCard(card),shape:card.shape });
};

function showHairNote() {
  $('hairNote').hidden = framing!=='hair' || !(card.cap || card.shades);
}
function show() {
  showShape(); showFace(); showSkin(); showHairNote();
  for (const field of ['skin','hair',...Object.keys(styles),'cap','shades']) press(field,card[field]);
  press('levels',card.level); press('brand',card.brand);
  $('sumKit').innerHTML = kitSvg(card); $('sumKitName').textContent = kitText(card);
  showGear();
  $('digits').textContent = bibOf(card);
  $('age').value = card.age; $('ageOut').value = card.age;
  $('height').value = card.height; $('heightOut').value = card.height+' cm';
  $('heart').textContent = 'Estimated max heart rate at age '+card.age+' · '+cardBody(card).hrMax+' bpm';
  $('tagName').textContent = (card.name || 'Your runner')+' · #'+bibOf(card);
  $('tagLine').textContent = LEVELS[card.level].name+' · '+card.age+' · '+card.height+' cm';
}
// Every change is checked as if it were read back from storage; the runner is redressed when its look changes.
function change(patch, redress = true) {
  card = editCard(saved,{ ...card, ...patch });
  updateHistory();
  if (redress) pendingFit = true;
  show();
}
// What comes after the card is saved. Later steps of making a runner (kitting out) go in this list, each called with
// the saved card and a `next` to move on.
const steps = [(saved, next) => next()];
function finish(saved, i = 0) {
  if (i < steps.length) steps[i](saved,() => finish(saved,i+1));
  else location.assign('index.html');
}
$('form').onsubmit = e => {
  e.preventDefault();
  const done = editCard(saved,{ ...card, name:$('name').value });
  keep(CARD_KEY,done); keep(GEAR_KEY,gear); finish(done);
};
if (saved) {
  $('title').textContent = 'Your runner'; $('intro').textContent = 'Change your runner, then save.';
  $('save').textContent = 'Save'; $('cancel').hidden = false;
  // Name, skin and the starting level were chosen when the runner was made (FIXED): shown, not changed.
  for (const b of $('levels').children) { b.disabled = true; b.hidden = b.dataset.value !== saved.level; }
  for (const b of $('skin').children) { b.disabled = true; b.hidden = b.dataset.value !== saved.skin; }
  $('name').disabled = true;
  $('levelNote').hidden = $('fixedNote').hidden = false;
}
$('name').value = card.name; $('number').value = card.number;
dress(); show(); fit(); showAppVersion();
