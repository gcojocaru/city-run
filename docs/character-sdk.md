# Character creation SDK

Version 0.4.0. Use the version 1 appearance document for editable characters, the Three.js
adapter for a live model or a GLB snapshot for a static asset in a different engine.

## Try the studio

From the source repository, run `npm run build:sdk`. Serve the resulting `sdk-dist/` folder
over HTTP, for example with `python3 -m http.server 8080` inside that folder. Open
`http://localhost:8080/Character.html`. All assets are local. The source checkout also
serves the demo at `/Character.html` with `npm run dev`.

Drag to turn the character. Select a section to change the camera framing or use **Portrait**
and **Full body**. The expression menu beside the movement controls offers **Natural**,
**Smile** and **Focused**. Save JSON for later appearance edits. Export GLB captures the
selected pose, including the expression.
In City Run, **Profile → Open in Character Studio** copies the current appearance into a
new tab using a URL fragment. This leaves out identity, bib, race stats, sponsor graphics,
watch and shoe performance data. Edits in the studio never write back to a game save.

## Use in another project

Copy the SDK folder into your application. Native browser modules need an import map for
`three` and, for GLB export, `three/addons/exporters/GLTFExporter.js`. See `Character.html`
for the exact paths and integrity hashes. Adjust paths relative to your HTML document.
Use one instance of Three.js 0.184.0 in the SDK and your game. For package-based projects
install the local directory with `npm install ./sdk-dist three@0.184.0`. The four public
entry points correspond to these files.

| Local file | Package import | Requires |
| --- | --- | --- |
| character.js | character-creation-sdk | JavaScript only, also works in Node |
| character-editor.js | character-creation-sdk/editor | Browser DOM |
| character-three.js | character-creation-sdk/three | Browser canvas and Three.js |
| character-glb.js | character-creation-sdk/glb | Same as the model, plus Three's GLTFExporter |

### Appearance

`shape.definition` ranges from −100 for softer contours to +100 for more pronounced muscle
definition. It changes the waist, rib cage, arms and legs together. Omitted values default
to 0, including on earlier version 1 documents. The updated geometry and resting pose apply
to existing characters too.

```js
import { readCharacter, updateCharacter, serializeCharacter, parseCharacter } from './character.js';

const base = readCharacter({ height:182, face:{ preset:'oval' }, hairStyle:'curls' });
const edited = updateCharacter(base,{ shape:{ definition:45 }, face:{ jaw:15 }, shirt:'#165764' });
const json = serializeCharacter(edited);
const restored = parseCharacter(json);
```

`readCharacter()` gives a complete default document. A plain input object can supply a
subset. Unknown fields are discarded, bad choices fall back to defaults and numeric
controls are rounded and clamped. `updateCharacter` preserves sibling values. Passing a
face preset resets its sliders to that preset before applying any supplied overrides.
These functions return independent copies. `parseCharacter` requires a JSON object with
`version: 1`. Missing and unsupported versions throw. Keep game state in a separate record.

| Field | Values |
| --- | --- |
| version | 1 |
| height, build | 145–210 cm, lean / classic / broad |
| shape | Seven proportion adjustments and definition. See SHAPE_LIMITS for each range |
| face | preset from FACE_PRESETS plus twelve sliders from FACE_GROUPS, −100 to 100 |
| complexion | pores, freckles, lines and shine, each 0–100. COMPLEXIONS holds presets |
| skin, hair, shirt, shorts, shoes | Six-digit hex colours with leading # |
| iris, hairStyle, beard, bodyHair | Keys of IRIS, and choices in HAIR_STYLES, BEARDS and BODY_HAIR |
| beardColour | Hex colour or match to follow hair |
| top, cap, shades | tee / singlet, boolean, boolean |

### Live model and optional controls

```js
import { createCharacter } from './character-three.js';
import { mountEditor } from './character-editor.js';

// scene, settingsPanel and render are owned by the host.
const actor = createCharacter(restored,{ detail:true,shadows:false });
scene.add(actor.root);
const panel = mountEditor(settingsPanel,{
  value:actor.value,
  onChange:actor.setAppearance,
  onSectionChange:section=>console.log(section)
});

function tick(deltaSeconds,speed) {
  actor.advance(deltaSeconds,{ speed });
  render();
}

function teardown() {
  panel.dispose();
  actor.dispose();
}
```

Supply scene lights. One world unit is one metre, Y is up and local forward is −Z.
Place and rotate the stable `root` group. Attach host objects directly to it. Internal
meshes can change on rebuild. The default detailed model uses 48 samples per limb ring,
a 168-segment head and animated expressions. Each detailed hand shares a continuous
surface with its forearm. Speed and arm swing drive the grip automatically. Shoulder
movement, lower rib expansion and muscle tension follow the pose and require no extra input.
The hand anchors stay at the wrists. The fingers have no independent controls.

`detail:false` uses swept fingers, 24 samples per limb ring,
an 80-segment head, simplified cloth, skin and hair, and a fixed expression with painted blinks.
`shadows:true` adds contact planes. The game owns camera, renderer, clock and movement.

`pose({ seconds, speed, phase, fatigue, moisture })` takes elapsed seconds, speed in m/s
(0–10), optional stride cycles and optional 0–1 fatigue and sweat. Zero speed is idle.
At constant speed phase follows time. Use `advance(deltaSeconds,{ speed, fatigue, moisture })`
for changing speeds. It carries the stride forward and keeps omitted values from the last
frame. `actor.motion` returns a snapshot you can restore with `actor.pose(snapshot)`.
Pass zero seconds to `pose` to suppress idle motion and blinks. Built-in motion covers
idle and running. The rig does not retarget arbitrary animations.

#### Facial movement

On detailed characters, both `pose` and `advance` take two optional numbers from 0 to 1.
`smile` raises the cheeks and lip corners. `focus` draws the brows together and narrows
the eyes. Omit `focus` on an absolute pose to let pace and fatigue set the tension.
Passing `focus:0` relaxes the brow even at speed. A smile softens automatic tension.
`advance` keeps omitted values. Pass `focus:undefined` to restore automatic control.

```js
actor.pose({ seconds:1.2, smile:0.75, focus:0.1 });
actor.advance(1/60, { speed:3, smile:0.4, focus:undefined });
```

These controls travel with `actor.motion` and stay out of the appearance JSON.
To animate a transition, vary the weights over time. No mesh rebuild is needed.

#### Attachments

Attach game objects to `actor.anchors.head`, `.chest`, `.hips`, `.leftHand` or
`.rightHand`. The head origin is at eye level, the hands start at the wrists, and
chest and hips follow the spine and pelvis. Anchor groups follow the pose and keep
their local offsets and children through a rebuild. The host owns prop resources
and is responsible for disposing them. Prop meshes are excluded from exports.

```js
actor.anchors.rightHand.add(lantern);
lantern.position.set(0,-0.065,-0.02);
actor.update({ build:'broad' }); // The lantern stays attached.
```

Use `actor.update(patch)` for edits or `actor.setAppearance(value)` for replacement.
Face, complexion and height edits reuse the current meshes. Other edits rebuild the
model and release the old resources. Both controls and model expose a snapshot through
`.value`. `panel.setValue(value)` refreshes the controls without firing `onChange`.
The panel uses Shadow DOM and inherits `--character-accent` and `--character-text`.
Dispose both when leaving the scene. No SDK module reads game storage or owns a render loop.

### Static mesh in another engine

```js
import { exportCharacterGLB } from './character-glb.js';

const bytes = await exportCharacterGLB(actor.value,{ speed:4,phase:0.32 });
const file = new Blob([bytes],{ type:'model/gltf-binary' });
```

Import the resulting GLB with your engine's glTF 2.0 importer. Pass `actor.motion` as the second argument to capture the current pose.
The exporter bakes the
selected pose in local space with textures and vertex colours. It omits the host transform,
shadow planes, skeleton, motion clips and custom shader effects such as sweat and hair
coverage. Keep the JSON for editing. Other engines need their own adapter for live changes.
The current model offers a human body with athletic clothes.

The vendored Three.js files include their MIT licence. The anatomical contour samples and hand meshes
derive from [MakeHuman hm08](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data)
and are CC0 1.0, credited to Manuel Bastioni, Data Collection AB, Joel Palmius and Jonas Hauquier.
