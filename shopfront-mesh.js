// One facade-mounted board per matched business, batched into texture atlas pages.
import * as THREE from 'three';
import { makeTex } from './world-kit.js';
import { shopTitle } from './shopfronts.js';
import { quad3 } from './geom.js';

const STYLES = {
  grocery: { label: 'Market', enamel: '#294b38', ink: '#fff4d0' },
  restaurant: { label: 'Restaurant', enamel: '#722f2e', ink: '#ffebc2' },
  bar: { label: 'Bar', enamel: '#332e33', ink: '#ebc794' },
  books: { label: 'Books', enamel: '#2c4252', ink: '#f5e6ce' },
  flowers: { label: 'Flowers', enamel: '#703b56', ink: '#ffebeb' },
  retail: { label: 'Shop', enamel: '#253039', ink: '#faf3dc' },
  bakery: { label: 'Bakery', enamel: '#8d4224', ink: '#fff0c6' },
  pharmacy: { label: 'Pharmacy', enamel: '#125646', ink: '#e4ffe6' },
  cafe: { label: 'Café', enamel: '#283d55', ink: '#fff0d6' }
};
const W = 384, H = 80, COLS = 4, PAGE = 64;

function paint(ctx, shop, country) {
  const style = STYLES[shop.kind];
  ctx.fillStyle = style.enamel; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = ctx.strokeStyle = style.ink;
  ctx.lineWidth = 2; ctx.strokeRect(5, 5, W-10, H-10);
  ctx.lineWidth = 4; ctx.lineCap = 'round';
  if (shop.kind === 'pharmacy') {
    ctx.fillRect(32, 19, 15, 42); ctx.fillRect(18, 32, 43, 15);
  } else if (shop.kind === 'cafe') {
    ctx.beginPath(); ctx.arc(50, 39, 9, -Math.PI/2, Math.PI/2); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(18, 32, 34, 24, [2,2,12,12]); ctx.fill();
    ctx.fillRect(15, 60, 44, 3);
    for (const x of [29,40]) { ctx.beginPath(); ctx.moveTo(x,25); ctx.quadraticCurveTo(x+5,19,x+1,15); ctx.stroke(); }
  } else if (shop.kind === 'flowers') {
    for (let i=0; i<6; i++) {
      ctx.beginPath(); ctx.arc(39+14*Math.cos(i*Math.PI/3),40+14*Math.sin(i*Math.PI/3),7,0,Math.PI*2); ctx.fill();
    }
  } else if (shop.kind === 'books') {
    for (const x of [18,41]) { ctx.fillRect(x,22,19,34); ctx.fillRect(x,59,19,2); }
  } else if (shop.kind === 'restaurant' || shop.kind === 'bar') {
    ctx.beginPath(); ctx.arc(39,23,18,0,Math.PI); ctx.fill(); ctx.fillRect(37,40,4,18); ctx.fillRect(27,57,24,4);
  } else if (shop.kind === 'grocery' || shop.kind === 'retail') {
    ctx.fillRect(19,32,40,28);
    ctx.beginPath(); ctx.arc(39,32,11,Math.PI,2*Math.PI); ctx.stroke();
    ctx.fillStyle = style.enamel;
    for (const x of [27,37,47]) ctx.fillRect(x,39,4,14);
    ctx.fillStyle = style.ink;
  } else {
    ctx.beginPath(); ctx.ellipse(39,41,25,14,-0.45,0,2*Math.PI); ctx.fill();
    ctx.strokeStyle = style.enamel; ctx.lineWidth = 3;
    for (const [x,y] of [[26,41],[37,36],[48,31]]) { ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+5,y+7); ctx.stroke(); }
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = shop.kind === 'pharmacy' ? 'bold 40px Arial, sans-serif' : 'bold 42px Georgia, serif';
  ctx.fillText(shopTitle(shop, country, style.label), 220, 42, W-90);
}

export function drawShopfronts(boards, mkMesh, country) {
  const white = new THREE.Color(0xffffff);
  for (let start = 0; start < boards.length; start += PAGE) {
    const page = boards.slice(start, start + PAGE), cols = Math.min(page.length,COLS), rows = Math.ceil(page.length/cols);
    const mesh = { p: [], n: [], c: [], uv: [] };
    const atlas = makeTex(cols * W, rows * H, ctx => page.forEach(({ shop, wall, door }, i) => {
      const col = i % cols, row = Math.floor(i/cols);
      ctx.save(); ctx.translate(col*W,row*H); paint(ctx,shop,country); ctx.restore();
      const width = Math.min(4.8, wall.length - 0.18), half = width / 2;
      const mid = Math.max(half+0.08, Math.min(wall.length-half-0.08, door));
      const low = wall.ground + 2.36, top = Math.min(low + width*H/W, wall.ground + wall.height - 0.03);
      const right = wall.dx * wall.nz - wall.dz * wall.nx > 0 ? 1 : -1;
      const vertex = (s,h) => [wall.a[0]+wall.dx*(mid+s*right)+wall.nx*0.64, h, wall.a[1]+wall.dz*(mid+s*right)+wall.nz*0.64];
      const u = (col + 0.004)/cols, v = 1-(row+0.99)/rows, u1 = (col+0.996)/cols, v1 = 1-(row+0.01)/rows;
      quad3(mesh, vertex(-half,low), vertex(half,low), vertex(half,top), vertex(-half,top),
        [wall.nx,0,wall.nz], white, false, [[u,v],[u1,v],[u1,v1],[u,v1]]);
    }));
    atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
    const mat = new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.82 });
    mkMesh(mesh, mat, true, false).name = 'shopfront_signs';
  }
}
