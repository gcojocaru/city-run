// The course and runner live in the same region, terrain, lighting and traffic simulation as a real-map drive.
import * as THREE from 'three';
import { loadArea } from './map-data.js';
import { regionAround, toLocal } from './area-tiles.js';
import { loadTerrain } from './terrain.js';
import { buildRegion, stepStreet } from './region-build.js';
import { detectSoftwareGl, startRenderLoop } from './world-kit.js';
import { createSky } from './sky.js';
import { groundOf, windOf } from './weather.js';
import { steamOf } from './weather-fx.js';
import { wallFilm, litUniforms } from './buildings.js';
import { litShare } from './building-fronts.js';
import { builtUp } from './canyon-shade.js';
import { crowdFor } from './pedestrians.js';
import { roadLights, headPools } from './traffic.js';
import { cloudReady } from './cloud-layer.js';
import { postFx, reversedDepthOk } from './post-fx.js';
import { QUALITY, QUALITY_KEY, pickQuality, autoQuality, pixelRatio } from './quality.js';
import { stored } from './storage.js';
import { trainingPark } from './run-park.js';
import { runningCourse, walkable, drawnCourse, coursePose, coursePoint, footing } from './run-course.js';
import { runnerModel } from './runner-model.js';
import { sweatLevel } from './runner-skin.js';
import { raceFigures } from './race-figures.js';
import { shotOf, lively, orbited, visibleField } from './run-camera.js';

const NEAR = 14; // the most rivals drawn at once
// A race's pack (race-day.js racePack): simple instanced figures in running kit, at most CROWD at once.
export const CROWD = 140;

async function locationData(hash, say) {
  if (!hash) return trainingPark();
  const match = /^#(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:\|(.*))?$/.exec(hash);
  if (!match || Math.abs(+match[1]) > 85 || Math.abs(+match[2]) > 180) throw Error('Choose a valid map point.');
  const lat = +match[1], lon = +match[2], region = regionAround(lat,lon);
  const name = decodeURIComponent(match[3] || '') || lat.toFixed(4)+', '+lon.toFixed(4);
  const [{data,fallback}, terrain] = await Promise.all([loadArea(region,say),
    loadTerrain(region.lat,region.lon,undefined,undefined,region.half+140)]);
  if (!data) throw Error('Map unavailable. Try a different spot or run in the training park.');
  return { name, region, data, terrain, fallback, pin:toLocal(region,lat,lon) };
}

// Small ground chevrons stay fixed to course distances as they advance through the visible pool.
function guides(scene,course,height) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.27,-0.05);
  for (const [x,y] of [[0,0.16],[0.27,-0.05],[0.27,-0.17],[0,0.04],[-0.27,-0.17]]) shape.lineTo(x,y);
  const marks = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:0xceff42,side:THREE.DoubleSide}),12);
  marks.frustumCulled = false; scene.add(marks);
  const flag = new THREE.Group(); scene.add(flag);
  const tile = new THREE.BoxGeometry(0.2,0.01,0.2);
  const colours = [0x142227,0xf5f7ef].map(color=>new THREE.MeshBasicMaterial({color}));
  for (let i=0; i<10; i++) for (let j=0; j<2; j++) {
    const mesh = new THREE.Mesh(tile,colours[(i+j)%2]);
    mesh.position.set((i-4.5)*0.2,0,j*0.2-0.1); flag.add(mesh);
  }
  const arrow = new THREE.Object3D();
  function place(obj,d) {
    const p = coursePose(course(),d,height);
    obj.position.set(p.x,p.y+0.081,p.z);
    obj.rotation.set(Math.atan(p.grade),Math.atan2(-p.dx,-p.dz),0,'YXZ');
    obj.updateMatrix();
  }
  return (distance,goal) => {
    const route = course(), first = Math.ceil((distance+0.6)/5)*5;
    marks.count = 0;
    for (let i=first; i<goal-1 && i<first+Math.min(60,route.length); i+=5) {
      place(arrow,i); marks.setMatrixAt(marks.count++,arrow.matrix);
    }
    marks.instanceMatrix.needsUpdate = true;
    flag.visible = goal-distance < Math.min(route.length,65);
    if (flag.visible) place(flag,goal);
  };
}

// date: the game day's date (season.js), for the sun's path and the trees' season.
export async function runScene(hash, say, dress, date = new Date()) {
  const [{ region, data, terrain, pin, name, fallback }] = await Promise.all([locationData(hash,say),cloudReady]);
  const software = detectSoftwareGl(), pref = stored(QUALITY_KEY), device = {coarse:matchMedia('(pointer:coarse)').matches,
    cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory};
  const Q = QUALITY[software ? 0 : pickQuality(pref,device)];
  const reversed = !software && reversedDepthOk(Q);
  const renderer = new THREE.WebGLRenderer({antialias:!software && !Q.post && Q.msaa,
    reversedDepthBuffer:reversed,logarithmicDepthBuffer:!reversed});
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(52,1,0.06,4000);
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), look = new THREE.Vector3();
  let fx;
  function fit() {
    renderer.setPixelRatio(pixelRatio(Q,devicePixelRatio,innerWidth,innerHeight));
    renderer.setSize(innerWidth,innerHeight); fx?.setSize();
    // Frame the whole stride in the space between the top stats and the effort controls.
    const offset = innerHeight < 500 ? 0.095 : innerHeight < 710 ? 0.09 : 0.06;
    camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*offset,innerWidth,innerHeight);
  }
  fit(); addEventListener('resize',fit);
  fx = postFx(renderer,scene,camera,Q);
  const sky = createSky(renderer,scene,region.lat,{...Q,post:!!fx},date,terrain.height);
  fx?.look(sky.set(15.5,false,{kind:'clear'},0).post);
  const world = new THREE.Group(); scene.add(world);
  const map = await buildRegion(world,data,region,terrain,{Q,say,frustum,date});
  map.setGround(0,0,0.5); map.setLamps(false);
  // The day's weather (climate.js dayWeather) at the local solar hour the run starts: the sun where it stands that day
  // and hour, the rain or snow and the ground, rain running down the walls, fewer people out and umbrellas up, manholes
  // steaming in the cold. From dusk the street lamps, lit windows, signals and the city's glow on the sky; at dusk, at
  // night and in murky weather the traffic's lamps on, their pools on the road and their glints in the wet.
  const city = builtUp(map.blds,region.half);
  let shown = '', steamK = 0, wind = 0, cars = false, lamps = false, beams = 0;
  function weather(w, hour = 15.5) {
    const next = w.kind+':'+w.amount+':'+w.temp+':'+hour; if (next === shown) return; shown = next;
    const ground = groundOf(w), lit = sky.set(hour,false,w,ground.snow,city);
    fx?.look({ ...lit.post, wet:ground.wet });
    map.setGround(ground.wet,ground.snow,wind = windOf(w)); wallFilm.set(w,ground);
    map.people.setMood(crowdFor(w.kind,hour)); steamK = steamOf(w);
    lamps = lit.lowLight; cars = lamps || lit.murky; beams = lit.night ? 1 : lamps ? 0.5 : lit.murky ? 0.15 : 0;
    map.setLamps(lamps);
    const share = litShare(hour); litUniforms.litHome.value = share.home; litUniforms.litWork.value = share.work;
    map.wallMat.emissiveIntensity = lit.night ? 1 : lamps ? 0.5 : 0; if (map.frontMat) map.frontMat.emissiveIntensity = lamps ? share.shop : 0;
  }
  const paths = walkable(map.walks,region.half,(x,z) => !map.inBuilding(x,z,1) && !map.areaAt(x,z,['water']));
  const suggested = runningCourse({edges:[...paths]},pin,region.half);
  if (!suggested) throw Error('No connected running paths here. Choose a park or a busier street.');
  let route, yaw, elapsed = 0, trains = [];
  const height = map.driveHeight, arrows = guides(scene,()=>route,height);
  const detail = Q!==QUALITY[0];
  const runner = runnerModel(false,dress,{ weave:detail, skinDetail:detail });
  const ghost = runnerModel(true,dress), pack = []; // pack: the race's rivals, made when first drawn
  let crowdView;
  scene.add(runner.root,ghost.root);
  // Run another course: the street fills up again round its start.
  function use(next) {
    route = next; yaw = undefined;
    const start = coursePose(route,0,height);
    for (const system of [map.people,map.riders,map.traffic]) system.setLevel(1,start.x,start.z);
  }
  use(suggested);
  // cam: { shot, orbit } (run-camera.js): the shot's name and the player's look round.
  function draw(run,dt,cam,shade,worn = 0,field = [],crowd = [],faceTime = 0) {
    const p = coursePose(route,run.distance,height);
    const heading = Math.atan2(-p.dx,-p.dz);
    const me = {x:p.x,z:p.z,h:Math.atan2(-p.dz,p.dx),v:run.speed};
    if (dt > 0) {
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      trains = stepStreet(map,Math.min(0.1,dt),elapsed+=Math.min(0.1,dt),me,map.traffic.cars);
    }
    runner.root.position.set(p.x,p.y+0.065,p.z);
    runner.root.rotation.y = heading;
    runner.pose(run.stride,run.speed,worn,detail ? faceTime : 0,detail ? sweatLevel(run) : 0);
    // The ghost keeps half a metre to the runner's right so the two never merge when level.
    ghost.root.visible = !!shade;
    if (shade) {
      const g = coursePose(route,shade.distance,height);
      ghost.root.position.set(g.x-g.dz*0.5,g.y+0.065,g.z+g.dx*0.5);
      ghost.root.rotation.y = Math.atan2(-g.dx,-g.dz);
      ghost.pose(shade.stride,shade.speed);
    }
    // Create the detailed rivals only when first seen.
    const { near, pack:visiblePack } = visibleField(field,crowd,run.distance,NEAR);
    field.forEach((r,i)=>{
      if (pack[i]) pack[i].root.visible = near.has(i);
      if (!near.has(i)) return;
      if (!pack[i]) { pack[i] = runnerModel(false,r.look,{ weave:false,skinDetail:false,footShadows:false }); scene.add(pack[i].root); }
      const m = pack[i];
      const g = coursePose(route,r.distance,height);
      m.root.position.set(g.x-g.dz*r.side,g.y+0.065,g.z+g.dx*r.side);
      m.root.rotation.y = Math.atan2(-g.dx,-g.dz);
      m.pose(r.stride,r.speed);
    });
    for (let i=field.length; i<pack.length; i++) pack[i].root.visible = false;
    // The pack, each `side` metres off the course line, facing along it.
    if (visiblePack.length) crowdView ??= raceFigures(scene,CROWD);
    crowdView?.sync(visiblePack.map(c=>{
      const g = coursePose(route,c.distance,height);
      return { ...c, x:g.x-g.dz*c.side, y:g.y+0.065, z:g.z+g.dx*c.side, heading:Math.atan2(-g.dx,-g.dz) };
    }));
    arrows(run.distance,run.goal);
    {
      const [x,z] = coursePoint(route,run.distance+3);
      const desired = Math.atan2(p.x-x,p.z-z);
      if (!run.distance || yaw === undefined) yaw = heading;
      const delta = desired-yaw;
      yaw += Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-5*dt));
      const dx = Math.sin(yaw), dz = Math.cos(yaw); // (dx, dz) points behind the runner, (dz, -dx) to the right
      const shot = orbited(lively(shotOf(cam.shot,innerHeight<500 ? 2 : innerHeight<710 ? 1 : 0),cam.shot,run.speed,run.stride,worn),cam.shot,cam.orbit);
      let [back,side,up] = shot.eye;
      const ox = dx*back+dz*side, oz = dz*back-dx*side, reach = Math.hypot(ox,oz);
      if (cam.shot !== 'top') for (let d=0.9; d<=reach; d+=0.2) { // pull in off walls and posts
        const a = p.x+ox*d/reach, b = p.z+oz*d/reach;
        if (map.inBuilding(a,b,1.8) || map.props.near(a,b,1.6,shot.pad ?? 0.2)) { const k = Math.max(0,d-0.25)/reach; back *= k; side *= k; break; }
      }
      camera.position.set(p.x+dx*back+dz*side,p.y+up-p.grade*back,p.z+dz*back-dx*side);
      const [ahead,at] = shot.at;
      camera.lookAt(p.x-dx*ahead,p.y+at+p.grade*ahead,p.z-dz*ahead);
      if (Math.abs(camera.fov-shot.fov) > 0.01) { camera.fov = shot.fov; camera.updateProjectionMatrix(); }
    }
    map.updateTrees(p.x,p.z); map.flow(dt); wallFilm.tick(dt); map.steam(dt,p.x,p.z,steamK,wind);
    map.trafficView.sync(map.traffic.cars,cars,camera.position); map.lightsView.sync(lamps);
    const eye = camera.position, level = c => map.trafficView.level(c) ?? height(c.x,c.z,c.y);
    map.lampLight(p.x,p.z,dt); if (lamps) map.reflectLamps(eye.x,eye.z);
    map.reflectTraffic(cars,()=>roadLights(map.traffic.cars,map.graph.signals,eye.x,eye.z,8,height));
    map.trafficBeams(beams,()=>headPools(map.traffic.cars,eye.x,eye.z,8,level));
    map.railView(trains,lamps); map.busView(map.buses.buses,lamps);
    map.figures.sync(map.people.people); map.riderFigures(map.riders.riders);
    sky.placeShadow(p.x,p.z);
    sky.update(dt,camera.position,camera.getWorldDirection(look));
    render();
  }
  function render() {
    if (fx) fx.render(); else renderer.render(scene,camera);
  }
  // The field and the street are stationary until the starting gun.
  function idle(seconds) {
    runner.pose(0,0,0,seconds);
    render();
  }
  return { suggested, name, draw, idle, use, weather, times:sky.TIMES,
    // The graphics: the tier drawn, the one Auto picks on this device, and whether only software drawing is there (Low).
    quality:{ name:Q.name, auto:QUALITY[autoQuality(device)].name, software }, terrain:terrain.active, fallback,
    // What the route planner draws and plans on: the walkways, building outlines and the pin.
    paths, blds:map.blds.map(b=>b.ring), pin, plan:(taps,loop)=>drawnCourse(paths,taps,loop),
    grade:d=>coursePose(route,d,height).grade,
    // What the runner's feet land on at a course distance: the way nearest the course there.
    footing:d=>{ const [x,z] = coursePoint(route,d), r = map.roadAt(x,z); return footing(r.any && r.ae < 2 ? r.any.r : null); },
    loop:tick=>startRenderLoop(renderer,tick,software) };
}
