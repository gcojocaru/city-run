// The route planner on the run page: tap points on a map of the place's walkways and the course joins them along the
// paths (run-course.js drawnCourse). Drag to move, scroll or pinch to zoom. Resolves with the course drawn.
import { snapTap, legPath } from './run-course.js';

const $ = id => document.getElementById(id);
const metres = m => m >= 1000 ? (m/1000).toFixed(2)+' km' : Math.round(m)+' m';

// scene: run-scene's { paths, blds, pin, plan, suggested }; start: { taps, loop } to edit a saved course, or null.
// → { taps, loop } to save, 'delete', or null when cancelled.
export function planRoute(scene, start) {
  const canvas = $('plan'), ctx = canvas.getContext('2d');
  let taps = start ? start.taps.map(t => t.slice()) : [], loop = start ? start.loop : true, course = null;
  // The view: world point (ox, oz) at the middle of the canvas, scale px per metre.
  const xs = scene.suggested.pts.map(p => p[0]).concat(scene.pin.x), zs = scene.suggested.pts.map(p => p[1]).concat(scene.pin.z);
  for (const [x,z] of taps) { xs.push(x); zs.push(z); }
  let ox = (Math.min(...xs)+Math.max(...xs))/2, oz = (Math.min(...zs)+Math.max(...zs))/2, scale = 1;
  const span = Math.max(300,Math.max(...xs)-Math.min(...xs)+120,Math.max(...zs)-Math.min(...zs)+120);
  const edges = [...scene.paths];
  let w = 0, h = 0, ratio = 1;
  function fit() {
    ratio = devicePixelRatio || 1; w = innerWidth; h = innerHeight;
    canvas.width = w*ratio; canvas.height = h*ratio;
    draw();
  }
  const sx = x => w/2+(x-ox)*scale, sz = z => h/2+(z-oz)*scale;
  function path(pts) { ctx.beginPath(); for (const [x,z] of pts) ctx.lineTo(sx(x),sz(z)); }
  function draw() {
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.fillStyle = '#132126'; ctx.fillRect(0,0,w,h);
    ctx.fillStyle = '#263a40';
    for (const ring of scene.blds) { path(ring); ctx.fill(); }
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = '#6f868c'; ctx.lineWidth = Math.max(1.5,Math.min(4,scale*2));
    for (const e of edges) { ctx.setLineDash(e.cross ? [3,3] : []); path(e.pts); ctx.stroke(); }
    ctx.setLineDash([]);
    if (course) {
      const pts = course.loop ? course.pts : course.pts.slice(0,Math.ceil(course.pts.length/2));
      ctx.strokeStyle = '#111c20'; ctx.lineWidth = 9; path(pts); ctx.stroke();
      ctx.strokeStyle = '#d1fb56'; ctx.lineWidth = 5; path(pts); ctx.stroke();
    }
    taps.forEach(([x,z],i) => {
      ctx.beginPath(); ctx.arc(sx(x),sz(z),i ? 9 : 12,0,2*Math.PI);
      ctx.fillStyle = i ? '#d1fb56' : 'white'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#111c20'; ctx.stroke();
      ctx.fillStyle = '#111c20'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(i ? String(i+1) : 'S',sx(x),sz(z)+0.5);
    });
  }
  function update(note) {
    course = taps.length >= 2 ? scene.plan(taps,loop) : null;
    $('planLength').textContent = !taps.length ? 'Tap a path to start' : !course ? 'Tap the next point' :
      metres(course.length)+(loop ? ' loop' : ' out & back');
    $('planHint').textContent = note || (taps.length ? 'Tap more points along the paths. The course follows them in order.' :
      'Tap points along the paths. Drag to move, scroll or pinch to zoom.');
    $('planLoop').setAttribute('aria-pressed',String(loop));
    $('planUndo').disabled = $('planClear').disabled = !taps.length;
    $('planSave').disabled = !course;
    draw();
  }
  function tap(px,pz) {
    const x = ox+(px-w/2)/scale, z = oz+(pz-h/2)/scale, at = snapTap(scene.paths,x,z,36/scale); // within a fingertip on screen
    if (!at) return update('That is too far from a path. Tap on one of the grey lines.');
    if (taps.length && !legPath(scene.paths,snapTap(scene.paths,...taps.at(-1)),at)) return update('No connected path leads there from the last point.');
    taps = [...taps,[at.x,at.z]]; update();
  }
  // Pointers: one drags (or taps, when it barely moves), two pinch.
  const down = new Map();
  let moved = false, pinch = 0;
  function zoom(k,px,pz) {
    const next = Math.max(0.15,Math.min(8,scale*k)), x = ox+(px-w/2)/scale, z = oz+(pz-h/2)/scale;
    scale = next; ox = x-(px-w/2)/scale; oz = z-(pz-h/2)/scale; draw();
  }
  const events = {
    pointerdown(e) { canvas.setPointerCapture(e.pointerId); down.set(e.pointerId,[e.clientX,e.clientY,e.clientX,e.clientY]); moved = down.size > 1; pinch = 0; },
    pointermove(e) {
      const p = down.get(e.pointerId); if (!p) return;
      if (down.size === 1) {
        if (Math.hypot(e.clientX-p[2],e.clientY-p[3]) > 6) moved = true;
        if (moved) { ox -= (e.clientX-p[0])/scale; oz -= (e.clientY-p[1])/scale; draw(); }
      }
      p[0] = e.clientX; p[1] = e.clientY;
      if (down.size === 2) {
        const [a,b] = [...down.values()], d = Math.hypot(a[0]-b[0],a[1]-b[1]);
        if (pinch) zoom(d/pinch,(a[0]+b[0])/2,(a[1]+b[1])/2);
        pinch = d;
      }
    },
    pointerup(e) {
      if (down.delete(e.pointerId) && !moved && !down.size) { const r = canvas.getBoundingClientRect(); tap(e.clientX-r.left,e.clientY-r.top); }
      pinch = 0;
    },
    pointercancel(e) { down.delete(e.pointerId); pinch = 0; },
    wheel(e) { e.preventDefault(); zoom(Math.exp(-e.deltaY*0.0015),e.clientX,e.clientY); },
  };
  for (const [name,fn] of Object.entries(events)) canvas.addEventListener(name,fn,{passive:name!=='wheel'});
  addEventListener('resize',fit);
  $('planDelete').hidden = !start;
  $('planner').hidden = false;
  fit(); scale = Math.min(w,h)/span; update();
  return new Promise(resolve => {
    function done(result) {
      for (const [name,fn] of Object.entries(events)) canvas.removeEventListener(name,fn);
      removeEventListener('resize',fit); removeEventListener('keydown',key,true);
      for (const id of ['planLoop','planUndo','planClear','planDelete','planCancel','planSave']) $(id).onclick = null;
      $('planner').hidden = true; resolve(result);
    }
    function key(e) {
      e.stopPropagation();
      if (e.code === 'Escape') done(null);
      else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && taps.length) { taps.pop(); update(); }
    }
    addEventListener('keydown',key,true);
    $('planLoop').onclick = () => { loop = !loop; update(); };
    $('planUndo').onclick = () => { taps.pop(); update(); };
    $('planClear').onclick = () => { taps = []; update(); };
    $('planDelete').onclick = () => done('delete');
    $('planCancel').onclick = () => done(null);
    $('planSave').onclick = () => course && done({ taps, loop });
  });
}
