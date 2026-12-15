// Articulated runner. Local forward is -Z. Stance moves the shoe back at ground speed,
// then the heel lifts, swings through and lands. Two fixed-length leg segments meet at the knee.
import * as THREE from 'three';
import { blobTex, makeTex } from './world-kit.js';

const TAU = 2*Math.PI;
const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const up = V(0,1,0);

// A ghost (the personal best replayed) is one pale see-through material, casting no shadow.
// `look` dresses and sizes the runner (runner-card.js `lookOf`): skin, hair and its style, cap, shirt, shorts, shoes,
// the bib's number and name, `scale` (height over 1.76 m) and `wear` (how worn the shoes are, 0 new to 1 worn out:
// gear.js `shoeWear`, dust on the upper, a yellowed midsole, a scuffed sole). Anything left out keeps the default runner.
export const LOOK = { skin:'#b96f4c', hair:'#281f20', hairStyle:'short', cap:true, shirt:'#ff542c', shorts:'#172537',
  shoes:'#dbff5d', bib:'024', name:'', scale:1, wear:0 };
const worn = (colour, dirt, k) => '#'+new THREE.Color(colour).lerp(new THREE.Color(dirt),k).getHexString();
export function runnerModel(ghost = false, look = {}) {
  const L = { ...LOOK, ...look };
  const root = new THREE.Group(), torso = new THREE.Group();
  root.name = ghost ? 'ghost_runner' : 'runner'; root.add(torso);
  const pale = ghost && new THREE.MeshStandardMaterial({ color:'#c9f1ff', emissive:'#3f86a8', roughness:0.6,
    transparent:true, opacity:0.42 });
  const mat = color => pale || new THREE.MeshStandardMaterial({ color, roughness:0.81 });
  const skin = mat(L.skin), hair = mat(L.hair), shirt = mat(L.shirt), shoes = mat(worn(L.shoes,'#8a8172',0.45*L.wear));
  const shorts = mat(L.shorts), trim = mat('#dbff5d'), white = mat('#f4f2e9'), sole = mat(worn('#293641','#6d6a63',0.6*L.wear));
  const midsole = mat(worn('#f4f2e9','#c9bd9c',0.7*L.wear));
  root.scale.setScalar(L.scale);
  function mesh(parent,geometry,material,x=0,y=0,z=0) {
    const obj = new THREE.Mesh(geometry,material);
    obj.position.set(x,y,z); obj.castShadow = obj.receiveShadow = !ghost;
    parent.add(obj); return obj;
  }
  const sphere = new THREE.SphereGeometry(1,16,12);
  function ell(parent,material,x,y,z,w,h,d) {
    const m = mesh(parent,sphere,material,x,y,z);
    m.scale.set(w,h,d); return m;
  }
  function taper(parent,material,y,top,bottom,h,depth) {
    const body = mesh(parent,new THREE.CylinderGeometry(top,bottom,h,20),material,0,y);
    body.scale.z = depth; return body;
  }
  // Torso relative to hip centre.
  ell(torso,shorts,0,0,0.012,0.181,0.13,0.128);
  taper(torso,shorts,0.052,0.15,0.172,0.10,0.72);
  taper(torso,shirt,0.245,0.206,0.144,0.338,0.69);
  taper(torso,shirt,0.092,0.155,0.16,0.052,0.75);
  ell(torso,shirt,0,0.404,0,0.215,0.10,0.132);
  ell(torso,skin,0,0.516,-0.015,0.068,0.094,0.065);
  ell(torso,skin,0,0.657,-0.04,0.102,0.144,0.112);
  ell(torso,skin,0,0.634,-0.146,0.022,0.027,0.02);
  const bald = L.hairStyle === 'shaved';
  if (!bald) ell(torso,hair,0,0.688,0.003,0.108,0.121,0.098);
  if (L.hairStyle === 'long') ell(torso,hair,0,0.585,0.052,0.112,0.135,0.07);
  if (L.hairStyle === 'ponytail') { ell(torso,hair,0,0.668,0.108,0.034,0.036,0.034); ell(torso,hair,0,0.6,0.13,0.03,0.085,0.03).rotation.x = -0.3; }
  if (L.hairStyle === 'bun') ell(torso,hair,0,L.cap?0.69:0.75,0.11,0.052,0.048,0.05);
  if (L.cap) {
    ell(torso,shorts,0,0.742,-0.042,0.12,0.082,0.14);
    ell(torso,shorts,0,0.723,-0.185,0.105,0.013,0.078);
    ell(torso,trim,0,0.727,0.088,0.059,0.012,0.009);
  }
  if (!ghost) {
    const bib = makeTex(256,176,ctx => {
      ctx.fillStyle='#f6f5ea'; ctx.fillRect(0,0,256,176);
      ctx.fillStyle='#192933'; ctx.fillRect(0,0,256,42);
      ctx.textAlign='center'; ctx.font='bold 28px sans-serif'; ctx.fillStyle='#dcff59';
      ctx.fillText(L.name ? L.name.toUpperCase() : 'CITY RUN',128,32,236);
      ctx.fillStyle='#192933'; ctx.font='900 123px sans-serif'; ctx.fillText(L.bib,128,151,240);
    });
    const number = mesh(torso,new THREE.PlaneGeometry(0.222,0.153),new THREE.MeshStandardMaterial({map:bib}),0,0.315,0.148);
    number.rotation.x = -0.13;
    const shadow = mesh(root,new THREE.PlaneGeometry(0.85,1.05),new THREE.MeshBasicMaterial({
      map:blobTex(0.08,0.57),transparent:true,depthWrite:false }),0,0.014);
    shadow.rotation.x = -Math.PI/2; shadow.castShadow = false; shadow.renderOrder = 2;
  }

  function segment(material,ra,rb) {
    const m = mesh(root,new THREE.CylinderGeometry(rb,ra,1,12),material);
    return (a,b) => {
      m.position.lerpVectors(a,b,0.5);
      m.scale.y = a.distanceTo(b);
      m.quaternion.setFromUnitVectors(up,V().subVectors(b,a).normalize());
    };
  }
  function limb(side) {
    ell(torso,skin,side*0.099,0.648,-0.023,0.021,0.033,0.018);
    if (!bald) ell(torso,hair,side*0.043,0.669,-0.142,0.011,0.008,0.007);
    const thigh = segment(skin,0.083,0.057), hem = segment(shorts,0.106,0.097);
    const calf = segment(skin,0.062,0.032), sock = segment(white,0.042,0.038);
    const knee = ell(root,skin,0,0,0,0.058,0.059,0.062);
    const shoe = new THREE.Group(); root.add(shoe);
    ell(shoe,shoes,0,-0.028,-0.038,0.053,0.051,0.132);
    ell(shoe,midsole,0,-0.064,-0.046,0.056,0.029,0.149);
    ell(shoe,sole,0,-0.082,-0.047,0.054,0.013,0.147);
    ell(shoe,shirt,0,-0.028,0.06,0.047,0.033,0.031);
    const arm = new THREE.Group(), forearm = new THREE.Group();
    torso.add(arm); arm.position.set(side*0.196,0.414,0);
    arm.add(forearm); forearm.position.y = -0.292;
    ell(arm,skin,0,-0.146,0,0.052,0.18,0.054);
    ell(arm,shirt,0,-0.04,0,0.071,0.108,0.073);
    ell(forearm,skin,0,-0.115,0,0.041,0.155,0.043);
    if (side<0) ell(forearm,shorts,0,-0.215,0,0.044,0.028,0.046);
    ell(forearm,skin,0,-0.275,0,0.041,0.065,0.048);
    return (phase,speed,blend,hipY,worn) => {
      const t = (phase + (side===1 ? 0.5 : 0)) % 1, wave = Math.cos(TAU*(t-0.01));
      // With a faster stride the foot spends less of each cycle on the ground.
      const stride = speed/(1.09+speed*0.097)*(1-0.16*worn);
      const stance = Math.min(0.32,0.80/Math.max(0.1,stride)), reach = 0.5*stance*stride;
      const swing = Math.max(0,(t-stance)/(1-stance)), lift = Math.sin(Math.PI*swing);
      const z = t < stance ? (2*t/stance-1)*reach : reach*Math.cos(Math.PI*swing)+0.14*blend*Math.sin(TAU*swing);
      const y = 0.096 + blend*lift*lift*(0.32+0.10*Math.cos(Math.PI*swing))*(1-0.35*worn);
      const hip = V(side*0.093,hipY,0), ankle = V(side*0.099,y,z);
      const dy = y-hipY, length = Math.hypot(dy,z), bend = Math.sqrt(Math.max(0,0.445**2-length**2/4));
      knee.position.set(side*0.098,(hipY+y)/2-z*bend/length,z/2+dy*bend/length);
      thigh(hip,knee.position); hem(hip,hip.clone().lerp(knee.position,0.43));
      calf(knee.position,ankle); sock(knee.position.clone().lerp(ankle,0.69),ankle);
      shoe.position.copy(ankle); shoe.rotation.x = -0.84*blend*lift*lift;
      arm.rotation.set(-blend*(0.36+0.66*wave)*(1-0.3*worn)+0.12*blend*worn,-side*0.14*(1-worn),side*(0.11+0.1*worn));
      forearm.rotation.x = 0.12 + blend*(1.46+0.12*wave)*(1-0.4*worn);
    };
  }
  const limbs = [limb(-1),limb(1)];
  // worn (0–1, run-session's strain): a spent runner leans further, sits lower, drops and swings the arms across
  // less tidily, lifts the knees less and takes shorter steps, rolling more from side to side.
  function pose(phase,speed,worn = 0) {
    const blend = Math.min(1,speed/1.9);
    const hip = 0.955 - blend*(0.044+0.037*Math.cos(2*TAU*(phase-0.14))+0.03*worn);
    torso.position.y = hip;
    torso.rotation.set(-blend*(0.08+0.018*speed+0.16*worn),0.16*blend*Math.cos(TAU*phase),(0.045+0.05*worn)*blend*Math.sin(TAU*phase));
    for (const limb of limbs) limb(phase,speed,blend,hip,worn);
  }
  pose(0,0);
  // Free the runner's GPU resources (the start screen rebuilds it on every change).
  function dispose() {
    root.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); });
  }
  return { root,pose,dispose };
}
