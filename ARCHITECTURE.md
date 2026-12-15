# Architecture

Where the code is, and the rules every PR follows. CLAUDE.md has the detail on how each part works; this file says how
the parts may fit together.

## Decisions

- **No build step.** Plain HTML + native ES modules, libraries vendored under `vendor/<name>-<version>/` and loaded
  through the page's import map with SRI hashes. GitHub Pages serves the repo root as it is. No bundler, no
  TypeScript, no runtime CDN, no npm dependencies.
- **Assets are files in the repo.** Photo textures in `textures/` (CC0, each credited in `textures/README.md`), loaded
  by the module that uses them. Nothing third-party that isn't freely licensed.
- **Tests run on Node's built-in runner** (`node --test`, Node 22+), with no test dependencies. They cover pure code;
  rendering is checked in the browser. `.github/workflows/test.yml` runs `npm test` on every pull request and push to
  `main`.
- **The world is shared ground.** Map loading, the world builder, sky, traffic and people came from
  [sedan-drive](https://github.com/gcojocaru/sedan-drive) at 0.124.0. The map proxy (`proxy/`) is still deployed from
  there and serves this site too (same `gcojocaru.github.io` origin); `proxy/worker.js` is kept here so `osm-query.js`
  and its tests stay whole.

## Pages

| Page | Entry | What it is |
|---|---|---|
| `Places.html` | `map-picker.js` | Choose where to run: search, GPS, featured and recent places, or the training park |
| `Run.html` | `run-page.js` | City Run: a guided or self-drawn course on the place's paths and sidewalks, or the 400 m training park |
| `index.html` | `season-page.js` | The season, the game's home and start page (`Season.html` redirects here): the game day and today's session with the ways to go running, the goal race with a goal time and the plan to it, the training log, the calendar of real and training-park races over the next 24 weeks, races added from GPX files, the race log |
| `Runner.html` | `runner-page.js` | Make your runner: name, bib, age, height, starting level, running collections, a summary of the kit and the gear, on a turning 3D preview; the kit window (`kit-window.js`) chooses the shirt, shorts and cap, the gear window (`gear-window.js`) the shoes, watch and strap. the Season page opens it first while there is no runner |

Pages hold markup, CSS, the import map and one `<script type="module" src>`. All logic lives in modules at the repo
root, one copy each.

## Modules

| Module | Owns | May import |
|---|---|---|
| `run-page.js` | City Run page entry, inputs, results, course map, the choice of course and workout, the stored runner profile, the gear's wear and the game day (a finished run or a rest day ends it), today's session from the plan, muting the sound | `run-scene`, `run-planner`, `run-sound`, `run-course`, `training-sim`, `race-plan`, `workouts`, `runner-body`, `season`, `runner-card`, `gear`, `run-session`, `app-version`, `storage` |
| `season-page.js` | Season page entry: today's game day, today's session, going running and a rest day, the goal race with its goal time and plan, the training log (fitness, fatigue, form and load by day as an SVG chart, the latest runs), the race calendar, adding a race from a GPX file, the race log, simulated training | `training-sim`, `race-plan`, `season`, `races`, `runner-body`, `runner-card`, `gear`, `run-session`, `app-version`, `storage` |
| `runner-page.js` | Runner creation page entry: the form (with a summary of the gear) and the turning preview with full body, outfit and shoe views (its own small three.js scene) | `three`, `runner-model`, `run-session`, `runner-card`, `gear-window`, `kit-window`, `gear`, `app-version`, `storage` |
| `gear-window.js` | The gear window on `Runner.html` (`openGear(gear)` → the gear chosen or null; DOM only when called) and the gear's pictures (`shoeSvg(id, wear)`, `watchSvg(id, strap)`) | `gear` |
| `kit-window.js` | The kit window on `Runner.html`, like the gear window (`openKit(card)` → `{ shirt, shorts, cap }` or null; DOM only when called) and the kit's pictures (`shirtSvg`, `shortsSvg`, `capSvg`, `kitSvg(card)`, `kitText(card)`) | `runner-card` |
| `run-scene.js` | Region loading, street simulation, route markers, cameras and renderer | `three`, `map-data`, `area-tiles`, `terrain`, `region-build`, `world-kit`, `sky`, `cloud-layer`, `post-fx`, `quality`, `storage`, `run-park`, `run-course`, `runner-model` |
| `run-sound.js` | The run's sound in Web Audio, synthesised (audio only once `play(true)` is called): `runSound(muted)` → `{ play(on), mute(on), update(run, under) }` (footfalls on each step by `FOOT` surface, breathing by `breathing(effort)`, wind, the street's hum); `SOUND_KEY` | `run-session` |
| `run-planner.js` | The route planner overlay: tap points on the walkways to draw a course (DOM only when called) | `run-course` |
| `run-course.js` | Walking graph to a repeatable course or one drawn through tapped points, saved course lists, position, direction and grade, `footing(way)` (the surface underfoot) | `geom`, `traffic`, `road-layout` |
| `run-park.js` | Local park elements and elevation | `area-tiles`, `geom`, `terrain` |
| `workouts.js` | `WORKOUTS`, `workoutPlan(w)`, `stepAt`, `planEffort(plan, d)`, `target`, `newLog`, `logWorkout(log, plan, run, dt)`, `verdict(log, plan)`, `stepLabel`, `gauge(flat, goal)`, `GAUGE`, `planTime(plan, body)`: guided sessions at the run's efforts and how well they were followed | `run-session` |
| `training-sim.js` | `trained(profile, run, day, gear, place, workout)` (a finished run's load into the body, more in worn-out shoes: the run page's and the simulation's one copy), `simulateDay(state, base)` and `simulateDays(state, base, n)` (the plan's days run at once, on the flat at auto pace, trained and ended; stopping on race day), `SIM_PLACE` | `race-plan`, `workouts`, `run-session`, `runner-body`, `gear`, `season` |
| `race-plan.js` | `planned(d, race, fit)` (the plan's session on a day), `todays(d, race, fit, form, runs)` (today's, with a missed key session moved and the form applied), `planDays(from, to, today, race, fit, form, runs)` (the calendar, each day against what was run), `KEY`, `REST_FIT`, `sessionName`, `raceTime(body, metres)` (the best time the body can run now), `goalPace`, `readTime(text, metres)` (a goal time as typed) | `workouts`, `season` |
| `season.js` | `SEASON_KEY`, `RACES_KEY`, `DISTANCES`, `AHEAD`, game days (`newSeason`, `readSeason`, `endDay`, `dateDay`, `dayDate`, `weekday`, `dayLabel`), the calendar (`upcoming(day, added)`), the goal race (`entryCheck`, `enter`, `withdraw`, `daysTo`) and races added from GPX (`readAdded`, `addRace`, `dropRace`) | `races`, `gpx` |
| `races.js` | `RACES` (real races: dates of the next editions, distances, a course per distance, the source of the dates) and `PARK_RACES` (the training park's weekly and monthly races) | nothing |
| `gpx.js` | `parseGpx(text)`, `readTrack(text)` → `{ name, pts, length, bounds, loop }`, `simplify`, `metresBetween`, `trackLength`, `fitsDistance`: GPX tracks as courses, parsed as text | nothing |
| `runner-body.js` | `newProfile`, `readProfile(raw)`, `rest(profile, day)`, `addRun(profile, run, day, place)`, `bodyOf(profile, day, base)`, `form(profile, day)`, `dayOf(ms, offset)`, `history(profile, day, days)`, `PROFILE_KEY`: training load into fitness, fatigue and a trained body, and their past days | `run-session` |
| `run-session.js` | Runner physiology (critical speed and D′, hill cost, heart rate, cadence), effort, distance, time and splits, `runOut` (the rest of a run at once), `clock`, `pace` and `metres` (how both pages write them); the ghost (a best run's trace) and the gap to it; `strain`, how spent the runner looks | nothing |
| `runner-model.js` | Runner mesh and stride animation, dressed and sized by a look (`LOOK`, `runnerModel(ghost, look)` → `{ root, pose, dispose }`), and the see-through ghost runner | `three`, `world-kit`, `runner-stride`, `runner-head`, `runner-kit`, `runner-shoe` |
| `runner-kit.js` | `shoulder` blends clavicle motion and arm swing into the chest. `dress` shapes the fabric and wraps collection prints around tees, singlets and running shorts | `three`, `world-kit`, `runner-card` |
| `runner-shoe.js` | `shoeParts` builds each pair from the shared `OUTSOLE`, measured stack and drop, and model-specific profiles for foam, knit uppers and trim | `three`, `world-kit`, `runner-stride` |
| `runner-head.js` | `makeHead` creates the runner’s face, hair, cap and sunglasses, using mesh helpers supplied by the runner model | `three`, `world-kit` |
| `runner-stride.js` | `stridePose(phase, speed, scale, worn)` solves hip height, knee bend, rolling contact with the `OUTSOLE`, shoulder travel and arm timing for the preview, race and replay | `run-session` |
| `map-picker.js` | Place picker entry (`Places.html`): the map picker (search, GPS, featured and recent places, the training park); Preview run opens `Run.html` on the chosen point; the runner's card with a link to change it | `area-tiles`, `osm-query`, `places`, `runner-card`, `storage`, `app-version` |
| `gear.js` | The runner's gear: `SHOES` (real models, lab-measured), `WATCHES`, `readGear`, `wearShoes`, `newPair`, `addDistance`, `condition`, `economy`, `gearBody(body, gear)`, `loadShare(gear)`, `readout(gear)` (what the HUD can show), `hudText(gear)` (the same in a sentence), `shoeStats(id, km)` (a shoe's numbers as bars), `wristHr`, `shoeWear`, `gearLook(gear)` (shoe ID, colour, heel stack, drop, kind, wear and watch choice on the 3D runner), `GEAR_KEY` | nothing |
| `runner-card.js` | The runner you make: `loadCard(stored)` (v3 with v2 and v1 fallbacks), `readCard`, `editCard`, `FIXED` (a saved runner keeps its name, height, skin and starting level), `newCard`, `shuffleCard`, `LEVELS` and `cardBody(card)` (the starting body, shaped like `RUNNER`), `lookOf(card)` (for `runnerModel`), `COLLECTIONS`, `chooseCollection`, `kitPrint`, the colour and style lists, `CARD_KEY` | nothing |
| `region-build.js` | `buildRegion(world, data, region, terrain, { Q, say, corner, frustum })` → `buildWorld()`'s map plus `graph`, `lightsView`, `props`, `traffic`, `trafficView`, `walks`, `people`, `figures`, `steam`, `railNet`, `railView`, `buses`, `busView`, `riders`, `riderFigures`. `stepStreet()` advances street traffic with the runner as the player | `world`, `geom`, `traffic`, `traffic-cars`, `traffic-lights`, `pedestrians`, `pedestrian-figures`, `street-furniture`, `street-steam`, `rail-traffic`, `rail-cars`, `buses`, `road-layout`, `trolleybus`, `trolley-mesh`, `cyclists`, `cyclist-figures`, `kerb-parking`, `far-shadow`, three |
| `app-version.js` | Show the current release on both pages | nothing |
| `storage.js` | `stored(key)` (parsed JSON, else the text, else null), `keep(key, value)`, `storedKeys(prefix)` and `forget(key)`: localStorage that never throws, for every page | nothing |
| `fleet.js` | `FLEET` (each body style's shape, side windows, roof sign and `share` of the traffic), `fleetType(n)` → the style for a car's number | nothing |
| `traffic-cars.js` | `trafficCars(scene, max, glowTex, height)` → `sync(cars, lit)`, `level(car)` (the height a car was last drawn at): instanced car bodies posed from `traffic.js` cars (a car's `y` is the level it's on, its `color` its own paint; its body style from `fleetType`) | `car-ground`, `world-kit`, `traffic-models`, `fleet`, three |
| `traffic-lights.js` | `trafficLights(scene, signals, glowTex)` → `sync(lit)`: the signal heads in `graph.signals`, showing their `state`, and the pedestrian signals their `walk` | three |
| `pedestrian-figures.js` | `pedestrianFigures(scene, max)` → `sync(people)`: instanced figures posed from `pedestrians.js` people; `SKIN`, `SHIRT`, `PANTS`, `HAIR` (the colour sets the cyclists share) | `world-kit`, three |
| `pedestrians.js` | `walkGraph(roads, paths, junctions, { armBack, roadAt, crossings })` → `{ nodes, edges }` (crossings marked `zebra` make zebras), `createPedestrians(walks, { rand, max, radius, half, seen, seats })` → `people`, `setMood`, `crossing`, `held` (the zebras traffic stops for), `ranZebra(held, ax, az, bx, bz)`, `step(dt, player, cars, signals)`, `hit`, `bump`, `clear`, `setLevel`; `PEOPLE`, `crowdFor(kind, hour)`, `SIDEWALK`, `CROSSWALK` | `road-layout`, `geom` |
| `traffic.js` | `laneGraph(roads, junctions, half, signals, lines)` → lanes, nodes, `signals` (light heads), `signs` (the stop and give-way lines, for the buses), `stops` (the stop lines; `lines`: `roadRules().lines`, which set each lane's `sign`) and `armBack(road, i, direction)` (how far each junction's stop lines stand back), `lightAt(signal, t)`, `walkLeft(ctrl, t)`, `GAP` (the gap in the main road's traffic that one giving way waits for), `ranRed(signals, ax, az, bx, bz, stop)` (`stop(state)`: which lights count, red by default) and `ranStop(stops, ax, az, bx, bz, halted)` (re-exported from `traffic-signs`), `roadLights(cars, signals, x, z, n, height)` (the lights traffic shows in a wet road), `headPools(cars, x, z, n, level)`, `POOL_REACH` (the pools their headlights throw on the road), `routeTo(graph, x, z, h, tx, tz)` (the way by road to a stop), `turn(E, k, F, kF)` (lane connector) and `nearestOn(L, x, z)`, `createTraffic(graph, { rand, max, seen })` → `step(dt, player, others)`, `hit`, `clear`, `setLevel`; `carAt(cars, x, z, h)`; `signalOf(c)` (indicators); `LEVELS` | `road-layout`, `traffic-signs`, `geom` |
| `sky.js` | `createSky(renderer, scene, lat, { shadow, drops, farShadow, post }, now, height)` (`post`: the page draws with post-processing: clearer air, a bluer distance, darker nights between the lamps) → `TIMES`, `sunAt`, `set(h, forceNight, weather, snow, city)` (city: the night sky's glow), `update(dt, cameraPosition, look)`, `placeShadow(x, z)`, `refreshShadow()` (redraw the far shadow): sun, sky, moving clouds, lights, the near and far shadows, fog, exposure, rain and snow; `set()`'s `post` carries the sun (`light`) and its share of the light (`direct`) | `atmosphere`, `cloud-layer`, `far-shadow`, `canyon-shade`, `world-kit`, `geom`, three |
| `atmosphere.js` | `airRange(elevation, night, haze)` → `{ near, far }`, `installAir(chunks, clear)` installs the fog shader once (`clear`: the thinner haze of clear air, `CLEAR_AIR`, on Medium and High) | nothing |
| `window-glass.js` | `windowGlass()` → `{ uniforms, begin, finish }` tracks cube faces for one region, `applyGlass(shader, glass)` shades the glass mask | nothing |
| `cloud-layer.js` | `cloudReady`, `drawClouds(ctx, sun, cover, haze, shadow, bright)` → `{ image, alpha, at }` or null: the cloud photo tinted for the light | nothing |
| `far-shadow.js` | `farShadow(renderer, scene, sun, { r, map })` → `{ light, fit, place, due, update }` or null: the far sun shadow, drawn when due from `FAR_LAYER` only; `staticShadows(group)` puts a region's still shadow casters on that layer (not those with `userData.nearOnly`); patches the light chunk so the sun blends near and far maps; `FAR_LAYER`, `BLEND`, `STEP` | three |
| `world.js` | `buildWorld(elements, lat0, lon0, scene, say, terrain, { lampLights, facadeDepth, aniso, roadReflections, planting, streetDensity, facadeParts })` → meshes plus lookups, the manholes (`manholes`) and rails (`rails`) (`roadAt`, `areaAt`, `inBuilding`), lamps (`setLamps`, `lamps`), `busStops` and `reservePole(x,z)`, lit windows (`wallMat`, `frontMat`), mapped traffic signals and crossings (`signalPts`, `crossPts`), the stop and give-way lines (`stopLines`), wet and snowy surfaces (`setGround(wet, snow)`, `reflectLamps(x, z)`, `reflectTraffic(on, pick)`). One builder function per feature, called in order (the roads' in `world-roads`, the walls', trees' and lamps' in `world-street`); the area tag table; `TYPE_LABEL` re-exported | `ground-detail`, `canyon-shade`, `terrain-surface`, `street-covers`, `cover-mesh`, `buildings`, `building-fronts`, `shopfronts`, `world-kit`, `geom`, `road-layout`, `sign-layout`, `sign-mesh`, `road-signs`, `street-furniture`, `public-spaces`, `furniture-mesh`, `roadside-trees`, `tree-kinds`, `planting`, `planting-mesh`, `utility-mesh`, `tunnel-mesh`, `ad-mesh`, `world-roads`, `world-street`, three |
| `road-paint.js` | `busOffsets`, `busMarks`, `stopBays`, `cycleCrossings`, `clearCrossings` | `geom`, `traffic`, `road-layout` |
| `world-roads.js` | `layRoads`, `roadLookup` (`roadAt`, `onDrive`, `onOther`, `nearRail`), `paintCrossings`, `layRailways`, `isBridge`, `TYPE_LABEL`: the road and path tag tables and the roads' builders for `buildWorld()` | `road-surfaces`, `road-paint`, `geom`, `world-kit`, `road-layout`, `road-signs`, `road-tunnels`, `curb-block`, `kerb-parking` |
| `world-street.js` | `buildWalls`, `plantTrees`, `streetLamps`, `signClearance`, `camPosts`: walls, trees, street lamps, room for signs and the chase camera's posts, for `buildWorld()` | `geom`, `world-kit`, `lamp-posts`, `tree-kinds`, `world-roads`, `osm-query`, three |
| `street-furniture.js` | Place parked cars, furnishings and café terraces, provide the collision lookup, and `restSpots(objects)`: the seats and standing places people stop at; mapped fountains, statues, bins, post boxes, bike racks, bus shelters, advertising, Wallace fountains and flagpoles; returns `borders` from `pathSeats`, `pitches` from `area-props` and `reserve(object, halfLength, halfWidth)` for extra collision footprints | `geom`, `osm-query`, `area-props`, `kerb-parking`, `public-spaces` |
| `area-props.js` | `areaProps(polys, clear, add)` → pitches (`{ x, z, h, l, w, sport }`, the markings), placing goals, hoops, tennis nets, swings, slides, climbers, stalls, headstones and crosses through `add`; `sportOf(t)` | `geom` |
| `furniture-mesh.js` | Draw static parking and street furniture, area props and the pitches' line markings (`addFurniture(scene, objects, height, pitches)`) | `traffic-cars`, `world-kit`, three |
| `sign-layout.js` | Choose sign positions at named junctions and near mapped landmarks | `geom`, `osm-query` |
| `sign-mesh.js` | Draw street and landmark signs for the current area; `addRoadSigns(scene, signs, height, style)`: the traffic signs (group `road_signs`) | `road-signs`, `world-kit`, three |
| `ad-mesh.js` | `addStreetAds(scene, { objects, blds, civic, roadAt, country, seed }, height)` → `{ lit(on) }`: posters in poster boxes, on billboards, boards and Morris columns, painted gable ads and waving flags | `wall-ads`, `geom`, `world-kit`, three |
| `wall-ads.js` | `gableAds(blds, rnd)`, `civicFlags(blds, civic, roadAt, country)`, `flagCode`, `EU`: where painted ads and civic flags go | `geom` |
| `road-signs.js` | `roadRules(roads, junctions, { stops, signals, style })` → `{ signs, lines, arrows, controlled }`, `crossingSigns(points, roadAt)`, `placeSigns(signs, free, taken)`, `isZebra(tags)` (a crossing that gives people priority), `lineTris`, `arrowShape`, `turnLanes`, `speedOf`, `rankOf`, `signStyle`, `SIGN_H`: traffic signs and the lines and arrows painted with them | `road-layout` |
| `traffic-signs.js` | `tagSpeed(r, dir)` (a street's limit for traffic going `dir`, m/s, or null), `signRules(edges, lines)` (the lanes into a junction that stop or give way; → every line, with its `kind`), `ranRed`, `ranStop`, `HALT` | `geom` |
| `road-layout.js` | `streetProfile` chooses lane counts and widths, `pathLayer` the walking surface and `cityCountry` the local fallback. `outsideJunctions(road, margin)` splits marking sections. `junctionGuides(junctions)` gives paint segments. `prepareRoads(roads, side)` → lanes per road, junction arms and corners, spawn segments; `laneSpawn`, `mappedStops`, `drivingSide`, `countryCode`, `nodeKey`; `signalled(junctions, signals)`, `MAIN`: which junctions have traffic lights | nothing |
| `road-surfaces.js` | Maps a road’s surface tag to its material layer (grip, rolling resistance and sound are kept from the driving game). Used by the world builder | nothing |
| `curb-block.js` | Fit a mapped block between junctions to ground-level footprints and return the road layout, sidewalk profiles and preview pose; `planKerbs` (the raised kerbs of every other street with sidewalks) and `cornerKerbs(corners, crossings, paths)` for curved sections. `kerbRise(blocks)` → `(x, z)` (how far they raise the ground) | `road-layout`, `geom` |
| `street-covers.js` | `planCovers(roads, rand)` → `{ manholes, drains }` (`[x, z, angle]`): covers across the lanes and grates in the gutters, outside junctions | `geom` |
| `cover-mesh.js` | `addCovers(scene, covers, height, wear, y)`: instanced manhole covers and drain grates from one canvas atlas (group `street_covers`) | `world-kit`, three |
| `curb-mesh.js` | Draw the fitted curbs, sidewalk panels, gutters and tactile paving (`addCurbBlock`), and every street's kerbs, one mesh per tile (`addKerbs`, group `kerbs`), in one `kerbMaterial` | `geom`, `world-kit`, three |
| `buildings.js` | `buildingFootprints(polys, country, clocks, latitude)` (with `church-towers.js`'s towers among the parts, `roofs` and `nave`), `buildBuildings(footprints, entranceNodes, roadAt, mkMesh, wear, height, country, depth, roads, shadeUniforms, businesses, aniso, rooftops, scene, pavement)` → `{ blds, inBuilding, frontMat, wallMat, shopLabels, nearParts, normals, yards, feet }` (`scene`: where the facade parts go, none without it; `nearParts(x, z, reach)`); building tag tables, `roofPlanes`, parapets and eaves, mansards and party walls, shopfronts, the facade material; `photoTex(key, aniso)`, `photoNormal(key, aniso)`: a photo surface and its bump map for uv in metres (the ground in `world.js`; walls and roofs share colour photos in `surfaceArray` and a compact RG8 normal array on Medium and High); `litUniforms` (how many windows are lit at the hour) and `wallFilm` (rain retained across region changes) | `world-kit`, `geom`, `building-fronts`, `building-relief`, `entrances`, `window-glass`, `weather`, `church-fronts`, `church-towers`, `shopfronts`, `shopfront-mesh`, `facade-parts`, `facade-mesh`, three |
| `entrances.js` | `displayFrames` lays out shop trim. `doorBays` and `entranceParts` fit the threshold, step run and trim to the wall and street | nothing |
| `public-spaces.js` | `avenueTrees` adds seasonal rows where clear. `pathSeats` registers benches and bins and returns planting positions. `publicWay` excludes elevated, indoor and restricted paths | `geom`, `tree-kinds` |
| `planting.js` | `planPlanting(hedges, polys, lookups, limit)` places low foliage clear of paths. `planLandscape(trees, plants, lookups, limit)` → `{ pits, grass }` | `geom`, `public-spaces` |
| `planting-mesh.js` | `addPlanting(scene, plants, height, wear, reach, season)` batches plants and grates and returns the nearby tile updater | `geom`, `world-kit`, `roadside-trees`, three |
| `building-relief.js` | `RELIEF`, `packNormals`, `applyRelief` for the wall and roof shaders | `building-fronts` |
| `facade-parts.js` | `coolingRate(tags, latitude)`, `facadeParts({ cooling, drainage, fronts, ring, k, party, U, style, region, y0, v0, top, floorH, rnd })` → `{ boxes, rails }`: what stands out from a building's outer walls (sills, ledges, balcony slabs, panel-block parapets, shutters, window heads, gutters, downpipes and railings), on its window bays and pitched roof edges; `SILL`, `SLAB`, `RAIL`, `PANEL`; `facadePlan(style, region, top, v0, rnd)` (what a building has, decided once), `weathering(plan, cap, age)`, `buildingAge(t, rnd)`, `WEATHER_PATTERN`, `WEATHER_CAP`: how its walls weather, for the facade shader | `building-fronts` |
| `facade-mesh.js` | `facadeInstances(tile)` → `{ feet, add(parts, wall, region, lift), build(scene, surf, wallFilm) → near(x, z, reach) }`: the facade parts as instanced boxes and railing panels per square (groups `facade_parts`, `facade_rails`), with shared concrete and rain shading on balcony parapets | `geom`, `world-kit`, `building-fronts`, `facade-parts`, three |
| `shopfronts.js` | Ground-floor business classification, regional labels, footprint matching, commercial footprints and selection of a street-facing door | `geom` |
| `shopfront-mesh.js` | Draw one named or category sign above each matched door | `shopfronts`, `world-kit`, `geom`, three |
| `world-kit.js` | three.js and tag helpers shared by `world.js`, `buildings.js`, the run page, `traffic-cars` and `pedestrian-figures`: `fillPoly`/`eachTri`, `makeTex`, `speckle`, `num`, `tagColor`, `matColor`, `blobTex(inner, a)` (contact-shadow texture), `carContact()` (underbody and tyre shadow geometry and material), `weatherLook(shadeUniforms, roadReflections)` → `{ wear, set(wet, snow, wind), tick(dt), lamps, lit, follow, moving, beams }` (`beams`: traffic's headlight pools on the road), `ripple(material)` (moving water), `flowUniforms`/`SWAY_GLSL` (trees in the wind), `detectSoftwareGl()`, `startRenderLoop()` | `geom`, three |
| `map-data.js` | `loadArea(region, status)`, `haveTiles`, `fetchTiles(region)`: the squares round the place, from IndexedDB → `area-fetch` (racing the proxy's squares and one Overpass query, the simplified map when slow); returns `{ data, fallback, err, full, cacheReady }`. The page can render `data` immediately. Prefetch awaits `cacheReady`, which confirms all tiles are in IndexedDB. A simplified map exposes that promise as `full`. | `osm-query`, `area-tiles`, `area-fetch` |
| `weather.js` | `weatherNow(lat, lon, fetch)` → `{ kind, label, amount, temp, offset, snowDepth?, recent?, wind? }`, `weatherOf(code)`, `WEATHERS`, `groundOf(w)` → `{ wet, snow, grip }`, `windOf(w)`, `wallRain()` → `{ value, set(w, ground), tick(dt) }`, `solarHour(ms, lon)` | nothing |
| `street-steam.js` | `streetSteam(group, manholes, height, n)` → `update(dt, x, z, k, wind)`: manhole steam | `weather-fx`, three |
| `weather-fx.js` | `dirtStep`, `DIRT`, `beamHaze`, `steamOf`, `steams`, `steamFrom` | nothing |
| `rail-cars.js` | `railCarsView(group, lines, height, kinds, name)` → `sync(cars, lit)`: trams, trains and (with `{ bus: BUS, trolleybus: BUS }`) buses on screen, a driver's cab on each end car (the last turned round) | `rail-traffic`, `transit-models`, three |
| `transit-models.js` | `transitModel(kind, k, cab)` → geometries `{ body, trim, glass, head, tail, sign }` (a part null when the kind has none) for a tram, train or bus car of `k`'s size, with a driver's end at +x when `cab`; `interiorTexture()`, `signTexture()`, `destinationTexture(lines)` | `traffic-models`, `world-kit`, three |
| `trolleybus.js` | `trolleyLines(graph, stops, country)`, `GAUGE`, `contactWire(line, lamps, height, reserve)`, `contactAt(wire, s)` | `geom`, `traffic` |
| `trolley-mesh.js` | `trolleyView(world, lines, wires, lamps, height, reserve)` → update collectors from the bus positions | `trolleybus`, `buses`, three |
| `buses.js` | `BUS`, `busRoutes(elements, region, half)`, `busLines(routes, graph, most)`, `createBuses(lines, { seen, every, signs })` → `{ buses, step(dt, player, cars, signals, people, traffic) }` | `area-tiles`, `traffic`, `geom` |
| `cyclists.js` | `RIDERS`, `RIDE` (the bike's and rider's measurements), `pedalLeg(phase, s)` (a leg from the hip to the pedal), `cycleNet(lanes, paths, side)`, `createCyclists(net, { rand, max, radius, seen })` → `riders`, `crossing`, `step(dt, player, signals, cars)`, `setLevel(level, x, z)`, `hit`, `bump`, `clear` | `traffic`, `geom` |
| `cyclist-figures.js` | `cyclistFigures(scene, max, height)` → `sync(riders)`: instanced bikes and riders | `cyclists`, `pedestrian-figures`, three |
| `rail-traffic.js` | `KINDS`, `kindOf`, `railLines(rails)`, `railCars(lines, t)`, `railBodies(cars)`, `railHit(cars, x, z)`, `nearer(car, ax, az, bx, bz)`, `carEnd(car, cars)` (1 the leading car, -1 the last, 0 between) | `geom` |
| `road-tunnels.js` | `roadTunnels(roads, over, ground, built)` → `{ drop, segs, low(x, z), cut(half, n) }`, `isTunnel`, `GRADE`, `DEPTH`, `CLEAR`, `ROOF` | `geom`, `bridge-decks` |
| `tunnel-mesh.js` | `addTunnels(scene, tunnels, ground)`: group `road_tunnels` | `road-tunnels`, three |
| `post-fx.js` | `reversedDepthOk(q)` (can the page use a reversed float depth buffer), `postFx(renderer, scene, camera, q)` → `render`, `setSize`, `look({ night, low, cover, sun, rain, wet, light, direct })` (sun shafts and glare, rain on the lens, wet roads, what the ambient occlusion spares), `speed(v)` (the speed blur), `target` (or null) | `screen-depth`, `screen-ao`, `wet-roads`, three, three addons |
| `wet-roads.js` | `wetRoads(renderer, camera, hdr, output, steps)` → `{ look(wet), render() }` traces wet road pixels before bloom and blends them in the output pass | `screen-depth`, three, three addons |
| `screen-depth.js` | `VERT`, `DEPTH` GLSL for position and normal reconstruction from reversed float depth | — |
| `screen-ao.js` | `screenAo(renderer, camera, depth, { samples })` → `{ render(), setSize(w, h), output(pass), look(light, direct) }`: half-resolution ambient occlusion from a reversed float depth texture, blurred by depth, multiplied in by the Output pass it patches; `AO_R`, `AO_FAR` | `screen-depth`, three, three addons |
| `quality.js` | `QUALITY` (with each tier's `streetDensity`, `farShadow`, `ao` and `facadeParts`), `autoQuality`, `pickQuality`, `pixelRatio`, `dynamicRes`, `frameVerdict` | nothing |
| `lamp-posts.js` | `lampKind(tags)`, `mappedLamps(pts, roads, ok)`, `nearLamp(lamps)`, `LAMP_H`, `NEAR`: the map's street lamps as `streetLamps()` draws them | `geom` |
| `kerb-parking.js` | `parkingSides(tags)`, `bikeSides(tags, one, side)`, `widenForParking(roads, footprints, side)` (sets `road.bike` and `road.park`, may widen `road.hw`), `kerbRows(roads, avoid, add, max)`, `bikeMarks(roads)`, `bikeLanes(roads)` (the bike lanes' middle lines, the way they're ridden), `PARK`, `BIKE`: parking strips and painted bike lanes along the kerbs, the cars in them and the bike symbols | `geom` |
| `tree-kinds.js` | `treeShape(tags, lat)`, `leafSeason(lat, date)`, `treeAt(x, z, shape, season, fallback)`, `TREE_H`: a tree's model, size, crown and season from its tags | nothing |
| `building-fronts.js` | Facade styles, wall atlas, floor and bay layouts, entrances, `apartmentSlab`, `STAIR_DOOR` and `loadingBay` | `church-fronts`, `geom` |
| `church-fronts.js` | `churchPortal(faces, style)`, `churchCell(ctx, size, color, tower, upper, lit)`, `clockHands(hour, out)` | nothing |
| `utility-mesh.js` | `addUtilities(scene, roads, controlled, look, limit)` draws tiles and returns camera obstacles | `utilities`, `geom`, three |
| `utilities.js` | `planUtilities(roads, controlled, look, limit)` → `{poles, cabinets, spans, posts}` and `wirePoint(a,b,offset,t)` | `geom` |
| `church-towers.js` | `isChurch(t)`, `isBellTower(t, parent)`, `roofFor(t, parent, country, capped, id)` → the roof the map leaves out (`{ shape, k, material, tower }`), `churchTower(outer, t)` → `{ ring, top, nave }`, `churchTowers(bPolys, hidden, parentOutline, country, inner)` → `{ roofs, towers, nave }` | `geom` |
| `rooftops.js` | `roofClutter(roof)` → boxes `{ kind, x, z, y, w, d, h, a }`: chimney stacks along party walls and through pitched roofs, pots, AC units, vents, housings, aerials | `geom` |
| `ground-detail.js` | `groundDetail({ blds, trees, plants, lamps, objects, feet, roads }, density)` → `{ n, data, follow(x, z) }`. RGBA samples over ±`DETAIL_HALF` metres. Returns a new origin on a refresh, otherwise null. | `geom` |
| `canyon-shade.js` | `shadeGrid(blds, half, n)`: the canyon shade grid from building footprints and heights; `builtUp(blds, half)` (0–1, for the city's night glow and sound); `directShare(sun, hemi, env)`, `aoKeep(direct, sunlit, ao)`: the sun's share of the light and what small-scale occlusion leaves | nothing |
| `terrain.js` | `loadTerrain(lat, lon, …, extent)`, `terrainGrid`: Mapzen Terrarium tiles decoded into a centre-relative height grid (a flat surface when they fail) | nothing |
| `terrain-surface.js` | Fit mapped surfaces to the triangles of the terrain grid | `geom` |
| `bridge-decks.js` | Grade the approaches and banks of bridges over water; decks over land as a second level (`dryDecks`, `onLevel`, which also takes a tunnel's floor) | `geom` |
| `bridge-mesh.js` | The bridges' deck structure, piers and railings | `geom`, three |
| `water-levels.js` | Estimate a shared level for adjoining water polygons | nothing |
| `car-ground.js` | Wheelbase grade and cross-slope for traffic cars | nothing |
| `roadside-trees.js` | Instanced broadleaf, fir and bare trees, swaying in the wind | `geom`, `world-kit`, three |
| `traffic-models.js` | The traffic fleet's body shapes (`fleet.js` styles) as geometry | `fleet`, `world-kit`, three |
| `geom.js` | Pure geometry on plain arrays (`ribbon`, `obb`, `clipHalf`, `offsetRing`, `joinRings`, `seaPolys`, `trimLine`, `pointAt`, …). Triangulating polygons needs three.js, so `fillPoly` is in `world-kit.js` | nothing |
| `area-fetch.js` | `fetchArea(lat, lon, opts)` → `{ first, full }`: racing download through a passed-in `fetch` | `osm-query`, `vector-fallback` |
| `places.js` | `FEATURED`, `readRecent`, `addRecent`, `surprise` | nothing |
| `area-tiles.js` | `tileX`, `tileY`, `tileBounds`, `validTile`, `boxAround`, `tilesIn`, `boundsOf`, `extentOf`, `splitTiles`, `mergeTiles`, `clipTo`: the map's grid of squares; `regionAround(lat, lon)` → `{ lat, lon, half, tiles }`, `toLocal`, `toLatLon`: the region a run happens in | nothing |
| `osm-query.js` | Query (a place's, a box's), cache keys (a place's, a square's), grid, servers, proxy address | nothing |
| `vector-fallback.js` | Vector tiles → Overpass-shaped elements (and the country, `COUNTRY_LOOKUP`); `fetchSkyline(lat, lon, radius, fetch)`: far building outlines and heights | `osm-query`, `road-layout` |
| `proxy/worker.js` | Caching proxy: `/tile` (a square), `/area` (a place) | `osm-query`, `area-tiles` |

Dependencies point down the table only. Page entries are the only modules that touch the page's DOM at import time.
`geom.js`, `church-fronts.js`, `utilities.js`, `road-signs.js`, `entrances.js`, `public-spaces.js`, `planting.js`, `facade-parts.js`, `church-towers.js`, `weather-fx.js`, `rail-traffic.js`, `buses.js`, `trolleybus.js`, `road-paint.js`, `cyclists.js`, `road-tunnels.js`, `wall-ads.js`, `area-tiles.js`, `area-props.js`, `tree-kinds.js`, `kerb-parking.js`, `lamp-posts.js`, `canyon-shade.js`, `rooftops.js`, `curb-block.js`, `fleet.js`, `street-covers.js`, `road-layout.js`, `traffic.js`, `traffic-signs.js`, `pedestrians.js`, `run-course.js`, `training-sim.js`, `race-plan.js`, `workouts.js`, `runner-body.js`, `season.js`, `races.js`, `gpx.js`, `run-session.js`, `runner-card.js`, `runner-stride.js`, `gear.js`, `run-park.js`, `quality.js`, `area-fetch.js`, `places.js`, `osm-query.js`, `vector-fallback.js` and `weather.js` stay importable in Node: no three, no DOM, no storage, and network only through a passed-in `fetch`.

`courses/` is data: the real races' GPX courses that `races.js` names, served as files like `textures/`.
`tools/route-courses.mjs` is a development tool that traces them (run by hand with Node, never by a page); it may use
the network, through `vector-fallback.js` with Node's `fetch`, and imports `vector-fallback`, `gpx` and `season`.

Tests live in `test/*.test.js` and run with `npm test`. Tests build their own fixtures (the vector-fallback test
encodes its own tile) and never touch the network. `test/pages.test.js` checks every `integrity` hash against its file
in `vendor/`.

## Rules for every PR

1. **One copy.** Never paste code from one module into another. Code two places need goes in a module both import.
   Where they need slightly different behaviour, pass the difference in (an argument, a callback); don't fork the code.
2. **Respect the dependency table.** No upward imports, no new DOM or three.js use in the Node-importable modules, no
   network or storage calls outside `app-version.js` (local package metadata), `map-data.js`, `terrain.js`
   (Terrarium tiles), `vector-fallback.js`, `buildings.js` (its own photo textures in `textures/`), `storage.js`
   (localStorage), the proxy and the page entries.
3. **New logic goes in its module, not in a page.** A new world feature is its own function in `world.js` (or
   `world-roads.js` / `world-street.js`) that `buildWorld()` calls. No inline `<script type="module">` logic in pages.
4. **Map data enters through the elements contract.** A new map source converts its data into Overpass-shaped
   `elements` (nodes with `lat`/`lon`, ways with `geometry`, relations with `members`), as `run-park.js` does. The world
   builder never branches on where data came from; the `fallback` flag only drives the on-screen note.
5. **Query changes ship together.** Changing `overpassQuery` means bumping `CACHE_V` and redeploying the Worker in the
   same release.
6. **Stored data is versioned.** localStorage keys and IndexedDB entries carry a version (`-v1`, `osm15:`); changing
   their shape bumps it. New keys are added to the list in CLAUDE.md.
7. **Names are API.** Mesh, group and material names are looked up by other code. Grep before renaming.
8. **Pure logic gets a test.** A PR that adds or changes logic in a Node-importable module adds or updates a
   `node --test` test. `npm test` passes before merge.
9. **Size is a signal.** A module growing past ~600 lines or a function past ~150 gets split along a seam in its own
   refactor PR, not grown further.
10. **Refactors and features are separate PRs.** A refactor PR changes no behaviour, says so in its description, and
    is checked by running in the training park and on a real place.
11. **No new dependencies.** A library is vendored as an exact version with its licence and added to the import map
    with its hash (the pages test checks them). Prefer the platform and code already here.
12. **Docs move with the code.** A PR that changes the module layout, a contract or a storage key updates this file
    and CLAUDE.md in the same PR.
