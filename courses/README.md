# Race courses

The real races' courses (`races.js`), one GPX track per race and distance, named `<race id>-<distance>.gpx`.

None of these races' courses is mapped in OpenStreetMap as a route, and organisers' own GPX files can't be
redistributed, so each course is **traced along OpenStreetMap's streets from the organiser's published description**
(the streets in order, the turnarounds, the start and the finish) by `tools/route-courses.mjs`, from `plan.json`:

- `legs`: `[street, [lat, lon], 'at'?]`: run along that street (any of its names, split by `|`; `*` for any street or
  path) to where it meets the next leg's street nearest the point, or to the street's nearest point with `'at'`
  (a turnaround, the start, the finish). Each leg is the shortest way that keeps to its street.
- `laps`: how many times the legs are run (Chișinău's 10.5 km lap: two for the half, four for the marathon).
- `desc`, `source`: what the course was traced from, written into the GPX.

The streets come from the OpenFreeMap vector tiles round the course (OpenMapTiles, data © OpenStreetMap
contributors, ODbL), so the GPX files carry the ODbL notice.

Every course is within 3% of its distance (the test checks it), and the order of the streets follows the published
course, but turns and small loops can differ from the real line: these are game courses, not certified ones.
Chișinău's 10 km turns on bd. Dacia short of the 10.5 km lap's turn to make 10 km. The Berlin Marathon matches the
organiser's kilometre list (Marchstraße km 3, Strausberger Platz km 12, Gneisenaustraße km 19, Breitenbachplatz km 27,
Potsdamer Straße km 38) within a few hundred metres. Rome, Barcelona, Valencia and Amsterdam follow fewer published
details and are the roughest.

To change a course, edit `plan.json` and run (Node 22, network to tiles.openfreemap.org and nominatim.openstreetmap.org):

    NODE_USE_ENV_PROXY=1 node tools/route-courses.mjs <course id> …

`STREETS=1` prints each leg's length and where it ends; `CACHE=<dir>` keeps the downloaded streets between runs.
