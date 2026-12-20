// City Run supplies its own race and clothing defaults to the shared model.
import * as THREE from 'three';
import { makeTex } from './canvas-texture.js';
import { buildModel } from './character-model.js';
import { kitPrint } from './runner-card.js';
import { paintMark } from './kit-art.js';
export { contours } from './character-model.js';

const TAU = 2*Math.PI;
export const LOOK = { beard:'clean', bodyHair:'natural', skin:'#b96f4c', hair:'#281f20', hairStyle:'short', cap:true, shirt:'#ff542c', shorts:'#172537',
  shoes:'#dbff5d', bib:'024', name:'', scale:1, wear:0, build:'classic', top:'tee', brand:'plain', shades:false };
function bibMaterial(L) {
  const bib = makeTex(384,256,ctx => {
    ctx.fillStyle='#f6f5ea'; ctx.fillRect(0,0,384,256);
    ctx.fillStyle='#122733'; ctx.fillRect(0,0,384,68);
    ctx.textAlign='center'; ctx.font='bold 43px sans-serif'; ctx.fillStyle='#dcff59';
    ctx.fillText(L.name ? L.name.toUpperCase() : 'CITY RUN',192,49,315);
    ctx.fillRect(0,65,384,6);
    for (const x of [16,368]) for (const y of [16,240]) {
      const dimple = ctx.createRadialGradient(x,y,4,x,y,17);
      dimple.addColorStop(0,'#0009'); dimple.addColorStop(1,'transparent');
      ctx.fillStyle = dimple; ctx.fillRect(x-16,y-16,32,32);
      ctx.fillStyle = '#6a7175';
      ctx.beginPath(); ctx.arc(x,y,7,0,TAU); ctx.fill();
      ctx.fillStyle = '#ecf2ed';
      ctx.beginPath(); ctx.arc(x-1,y-2,4,0,TAU); ctx.fill();
    }
    ctx.fillStyle='#122733'; ctx.font='900 184px sans-serif'; ctx.fillText(L.bib,192,228,352);
  });
  return new THREE.MeshStandardMaterial({ map:bib });
}

// Follow the actual fabric on each side, including the different curves
// of the chest and back. Walk from the centre to the edge of each ring,
// then interpolate vertically between the two rings enclosing the pin.
function raceBib(chest,n,front) {
  const fabric = chest.attributes.position;
  const rows = chest.groups[0].count/(n*6)+1;
  function depth(x,y) {
    const direction = front ? -1 : 1;
    let prevY, prevZ;
    for (let row=0;row<rows;row++) {
      const base = row*n+(front ? n/2 : 0);
      let k = 1;
      while (k<n/4 && fabric.getX(base+direction*k)<x) k++;
      const end = base+direction*k, start = end-direction;
      const t = (x-fabric.getX(start))/(fabric.getX(end)-fabric.getX(start));
      const h = THREE.MathUtils.lerp(fabric.getY(start),fabric.getY(end),t);
      const z = direction*THREE.MathUtils.lerp(fabric.getZ(start),fabric.getZ(end),t);
      if (h>=y) return THREE.MathUtils.lerp(prevZ,z,(y-prevY)/(h-prevY));
      prevY = h; prevZ = z;
    }
    return prevZ;
  }
  const geometry = new THREE.PlaneGeometry(0.206,0.136,20,10);
  const pos = geometry.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const x = pos.getX(i), y = pos.getY(i);
    // Pin the corners close to the fabric and bow the paper between them.
    const slack = 1-Math.min(1,Math.abs(x*y)/0.00555);
    const ripple = slack*(0.0014+0.001*Math.sin(107*x+13*y)+0.0006*Math.cos(195*x-45*y));
    pos.setZ(i,depth(Math.abs(x),y+0.277)+0.0025+ripple);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// A curved strap and raised bezel. The dial identifies the selected sensor
// without putting a simulated heart rate or time on the runner.
function watchModel(parent,watch,ghost,mesh,band,caseMat) {
  const strap = mesh(parent,new THREE.CylinderGeometry(0.033,0.032,0.025,24),band,0,-0.207);
  strap.scale.x = 0.91;
  const bezel = mesh(parent,new THREE.CylinderGeometry(0.023,0.025,0.011,32),caseMat,-0.032,-0.207);
  bezel.rotation.z = Math.PI/2;
  if (ghost) return;
  const dial = makeTex(96,96,ctx => {
    ctx.fillStyle = '#0b1923'; ctx.fillRect(0,0,96,96);
    ctx.translate(48,48); ctx.fillStyle = '#ccdce4';
    for (let i=0;i<12;i++) {
      ctx.fillRect(-1.5,-42,3,6);
      ctx.rotate(TAU/12);
    }
    ctx.strokeStyle = watch==='gpsHr' ? '#ff6477' : '#ceff54';
    ctx.lineWidth = 5;
    if (watch==='gpsHr') ctx.stroke(new Path2D('M-30 0 H-10 L-4 -18 L5 16 L12 0 H30'));
    else if (watch==='stopwatch') ctx.stroke(new Path2D('M0 -25 V0 L16 9'));
    else ctx.stroke(new Path2D('M0 -21 L17 15 L0 7 L-17 15 Z'));
  });
  const screen = mesh(parent,new THREE.CircleGeometry(0.020,32),
    new THREE.MeshBasicMaterial({ map:dial }),-0.038,-0.207);
  screen.rotation.y = -Math.PI/2;
}

export function runnerModel(ghost = false,look = {},options) {
  const L = { ...LOOK,...look,kitPrint,paintMark };
  if (!ghost) L.decorateChest = (mesh,rig,chest,segments) => {
    const paper = bibMaterial(L);
    mesh(rig.ribs,raceBib(chest,segments,false),paper,0,0.277-rig.ribHeight);
    mesh(rig.ribs,raceBib(chest,segments,true),paper,0,0.277-rig.ribHeight).rotation.y = Math.PI;
  };
  if (L.watch!=='none') L.decorateWrist = (mesh,forearm,band,caseMat) =>
    watchModel(forearm,L.watch,ghost,mesh,band,caseMat);
  return buildModel(ghost,L,options);
}
