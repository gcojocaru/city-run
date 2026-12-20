import { showAppVersion } from './app-version.js';
import { stored, keep } from './storage.js';
import { QUALITY, QUALITY_KEY } from './quality.js';
import { runScene, CROWD } from './run-scene.js';
import { loadCard, cardBody, lookOf, shuffleCard } from './runner-card.js';
import { GEAR_KEY, SHOES, readGear, addDistance, gearBody, loadShare, readout, wristHr, shoeKm, condition, gearLook } from './gear.js';
import { PROFILE_KEY, readProfile, rest, bodyOf, form, dayOf } from './runner-body.js';
import { SEASON_KEY, readSeason, endDay, dayLabel, daysTo, raceDone, dayDate } from './season.js';
import { coursePoint, readRoutes, keepRoute, dropRoute } from './run-course.js';
import { planRoute } from './run-planner.js';
import { VIEW_NAMES, VIEW_KEY, readView, nextView, shotOf, orbited, newOrbit, drag, zoom, settle, inTheWay, newDirector, direct } from './run-camera.js';
import { runSound, SOUND_KEY } from './run-sound.js';
import { WORKOUTS, workoutPlan, stepAt, target, newLog, logWorkout, verdict, stepLabel, planEffort, gauge, BAND, GAUGE, planTime } from './workouts.js';
import { todays } from './race-plan.js';
import { trained } from './training-sim.js';
import { dayWeather, weatherText, weatherAdvice } from './climate.js';
import { raceField, raceRival, racePick, standing, draftAt, finishOrder, ordinal, seeded, fieldSize, racePack, packSize, packNear, packAt } from './race-day.js';
import { EFFORTS, effortSpeed, cadence, newRun, toggleRun, advanceRun, pace, clock, strideRate, ghostOf, ghostAt, ghostGap, validGhost, strain, recentSpeed, runOut, metres, heatCost, HOT } from './run-session.js';

const $ = id => document.getElementById(id);
// The runner made on the start screen (Runner.html), or the default runner when there is none: training grows from
// the body their starting level and age give.
const CARD = loadCard(stored), BASE = cardBody(CARD), RACE = new URLSearchParams(location.search).has('race');
// Where the day's weather comes from (climate.js): the place in the address, or null for the training park.
const [LAT, LON] = location.hash.slice(1).split('|')[0].split(',').map(Number);
const SPOT = Number.isFinite(LAT) && Number.isFinite(LON) ? { lat:LAT, lon:LON } : null;
// The gear (gear.js): the shoes change the body's speed and wear with each run's distance; the watch and the strap
// decide what the HUD can show.
let gear = readGear(stored(GEAR_KEY));
const SHOW = readout(gear);
// Every metre run wears the shoes, finished or not; counted once per run.
function wearOut(run) {
  if (!run || run.worn || !(run.distance > 0)) return;
  gear = addDistance(readGear(stored(GEAR_KEY)),run.distance); keep(GEAR_KEY,gear); run.worn = true;
}

function courseMap(route) {
  const ctx = $('track').getContext('2d'), {pts,cum,length} = route;
  const xs = pts.map(p=>p[0]), zs = pts.map(p=>p[1]);
  const xmin = Math.min(...xs), xmax = Math.max(...xs), zmin = Math.min(...zs), zmax = Math.max(...zs);
  const scale = 250/Math.max(xmax-xmin,zmax-zmin);
  const x = v => 150+(v-(xmax+xmin)/2)*scale, z = v => 150+(v-(zmax+zmin)/2)*scale;
  ctx.lineCap = ctx.lineJoin = 'round';
  function line(to,colour,width) {
    ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.beginPath();
    for (let i=0; i<pts.length && cum[i]<to; i++) ctx.lineTo(x(pts[i][0]),z(pts[i][1]));
    const p = coursePoint(route,to);
    ctx.lineTo(x(p[0]),z(p[1])); ctx.stroke();
  }
  function dot(p,r,colour) {
    ctx.beginPath(); ctx.arc(x(p[0]),z(p[1]),r,0,2*Math.PI);
    ctx.fillStyle = colour; ctx.fill();
  }
  return (run,ghost,field = []) => {
    const d = run.distance%length, p = coursePoint(route,d);
    ctx.clearRect(0,0,300,300); ctx.fillStyle = '#ffffff0c';
    for (let i=0; i<300; i+=30) { ctx.fillRect(i,0,1,300); ctx.fillRect(0,i,300,1); }
    line(length,'#93a3ab',10); line(run.phase==='finished' && d<0.01 ? length : d,'#d1fb56',10);
    dot(pts[0],8,'white');
    for (const g of [...field,ghost].filter(Boolean)) { dot(coursePoint(route,g.distance%length),13,'#111c20'); dot(coursePoint(route,g.distance%length),9,g.look ? '#ffb27a' : '#9fdcf5'); }
    dot(p,19,'#111c20'); dot(p,14,'white'); dot(p,9,'#76a117');
    const lap = Math.max(1,Math.floor((run.distance-(run.phase==='finished'?0.01:0))/length)+1);
    $('lap').textContent = 'Lap '+lap+' · ↑ '+Math.round(run.ascent)+' m';
  };
}

function finishTime(seconds) {
  const hundredths = Math.round(seconds*100);
  return clock(Math.floor(hundredths/100))+'.'+String(hundredths%100).padStart(2,'0');
}

const el = (tag,text,cls='') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
// The results card: what was run, a badge for how it went and a line under it.
function headline(title,time,badge,win,line) {
  $('result').textContent = title; $('finish').textContent = finishTime(time);
  $('best').textContent = badge; $('best').className = win ? 'win' : '';
  $('tip').textContent = line; $('tip').hidden = !line;
}

// A new best also keeps its ghost: where the runner was each second, to race next time.
function results(run,key,ghostKey,ghost) {
  const saved = stored(key);
  const record = !(Number.isFinite(saved) && saved>0) || run.time<saved;
  if (record) { keep(key,run.time); keep(ghostKey,ghostOf(run)); }
  const gap = ghost && run.time-ghost.time;
  headline(metres(run.goal),run.time,record ? 'New personal best' : 'Best '+finishTime(saved),record,
    gap ? (gap<0 ? 'You beat your ghost by ' : 'Your ghost won by ')+Math.abs(gap).toFixed(2)+' s' : '');
}

// A workout keeps no best or ghost: its verdict is how much of it was run at the target paces.
function workoutResults(run,plan,log) {
  const { share, word, tip } = verdict(log,plan);
  headline(plan.workout.name,run.time,word+' · '+Math.round(100*share)+'% on target',share>=0.85,
    tip || (log.longest>=60 ? 'Longest on target: '+clock(Math.round(log.longest)) : ''));
}

// The race: the place in the field and the finish order, and the race into the season's log (no best or ghost kept).
function raceResults(run,race,rivals,pack) {
  const order = finishOrder(rivals,run,'You',pack), place = order.findIndex(r=>r.you)+1;
  keep(SEASON_KEY,raceDone(season(),run.time,place,order.length));
  const by = (a,b)=>(b.time-a.time).toFixed(1)+' s';
  headline(race.name,run.time,ordinal(place)+' of '+order.length,place<=3,place===1 ? 'You won by '+by(run,order[1])+' from '+order[1].name :
    'Winner '+order[0].name+' in '+finishTime(order[0].time)+' · '+by(order[place-2],run)+' behind '+order[place-2].name);
  // The top ten, and the runners round you when you're further back; a gap between them.
  const shown = order.map((r,i)=>i<10 || Math.abs(i-place+1)<=2);
  $('order').replaceChildren(...order.flatMap((r,i)=>{
    if (!shown[i]) return shown[i-1] ? [el('li','…','gap')] : [];
    const li = el('li','',r.you ? 'you' : ''); li.append(el('span',ordinal(i+1)),el('span',r.name),el('span',finishTime(r.time))); return [li];
  }));
  $('order').hidden = false;
}

// What the run was, in tiles, and each whole km as a bar: the faster, the taller.
function summary(run) {
  const tile = (label,value)=>{ const d = el('div',''); d.append(el('span',label,'label'),el('strong',value)); return d; };
  $('tiles').replaceChildren(tile('Pace / km',pace(run.distance/run.time)),tile('Heart',Math.round(run.beats/run.time)+''),
    tile('Climb',Math.round(run.ascent)+' m'),tile('Steps / min',Math.round(120*run.stride/run.time)+''));
  // The last split ends at the goal and may be short of a km, so bars compare each split's pace, not its time.
  const laps = run.splits.map((t,i)=>{ const m = Math.min(run.goal,(i+1)*1000)-i*1000; return { t:t-(run.splits[i-1]||0), m, km:i+1 }; });
  const rate = l => l.t/l.m, fast = Math.min(...laps.map(rate)), slow = Math.max(...laps.map(rate));
  $('splits').replaceChildren(...(laps.length>1 ? laps : []).map(l=>{
    const name = l.m<1000 ? 'last '+metres(l.m) : 'km '+l.km, bar = el('div','',rate(l)===fast ? 'fast' : '');
    bar.style.height = 100-65*(rate(l)-fast)/Math.max(slow-fast,0.08*fast)+'%'; // even splits stay even bar.title = name+': '+clock(Math.round(l.t))+' ('+pace(l.m/l.t)+' / km)';
    bar.append(el('b',clock(Math.round(l.t))),el('span',name));
    return bar;
  }));
}

// Game days (season.js): a day ends with a finished run or a rest day, and fitness and fatigue count these days.
const season = ()=>readSeason(stored(SEASON_KEY),dayOf(Date.now(),new Date().getTimezoneOffset()));
const today = ()=>season().day;
const TIME_KEY = 'sedan-run-time-v1'; // the time of day runs start, by name (sky.js TIMES)
function nextDay() { const s = endDay(season()); keep(SEASON_KEY,s); return s; }
const signed = (x,digits=0,unit='')=>(x>=0?'+':'−')+Math.abs(x).toFixed(digits)+unit;

// Add a finished run to the stored body and say what it built.
function train(run,place,workout) {
  const day = today(), before = rest(readProfile(stored(PROFILE_KEY)),day);
  const share = loadShare(gear), after = trained(before,run,day,gear,place,workout);
  keep(PROFILE_KEY,after);
  const was = bodyOf(before,day,BASE), now = bodyOf(after,day,BASE);
  const secs = Math.round(1000/now.cs)-Math.round(1000/was.cs);
  // Chips: green for what got better, orange for what costs.
  const chip = (label,value,good)=>{ const c = el('span',label+' ','chip'+(good===true?' up':good===false?' down':'')); c.append(el('b',value)); return c; };
  const left = condition(gear.shoes,shoeKm(gear));
  $('built').replaceChildren(chip('Load',Math.round(run.load)+''),
    chip('Fitness',after.ctl.toFixed(1)+' ('+signed(after.ctl-before.ctl,1)+')',after.ctl>before.ctl || undefined),
    chip('Critical pace',pace(now.cs)+(secs?' ('+signed(secs,0,' s')+')':''),secs ? secs<0 : undefined),
    chip('Form',form(after,day)),
    chip(SHOES[gear.shoes].name,Math.round(100*left)+'% left',left<0.2 ? false : undefined),
    ...(share>1 ? [chip('Worn shoes',signed(100*(share-1),0,'%')+' load',false)] : []),
    ...(heatCost(run)>=1 ? [chip(run.heat.wbgt>HOT ? 'Heat' : 'Cold','+'+clock(heatCost(run)),false)] : []));
  $('dayDone').textContent = 'Day done · Next: '+dayLabel(nextDay().day,false);
}
// The start screen's day line: the game day and, with a goal race entered, the days to it.
function dayLine() {
  const s = season(), left = daysTo(s);
  return dayLabel(s.day,false)+(s.goal ? ' · '+(left ? left+(left>1?' days':' day')+' to '+s.goal.name : 'Race day: '+s.goal.name) : '');
}

function play(scene) {
  const place = location.hash.split('|')[0], ROUTES = 'sedan-run-routes-v1:'+place;
  let saved = readRoutes(stored(ROUTES)), pick = -1, route, map, key, ghostKey, note = ''; // pick: the saved course run, -1 the suggested one
  $('city').textContent = scene.name;
  function setCourse(next) {
    route = next; scene.use(route); map = courseMap(route);
    const course = place+':'+route.id+':'+(scene.terrain?'hills':'flat')+':';
    key = 'sedan-run-best-v2:'+course; ghostKey = 'sedan-run-ghost-v1:'+course;
    $('kind').textContent = Math.round(route.length)+(route.loop?' m loop':' m out & back')+(scene.terrain?'':' · Flat terrain');
  }
  setCourse(scene.suggested);
  // The course row: the suggested course, the saved ones, and drawing a new one or editing the one chosen.
  function courses() {
    const button = (label,fn,on) => {
      const b = document.createElement('button');
      b.textContent = label; b.onclick = fn; if (on !== undefined) b.setAttribute('aria-pressed',String(on));
      return b;
    };
    $('courses').replaceChildren(button('Suggested',()=>choose(-1),pick<0),
      ...saved.map((r,i)=>button(r.name,()=>choose(i),pick===i)),
      ...(pick>=0 ? [button('Edit',()=>planner(saved[pick]))] : []), button('+ New route',()=>planner(null)));
  }
  function choose(i) {
    const next = i<0 ? scene.suggested : scene.plan(saved[i].taps,saved[i].loop);
    note = next ? '' : saved[i].name+' no longer fits the paths here. Edit or delete it.';
    if (next) { pick = i; setCourse(next); }
    else if (i>=0) pick = i;
    courses(); reset(run.goal);
  }
  async function planner(editing) {
    const index = editing ? pick : -1, result = await planRoute(scene,editing);
    if (result === 'delete') { saved = dropRoute(saved,index); keep(ROUTES,saved); choose(-1); }
    else if (result) { saved = keepRoute(saved,result,index); keep(ROUTES,saved); choose(index>=0 ? index : 0); }
    dirty = true;
  }
  $('source').textContent = location.hash ? '© OpenStreetMap contributors'+(scene.fallback?' · OpenFreeMap · OpenMapTiles':'') : 'Training park · Simulated terrain';
  // What the watch can't measure stays off the HUD (the results always have it all).
  $('time').parentElement.hidden = !SHOW.time;
  $('distance').parentElement.hidden = $('pace').parentElement.hidden = $('progress').parentElement.hidden = !SHOW.distance;
  $('heart').parentElement.hidden = !SHOW.heart;
  $('stats').hidden = !SHOW.time;
  let wrist = null;
  let plan = null, log; // the workout chosen, or null for a free run, and how it is going
  // Free run or a workout; a workout is chosen from cards that say how far, about how long at this body's paces,
  // and what it builds. Workout opens the last one chosen.
  let chosen = WORKOUTS[0], advice = null; // advice: today's session from the plan (race-plan.js todays), set by reset
  function workouts() {
    // Today's suggestion: on the free run screen a line and one button to pick it (or take the rest day); among the
    // workout cards its card is marked Today, with the reason in its tooltip.
    const w = WORKOUTS.find(x=>x.id===advice.id);
    $('adviceName').textContent = w ? w.name : 'Rest day'; $('adviceWhy').textContent = advice.why;
    $('adviceGo').textContent = w ? 'Pick it' : 'Rest today';
    $('adviceGo').onclick = ()=>{ if (!w) $('rest').click(); else { chosen = w; plan = workoutPlan(w); reset(plan.goal); } };
    const button = (on,fn) => { const b = el('button',''); b.setAttribute('aria-pressed',String(on)); b.onclick = fn; return b; };
    const free = button(!plan,()=>{ plan = null; reset(400); }), work = button(!!plan,()=>{ if (!plan) { plan = workoutPlan(chosen); reset(plan.goal); } });
    free.textContent = 'Free run'; work.textContent = 'Workout';
    $('mode').replaceChildren(free,work);
    $('workouts').replaceChildren(...WORKOUTS.map(w=>{
      const p = workoutPlan(w), b = button(plan?.workout===w,()=>{ chosen = w; plan = p; reset(p.goal); });
      b.classList.toggle('today',w.id===advice.id);
      b.append(el('strong',w.name),el('span',metres(p.goal)+' · '+Math.round(planTime(p,run.body)/60)+' min'),
        el('small',w.builds[0].toUpperCase()+w.builds.slice(1)));
      b.title = w.about+'.'+(w.id===advice.id ? ' Today: '+advice.why+'.' : '');
      return b;
    }));
  }
  let run, ghost, shadow, boost = false, dirty = true, last = performance.now();
  // ff: how many times faster than real time the run goes; coach: a workout's efforts set by its plan (auto pace),
  // until the runner picks one.
  let ff = 1, coach = true;
  // Race day (Run.html?race on the goal race's day): the rivals' whole races, run before the start, and how each is drawn.
  let race = null, rivals = [], field = [], drafting = 0, pack = null;
  // The camera: the view chosen (C), the player's look round (drag, scroll, pinch) and, in the TV view, the director's shot.
  let view = readView(stored(VIEW_KEY)), placeNow = null;
  // The time of day a run starts (sky.js TIMES: Morning … Night, the local solar hour for this place and game day; T or
  // the button, before the start, kept for next time). Races start at nine.
  let daytime = scene.times.findIndex(t=>t[0]===stored(TIME_KEY)); if (daytime < 0) daytime = 2;
  const hour = ()=>race ? 9 : scene.times[daytime][1];
  const orbit = newOrbit(), dir = newDirector(), shotNow = ()=>view==='tv' ? dir.shot : view, cam = ()=>({ shot:shotNow(), orbit });
  // The pack near the runner, as the scene draws it: where each is, its lane, speed, stride and clothes.
  // None between the runner and the camera.
  const crowd = (shot = orbited(shotOf(shotNow()),shotNow(),orbit))=>!pack ? [] : packNear(pack,run.time,run.distance,60,CROWD).filter(i=>!inTheWay(shot,packAt(pack,i,run.time)-run.distance,pack.side[i])).map(i=>({ distance:packAt(pack,i,run.time), side:pack.side[i],
    v:run.phase==='ready' ? 0 : pack.v[i], stride:strideRate(pack.v[i])*run.time+i/(2*Math.PI), number:1000+i, look:{ shirt:i*7+pack.seed, pants:i*3, skin:i*5+pack.seed, hair:i*11, scale:0.92+(i*37%17)/100 } }));
  // Footsteps, breathing and the street while the run is going; M or the button mutes them (kept for next time).
  let muted = stored(SOUND_KEY) === false;
  const sound = runSound(muted);
  function mute(on) { muted = on; sound.mute(on); keep(SOUND_KEY,!on); $('sound').textContent = on ? 'Unmute' : 'Mute'; }
  $('sound').onclick = ()=>mute(!muted); mute(muted);
  function effort(index) {
    run.effort = Math.max(0,Math.min(EFFORTS.length-1,index));
    if (plan || race) coach = false;
    pacing(); highlight();
  }
  function pacing() {
    $('coach').setAttribute('aria-pressed',String(coach)); $('fast').textContent = ff+'× speed';
  }
  $('coach').onclick = ()=>{ coach = !coach; pacing(); };
  $('fast').onclick = ()=>{ ff = ff>=8 ? 1 : ff*2; pacing(); };
  $('skip').onclick = skip;
  EFFORTS.forEach(({name},i)=>{
    const button = document.createElement('button');
    button.textContent = name; button.onclick = ()=>effort(i);
    $('efforts').append(button);
  });
  function highlight() {
    const level = boost ? 3 : run.effort, aim = plan && run.phase!=='ready' ? plan.steps[stepAt(plan,run.distance)].level : -1;
    Array.from($('efforts').children).forEach((b,i)=>{ b.setAttribute('aria-pressed',String(i===level)); b.classList.toggle('target',i===aim); });
  }
  function controls() {
    const ready = run.phase==='ready', paused = run.phase==='paused', done = run.phase==='finished';
    $('toggle').textContent = ready?(race?'Start race':'Start run'):paused?'Resume':done?'New run':'Pause';
    $('courses').hidden = $('dayRow').hidden = $('mode').hidden = $('advice').hidden = !ready || !!plan || !!race; $('workouts').hidden = !ready || !plan; $('goals').hidden = !ready || !!plan || !!race;
    $('toSeason').hidden = !done; $('toggle').classList.toggle('action',!done); // after a run the season is the way on
    $('step').hidden = !plan || ready || done; $('toggle').disabled = ready && !!note; $('review').hidden = !done;
    $('efforts').hidden = $('energyRow').hidden = $('pacing').hidden = ready || done; $('coach').hidden = !plan && !race;
    $('reset').hidden = !paused;
    $('clock').textContent = race ? 'Race morning' : scene.times[daytime][0]; $('clock').disabled = !ready || !!race; $('quality').hidden = !ready;
    $('remaining').hidden = ready || done; // the results card has the average pace
    $('hint').textContent = ready?note || 'Choose a course and a distance. Your runner follows the marked course.':
      done?'Back to season for the calendar and your plan, or New run to try another distance.':paused?'Paused · Your time and stamina are frozen.':
      matchMedia('(pointer:coarse)').matches?'Tap a pace. Recover stamina with Easy. Drag to look round.':'1–4 effort · Hold Shift to sprint · F faster · Space pause · C camera · Drag to look round · M mute'+(plan||race?' · A auto pace':'');
    if (ready && ghost && !note) $('hint').textContent = 'Race your ghost: your best '+metres(run.goal)+' on this course.';
    if (ready && plan && !note) $('hint').textContent = plan.workout.about+'. Builds '+plan.workout.builds+'.';
    if (done && plan) $('hint').textContent = 'Back to season for the calendar and your plan, or New run to go again.';
    if (ready && race) $('hint').textContent = 'Race day: '+race.name+', '+metres(run.goal)+', '+(rivals.length+1+(pack?.n ?? 0))+' runners on the start line. Tuck in just behind someone to draft, and keep something for the sprint.';
    if (done && race) $('hint').textContent = 'Back to season to see the race in your log.';
    for (const b of $('goals').children) b.setAttribute('aria-pressed',String(+b.dataset.goal===run.goal));
    sound.play(run.phase==='running');
    pacing(); highlight(); dirty = true;
  }
  function stats() {
    const done = run.phase==='finished';
    $('distance').textContent = metres(run.distance);
    $('time').textContent = done ? finishTime(run.time) : clock(Math.floor(run.time));
    $('pace').textContent = pace(done ? run.distance/run.time : recentSpeed(run));
    $('progress').style.width = 100*run.distance/run.goal+'%';
    $('reserve').style.width = run.energy+'%';
    $('reserve').style.background = run.energy<24?'#ff9b50':'';
    $('status').textContent = (run.tired?'Recovering · ':'')+Math.round(run.energy)+'%';
    if (SHOW.heart==='wrist' && run.phase!=='ready') {
      const effort = (run.hr-run.body.hrRest)/(run.body.hrMax-run.body.hrRest);
      wrist = wristHr(wrist && wrist.reading,run.hr,effort,run.time-(wrist ? wrist.t : run.time),run.time);
      wrist.t = run.time;
    }
    $('heart').textContent = run.phase==='ready' ? '–' : Math.round(SHOW.heart==='wrist' ? wrist.shown : run.hr);
    const grade = Math.round(100*scene.grade(run.distance));
    $('ghostStat').hidden = !(ghost || race) || !SHOW.distance;
    $('gapLabel').textContent = race ? 'Place' : 'Ghost';
    const st = race && standing(rivals,run,pack);
    if (race) { $('gap').textContent = ordinal(st.place)+' / '+st.of; $('gap').className = ''; placeNow = st.place; }
    if (ghost) {
      const gap = run.time<2 ? 0 : ghostGap(ghost,run);
      $('gap').textContent = run.phase==='ready' ? finishTime(ghost.time) : (gap>0?'+':gap<0?'−':'±')+Math.abs(gap).toFixed(1)+' s';
      $('gap').className = run.phase==='ready' || Math.abs(gap)<0.05 ? '' : gap>0 ? 'behind' : 'ahead';
    }
    const slope = (grade>0?'+':'')+grade+'% grade';
    $('remaining').textContent = !SHOW.distance ? (done ? '' : slope) : done?'Average '+$('pace').textContent+' / km':metres(Math.ceil(run.goal-run.distance))+' left · '+
      (race ? (st.ahead ? st.ahead.name+' '+st.ahead.gap.toFixed(1)+' s ahead' : 'Leading')+(drafting>0 ? ' · Drafting' : '') : slope+' · '+Math.round(cadence(run.speed))+' steps/min');
    if (plan) {
      const i = stepAt(plan,run.distance), label = stepLabel(plan,i);
      $('stepNow').textContent = label.now+' · '+pace(target(plan,i,run.body))+' / km';
      $('stepNext').textContent = (SHOW.distance ? metres(Math.ceil(plan.steps[i].to-run.distance))+' to go · ' : '')+label.next;
      // The gauge: the target band in the middle, the pace now as a needle (on the flat-equivalent speed, as judged).
      const g = gauge(run.flat ?? run.speed,target(plan,i,run.body)), held = run.phase==='running' && log.since>0;
      $('needle').style.left = 100*g.at+'%'; $('gauge').className = held ? g.state : '';
      $('onPace').textContent = !held ? 'Hold the needle in the band' : g.state==='on' ? 'On pace'+(log.streak>=1 ? ' · '+clock(Math.floor(log.streak)) : '') : g.state==='slow' ? 'Too slow · speed up' : 'Too fast · ease off';
      if (i!==shown) { shown = i; highlight(); }
    }
    map(run,shadow,field);
  }
  let shown = -1;
  $('band').style.left = 50*(1-BAND/GAUGE)+'%'; $('band').style.width = 100*BAND/GAUGE+'%';
  // The ghost runs on the race clock and strides at its own pace.
  function follow(dt) {
    [ghost,...rivals.map(r=>r.ghost)].forEach((g,i)=>{
      const s = i ? field[i-1] : shadow; if (!g) return;
      const { distance, speed } = ghostAt(g,run.time);
      s.stride += dt*strideRate(speed); s.distance = distance; s.speed = speed;
    });
  }
  function reset(goal) {
    const profile = readProfile(stored(PROFILE_KEY)), day = today();
    wearOut(run); wrist = null;
    const s0 = season(); race = RACE && s0.goal && daysTo(s0)===0 ? s0.goal : null;
    if (race) { plan = null; goal = race.metres; }
    const air = dayWeather(SPOT,day,hour()), tip = weatherAdvice(air);
    run = newRun(goal,gearBody(bodyOf(profile,day,BASE),gear),air); boost = false; ff = 1; if (race) coach = false; // your race: auto pace only if you ask
    // The field is built round the runner's starting level, so the race shows what the training did. Grades are kept
    // by the metre while the rivals' races are run.
    const grades = new Map(), slope = d=>{ const k = Math.round(d); if (!grades.has(k)) grades.set(k,scene.grade(k)); return grades.get(k); };
    rivals = race ? raceField(BASE,race.key,fieldSize(race.distance)).map(r=>raceRival(r,goal,slope,air)) : []; // the field races in the same air
    pack = race && packSize(race.distance,rivals.length) ? racePack(rivals,goal,race.key,packSize(race.distance,rivals.length)) : null;
    field = rivals.map((r,i)=>{ const rand = seeded(r.name);
      return { distance:0, speed:0, stride:i*0.37, side:r.side, look:{ ...lookOf(shuffleCard(CARD,rand)), name:r.name.split(' ')[0], bib:String(r.number), scale:0.94+0.12*rand() } }; });
    $('order').hidden = true;
    Array.from($('efforts').children).forEach((b,i)=>{ b.title = pace(effortSpeed(run.body,i))+' / km on the flat'; });
    $('day').textContent = dayLine();
    const s = season();
    advice = todays(day,s.goal,rest(profile,day).ctl,form(profile,day),profile.runs);
    $('air').textContent = weatherText(air); scene.weather(air,hour()); sound.weather(air);
    $('fitness').textContent = (tip ? tip+'. ' : '')+'Critical pace '+(run.heat.cs<1 ? 'today ' : '')+pace(run.body.cs)+' / km · Form: '+form(profile,day)+' · '+SHOES[gear.shoes].name;
    const saved = !plan && !race && stored(ghostKey+goal);
    ghost = validGhost(saved,goal) ? saved : null;
    log = plan && newLog(plan); shown = -1;
    shadow = ghost && { distance:0, speed:0, stride:0 };
    controls(); stats(); workouts();
  }
  for (const b of $('goals').children) b.onclick = ()=>reset(+b.dataset.goal);
  $('reset').onclick = ()=>reset(run.goal);
  $('rest').onclick = ()=>{ const s = nextDay(); reset(run.goal); $('hint').textContent = 'Rest day taken. Fatigue falls faster than fitness. It is now '+dayLabel(s.day,false)+'.'; };
  function finish() {
    if (race) raceResults(run,race,rivals,pack); else if (plan) workoutResults(run,plan,log); else results(run,key+run.goal,ghostKey+run.goal,ghost);
    summary(run); wearOut(run); train(run,scene.name,race ? 'race' : plan?.workout.id); controls();
  }
  // Finish now: the rest of the run at once, nothing drawn; a workout runs its plan, a free run holds its effort.
  function skip() {
    if (run.phase==='paused') toggleRun(run);
    if (run.phase!=='running') return;
    boost = false;
    const pick = race && racePick();
    runOut(run,scene.grade,r=>plan ? planEffort(plan,r.distance) : pick ? pick(r) : r.effort,(r,dt)=>{ follow(dt); if (plan) logWorkout(log,plan,r,dt); });
    finish(); stats();
  }
  function toggle() {
    if (run.phase==='finished') { reset(run.goal); return; }
    boost = false; last = performance.now(); toggleRun(run); controls();
  }
  $('toggle').onclick = toggle;
  const camLabel = ()=>{ $('camera').textContent = VIEW_NAMES[view]+' view'; $('camera').title = 'Next camera (C)'; };
  $('camera').onclick = ()=>{ view = nextView(view); keep(VIEW_KEY,view); Object.assign(orbit,newOrbit()); camLabel(); dirty = true; };
  camLabel();
  $('clock').title = 'Time of day (T)';
  // Graphics: Auto (the tier this device gets) or a tier of its own; the renderer is made for one, so choosing reloads.
  { const q = $('quality'), pref = stored(QUALITY_KEY), { auto, software } = scene.quality;
    q.append(...[['auto','Auto ('+auto+')'],...QUALITY.map((t,i)=>[String(i),t.name])].map(([v,t])=>Object.assign(document.createElement('option'),{ value:v, textContent:t })));
    q.value = Number.isInteger(pref) && QUALITY[pref] ? String(pref) : 'auto';
    q.disabled = software; q.title = software ? 'Graphics: Low (no graphics card found)' : 'Graphics quality (reloads the run)';
    q.onchange = ()=>{ keep(QUALITY_KEY,q.value==='auto' ? 'auto' : +q.value); location.reload(); }; }
  $('clock').onclick = ()=>{ daytime = (daytime+1)%scene.times.length; keep(TIME_KEY,scene.times[daytime][0]); reset(run.goal); };
  // Look round: drag the street to turn the camera about the runner, scroll or pinch to zoom.
  const canvas = document.querySelector('body>canvas'), touches = new Map();
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown',e=>{ touches.set(e.pointerId,[e.clientX,e.clientY]); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove',e=>{
    const was = touches.get(e.pointerId); if (!was) return;
    if (touches.size===1) drag(orbit,-(e.clientX-was[0])*0.006,(e.clientY-was[1])*0.004);
    else { const [a,b] = [...touches.values()], other = a===was ? b : a, before = Math.hypot(was[0]-other[0],was[1]-other[1]);
      zoom(orbit,before/Math.max(1,Math.hypot(e.clientX-other[0],e.clientY-other[1]))); }
    touches.set(e.pointerId,[e.clientX,e.clientY]); dirty = true;
  });
  for (const ev of ['pointerup','pointercancel']) canvas.addEventListener(ev,e=>touches.delete(e.pointerId));
  canvas.addEventListener('wheel',e=>{ e.preventDefault(); zoom(orbit,Math.exp(e.deltaY*0.001)); dirty = true; },{ passive:false });
  addEventListener('keydown', e=>{
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches('a')) return;
    if (e.repeat) { if (e.code==='Space') e.preventDefault(); return; }
    if (e.code==='Space') toggle();
    else if (e.code==='KeyC') $('camera').click();
    else if (e.code==='KeyM') mute(!muted);
    else if (e.code==='KeyT' && !$('clock').disabled) $('clock').click();
    else if (e.code==='KeyF' && (run.phase==='running' || run.phase==='paused')) $('fast').click();
    else if (e.code==='KeyA' && (plan || race) && (run.phase==='running' || run.phase==='paused')) $('coach').click();
    else if (e.code==='Escape' && run.phase==='running') toggle();
    else if (run.phase==='running' || run.phase==='paused') {
      if (/^Digit[1-4]$/.test(e.code)) effort(Number(e.code.at(-1))-1);
      else if (['ArrowUp','KeyW'].includes(e.code)) effort(run.effort+1);
      else if (['ArrowDown','KeyS'].includes(e.code)) effort(run.effort-1);
      else if (e.key==='Shift') { boost = true; highlight(); }
      else return;
    } else return;
    e.preventDefault();
  });
  addEventListener('keyup',e=>{ if (e.key==='Shift') { boost = false; highlight(); } });
  const pause = ()=>{ if (run.phase==='running') toggle(); };
  addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) pause(); });
  addEventListener('resize',()=>{ dirty = true; });
  addEventListener('pagehide',()=>wearOut(run));
  // Run.html?workout=<id> (the Season page's Play): that workout picked.
  const asked = WORKOUTS.find(w=>w.id===new URLSearchParams(location.search).get('workout'));
  if (asked) { chosen = asked; plan = workoutPlan(asked); }
  reset(plan ? plan.goal : 400); courses();
  scene.draw(run,0.01,cam(),shadow,strain(run),field,crowd());
  $('loading').hidden = true; $('hud').hidden = false;
  const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
  reducedMotion.addEventListener('change',()=>{ dirty = true; });
  let lastIdle = 0;
  scene.loop(now=>{
    const dt = Math.min(5,Math.max(0,(now-last)/1000)); last = now;
    const active = run.phase==='running';
    if (active) {
      const tired = run.tired;
      const before = run.time;
      const auto = !coach ? null : plan ? planEffort(plan,run.distance) : race ? racePick()(run) : null;
      if (auto!==null && auto!==run.effort) { run.effort = auto; highlight(); }
      drafting = race ? draftAt(rivals,run,pack) : 0;
      advanceRun(run,dt*ff,scene.grade,boost,drafting); follow(run.time-before);
      if (ff===1) sound.update(run,()=>scene.footing(run.distance)); // footsteps at 8× would be a drumroll
      if (plan) logWorkout(log,plan,run,run.time-before);
      if (tired!==run.tired) highlight();
      if (run.phase==='finished') finish();
      stats();
    }
    settle(orbit,dt); if (orbit.yaw || orbit.pitch || orbit.zoom!==1) dirty = true;
    if (view==='tv') { const was = dir.shot; direct(dir,run,race ? placeNow : null,active ? dt*ff : 0); if (dir.shot!==was) dirty = true; }
    // Only the runner moves at the start. Keep the simulation clock
    // stopped and limit redraws to the views that show the runner up close.
    const idle = run.phase==='ready' && !reducedMotion.matches && !document.hidden &&
      shotNow()!=='top' && shotNow()!=='wide';
    const faceTime = run.phase==='running' && ff===1 && !reducedMotion.matches ? run.time : 0;
    if (dirty || active) scene.draw(run,active?dt:0,cam(),shadow,strain(run),field,crowd(),faceTime);
    else if (idle && now-lastIdle>=80) {
      scene.idle(now/1000);
      lastIdle = now;
    }
    dirty = false;
  });
}

showAppVersion();
$('park').hidden = !location.hash;
async function say(message) {
  $('message').textContent = message;
  await new Promise(resolve=>requestAnimationFrame(resolve));
}
// shortcut: the sun and trees keep the game day the page opened on; a rest day here moves the day but not them until a reload.
runScene(location.hash,say,{ ...lookOf(CARD), ...gearLook(gear) },new Date(dayDate(today())+'T12:00Z')).then(play).catch(error=>{
  console.error(error);
  say(error.message || 'Could not prepare this route.');
});
