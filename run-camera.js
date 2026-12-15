// The run's cameras, as numbers: where each shot puts the eye and what it looks at, in the runner's own frame (back:
// metres behind along the course, side: to the right, up), how the chase view reacts to the run, the player's drag to
// look round, and the TV director that cuts between shots on its own. run-scene.js turns a shot into the camera.

export const VIEWS = ['chase', 'wide', 'side', 'front', 'top', 'tv'];
export const VIEW_NAMES = { chase:'Chase', wide:'Wide', side:'Side', front:'Front', top:'Top', tv:'TV' };
export const VIEW_KEY = 'sedan-run-camera-v1';
export const readView = v => VIEWS.includes(v) ? v : 'chase';
export const nextView = v => VIEWS[(VIEWS.indexOf(v)+1)%VIEWS.length];

// Each shot: the eye [back, side, up] and the point looked at [ahead, up], with the field of view in degrees and how
// wide a lane to the eye is kept clear of the crowd (`clear`, metres; 0.9 unless given) and how far the eye keeps
// from a post or tree trunk (`pad`, 0.2 unless given: wider where a tree's crown would fill the shot).
// The chase view stands further back on short screens, so the whole stride fits between the stats and the controls.
export function shotOf(name, short = 0) {
  switch (name) {
    case 'wide': return { eye:[9.5, 0, 4.3], at:[3, 0.6], fov:55, pad:0.8 };
    case 'side': return { eye:[0.4, 6.4, 1.45], at:[0.5, 0.95], fov:42, clear:3.5, pad:1.5 };
    case 'front': return { eye:[-5.2, 0.6, 1.55], at:[0, 1.05], fov:48, pad:0.8 };
    case 'top': return { eye:[0.01, 0, 13], at:[0, 0], fov:52 };
    default: return { eye:[[4.75, 5.25, 6.6][short], 0, 2.06], at:[1.1, 0.75], fov:52 };
  }
}

// The chase views come alive with the run: faster pulls the eye back and widens the view (up to a quarter further
// and 9° wider at 7 m/s), the eye bobs a little with each footfall, and a spent runner draws it in (strain 0–1).
export const LIVELY = ['chase', 'wide'];
export function lively(shot, name, speed, stride, strain) {
  if (!LIVELY.includes(name)) return shot;
  const fast = Math.min(1, Math.max(0, (speed-3)/4)), k = (1+0.25*fast)*(1-0.15*strain);
  const [b, s, u] = shot.eye;
  return { ...shot, eye:[b*k, s, u*k+0.025*Math.sin(4*Math.PI*stride)*Math.min(1, speed/3)], fov:shot.fov+9*fast };
}

// Looking round: dragging turns the eye about the runner (yaw, radians) and up or down (pitch), scroll or a pinch
// zooms (zoom, × the distance). Let go and after HOLD seconds it eases back over about a second.
export const HOLD = 3, PITCH = [-0.25, 0.9], ZOOM = [0.5, 2.5];
export const newOrbit = () => ({ yaw:0, pitch:0, zoom:1, idle:HOLD });
export function drag(o, dx, dy) { // dx, dy: radians
  o.yaw += dx; o.pitch = Math.min(PITCH[1], Math.max(PITCH[0], o.pitch+dy)); o.idle = 0; return o;
}
export function zoom(o, k) { o.zoom = Math.min(ZOOM[1], Math.max(ZOOM[0], o.zoom*k)); o.idle = 0; return o; }
export function settle(o, dt) {
  o.idle += dt; if (o.idle < HOLD) return o;
  const e = Math.exp(-3*dt);
  o.yaw = Math.atan2(Math.sin(o.yaw), Math.cos(o.yaw))*e; o.pitch *= e; o.zoom = 1+(o.zoom-1)*e;
  if (Math.abs(o.yaw)+Math.abs(o.pitch)+Math.abs(o.zoom-1) < 1e-3) { o.yaw = o.pitch = 0; o.zoom = 1; } // at rest: nothing left to redraw
  return o;
}
// The shot turned and zoomed by the orbit (the top view only zooms).
export function orbited(shot, name, o) {
  const [b, s, u] = shot.eye;
  if (name === 'top') return { ...shot, eye:[b, s, u*o.zoom] };
  const c = Math.cos(o.yaw), n = Math.sin(o.yaw), flat = Math.hypot(b, s)*o.zoom;
  return { ...shot, eye:[(b*c-s*n)*o.zoom, (b*n+s*c)*o.zoom, u*o.zoom+flat*Math.tan(o.pitch)] };
}

// Whether a runner `d` metres ahead of the player (negative behind) and `side` to the right stands between the
// player and the eye, within the shot's `clear` of the line of sight on the ground, or within LENS metres of a low eye (the crowd's
// simple figures look crude that close).
export const LENS = 3;
export function inTheWay(shot, d, side) {
  const bx = -shot.eye[0], by = shot.eye[1], len = bx*bx+by*by;
  const t = len ? Math.max(0, Math.min(1, (d*bx+side*by)/len)) : 0;
  return t > 0.05 && Math.hypot(d-bx*t, side-by*t) < (shot.clear ?? 0.9) || shot.eye[2] < 6 && Math.hypot(d-bx, side-by) < LENS;
}

// Several rivals can share a lane and race distance, especially at the gun.
// Give the nearest rivals first choice of space. Only the drawing changes.
export function visibleField(field,crowd,distance,limit) {
  const near = new Set(), visible = [];
  const room = r => !visible.some(v=>Math.abs(r.distance-v.distance)<0.72 && Math.abs(r.side-v.side)<0.52);
  const order = field.map((r,i)=>({ i,gap:Math.abs(r.distance-distance) }))
    .filter(r=>r.gap<80).sort((a,b)=>a.gap-b.gap);
  for (const { i } of order) {
    if (near.size>=limit) break;
    if (room(field[i])) { near.add(i); visible.push(field[i]); }
  }
  for (const r of crowd) if (room(r)) visible.push(r);
  return { near, pack:visible.slice(near.size) };
}

// The TV director: the start from the front, a few seconds alongside when the runner passes someone (place goes
// up), behind for the last FINAL metres, otherwise a new shot every CUT seconds, each held at least HOLD_SHOT.
export const CUT = 10, HOLD_SHOT = 4, PASS = 5, FINAL = 300, START = 8;
const ROTA = ['chase', 'wide', 'side', 'chase', 'front', 'wide'];
export const newDirector = () => ({ shot:'front', held:0, turn:0, place:null });
export function direct(dir, run, place = null, dt = 0) {
  dir.held += dt;
  const passed = place != null && dir.place != null && place < dir.place;
  if (place != null) dir.place = place;
  const cut = shot => { if (shot !== dir.shot) { dir.shot = shot; dir.held = 0; } };
  if (run.phase === 'ready' || run.time < START) cut('front');
  else if (run.goal-run.distance < FINAL) cut('chase');
  else if (passed && dir.held >= HOLD_SHOT) cut('side');
  else if (dir.held >= (dir.shot === 'side' ? PASS : CUT)) { do dir.turn = (dir.turn+1)%ROTA.length; while (ROTA[dir.turn] === dir.shot); cut(ROTA[dir.turn]); }
  return dir.shot;
}
