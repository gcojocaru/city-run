import test from 'node:test';
import assert from 'node:assert/strict';
import { avenueTrees, pathSeats } from '../public-spaces.js';
import { planPlanting } from '../planting.js';
import { planFurniture, restSpots } from '../street-furniture.js';

const path = { type:'pedestrian', hw:3, g:[[0,0],[10,0],[100,0]], t:{} };
const open = { clear:()=>true, areaAt:()=>null, height:()=>0, half:101, lat:47, furniture:[],
  nearRail:()=>false, inBuilding:()=>false, hit:()=>false, roadAt:(x,z)=>({ae:Math.abs(z)-3,de:40}) };

test('seasonal rows fill open verges and keep mapped trunks, furniture and intersecting roads clear', () => {
  const trees = [[9,4.35,1,0,1,0]];
  avenueTrees(trees,[],[path],{...open, furniture:[{point:[9,-4.35]}],
    clear:x=>x>15, areaAt:x=>x===19?'water':null, roadAt:x=>({ae:1.35,de:x===29?1:15})},4);
  assert.equal(trees.length,5);
  assert.ok(trees.slice(1).every(([x,z])=>x>=39 && Math.abs(z)>4));
  const blocked = [];
  avenueTrees(blocked,[],[path],{...open,furniture:[{point:[9,4.35]}]},1);
  assert.equal(blocked[0][1],-4.35);
  for (const t of [{bridge:'yes'},{layer:1},{access:'private'}]) {
    const empty = [];
    avenueTrees(empty,[],[{...path,t}],open,10);
    assert.equal(empty.length,0);
  }
});

test('seats face the promenade, respect mapped benches and join the collision and pedestrian systems', () => {
  const plan = planFurniture([{kind:'bench',point:[14,4],t:{}}],[],open.roadAt,open.clear,101,open.clear,
    {roads:[],stops:[],paths:[path],areaAt:open.areaAt,height:open.height});
  const seats = plan.objects.filter(o=>o.kind==='bench');
  assert.ok(seats.length>1);
  assert.equal(plan.borders.length,seats.length-1);
  for (const o of seats.slice(1)) {
    assert.ok(o.x>=36);
    assert.equal(plan.hit(o.x,o.z),'bench');
    assert.ok(Math.sin(restSpots([o])[0].face)*o.z>0);
    assert.equal(plan.hit(o.x,0,0,0.1,0.1),null);
  }
  assert.ok(plan.objects.some(o=>o.kind==='bin'));
  const flowers = planPlanting([],[],{...open,borders:plan.borders,hit:plan.hit},120);
  assert.ok(flowers.some(p=>p.kind==='flowers'));
  assert.ok(flowers.every(p=>Math.abs(p.z)>4.5));
});

test('ordinary footways need a public garden and level clear ground, and private ways stay empty', () => {
  const walk = {...path,type:'footway'};
  const seats = (r,opts) => pathSeats([r],[],{...open,add:()=>true,...opts},2);
  assert.equal(seats(walk).length,0);
  assert.equal(seats(walk,{areaAt:(x,z,kinds)=>kinds.includes('garden')?'garden':null}).length,2);
  assert.equal(seats(path,{height:(x,z)=>x}).length,0);
  assert.equal(seats({...path,t:{access:'private'}}).length,0);
  assert.equal(seats(path,{clear:()=>false}).length,0);
  const plants = planPlanting([],[],{...open,paths:[path]},150);
  assert.ok(plants.length && plants.length<=150);
  assert.ok(plants.every(p=>Math.abs(p.z)>3.5));
  assert.deepEqual(planPlanting([],[],{...open,paths:[path],clear:()=>false},150),[]);
});
