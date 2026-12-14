import test from 'node:test';
import assert from 'node:assert/strict';
import { churchPortal,clockHands } from '../church-fronts.js';
import { FACADE, bayCoords, loadingBay, regionOf } from '../building-fronts.js';
import { facadeParts,coolingRate } from '../facade-parts.js';
import { doorBays } from '../entrances.js';

const wall = { exterior:true, length:28, height:11, fac:{style:FACADE.nave,floorH:11} };
test('the rose sits over the closest public door and replaces both adjoining windows', () => {
  const face={wall,doors:[14],score:6};
  const p=churchPortal([ {...face,score:14,doors:[6]}, {...face,score:2,shop:true},face ], FACADE.nave);
  assert.equal(p.u,14);
  assert.equal(p.w,6);
  assert.equal(doorBays(28,5,[0.9,0,3.2,7],[14],p.w/2).length,2);
  assert.equal(churchPortal([{...face,wall:{...wall,courtyard:true}}],FACADE.nave),undefined);
  assert.equal(churchPortal([{...face,doors:[0.9]}],FACADE.nave),undefined);
});
test('the clock follows civil hours, with smooth hour hand motion and no per-frame array allocation',()=>{
  const v=clockHands(12);
  assert.ok(Math.abs(v[0])<1e-5 && v[1]>0 && v[3]>0);
  assert.equal(clockHands(15.5,v),v);
  assert.ok(v[0]>0 && v[1]<0 && Math.abs(v[2])<1e-5 && v[3]<0);
  assert.ok(clockHands(3.5).every((x,i) => Math.abs(v[i]-x)<1e-5));
});
test('a loading door needs a street, enough clearance and an industrial use',()=>{
  const p=loadingBay(wall,[14],'warehouse',5);
  assert.ok(p && p.center+p.width/2 < 13);
  const low = loadingBay({...wall, height:6.7,fac:{floorH:2.88}},[14],'warehouse',5);
  assert.ok(low.h>3.1 && low.h<2.88*1.73);
  assert.equal(loadingBay(wall,[7,14,21],'warehouse',5),null);
  assert.equal(loadingBay(wall,[14],'apartments',5),null);
  assert.equal(loadingBay(wall,[],'warehouse',Infinity),null);
  assert.equal(loadingBay({...wall, length:6},[],'factory',5),null);
});
test('compressors use apartment and climate hints, with explicit tags taking priority',()=>{
  const t={building:'apartments'};
  assert.ok(coolingRate(t,-32)>coolingRate(t,46));
  assert.equal(coolingRate(t,60),0);
  assert.ok(coolingRate({...t,air_conditioning:'yes'},60)>0);
  assert.equal(coolingRate({...t,air_conditioning:'no'},32),0);
  assert.equal(coolingRate({building:'warehouse'},32),0);
});
test('air conditioners stay below upper windows with a pair of supports and a return conduit',()=>{
  const ring=[[0,0],[18,0],[18,9],[0,9]];
  const make=(style,country='US')=>facadeParts({ring,k:1,party:[false,true,true,true],style,
    U:bayCoords(ring,3),top:3,floorH:3,cooling:()=>true,rnd:()=>0.1,region:regionOf(country)}).boxes;
  const parts=make(FACADE.brick), units=parts.filter(b=>b.kind==='cooler');
  assert.equal(units.length,12);
  for (const unit of units) {
    assert.ok(unit.y>3 && Math.abs(unit.z)<0.4 && unit.y%3+unit.h<1);
    const supports = parts.filter(b=>b.kind==='bracket' && Math.abs(b.x-unit.x)<0.42 && Math.abs(b.y+0.04-unit.y)<0.001);
    assert.equal(supports.length,2);
    assert.ok(supports.every(b=>Math.abs(b.z+b.d/2)<0.001));
    assert.ok(parts.some(b=>b.kind==='conduit' && Math.abs(b.x-unit.x)<0.5 && Math.abs(b.z+b.d/2)<0.001));
  }
  assert.ok(!make(FACADE.house,'FR').some(p=>p.kind==='cooler'));
});
