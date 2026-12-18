# Runner anatomy

The runner uses a hybrid rig. The leg meshes use Three.js skeletal skinning. The arms still use the elbow and
wrist solver so the existing watch, fingers and shoulder seams move together. The shirt follows the sampled trunk
between the hem and the armholes. Each bib follows its own side of the shirt.

## Sculpt source and licence

The contours in `runner-sculpt.js` derive from the [MakeHuman hm08 mesh and adult shape targets](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data).
The headers of all four source files record their September 2020 release under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Credits go to Manuel Bastioni, Data Collection AB,
Joel Palmius and Jonas Hauquier. The derived samples are also available under CC0 1.0.

The extractor uses these paths under `makehuman/data` at revision `a8bc2d54ff0ac92e78ff71431b1023eda42bf482`.

- `3dobjs/base.obj`
- `targets/macrodetails/caucasian-male-young.target`
- `targets/macrodetails/universal-male-young-maxmuscle-averageweight.target`
- `targets/macrodetails/universal-male-young-averagemuscle-minweight.target`

From the City Run root, regenerate the checked-in module with
`node tools/runner-sculpt.mjs /path/to/makehuman/data`. The game only loads the local samples.

## Fit and motion

The tool combines the adult reference shape with a 76/24 blend of the two muscle and weight targets.
It subdivides the surface once, locates the joint centres from the mesh helpers and takes sections across
the limbs and trunk. Each row starts with its height in millimetres relative to the elbow, knee or hip.
The remaining entries give radii in tenths of a millimetre at 15 degree intervals. The trunk uses bilateral
symmetry. All three builds use this same reference with different girths and muscle contours.

Each leg binds in knee space. The stride solver sets the thigh and shin angles. The patella follows their
bisector, and two corrective bones carry the fold on the back of the knee. Two blend shapes add muscle
definition during support and compress the calf and hamstrings at deep flexion. The ankle ring stays centred
on the solved ankle. The model approximates external anatomy for animation and uses the game's fixed segment
lengths. Changing the reference mesh or stride limits warrants checking all builds at peak heel lift.
