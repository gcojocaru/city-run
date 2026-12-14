import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareRoads } from '../road-layout.js';
import { roadRules } from '../road-signs.js';
import { planUtilities,wirePoint } from '../utilities.js';
import { planFurniture } from '../street-furniture.js';

function make(overrides={},tags={},limit=20) {
  const r = {type:'residential', walk:true, hw:4, g:[[-100,0],[0,0],[100,0]], t:tags};
  const b = {type:'primary',walk:true,hw:5,g:[[0,-50],[0,0],[0,50]],t:{}};
  const roads=[r,b], {junctions}=prepareRoads(roads,'right');
  const {controlled}=roadRules(roads,junctions,{signals:[[0,0]]});
  const {hit,reserve}=planFurniture([],[],()=>({de:Infinity}),()=>true,150);
  const look={height:x=>x*0.02, inBuilding:()=>false, free:()=>true, hit, reserve, signs:[],crossings:[], half:150,...overrides};
  return {...planUtilities(roads,controlled,look,limit), hit};
}
test('only connected poles are solid, cables meet the arms and sag on slopes',()=>{
  const {poles,spans,posts,hit,cabinets}=make();
  assert.ok(spans.length>0);
  assert.equal(cabinets.length,1);
  assert.equal(posts.length,poles.length+1);
  for (const p of poles) {
    assert.ok(spans.some(pair=>pair.includes(p)));
    assert.equal(hit(p.x,p.z,0,0.1,0.1),'pole');
    assert.equal(Math.abs(p.z),4.55);
  }
  const p=cabinets[0];
  assert.equal(hit(p.x,p.z),'cabinet');
  assert.equal(hit(0,0),null);
  const [a,b]=spans[0];
  const start=wirePoint(a,b,0.88,0),end=wirePoint(a,b,0.88,1);
  assert.equal(start[1],a.y+8.59);
  assert.ok(Math.abs(end[1]-b.y-8.59)<1e-7);
  assert.ok(wirePoint(a,b,0.88,0.5)[1]<(start[1]+end[1])/2-0.3);
});
test('obstructed, elevated and underground routes omit poles, budgets cap the network',()=>{
  for (const result of [make({free:()=>false}),make({inBuilding:()=>true}),make({},{bridge:'yes'}),make({},{power:'underground'}),make({},{},0)]) {
    assert.equal(result.poles.length,0);
    assert.equal(result.spans.length,0);
  }
  assert.ok(make({},{},3).poles.length<=3);
  assert.equal(make({free:()=>false}).cabinets.length,0);
});
