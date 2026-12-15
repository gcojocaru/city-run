// The runner creation screen (Runner.html): name, bib, age, height, starting level, look and gear, with the runner turning
// on a small stage as you choose. Saves sedan-runner-card-v1 (runner-card.js) and sedan-runner-gear-v1 (gear.js) and goes on to choose a place.
import * as THREE from 'three';
import { showAppVersion } from './app-version.js';
import { stored, keep } from './storage.js';
import { runnerModel } from './runner-model.js';
import { strideRate, pace, clock } from './run-session.js';
import { GEAR_KEY, SHOES, KINDS, WATCHES, readGear, wearShoes, newPair, shoeKm, condition, economy, readout, shoeWear } from './gear.js';
import { CARD_KEY, LEVELS, SKIN, HAIR, HAIR_STYLES, KIT, AGE, HEIGHT, newCard, readCard, shuffleCard, cardBody, fiveK, lookOf, bibOf } from './runner-card.js';

const $ = id => document.getElementById(id);
const saved = readCard(stored(CARD_KEY));
let card = saved || shuffleCard(newCard()), gear = readGear(stored(GEAR_KEY));

// ---------------- The stage ----------------
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true });
renderer.setPixelRatio(Math.min(2,devicePixelRatio));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
stage.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30,1,0.1,50);
scene.add(new THREE.HemisphereLight('#dfefff','#3a4a3c',1.3));
const sun = new THREE.DirectionalLight('#fff3df',2.6);
sun.position.set(2.2,4,3); sun.castShadow = true; sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{ left:-1.5, right:1.5, top:2.5, bottom:-0.5, near:1, far:12 });
scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(1.25,64),new THREE.MeshStandardMaterial({ color:'#1d3236', roughness:0.9 }));
floor.rotation.x = -Math.PI/2; floor.receiveShadow = true; scene.add(floor);
const ring = new THREE.Mesh(new THREE.RingGeometry(1.2,1.25,64),new THREE.MeshBasicMaterial({ color:'#d1fb56' }));
ring.rotation.x = -Math.PI/2; ring.position.y = 0.002; scene.add(ring);

let runner, yaw = 0.5, spin = 0.25, stride = 0, drag = null, last = performance.now();
function dress() {
  if (runner) { scene.remove(runner.root); runner.dispose(); }
  runner = runnerModel(false,{ ...lookOf(card), wear:shoeWear(gear) });
  scene.add(runner.root);
}
function fit() {
  const { clientWidth:w, clientHeight:h } = stage;
  renderer.setSize(w,h,false); camera.aspect = w/h;
  // Keep the whole runner in view, whatever the shape of the stage.
  const tall = 2.1/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))), wide = tall*Math.max(1,0.75/camera.aspect);
  camera.position.set(0,1.05,Math.max(tall,wide)+0.4); camera.lookAt(0,0.92,0);
  camera.updateProjectionMatrix();
}
new ResizeObserver(fit).observe(stage);
stage.addEventListener('pointerdown',e => { drag = e.clientX; spin = 0; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove',e => { if (drag === null) return; yaw += (e.clientX-drag)*0.012; drag = e.clientX; });
stage.addEventListener('pointerup',() => { drag = null; spin = 0.25; });
const jog = 2.6, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.1,(now-last)/1000); last = now;
  if (!still) { yaw += dt*spin; stride = (stride+dt*strideRate(jog))%1; }
  runner.root.rotation.y = yaw;
  runner.pose(stride,still ? 0 : jog);
  renderer.render(scene,camera);
});

// ---------------- The form ----------------
function swatches(id, list, field) {
  for (const colour of list) {
    const b = document.createElement('button');
    b.type = 'button'; b.style.background = colour; b.dataset.value = colour; b.setAttribute('aria-label',colour);
    b.onclick = () => change({ [field]:colour });
    $(id).append(b);
  }
}
function choices(id, list, field, label) {
  for (const value of list) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.value = value; b.textContent = label(value);
    b.onclick = () => change({ [field]:value });
    $(id).append(b);
  }
}
swatches('skin',SKIN,'skin'); swatches('hair',HAIR,'hair');
swatches('shirt',KIT,'shirt'); swatches('shorts',KIT,'shorts'); swatches('shoes',KIT,'shoes');
choices('hairStyle',HAIR_STYLES,'hairStyle',s => s[0].toUpperCase()+s.slice(1));
for (const [level,{ name }] of Object.entries(LEVELS)) {
  const body = cardBody({ level }), b = document.createElement('button');
  b.type = 'button'; b.dataset.value = level;
  b.innerHTML = '<span></span><small></small>';
  b.firstChild.textContent = name;
  b.lastChild.textContent = '5 km in about '+clock(Math.round(fiveK(body)/30)*30)+' · easy runs at '+pace(0.72*body.cs)+' / km';
  b.onclick = () => change({ level });
  $('levels').append(b);
}
// Gear: real shoes (each pair keeps its kilometres), a watch and a chest strap.
const signed = x => (x >= 0 ? '+' : '−')+Math.abs(100*x).toFixed(1)+'%';
for (const [id, s] of Object.entries(SHOES)) {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.value = id; b.innerHTML = '<span></span><small></small>';
  b.firstChild.textContent = s.name;
  b.lastChild.textContent = KINDS[s.kind]+' · '+s.g+' g · '+s.drop+' mm drop · economy '+signed(economy(id))+' new';
  b.onclick = () => outfit(wearShoes(gear,id));
  $('shoeList').append(b);
}
for (const [id, w] of Object.entries(WATCHES)) {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.value = id; b.textContent = w.name;
  b.onclick = () => outfit({ ...gear, watch:id });
  $('watch').append(b);
}
for (const b of $('strap').children) b.onclick = () => outfit({ ...gear, strap:!!b.dataset.strap });
$('newPair').onclick = () => outfit(newPair(gear));
function outfit(next) { gear = readGear(next); dress(); show(); }
const SHOWS = { time:'time', distance:'distance, pace, splits and cadence' };
function showGear() {
  press('shoeList',gear.shoes); press('watch',gear.watch);
  for (const b of $('strap').children) b.setAttribute('aria-pressed',String(!!b.dataset.strap === gear.strap));
  const s = SHOES[gear.shoes], k = shoeKm(gear), left = condition(gear.shoes,k);
  $('pairLine').textContent = 'This pair: '+Math.round(k)+' of '+s.life+' km · '+Math.round(100*left)+'% left · economy '+signed(economy(gear.shoes,k));
  $('pairBar').style.width = 100*left+'%'; $('pairBar').style.background = left < 0.15 ? '#ff9b50' : '';
  const r = readout(gear), shows = Object.keys(SHOWS).filter(f => r[f]).map(f => SHOWS[f]);
  if (r.heart) shows.push(r.heart === 'strap' ? 'heart rate from the strap' : 'heart rate from the wrist (late and rough when you push)');
  $('readout').textContent = 'Your HUD shows '+(shows.length ? shows.join(', ') : 'only the course map')+(gear.strap && !r.distance ? '. The strap needs a GPS watch.' : '.');
}
for (const b of $('cap').children) b.onclick = () => change({ cap:!!b.dataset.cap });
Object.assign($('age'),{ min:AGE[0], max:AGE[1], step:1 });
Object.assign($('height'),{ min:HEIGHT[0], max:HEIGHT[1], step:1 });
$('name').oninput = () => change({ name:$('name').value });
$('number').oninput = () => { const n = +$('number').value; if (Number.isInteger(n) && n>=1 && n<=999) change({ number:n }); };
$('age').oninput = () => change({ age:+$('age').value },false);
$('height').oninput = () => change({ height:+$('height').value });
$('shuffle').onclick = () => change(shuffleCard(card));

const press = (group, value) => { for (const b of $(group).children) b.setAttribute('aria-pressed',String(b.dataset.value === String(value))); };
function show() {
  for (const field of ['skin','hair','shirt','shorts','shoes','hairStyle']) press(field,card[field]);
  press('levels',card.level);
  for (const b of $('cap').children) b.setAttribute('aria-pressed',String(!!b.dataset.cap === card.cap));
  if (document.activeElement !== $('name')) $('name').value = card.name;
  if (document.activeElement !== $('number')) $('number').value = card.number;
  $('age').value = card.age; $('ageOut').value = card.age;
  $('height').value = card.height; $('heightOut').value = card.height+' cm';
  $('heart').textContent = 'Max heart rate '+cardBody(card).hrMax+' bpm at '+card.age+' (Tanaka: 208 − 0.7 × age)';
  $('tagName').textContent = (card.name || 'Your runner')+' · #'+bibOf(card);
  $('tagLine').textContent = LEVELS[card.level].name+' · '+card.age+' · '+card.height+' cm';
  showGear();
}
// Every change is checked as if it were read back from storage; the runner is redressed when its look changes.
function change(patch, redress = true) {
  card = readCard({ ...card, ...patch });
  if (redress) dress();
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
  const saved = readCard({ ...card, name:$('name').value });
  keep(CARD_KEY,saved); keep(GEAR_KEY,gear); finish(saved);
};
if (saved) {
  $('title').textContent = 'Your runner'; $('intro').textContent = 'Change your runner, then save.';
  $('save').textContent = 'Save'; $('cancel').hidden = false;
}
dress(); show(); fit(); showAppVersion();
