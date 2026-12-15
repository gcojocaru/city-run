import test from 'node:test';
import assert from 'node:assert/strict';
import { RUNNER, newRun, toggleRun, advanceRun } from '../run-session.js';
import { newProfile, readProfile, rest, addRun, bodyOf, form, dayOf, FIT, TIRE, DAY_MOST, KEEP, history } from '../runner-body.js';

const near = (actual,expected,epsilon=1e-6)=>assert.ok(Math.abs(actual-expected)<epsilon,actual+' ≠ '+expected);
const flat = ()=>0;
function ran(body, goal=5000, effort=1, boost=false) {
  const run = newRun(goal,body); toggleRun(run); run.effort = effort;
  advanceRun(run,3600,flat,boost); return run;
}

test('a new or broken profile is the starting runner',()=>{
  const body = bodyOf(newProfile(),10);
  for (const k of ['cs','dPrime','vmax','hrMax']) near(body[k],RUNNER[k]);
  assert.equal(body.fresh,1);
  for (const raw of [null,'x',{ v:2 },{ v:1, ctl:-1, atl:0, hard:0, sprint:0, runs:[] },{ v:1, ctl:1, atl:0, hard:0, sprint:0 }])
    assert.deepEqual(readProfile(raw),newProfile());
  assert.equal(form(newProfile(),0),'Ready');
  const base = { ...RUNNER, cs:3, dPrime:120, vmax:6, hrMax:180 };
  let p = newProfile();
  for (let day=0; day<20; day++) p = addRun(p,{ goal:5000, time:1500, load:60, hard:100, sprint:5 },day);
  const own = bodyOf(p,20,base), std = bodyOf(p,20);
  near(own.cs/base.cs,std.cs/RUNNER.cs); near(own.dPrime/base.dPrime,std.dPrime/RUNNER.dPrime);
  near(own.vmax/base.vmax,std.vmax/RUNNER.vmax); assert.equal(own.hrMax,180);
});

test('a run adds its load to fitness and fatigue at the Banister rates',()=>{
  const run = { goal:1000, time:300, load:50, hard:0, sprint:0 };
  const p = addRun(newProfile(),run,100,'Park');
  near(p.ctl,50*(1-Math.exp(-1/FIT))); near(p.atl,50*(1-Math.exp(-1/TIRE)));
  assert.deepEqual(p.runs[0],{ day:100, place:'Park', goal:1000, time:300, load:50 });
  assert.equal(addRun(p,run,101,'Park','tempo').runs[0].workout,'tempo');
  const later = rest(p,121);
  near(later.ctl,p.ctl*Math.exp(-21/FIT)); near(later.atl,p.atl*Math.exp(-21/TIRE));
  near(rest(later,110).ctl,later.ctl);
  assert.equal(dayOf(86400000*3+3600000,120),2);
  assert.equal(dayOf(86400000*3+3600000,-120),3);
});

test('training builds critical speed with diminishing returns, and a break takes it back',()=>{
  let p = newProfile();
  for (let day=0; day<56; day+=2) p = addRun(p,ran(bodyOf(p,day)),day);
  const trained = bodyOf(p,56);
  // Eight weeks of a 5 km every other day: a recreational runner gains about a tenth of their critical speed.
  assert.ok(trained.cs>RUNNER.cs*1.08 && trained.cs<RUNNER.cs*1.2,String(trained.cs));
  const off = bodyOf(p,77);
  const kept = (off.cs-RUNNER.cs)/(trained.cs-RUNNER.cs);
  assert.ok(kept>0.55 && kept<0.8,String(kept));
  assert.ok(bodyOf(p,500).cs<RUNNER.cs*1.001);
  let huge = newProfile();
  for (let day=0; day<2000; day++) huge = addRun(huge,{ goal:5000, time:1, load:DAY_MOST, hard:2000, sprint:500 },day);
  const top = bodyOf(huge);
  assert.ok(top.cs<=RUNNER.cs*1.3 && top.dPrime<=RUNNER.dPrime*1.5 && top.vmax<=RUNNER.vmax*1.1);
  assert.ok(top.cs>RUNNER.cs*1.29);
});

test('hard running grows D′, sprinting grows top speed, and one day counts at most DAY_MOST',()=>{
  let hard = newProfile(), sprints = newProfile();
  for (let day=0; day<28; day++) {
    hard = addRun(hard,ran(bodyOf(hard,day),5000,2),day);
    sprints = addRun(sprints,ran(bodyOf(sprints,day),100,1,true),day);
  }
  assert.ok(bodyOf(hard,28).dPrime>RUNNER.dPrime*1.05);
  assert.ok(bodyOf(sprints,28).vmax>RUNNER.vmax*1.015);
  let binge = newProfile();
  const big = { goal:5000, time:1500, load:120, hard:0, sprint:0 };
  for (let i=0;i<10;i++) binge = addRun(binge,big,5);
  near(binge.ctl,DAY_MOST*(1-Math.exp(-1/FIT)));
  assert.equal(binge.runs.length,10);
  for (let i=0;i<KEEP+5;i++) binge = addRun(binge,big,6+i);
  assert.equal(binge.runs.length,KEEP);
});

test('fatigue past fitness starts the next run with less of its reserve',()=>{
  let p = newProfile();
  for (let i=0;i<3;i++) p = addRun(p,{ goal:5000, time:1500, load:DAY_MOST, hard:0, sprint:0 },i);
  const tired = bodyOf(p,3);
  assert.ok(tired.fresh<0.9 && tired.fresh>=0.6);
  assert.ok(['Tired','Very tired'].includes(form(p,3)));
  assert.ok(newRun(400,tired).reserve<RUNNER.dPrime*0.9);
  assert.ok(bodyOf(p,30).fresh>0.99);
  assert.equal(form(p,40),'Fresh');
});

test('the history worked back from the profile matches the days as they were trained', () => {
  // Runs on most days, two on one (over the day's cap), rest days between, then days off to `today`.
  const plan = [[100,0],[101,80],[101,280],[103,60],[104,0],[106,120],[107,40],[110,90]];
  let p = newProfile(); const truth = new Map();
  for (const [day, load] of plan) {
    p = addRun(p, { load, hard:0, sprint:0, goal:1000, time:300 }, day);
    truth.set(day, { ctl:p.ctl, atl:p.atl });
  }
  for (let d = 100; d <= 114; d++) if (!truth.has(d)) { const r = rest(p, d); truth.set(d, d > 110 ? { ctl:r.ctl, atl:r.atl } : null); }
  const h = history(p, 114, 30);
  assert.equal(h[0].day, 85); assert.equal(h.at(-1).day, 114); assert.equal(h.length, 30);
  for (const row of h) {
    const t = truth.get(row.day);
    if (row.day < 100) { assert.ok(row.ctl < 1e-6 && row.atl < 1e-6, String(row.day)); continue; }
    if (t) { assert.ok(Math.abs(row.ctl-t.ctl) < 1e-6 && Math.abs(row.atl-t.atl) < 1e-6, row.day+' '+row.ctl+' '+t.ctl); }
  }
  assert.equal(h.find(r => r.day === 101).load, DAY_MOST);
  assert.equal(h.find(r => r.day === 105).load, 0);
  assert.deepEqual(history(newProfile(), 114), []);
});

test('a full list of runs stops the history at its oldest run', () => {
  let p = newProfile();
  for (let d = 0; d < KEEP+20; d++) p = addRun(p, { load:50, hard:0, sprint:0, goal:1000, time:300 }, d);
  const h = history(p, KEEP+19, 200);
  assert.equal(h[0].day, p.runs.at(-1).day);
  assert.ok(h.every(r => r.ctl > 0));
});
