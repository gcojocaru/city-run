# City Run

Run real streets in the browser. Pick any spot on a world map and City Run builds it in 3D from OpenStreetMap
(streets, buildings, parks, water, hills, traffic and people), then lays out a running course on its paths and
sidewalks.

| Page | What it does |
|---|---|
| `index.html` | **Start here: your season.** Today's session from your plan, the goal race, the training log and the race calendar, with **Run in the park** and **Choose a place**. A new player makes a runner first. |
| `Places.html` | Choose where to run: search a place, tap the map or use your GPS, or pick a featured city, then **Preview run**. |
| [`Character.html`](Character.html) | Open the standalone [character creation SDK](docs/character-sdk.md) demo. Save an editable JSON file or export a posed GLB for another engine. |
| `Runner.html` | Create or edit your runner. Drag to turn the preview and try Stand, Jog or Sprint. |
| `Run.html` | The run: a guided course near the chosen point, or the 400 m training park when opened with no place. |

No build step, no dependencies to install: plain HTML + ES modules. three.js 0.184.0 and Leaflet 1.9.4 are served from
`vendor/` (copies of the published files, checked with SRI hashes), so the game needs no CDN.

City Run started as the running mode of the driving game [sedan-drive](https://github.com/gcojocaru/sedan-drive) and
became its own project at 0.124.0. See what comes next in the [running backlog](docs/running-backlog.md).

## Run it

ES modules don't load over `file://`, so serve the folder:

```bash
npm run dev        # http://localhost:5173  (node server.js, no install needed; PORT=3000 npm run dev for another port)
```

`npm test` runs the tests (`node --test`, Node 22+).

## How to play

Pick a place and choose **Preview run**. The game looks for a connected loop near your pin and uses an out-and-back
course if there is none. If the area has too few paths, choose a different spot. **Run in the training park** opens a
400 m loop that needs no map download.

Choose 100 m, 400 m, 1 km or 5 km. The runner follows the course and repeats it as needed. Control effort with the
buttons or **1–4** (**W**/**S** or the arrows step it up and down). Hold **Shift** to sprint. Hills slow you down and
cost stamina; run out and you drop to a walk-jog until you recover, so switch to **Easy** in time. **Space** starts,
pauses or resumes, and **C** switches between the chase and top views. Your browser keeps a personal best for each
course and distance, with your kilometre splits.

## What gets built from the map

- **Elevation** from Mapzen Terrain Tiles: roads, paths and the course follow the hills, and the HUD shows the grade.
- **Streets** at their tagged width with sidewalks, kerbs, lane markings, crossings, signs, street lamps, bridges and tunnels.
- **Buildings** from footprints and height tags, with roof shapes, facades by region and style, shopfronts, churches and monuments.
- **Ground**: parks, forests, plazas, water and the sea, trees, hedges, benches, café terraces and playgrounds.
- **Traffic, buses, trams, trolleybuses, cyclists and pedestrians** go about their day around you and keep clear of the runner.

## External services

- Map tiles (the picker): OpenStreetMap, Esri World Imagery (satellite toggle)
- Geocoding: Nominatim. Searches run on submit and are cached in the browser, at most one request a second; a clicked spot is named once, when you press Preview run.
- Map data: the shared map proxy (deployed from sedan-drive) and Overpass servers, raced; each browser keeps the squares it loaded in IndexedDB. When every server refuses, the place is built from [OpenFreeMap](https://openfreemap.org)'s vector tiles, which is simpler and says so on screen.
- Elevation: Mapzen Terrain Tiles (Terrarium).

These are free community services with usage policies that count all of a site's players together.

## Deploy

It's a static site. GitHub Pages can publish the repo root from `main` (Settings → Pages → Deploy from a branch:
`main`, `/ (root)`). Any other static host works too: `npm run build` copies just the site files into `dist/`
(`npm run preview` builds and serves it on :5174).

## Release version

Both pages show the version from `package.json`. Use `npm version patch --no-git-tag-version` for a fix, or `minor`
for a feature. Every pull request bumps the version and adds its entry at the top of [CHANGELOG.md](CHANGELOG.md).

## Files

ARCHITECTURE.md lists every module and what it may import; CLAUDE.md explains how each part works.
