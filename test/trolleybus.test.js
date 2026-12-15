import test from 'node:test';
import assert from 'node:assert/strict';
import { trolleyLines, contactWire, contactAt, GAUGE } from '../trolleybus.js';
import { prepareRoads } from '../road-layout.js';
import { laneGraph } from '../traffic.js';
import { createBuses } from '../buses.js';
import { cumLen } from '../geom.js';

const road = (a,b,t = {}, name = 'Main') => ({ type:'primary',name,drive:true,walk:true,hw:7,
  g:[[a,0],[b,0]],nodes:[a+501,b+501],t:{highway:'primary',lanes:'4',...t} });
const graph = (...roads) => laneGraph(roads,prepareRoads(roads,'right').junctions,500);
const stop = (x,z=8,t={}) => ({ point:[x,z],t });
const stops = [stop(-240),stop(-45),stop(220,8,{name:'Market'})];

test('simplified service needs a continuous wide arterial with three separated kerb stops', () => {
  const g = graph(road(-300,0),road(0,300));
  const lines = trolleyLines(g,stops,'MD');
  assert.equal(lines.length,1);
  const [l] = lines;
  assert.ok(l.service && !l.wired && l.L > 590 && l.destination === 'Market');
  assert.ok(l.g.every(p => p[1] > 0));
  assert.deepEqual(trolleyLines(g,stops,'FR'),[]);
  assert.deepEqual(trolleyLines(g,[stop(-240),stop(-235),stop(220)],'MD'),[]);
  assert.deepEqual(trolleyLines(g,[stop(-240),stop(-45,-8),stop(220)],'MD'),[]);
  assert.deepEqual(trolleyLines(graph(road(-300,300,{lanes:'2'})),stops,'MD'),[]);
  assert.deepEqual(trolleyLines(graph(road(-300,0),road(0,300,{},'Other')),stops,'MD'),[]);
  const {buses,step} = createBuses(lines);
  assert.equal(buses[0].kind,'trolleybus');
  const x = buses[0].x;
  for (let i = 0; i < 30; i++) step(0.1);
  assert.ok(buses[0].x > x && buses[0].z > 0);
});

test('explicit direction, gaps and exclusions override inferred trolley service', () => {
  for (const t of [{trolley_wire:'no'},{trolley_wire:'yes',bridge:'yes'},{trolley_wire:'yes',tunnel:'yes'},{trolleybus:'no'}])
    assert.deepEqual(trolleyLines(graph(road(-300,300,t)),stops,'MD'),[]);
  const [reverse] = trolleyLines(graph(road(-300,300,{trolley_wire:'backward'})),[],'CH');
  assert.ok(reverse.wired && !reverse.service && reverse.g[0][0] > reverse.g.at(-1)[0]);
  const lines = trolleyLines(graph(road(-300,-100,{trolley_wire:'yes'}),road(-100,300,{trolley_wire:'no'})),stops,'MD');
  assert.equal(lines.length,2);
  assert.ok(lines.every(l => l.g.every(p => p[0] < -99)));
  const narrow = road(-300,300,{lanes:'2',trolley_wire:'forward'});
  narrow.hw = 3.5;
  assert.equal(trolleyLines(graph(narrow),[stop(0,-4)],'CH')[0].service,false);
  const g = graph(road(-300,300,{lanes:'2'}));
  assert.equal(trolleyLines(g,[stop(-240,6,{trolleybus:'yes'}),stop(220,6,{trolleybus:'yes'})],'CH').length,1);
  assert.equal(trolleyLines(g,[stop(-240,6,{trolleybus:'yes'}),stop(220,6,{trolleybus:'no'})],'CH').length,0);
});

test('collectors interpolate on the rendered pair through curves, sag and grade', () => {
  const g = [[0,0],[32,0],[58,8]], cum = cumLen(g);
  const wire = contactWire({ g,cum,L:cum.at(-1) },[[10,4],[14,5],[25,5,0,0,0,true],[35,4]],x=>x*0.05);
  assert.equal(wire.anchors.length,2);
  for (let j=1; j<wire.samples.length; j++) {
    const a = wire.samples[j-1], b = wire.samples[j], pair = contactAt(wire,(a.s+b.s)/2);
    assert.ok(Math.abs(Math.hypot(...b.pair[0].map((v,k)=>v-b.pair[1][k])) - GAUGE)<1e-6);
    pair.forEach((p,i) => p.forEach((v,k)=>assert.ok(Math.abs(v-(a.pair[i][k]+b.pair[i][k])/2)<1e-7)));
  }
  assert.deepEqual(contactAt(wire,-1),wire.samples[0].pair);
  assert.ok(contactAt(wire,5)[0][1] < 5.85+0.25);
});

test('a lamp gap uses only approved kerb sites and never duplicates wire endpoints', () => {
  const g = [[0,0],[112,0]], cum = cumLen(g);
  const wire = contactWire({g,cum,L:112},[],()=>0,(x,z)=>z>=3 && x!==56);
  assert.equal(wire.anchors.length,4);
  assert.ok(wire.anchors.every(a=>a.pole && a.z>=3 && a.x!==56));
  assert.ok(wire.samples.every((p,i)=>!i || p.s>wire.samples[i-1].s));
  assert.equal(wire.samples.at(-1).s,112);
});
