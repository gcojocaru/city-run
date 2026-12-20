# Runner anatomy

The player, nearby rivals and ghost share a Three.js rig. The torso, sleeves and arms use one skeleton.
Each leg has its own skeleton driven by the same stride solver. The distant pack uses instanced parts.

## Sculpt source and licence

The contours in `runner-sculpt.js` and hand data in `runner-palm.js` derive from the [MakeHuman hm08 mesh and adult shape targets](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data).
The headers of all four source files record their September 2020 release under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Credits go to Manuel Bastioni, Data Collection AB,
Joel Palmius and Jonas Hauquier. The derived samples are also available under CC0 1.0.

The extractor uses these paths under `makehuman/data` at revision `a8bc2d54ff0ac92e78ff71431b1023eda42bf482`.

- `3dobjs/base.obj`
- `targets/macrodetails/caucasian-male-young.target`
- `targets/macrodetails/universal-male-young-maxmuscle-averageweight.target`
- `targets/macrodetails/universal-male-young-averagemuscle-minweight.target`

From the City Run root, regenerate both checked-in modules with
`node tools/runner-sculpt.mjs /path/to/makehuman/data`. The game only loads the local samples.

## Fit and motion

The tool combines the adult reference shape with a 76/24 blend of the two muscle and weight targets.
It subdivides the surface once, locates the joint centres from the mesh helpers and takes sections across
the limbs and trunk. Each row starts with its height in millimetres relative to the elbow, knee or hip.
The remaining entries give radii in tenths of a millimetre at 7.5 degree intervals. The reference
has 91 leg levels, 59 arm levels and 33 half-trunk levels. The extra levels are sampled directly
from the source. The trunk uses bilateral symmetry. All three builds share the same samples.

The detailed body uses 48 rays per limb ring and a 96-segment shirt. For the lighter mesh, alternate
rows and rays are skipped, preserving the earlier 15 degree spacing and joint landmarks. Arm skin,
shoulder rings, muscle offsets and bone weights share one radial count within each detail level.

### Custom proportions

The Body tab stores seven percentage adjustments in the card's optional `shape` field. They are
relative to the selected build. Older cards start with zero adjustments. Height scales the entire
model. Editing these values leaves the training profile and race physiology unchanged.

Shoulder width moves the upper arm joints and shoulder blades. Hip width changes the spacing used
by the stride solver, the shirt hem and the shorts. The arms swing wider when needed to clear the
hips. The chest and waist blend between the collar and hem before the bib is fitted. Arm and leg
size changes taper out before the wrist, elbow, knee and ankle. The shorts keep a common centre
seam above the inseam even when the thighs and hips change in opposite directions.

The eighth adjustment, `definition`, ranges from −100 to 100. Lower values soften the
muscle boundaries and fill the flanks and abdomen. Higher values raise the chest, arm and
leg contours. The shirt follows paired pectoral and shoulder blade contours with a dip at
the sternum and spine. The overlay tapers out at the collar and waistband. Older cards
through v7 load at zero definition and keep their existing proportions.

### Spine and shoulders

`runner-rig.js` binds the upper body in hip space before the creator applies the runner's height.
The pelvis takes its tilt and turn from the stride. The lumbar joint and rib cage split the remaining
rotation to reach the intended chest pose. The neck and head counter this turn to keep the gaze ahead.
Only the rib cage expands with each breath. The shirt hem and the top of the shorts turn with the
pelvis, and the cuffs follow the thighs. Both bibs attach to the ribs between the waist and shoulder
regions of the shirt.

Each clavicle pivots at the sternum. The shoulder blade slides around the back as the arm reaches
forward. The straps and sleeves blend between these bones and the ribs. With a singlet, the deltoid
and upper arm share one ring of vertices and one set of normals.

### Face and eyes

The Face tab stores a preset name and twelve signed values in `face` on the runner card.
The sliders run from −100 to +100 relative to Classic. A preset supplies the starting values,
so a saved edit can still be reset to its starting face. The separate `iris` field selects the eye
colour. Older cards retain the original Classic face and brown eyes.

`sculptFace` reshapes the skin, eye surfaces and lid rims from their neutral coordinates. The
influence of each feature tapers off near adjacent features, the scalp and the ears. Texture
coordinates stay fixed to the mesh. The editor recomputes skin normals and joins the seam
after a slider change. Effort adds a relative displacement on top of the edited shape.

The head uses millimetres from eye level. The sculpt uses positive Y up and the canvas uses positive Y down.
The detailed face uses 168 columns with closely spaced rows around the eyes and under the nose and brings columns closer to the
centre of the face there. The nostrils recess up and back under the wings. The texture
uses the original skin coordinates so the shadows stay attached as the nostrils flare.

On high detail the exposed eyes and tapered lashes share one mesh and material. The lashes attach
to the edited edges of the eyes and turn down on a blink. The lid rims sample the face texture and
blend into the socket. The upper lash strip starts on the lid edge. Both lids meet on the
same curve at full closure. The small fold at the inner corner flattens as the lids meet.

The editor and detailed player in a real-time run use elapsed seconds for blinks. Blinks
are less frequent at running speed. The upper lid closes quickly, stays shut for 20 ms
and reopens more slowly. Reduced motion and fast-forward keep the eyes open.

The iris fades into the white of the eye at the outer edge of the dark ring. Vertex colours
shade the eye near the corners and under the moving lids.
The iris projects from head coordinates so it stays fixed as the eye narrows. The corneal normals
catch scene lights independently of the iris colour. At rest a small texture offset moves the gaze
of both eyes together without repainting the texture. A zero time keeps the gaze centred.

On high detail the brightest directional light sets the pupil radius. The shader samples
the fixed pupil texture at a different radius, stretching the iris fibres to meet it.
The outer ring stays fixed. The reflected view direction samples the sky colour of
the hemisphere light. A second pair of coordinates (`lidCoord`) runs from inner to outer
corner and from lower to upper lid. It anchors the pink inner fold and the narrow sky
reflection above the lower lid as the iris moves. The lash strip uses its own part of
the texture.

### Comparing edits

Compare shows the face from the start of the editing session on the left and the current
face on the right. Drag the divider or focus it and use the arrow keys. The two runners
use the same camera, pose, stride and time. Clothing, haircut and skin tone match across
the divider. Saving always uses the current edits, even with the original fully visible.

Undo and redo apply to face shape, complexion, eye colour and facial hair. The editor
keeps up to 50 steps in memory and groups each slider drag into one. Use Ctrl or Command
with Z to undo and add Shift to redo. Leaving Face closes Compare and preserves the
history until the editor closes.

### Facial motion

Three relative targets share the detailed face topology. Breathing opens the mouth. Smiling draws
the corners up and back, lifts the cheek pads and raises the lower eyelids. Focus draws the brows
inward and narrows the eye openings. The two lids still converge on the same line during a blink.
Automatic focus follows pace and fatigue independently of the breathing cycle.

On high detail the face mesh has two coincident edges between the mouth corners. The lip colour
and both edges follow the same curve. The effort blend shape rotates the chin and lower lip
back and down around a pivot below the ears, lifts the upper lip and cheeks and widens the nostrils.

The mouth lining shares the position, breath and smile displacements of every vertex on both edges.
A face edit refits the lining and the upper teeth to the new mouth width and height. The teeth
stay fixed during a breath. The interior is hidden when the lips meet, and the simplified face
uses only the painted lips.

### Hair and facial hair

The v8 card stores facial hair in `beard`, its colour in `beardColour` and body hair in
`bodyHair`. Older cards retain their saved styles and default to matching the hair colour.
The Face and Look sections share one set of facial hair controls. Changing a face preset
preserves these choices.
A cylindrical set of coordinates wraps whiskers around the jaw, avoiding the stretching at
the temples that a frontal projection produces. The mask follows the face through slider
edits, blinks and effort. The moustache, goatee, trimmed and full beards also displace the
resting surface. Both copies of the UV seam sample the same displacement. Near the bottom
of the chin all copies of the final vertex converge on a single point.

On high detail a single mesh carries stubble or longer whiskers. Root counts depend on the
area of each triangle on the unwrapped face, so the closely spaced rows at the lips do not
produce extra hair. Each root uses fixed barycentric coordinates on a face triangle. Slider
changes reposition the roots. The same weights interpolate the triangle’s breath and smile displacements
so the whiskers follow the moving jaw. Each strand moves as a unit, keeping its local normals.

Stubble uses one triangle per hair. Longer whiskers have three tapered sections and share
the directional lighting used by the scalp. The texture and mesh use the same growth pattern
and limit the length of the moustache near the lip opening. The trimmed and full beards
and goatee darken the neck according to the width and length of the style. Shadow remains
a texture at every detail level.

Buzz uses a short layer of hair with a fine grain. Fade and Curls blend from a clipped
texture at the sides into longer locks at the crown. On high detail curls follow the scalp
in local tangent planes. Each curl has a tapered central lock with finer strands that
separate along its edges. Caps suppress the raised curls and loose strands.

On high detail the face and scalp sample the same hairline in head coordinates. A soft
contact shadow fades out below the roots. Its width depends on how far the style hangs
over the forehead and temples. Shaved heads skip this shadow.

For styles longer than a buzz cut, the detailed mesh stores a direction along each strand
in three signed bytes per vertex. The direction follows lines of constant texture U and
averages the adjacent triangles. A narrow highlight and a wider tinted sheen respond to
each light in view space. The shader samples the existing hair grain and the new strands
share the scalp draw call.

On high detail the forearms, upper arms, thighs and calves share a repeating hair texture.
Two vertical projections sample the resting limb positions. The UV channels store an offset
and a local coverage weight. Hair thins towards the inner arms, wrists, knees and ankles.
Lower detail skips limb hair and loose scalp strands but keeps the selected facial hair.

The scalp mesh includes tapered strands that follow the hairline. Their tips blend towards the selected
skin tone. Low detail and rivals use a simpler scalp and painted eyes. The ghost and runners wearing
sunglasses skip the eye mesh.

The ears share a sculpt in millimetres. The outer rim rolls over a groove and the inner
ridge forks around the upper hollow. Skin colour darkens in the recesses. Joining the normals
across the sphere seam keeps highlights continuous on both sides of the head.

The sunglasses use two meshes. The frame follows the upper and lower edges of the shield,
with nose pads behind the cutout and curved arms reaching behind the ears. The shield curves
horizontally and vertically. Its analytic normals keep reflections smooth across the changing
row spacing at the bridge. The lens shader approximates sky and ground from the reflected
view direction and uses scene lighting for highlights. It needs no environment capture.

### Skin and lighting

The v8 card stores `pores`, `freckles`, `lines` and `shine` in `complexion` as integers from
0 to 100. Older runners start with Natural. Changing these controls preserves the saved
skin tone, face shape and athletic performance. Face → Skin renders a close-up of the same
runner for each preset. The 1.6× zoom follows the selected feature. The light switch and
zoom affect only the preview.

On high detail, a cached 768 × 1024 image stores pores in red, fine lines in green and
freckles in blue. The shader combines pore depth and creases with sweat to perturb the
surface normal. `setComplexion` changes four shader inputs without rebuilding the head
or redrawing the textures. Low detail and the ghost skip this map.

The face roughness map holds grain, roughness, sweat and pigment variation in its red, green, blue
and alpha channels respectively.
The alpha channel of this surface map has no effect on opacity.

The direct light response softens the boundary between light and shade, spreading red farther than
blue. On high detail, backlighting also gives the ears a warm tint. This approximates scattering
using the incident light after shadowing. Body texture coordinates come from the resting mesh so
pigment and roughness stay in place when the joints bend.

The race uses accumulated training load and time above 85% of top speed to drive a single sweat
value shared by the face and body. The response is a visual approximation. It grows with effort
and stays constant while paused. A new run starts dry. In the creator, the motion selector previews
the effect immediately. The blue channel of the face map places sweat on the forehead, nose,
temples and cheekbones. Changing the amount adjusts highlights without repainting the texture.

### Arms

The arm sections use the elbow as their origin. A bind matrix places them in hip space. The tip of
the elbow rolls at half the bend angle. Two helper bones share a depth axis on the inside of the fold.
The clavicles lift slightly on inhalation. The front and rear of the exposed deltoid contract in
opposite phases of the arm swing. Elbow flexion, extension and grip drive separate muscle shapes.

On high detail, `tools/hand-sculpt.mjs` cuts the reference mesh along a 20-vertex wrist loop.
It poses the phalanges from the source joint centres, smoothing the weights along the surface
to keep neighbouring fingers independent. Positions for three levels of grip share the same
1,609 vertices and winding. The renderer mirrors the surface and bridges the loop to the 48
forearm samples. The wrist carries the hand while the watch stays on the forearm.
Small models keep the swept palm and individual fingers.

### Legs

Each leg binds in knee space. The stride solver sets the thigh and shin angles. The patella follows their
bisector, and two corrective bones carry the fold on the back of the knee. On high detail, separate
shapes tense the quadriceps at landing, the calves near push-off and the hamstrings in late swing.
At deep flexion these shapes fade into a corrective pose that compresses the calf and hamstrings.
Small models retain a single combined contraction and the same corrective pose. The ankle ring stays centred
on the solved ankle. The model approximates external anatomy for animation and uses the game's fixed segment
lengths. Changing the reference mesh or stride limits warrants checking all builds at peak heel lift.

## Running kit

With fabric detail enabled, the shirt blends between two diagonal fold shapes according to the turn
of the chest relative to the pelvis. The front and back panels beneath the bibs stay fixed to the ribs.
The lower ribs and abdomen expand around those panels on inhalation.
Each sleeve compresses on the side facing the arm swing. The renderer calculates the normals for each
shape before splitting the texture seam so the duplicate vertices retain the same lighting and motion.

The hem uses the steady response of a damped spring to the hips' vertical motion, twice per stride.
The 6.2 Hz natural frequency and 0.48 damping ratio are visual tuning choices. There is up to 12 mm
of vertical travel from this response. The shorts use the same timing for their loose edges and gather
with the angle of the thigh. The waistband, lining and centre seams keep their original fit.

These fitted deformations model local movement without simulating collisions. They depend only on
the requested pose, so a replay or a jump in preview time needs no previous frame. Rivals, ghosts and
low detail skip the extra fold shapes.
