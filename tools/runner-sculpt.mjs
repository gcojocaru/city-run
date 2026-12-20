// Offline only. Regenerate the cross sections with node tools/runner-sculpt.mjs
// <path to MakeHuman's makehuman/data directory>. See docs/runner-anatomy.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractHand } from './hand-sculpt.mjs';

const source = process.argv[2];
if (!source) throw new Error("Pass the path to the MakeHuman data directory");
const lines = name => readFileSync(join(source,name),'utf8').split(/\r?\n/);
const add = (a,b) => a.map((x,i)=>x+b[i]);
const minus = (a,b) => a.map((x,i)=>x-b[i]);
const scale = (a,k) => a.map(x=>x*k);
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = ([x,y,z],[u,v,w]) => [y*w-z*v,z*u-x*w,x*v-y*u];
const unit = a => scale(a,1/Math.hypot(...a));

const vertices = [], groups = {};
let group;
for (const line of lines('3dobjs/base.obj')) {
  const [key,...values] = line.trim().split(/\s+/);
  if (key==='v') vertices.push(values.map(Number));
  if (key==='g') group = groups[values[0]] = [];
  if (key==='f') group.push(values.map(s=>parseInt(s,10)-1));
}
for (const [name,amount] of [['caucasian-male-young',1],
  ['universal-male-young-maxmuscle-averageweight',0.76],
  ['universal-male-young-averagemuscle-minweight',0.24]]) {
  for (const line of lines('targets/macrodetails/'+name+'.target')) {
    if (!/^\d/.test(line)) continue;
    const [i,...delta] = line.trim().split(/\s+/).map(Number);
    vertices[i] = add(vertices[i],scale(delta,amount));
  }
}
function joint(name) {
  const ids = [...new Set(groups['joint-l-'+name].flat())];
  return scale(ids.map(i=>vertices[i]).reduce(add),1/ids.length);
}

// Linear sections of the subdivision surface. Only edges of the visible
// body are needed. The helper geometry locates the joint centres above.
function subdivide(points,faces) {
  const edges = new Map(), rings = points.map(()=>[]), centres = [], quads = [];
  for (const face of faces) {
    const centre = scale(face.map(i=>points[i]).reduce(add),1/4);
    const k = points.length+centres.push(centre)-1;
    const mids = face.map((i,t)=>{
      const j = face[(t+1)%4], id = Math.min(i,j)*points.length+Math.max(i,j);
      let edge = edges.get(id);
      if (!edge) {
        edge = { index:points.length+faces.length+edges.size,sum:add(points[i],points[j]) };
        edges.set(id,edge);
      }
      edge.sum = add(edge.sum,centre);
      rings[i].push(add(centre,add(points[i],points[j])));
      return edge.index;
    });
    face.forEach((i,t)=>quads.push([i,mids[t],k,mids[(t+3)%4]]));
  }
  const smooth = points.map((p,i)=>{
    const r = rings[i], n = r.length;
    return n ? add(scale(p,1-3/n),scale(r.reduce(add),1/(n*n))) : p;
  });
  return [smooth.concat(centres,Array.from(edges.values(),e=>scale(e.sum,0.25))),quads];
}
const [points,faces] = subdivide(vertices,groups.body);
const edges = faces.flatMap(f=>f.map((i,k)=>[i,f[(k+1)%4]]));

// Sample a plane normal to each bone. Rotate the plane through the
// joint and recentre on the flesh before measuring radial distances.
function sections(upper,pivot,lower,up,down,heights,arm) {
  const a = joint(upper), b = joint(pivot), c = joint(lower);
  const u = minus(a,b), l = minus(b,c);
  const outside = arm ? cross(l,u) : [1,0,0];
  // Take a second anatomical slice between each pair of coarse
  // stations. Retain every original station for the lighter mesh.
  const levels = heights.flatMap((h,i)=>i ? [(h+heights[i-1])/2,h] : [h]);
  return levels.map(h=>{
    const t = Math.max(0,Math.min(1,(h+45)/90));
    const axis = unit(add(scale(unit(u),t),scale(unit(l),1-t)));
    const back = unit(cross(axis,outside)), right = cross(back,axis);
    const o = add(b,h>0 ? scale(u,h/up) : scale(l,h/down));
    return [h,...contour(o,axis,right,back,arm ? 0.78 : 1.32)];
  });
}

function contour(o,axis,right,back,limit) {
  const plane = dot(o,axis);
  const offsets = points.map(p=>dot(p,axis)-plane);
  const cut = [];
  for (const [i,k] of edges) {
    if (offsets[i]<0 || offsets[k]>=0) continue;
    const f = offsets[i]/(offsets[i]-offsets[k]);
    const v = minus(add(scale(points[i],1-f),scale(points[k],f)),o);
    if (Math.hypot(...v) < limit) cut.push([dot(v,right)*100,dot(v,back)*100]);
  }
  const centre = [0,1].map(i=>{
    const coords = cut.map(p=>p[i]);
    return (Math.max(...coords)+Math.min(...coords))/2;
  });
  const polar = cut.map(p=>{
    const [x,z] = minus(p,centre);
    return [Math.atan2(x,z),Math.hypot(x,z)];
  }).sort((a,b)=>a[0]-b[0]);
  const tau = 2*Math.PI;
  polar.push(...polar.map(([a,r])=>[a+tau,r]));
  const radii = Array.from({length:48},(_,i)=>{
    const a = tau*i/48, k = polar.findIndex(([angle])=>angle>=a);
    const [start,r] = polar[k-1], [end,s] = polar[k];
    return Math.round(10*(r+(s-r)*(a-start)/(end-start)));
  });
  if (!radii.every(r=>Number.isFinite(r) && r>0)) throw new Error("Invalid section in source mesh");
  return radii;
}

// Across the trunk use horizontal sections up to the armhole.
const hip = joint('upper-leg')[1], shoulder = joint('shoulder')[1];
const trunk = Array.from({length:33},(_,i)=>{
  const h = 60+i*10, y = hip+(shoulder-hip)*h/394;
  const radii = contour([0,y,0.31],[0,1,0],[1,0,0],[0,0,-1],1.82);
  return [h,...radii.slice(0,25)];
});
const leg = sections('upper-leg','knee','ankle',445,445,[
  -380,-355,-330,-310,-290,-270,-250,-230,-210,-190,-170,-150,-135,-120,-105,-90,-75,-60,-48,-36,-24,-18,-12,-6,
  0,6,12,18,24,36,48,60,75,90,105,120,140,160,180,200,220,240,260,280,300,320
],false);
const arm = sections('shoulder','elbow','hand',292,235,[
  -220,-205,-190,-175,-160,-145,-130,-115,-100,-85,-70,-55,-40,-30,-20,-10,0,10,20,30,40,55,70,85,100,115,130,145,160,175
],true);
const emit = (name,rows) => 'export const '+name+' = [\n'+rows.map(row=>'  ['+row.join(',')+']').join(',\n')+'\n];\n';
writeFileSync('runner-sculpt.js','// Generated by tools/runner-sculpt.mjs from the CC0 MakeHuman hm08 mesh.\n'+
  '// Joint height in mm, then 48 radii (25 for the half trunk) in tenths of a mm from the back toward the outside.\n'+
  emit('legSections',leg)+emit('armSections',arm)+emit('trunkSections',trunk));
extractHand(vertices,groups.body,joint);
