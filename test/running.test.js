import test from 'node:test';
import assert from 'node:assert/strict';
import { walkGraph } from '../pedestrians.js';
import { toLocal } from '../area-tiles.js';
import { trainingPark } from '../run-park.js';
import { runningCourse, coursePoint, coursePose, walkable, snapTap, legPath, drawnCourse, SNAP, readRoutes, keepRoute, dropRoute, MAX_ROUTES, SPAN } from '../run-course.js';
import { RUNNER, EFFORTS, effortSpeed, gradeCost, trimp, oxygenCost, vo2max, cadence, newRun, toggleRun, advanceRun, pace, clock, ghostOf, ghostAt, ghostGap, validGhost, strain, STRAIN, recentSpeed, EASE, metres } from '../run-session.js';

const paths = (...lines) => walkGraph([],lines.map(g=>({type:'footway',g,t:{}})),[]);
const flat = ()=>0;
const near = (actual,expected,epsilon=1e-6)=>assert.ok(Math.abs(actual-expected)<epsilon,actual+' ≠ '+expected);

test('training park uses the shared pedestrian network for a repeatable 400 m circuit',()=>{
  const {region,pin,data,terrain} = trainingPark();
  const path = data.elements.find(e=>e.tags.highway==='footway');
  const walks = paths(path.geometry.map(({lat,lon})=>{
    const {x,z} = toLocal(region,lat,lon); return [x,z];
  }));
  const route = runningCourse(walks,pin,region.half);
  assert.equal(route.loop,true);
  near(route.length,400,0.01);
  assert.deepEqual(route,runningCourse(walks,pin,region.half));
  const heights = [0,100,200,300].map(d=>coursePose(route,d,terrain.height).y);
  assert.ok(Math.max(...heights)-Math.min(...heights)>4);
  near(coursePoint(route,-10)[0],coursePoint(route,390)[0],0.01);
});

test('a loop joins paths in either direction, starts by the pin and repeats without jumping',()=>{
  const a=[0,0], b=[100,0], c=[100,100], d=[0,100];
  const graph = paths([a,b],[c,b],[c,d],[a,d]);
  const route = runningCourse(graph,{x:42,z:1},200);
  assert.ok(route.loop);
  near(route.length,400);
  near(coursePoint(route,0)[0],42);
  near(coursePoint(route,0)[1],0);
  near(coursePoint(route,399)[0],41);
  near(coursePoint(route,801)[0],43);
  assert.ok(!runningCourse(graph,{x:42,z:1},200,(x,z)=>z!==100 || x<40 || x>60).loop);
});

test('an open stretch doubles back, with reversed grade, and short or blocked paths are skipped',()=>{
  const graph = paths([[0,0],[80,0]]), pin = {x:2,z:0};
  const route = runningCourse(graph,pin,110);
  assert.equal(route.loop,false);
  near(route.length,160);
  const up = coursePose(route,20,x=>x*0.1), down = coursePose(route,140,x=>x*0.1);
  near(up.y,2); near(up.grade,0.1); near(down.grade,-0.1); near(up.dx,-down.dx);
  assert.equal(runningCourse(graph,pin,70),null);
  assert.equal(runningCourse(graph,pin,110,x=>Math.abs(x-35)>2),null);
  assert.equal(runningCourse(paths([[0,0],[4,0]]),pin,110),null);
  assert.equal(runningCourse(paths(),pin,110),null);
});

test('a drawn course joins the taps along the walkways, as a loop or out and back',()=>{
  const a=[0,0], b=[100,0], c=[100,100], d=[0,100];
  const net = walkable(paths([a,b],[c,b],[c,d],[a,d]),200);
  const open = drawnCourse(net,[[10,1],[101,50]],false);
  assert.equal(open.loop,false);
  near(open.length,280);
  near(coursePoint(open,0)[0],10); near(coursePoint(open,0)[1],0);
  near(coursePoint(open,140)[0],100); near(coursePoint(open,140)[1],50);
  near(coursePoint(open,270)[0],20);
  const loop = drawnCourse(net,[[10,1],[101,50],[50,99]],true);
  assert.equal(loop.loop,true);
  near(loop.length,400);
  near(coursePoint(loop,100)[0],100); near(coursePoint(loop,100)[1],10);
  near(coursePoint(loop,300)[0],0); near(coursePoint(loop,300)[1],90);
  assert.deepEqual(loop,drawnCourse(net,[[10,1],[101,50],[50,99]],true));
  assert.notEqual(loop.id,drawnCourse(net,[[50,99],[101,50],[10,1]],true).id);
});

test('a drawn loop comes back the other way round, also on a single closed path',()=>{
  const ring = [[0,0],[100,0],[100,100],[0,100],[0,0]];
  for (const net of [walkable(paths(ring),200),walkable(paths(ring.slice(0,3),ring.slice(2)),200)]) {
    const loop = drawnCourse(net,[[50,1],[99,50],[50,99]],true);
    near(loop.length,400);
    near(coursePoint(loop,300)[0],0); near(coursePoint(loop,300)[1],50);
    const back = drawnCourse(net,[[50,1],[99,50]],false);
    near(back.length,200); near(coursePoint(back,100)[0],100); near(coursePoint(back,100)[1],50);
  }
});

test('drawn courses refuse taps off the walkways, unconnected legs and courses too short',()=>{
  const net = walkable(paths([[0,0],[100,0]],[[0,50],[100,50]]),200);
  assert.equal(snapTap(net,50,-SNAP-1),null);
  near(snapTap(net,50,30).z,50);
  assert.equal(snapTap(net,50,30,10),null);
  assert.equal(drawnCourse(net,[[10,0],[90,49]],false),null);
  assert.equal(legPath(net,snapTap(net,10,0),snapTap(net,90,50)),null);
  assert.equal(drawnCourse(net,[[10,0]],false),null);
  assert.equal(drawnCourse(net,[[10,0],[20,0]],false),null);
  near(drawnCourse(net,[[10,0],[40,0]],false).length,60);
  assert.equal(drawnCourse(net,[[10,0],[30,0]],true),null);
  assert.deepEqual(legPath(net,snapTap(net,40,0),snapTap(net,10,0)),[[40,0],[10,0]]);
});

test('saved courses are read safely, named, replaced when edited and capped',()=>{
  assert.deepEqual(readRoutes(null),[]);
  assert.deepEqual(readRoutes([{name:'A',taps:[[0,0]]},{name:'B',taps:[[0,0],[1,'x']]},{taps:[[0,0],[1,1]]},
    {name:'C',taps:[[0,0],[1,2]],loop:1,extra:5}]),[{name:'C',taps:[[0,0],[1,2]],loop:true}]);
  let list = keepRoute([],{taps:[[1.234,5.678],[9,9]],loop:true});
  assert.deepEqual(list,[{name:'Route 1',taps:[[1.2,5.7],[9,9]],loop:true}]);
  list = keepRoute(list,{taps:[[0,0],[5,5]]});
  assert.deepEqual(list.map(r=>r.name),['Route 2','Route 1']);
  list = keepRoute(list,{taps:[[1,1],[2,2]],loop:true},1);
  assert.deepEqual(list[1],{name:'Route 1',taps:[[1,1],[2,2]],loop:true});
  list = dropRoute(list,1);
  assert.deepEqual(keepRoute(list,{taps:[[0,0],[1,1]]})[0].name,'Route 1');
  for (let i=0; i<12; i++) list = keepRoute(list,{taps:[[i,0],[i,1]]});
  assert.equal(list.length,MAX_ROUTES);
  assert.deepEqual(readRoutes(JSON.parse(JSON.stringify(list))),list);
});

function started(goal=1000) {
  const run = newRun(goal); toggleRun(run); return run;
}

test('starting, pausing and finishing bound the clock and distance',()=>{
  const run = newRun(100);
  advanceRun(run,9,flat);
  assert.equal(run.distance,0);
  toggleRun(run); advanceRun(run,7,flat); toggleRun(run);
  const paused = structuredClone(run);
  advanceRun(run,15,flat,true);
  assert.deepEqual(run,paused);
  toggleRun(run); advanceRun(run,80,flat);
  assert.equal(run.phase,'finished'); near(run.distance,100);
  assert.equal(run.splits.length,1); near(run.splits[0],run.time);
  assert.equal(run.speed,0);
  toggleRun(run); assert.equal(run.phase,'finished');
  assert.equal(clock(59.9),'1:00'); assert.equal(pace(4),'4:10');
  assert.equal(metres(400),'400 m'); assert.equal(metres(5000),'5.00 km'); assert.equal(metres(999.7),'999 m');
});

test('sprinting spends D′ above critical speed and Easy refills it',()=>{
  const level = started(), uphill = started(), boost = started();
  advanceRun(level,10,flat); advanceRun(uphill,10,()=>0.08); advanceRun(boost,10,flat,true);
  assert.ok(boost.distance>level.distance && level.distance>uphill.distance);
  near(uphill.ascent,uphill.distance*0.08);
  assert.equal(level.reserve,RUNNER.dPrime);
  advanceRun(boost,50,flat,true);
  assert.ok(boost.tired && boost.energy<5);
  // Tired, even a sprint is held below critical speed until a fifth of D′ is back.
  advanceRun(boost,3,flat,true);
  assert.ok(boost.speed<RUNNER.cs);
  boost.effort = 0;
  advanceRun(boost,40,flat);
  assert.ok(!boost.tired && boost.energy>=20);
});

test('D′ drains by the speed over CS and refills with the Skiba time constant D′/(CS − v)',()=>{
  const run = started(5000);
  run.reserve = RUNNER.dPrime/2; run.speed = effortSpeed(RUNNER,0); run.effort = 0;
  const tau = RUNNER.dPrime/(RUNNER.cs-run.speed);
  advanceRun(run,60,flat);
  near(RUNNER.dPrime-run.reserve,RUNNER.dPrime/2*Math.exp(-60/tau),0.01);
  assert.ok(tau>100 && tau<200);
  const steady = RUNNER.dPrime/(RUNNER.cs*(1-EFFORTS[1].cs));
  assert.ok(steady>250 && steady<400);
  const push = started(5000);
  push.effort = 2; push.speed = effortSpeed(RUNNER,2);
  advanceRun(push,100,flat);
  near(RUNNER.dPrime-push.reserve,100*(push.speed-RUNNER.cs),0.01);
});

test('hills cost energy as Minetti measured uphill and as runners show downhill',()=>{
  near(gradeCost(0),1);
  near(gradeCost(0.1),1.658,0.01);
  near(gradeCost(0.2),2.50,0.01);
  near(gradeCost(-0.18),1,0.001);
  near(gradeCost(-0.09),0.88,0.001);
  assert.ok(gradeCost(-0.05)<1 && gradeCost(-0.3)>1);
  near(gradeCost(0.6),gradeCost(0.45));
  // Holding an effort, a climb slows the runner by its cost and spends no D′.
  const climb = started(5000);
  advanceRun(climb,120,()=>0.1);
  near(climb.speed,effortSpeed(RUNNER,1)/gradeCost(0.1),1e-3);
  assert.equal(climb.reserve,RUNNER.dPrime);
});

test('heart rate follows VO2 reserve with a lag and nears its maximum as D′ runs out',()=>{
  near(oxygenCost(0),3.5);
  near(vo2max(RUNNER),oxygenCost(RUNNER.cs)/0.94);
  const easy = started(5000); easy.effort = 0;
  advanceRun(easy,10,flat);
  const early = easy.hr;
  advanceRun(easy,300,flat);
  assert.ok(easy.hr>early+10 && easy.hr<150);
  const hard = started(5000); hard.effort = 2;
  while (!hard.tired) advanceRun(hard,1,flat);
  assert.ok(hard.time>800 && hard.hr>RUNNER.hrMax-8 && hard.hr<=RUNNER.hrMax);
  const steady = started(5000);
  advanceRun(steady,600,flat);
  assert.ok(steady.hr>easy.hr && steady.hr<hard.hr);
});

test('cadence matches self-selected stride frequency and efforts scale with the body',()=>{
  assert.ok(Math.abs(cadence(2.38)-154)<6 && Math.abs(cadence(2.9)-160)<6);
  assert.equal(cadence(0),0);
  const fit = { ...RUNNER, cs:4.3, vmax:8 };
  for (let i=0;i<4;i++) assert.ok(effortSpeed(fit,i)>effortSpeed(RUNNER,i));
  assert.equal(newRun(400,fit).body,fit);
  // Steady holds a 5 km in about 26 min, Push in about 23: near a recreational 5 km at CS.
  for (const [effort,lo,hi] of [[1,24,28],[2,21,25]]) {
    const run = started(5000); run.effort = effort;
    advanceRun(run,3600,flat);
    assert.ok(run.time/60>lo && run.time/60<hi,String(run.time/60));
  }
});

test('a 5 km run captures each split and stops on the same frame-independent finish time',()=>{
  const a = started(5000), b = started(5000);
  advanceRun(a,1800,flat);
  for (let i=0;i<1800*30 && b.phase==='running';i++) advanceRun(b,1/30,flat);
  assert.equal(a.splits.length,5);
  a.splits.forEach((t,i)=>near(t,b.splits[i]));
  near(a.time,a.splits[4]); near(a.time,b.time); near(a.distance,5000);
});

test('a run counts its training impulse, metres above critical speed and sprint seconds',()=>{
  near(trimp(30,0.75),30*0.75*0.64*Math.exp(1.44));
  const steady = started(5000); advanceRun(steady,3600,flat);
  assert.ok(steady.load>40 && steady.load<80,String(steady.load));
  assert.equal(steady.hard,0); assert.equal(steady.sprint,0);
  const sprint = started(400); advanceRun(sprint,20,flat,true);
  assert.ok(sprint.sprint>10 && sprint.hard>30);
  near(RUNNER.dPrime-sprint.reserve,sprint.hard,1e-6);
  assert.equal(newRun(400,{ ...RUNNER, fresh:0.7 }).reserve,0.7*RUNNER.dPrime);
});

test('a finished run becomes a ghost that replays it second by second and measures the gap',()=>{
  const finished = goal=>{ const run = newRun(goal); toggleRun(run); for (let i=0; i<4000 && run.phase==='running'; i++) advanceRun(run,1/30,flat); return run; };
  const best = finished(400), ghost = ghostOf(best);
  assert.ok(validGhost(ghost,400));
  assert.ok(!validGhost(ghost,1000));
  assert.ok(!validGhost({...ghost,trace:ghost.trace.slice(1)},400));
  assert.equal(ghost.trace.length,Math.ceil(best.time)+1);
  assert.deepEqual(ghostAt(ghost,0),{distance:0,speed:ghost.trace[1]});
  assert.deepEqual(ghostAt(ghost,best.time+5),{distance:400,speed:0});
  const mid = ghostAt(ghost,50.5);
  near(mid.distance,(ghost.trace[50]+ghost.trace[51])/2,1e-9);
  near(mid.distance,best.trace[50]/2+best.trace[51]/2,0.01);
  // Replaying the same run at the same pace keeps level with the ghost all the way (once off the line,
  // where one sample a second can't follow the first seconds' acceleration).
  const again = newRun(400); toggleRun(again);
  for (let i=0; i<4000 && again.phase==='running'; i++) {
    advanceRun(again,1/30,flat);
    near(ghostGap(ghost,again),0,again.time<6 ? 0.3 : 0.01);
    if (again.phase==='running') near(ghostAt(ghost,again.time).distance,again.distance,again.time<6 ? 0.4 : 0.01);
  }
  // Ten seconds lost at the start stays ten seconds behind; a faster effort pulls ahead.
  const late = {...again, distance:200, time:ghostGap(ghost,{distance:200,time:0})*-1+10};
  near(ghostGap(ghost,late),10,1e-9);
  const quick = newRun(400); quick.effort = 2; toggleRun(quick);
  for (let i=0; i<900; i++) advanceRun(quick,1/30,flat);
  assert.ok(ghostGap(ghost,quick)<-5);
  assert.ok(ghostAt(ghost,quick.time).distance<quick.distance);
});

test('strain shows only once the reserve runs low, and grows as a sprint empties it', () => {
  const run = newRun(5000); toggleRun(run);
  assert.equal(strain(run),0);
  run.effort = 3; let last = 0, seen = [];
  for (let i=0; i<60*30 && run.reserve>0; i++) {
    advanceRun(run,1/30,flat);
    const s = strain(run); assert.ok(s>=last-1e-9 && s<=1); last = s;
    if (run.reserve > STRAIN*run.body.dPrime) assert.equal(s,0); else seen.push(s);
  }
  assert.ok(seen.length && strain(run)>0.99);
  // Easing off refills the reserve and the runner straightens up again.
  run.effort = 0; advanceRun(run,600,flat);
  assert.equal(strain(run),0);
});

test('the pace holds steady: a kerb is no hill, the grade is felt over seconds and the watch shows a few seconds\' pace',()=>{
  // A 15 cm kerb step on a straight course reads as under 1% of grade.
  const route = { pts:[[0,0],[200,0]], cum:[0,200], length:200, loop:false };
  const kerb = (x)=>x>100 ? 0.15 : 0;
  assert.ok(Math.abs(coursePose(route,100,kerb).grade) <= 0.15/(2*SPAN)+1e-9);
  // Bumpy ground, the grade flipping ±2.5% every 12 m, moves the speed far less than the bare grade cost would.
  const bumpy = d=>(Math.floor(d/12)%2 ? 0.025 : -0.025);
  const run = newRun(5000); toggleRun(run);
  const seen = [], shown = [];
  for (let i=0; i<90; i++) { advanceRun(run,1,bumpy); if (i>20) { seen.push(run.speed); shown.push(recentSpeed(run)); } }
  const swing = a=>Math.max(...a)/Math.min(...a)-1;
  assert.ok(swing(seen) < 0.6*(gradeCost(0.025)/gradeCost(-0.025)-1), 'speed swing '+swing(seen));
  assert.ok(swing(shown) < swing(seen)/2, 'shown swing '+swing(shown));
  // On the flat the watch's pace is the speed; a change of effort eases in over about EASE seconds.
  const flatRun = newRun(5000); toggleRun(flatRun); advanceRun(flatRun,30,flat);
  near(recentSpeed(flatRun),flatRun.speed,0.01);
  const before = flatRun.speed; flatRun.effort = 2; advanceRun(flatRun,EASE,flat);
  const goal = effortSpeed(RUNNER,2);
  near((flatRun.speed-before)/(goal-before),1-Math.exp(-1),0.02);
  assert.equal(recentSpeed(newRun(400)),0);
});

test('the run keeps its heartbeats, so the results can show the average heart rate', () => {
  const run = newRun(1000); toggleRun(run); run.effort = 1;
  while (run.phase==='running') advanceRun(run, 1/30, () => 0);
  const average = run.beats/run.time;
  assert.ok(average > RUNNER.hrRest+15 && average < run.hr+1, String(average));
});

test('heat lowers critical speed, slows recovery and drifts the heart rate; cool air changes nothing', async () => {
  const { wbgt, heatOf, heatCost, HOT, COLD } = await import('../run-session.js');
  // WBGT from air and humidity: a humid 30 °C is far hotter than a dry one.
  assert.ok(Math.abs(wbgt(30, 50)-29.3) < 0.3 && wbgt(30, 80) > wbgt(30, 30)+8);
  const cool = heatOf({ temp:12, humidity:60 }), hot = heatOf({ temp:30, humidity:60 }), cold = heatOf({ temp:-8, humidity:70 });
  assert.ok(cool.wbgt > COLD && cool.wbgt < HOT); assert.deepEqual([cool.cs, cool.refill, cool.drift], [1, 1, 0]);
  // 0.4% a °C of WBGT over 15 °C (Mantzios et al. 2022's 0.3–0.4%): a hot day costs some 6%, never more than 20%.
  assert.ok(hot.cs > 0.92 && hot.cs < 0.95 && hot.refill < 1 && hot.drift > 0);
  assert.ok(heatOf({ temp:50, humidity:100 }).cs === 0.8 && heatOf({ temp:50, humidity:100 }).refill === 0.6);
  assert.ok(cold.cs < 1 && cold.cs > 0.98 && cold.drift === 0);
  const go = (air, effort = 1, secs = 1800) => { const r = newRun(20000, RUNNER, air); toggleRun(r); r.effort = effort; advanceRun(r, secs, flat); return r; };
  const inCool = go({ temp:12, humidity:60 }), inHeat = go({ temp:30, humidity:60 });
  assert.equal(go(null).distance, inCool.distance); assert.equal(heatCost(inCool), 0);
  assert.ok(Math.abs(inHeat.body.cs/RUNNER.cs-hot.cs) < 1e-12 && inHeat.distance < inCool.distance);
  // Steady for half an hour: the heart rate creeps up in the heat (cardiovascular drift), not in the cool.
  assert.ok(inHeat.hr > inCool.hr+5, inHeat.hr+' vs '+inCool.hr);
  assert.ok(Math.abs(heatCost(inHeat)-1800*(1-hot.cs)) < 1e-9);
  // After the same hard minute, D′ comes back more slowly in the heat.
  const back = air => { const r = newRun(5000, RUNNER, air); toggleRun(r); r.effort = 3; advanceRun(r, 40, flat); r.effort = 0; advanceRun(r, 120, flat); return r.reserve/r.body.dPrime; };
  assert.ok(back({ temp:30, humidity:60 }) < back({ temp:12, humidity:60 }));
});
