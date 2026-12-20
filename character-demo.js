// Example host. The editor and model do not need any of these page IDs.
import * as THREE from 'three';
import { parseCharacter,serializeCharacter } from './character.js';
import { createCharacter } from './character-three.js';
import { mountEditor } from './character-editor.js';

const $ = id=>document.getElementById(id);
const canvas = document.querySelector('canvas');
const renderer = new THREE.WebGLRenderer({ canvas,alpha:true,antialias:true });
renderer.setPixelRatio(Math.min(2,devicePixelRatio));
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1,1,1,-1,0.01,30);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
scene.add(new THREE.HemisphereLight(0xf5f8ff,0xb5a6a1,1.25));
function light(colour,power,x,y,z) {
  const source = new THREE.DirectionalLight(colour,power);
  source.position.set(x,y,z);
  scene.add(source);
  return source;
}
const key = light(0xfff0de,2.48,-3.8,4,3.5);
key.castShadow = true;
key.shadow.mapSize.set(1024,1024);
Object.assign(key.shadow.camera,{ left:-1.4,right:1.4,top:2.4,bottom:-0.6,near:2,far:10 });
key.shadow.normalBias = 0.002;
key.shadow.radius = 3.6;
key.shadow.intensity = 0.72;
light(0xd4e4ff,2.15,2,2,-3);
light(0xf1f5ff,0.62,3,0,4);

let initial = { hairStyle:'fade',beard:'stubble' };
let timer;
if (location.hash) {
  try {
    initial = parseCharacter(decodeURIComponent(location.hash.slice(1)));
  } catch {
    status('Invalid character link. Showing the default character.');
  }
}
const character = createCharacter(initial,{ shadows:true });
let height = character.value.height/100, dirty = true;
function apply(value) {
  character.setAppearance(value);
  height = value.height/100;
  dirty = true;
}
scene.add(character.root);
character.root.rotation.y = Math.PI-0.22;
const editor = mountEditor($('controls'),{
  value:character.value,
  onChange:apply,
  onSectionChange:key=>frame(['face','skin','hair'].includes(key))
});

let portrait = false, speed = 0, last = 0;
function frame(close) {
  portrait = close;
  dirty = true;
  $('body').setAttribute('aria-pressed',!close);
  $('portrait').setAttribute('aria-pressed',close);
}
$('body').onclick = ()=>frame(false);
$('portrait').onclick = ()=>frame(true);
function turn(delta) {
  character.root.rotation.y += delta;
  dirty = true;
}
$('left').onclick = ()=>turn(-Math.PI/6);
$('right').onclick = ()=>turn(Math.PI/6);
canvas.onpointerdown = e=>canvas.setPointerCapture(e.pointerId);
canvas.onpointermove = e=>{
  if (canvas.hasPointerCapture(e.pointerId)) turn(e.movementX*0.012);
};
const poses = document.querySelectorAll('[data-speed]');
for (const button of poses) button.onclick = ()=>{
  speed = Number(button.dataset.speed);
  dirty = true;
  for (const el of poses) el.setAttribute('aria-pressed',el===button);
};

// Expression is a pose control. Keep the portable appearance unchanged.
let expression = {};
$('expression').onchange = () => {
  const mode = $('expression').value;
  expression = { smile:mode==='smile' ? 1 : 0,focus:mode==='focus' ? 1 : undefined };
  dirty = true;
};

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const centre = new THREE.Vector3();
reduced.addEventListener('change',()=>{ dirty = true; });
const observer = new ResizeObserver(()=>{
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
  dirty = true;
});
observer.observe(canvas);
renderer.setAnimationLoop(now=>{
  if (reduced.matches && !dirty) return;
  dirty = false;
  if (reduced.matches) character.pose({ speed,...expression });
  else character.advance(Math.min(0.1,(now-last)/1000),{ speed,...expression });
  last = now;
  const h = height;
  const ratio = Math.max(1,canvas.clientWidth)/Math.max(1,canvas.clientHeight);
  const margin = canvas.clientWidth<760 ? 49 : 76;
  const usable = Math.max(0.38,1-2*margin/canvas.clientHeight);
  const radius = Math.max((portrait ? 0.135 : 0.55)*h/usable,(portrait ? 0.155 : 0.3)*h/Math.max(0.1,ratio));
  camera.top = radius; camera.bottom = -radius;
  camera.left = -radius*ratio; camera.right = radius*ratio;
  camera.updateProjectionMatrix();
  if (portrait) {
    character.anchors.head.getWorldPosition(centre);
    centre.y -= h*0.019;
  } else centre.set(0,h*0.50,0);
  camera.position.copy(centre).add(new THREE.Vector3(0,portrait ? 0 : 0.4,5));
  camera.lookAt(centre);
  renderer.render(scene,camera);
});

function status(message) {
  clearTimeout(timer);
  $('status').textContent = message;
  timer = setTimeout(()=>{ $('status').textContent = ''; },4500);
}
function download(name,type,data) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data],{ type }));
  link.download = name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
$('save').onclick = ()=>download('character.json','application/json',serializeCharacter(editor.value));
$('load').onclick = ()=>$('file').click();
$('file').onchange = async e=>{
  const file = e.target.files[0];
  if (!file) return;
  try {
    const next = parseCharacter(await file.text());
    apply(next);
    editor.setValue(next);
    status('Character loaded');
  } catch {
    status('Choose a version 1 character JSON file.');
  } finally {
    e.target.value = '';
  }
};
$('glb').onclick = async ()=>{
  const snapshot = editor.value, motion = character.motion;
  $('glb').disabled = true;
  status('Preparing static mesh…');
  try {
    const { exportCharacterGLB } = await import('./character-glb.js');
    download('character.glb','model/gltf-binary',await exportCharacterGLB(snapshot,motion));
    status('Static GLB exported');
  } catch (error) {
    console.error(error);
    status('The mesh could not be exported.');
  } finally {
    $('glb').disabled = false;
  }
};
