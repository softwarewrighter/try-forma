# try-forma

### [Live demo: softwarewrighter.github.io/try-forma](https://softwarewrighter.github.io/try-forma/)

[Forma models](https://softwarewrighter.github.io/try-forma/) |
[X_eTaL models](https://softwarewrighter.github.io/try-forma/xetal.html) |
[Animation](https://softwarewrighter.github.io/try-forma/anim.html) (the
goblin follows your pointer and reaches where you click, answered by X_eTaL
running in the page as WebAssembly)

[<img src="docs/images/live-anim.png" width="720" alt="The live animation page: the goblin on castle_coast's wall walk reaching for a clicked point, with the controls and the status of X_eTaL running in the page as WebAssembly">](https://softwarewrighter.github.io/try-forma/anim.html)

Experiments with [Forma](https://github.com/wrong-nebula/forma), a small
pure-Rust headless 3D modeling engine for AI agents. Forma reads a short
declarative pipe language (`Forma-Pipe`: `box(...) | bevel(...) | cut(...)`),
builds watertight solid meshes in milliseconds, and exports `.glb`, `.step`,
`.3mf`, `.stl` and `.obj`. It also renders a 4-view PNG preview and a
dimensioned SVG blueprint, with no GPU needed.

This repo holds a set of small models that each show a different group of
Forma features. See [`docs/plan.md`](docs/plan.md) for the demo plan.

Most models are written as [X_eTaL](https://github.com/softwarewrighter/X_eTaL)
programs that compute the geometry as arrays and print Forma-Pipe
([live](https://softwarewrighter.github.io/try-forma/xetal.html)):

```
models/xetal/<name>.xtl --xetal run--> models/gen/<name>.forma --forma eval --strict--> out/files/<name>.glb .png .svg
  (xtl/*.xtl libraries,                  (committed, generated)                         out/*.html, published to www/
   sibling X_eTaL repos)
```

- **Pages** (in [`www/`](www/)): `index.html` for the hand-written Forma
  models, `xetal.html` for the X_eTaL ones (program, generated Forma-Pipe,
  render, blueprint, 3D), `anim.html` for the rigs in motion.
- **Build and check:** `scripts/build.sh` builds everything into `out/`,
  `scripts/check.sh` is the gate (all models `--strict`, glTF validation,
  page tests, X_eTaL doc tests), `scripts/publish.py` copies what changed to
  `www/`. See [Build and publish](#build-and-publish).
- **What it found:** what X_eTaL made easier and harder, and the Forma
  limitations met: [`docs/plan.md`, "Wrap-up"](docs/plan.md#wrap-up-what-the-saga-found-step-18).
  A native `forma` extension for X_eTaL-extensions, so a program can check
  its own solids, is proposed in [`docs/forma-extension.md`](docs/forma-extension.md);
  the asks, one file per repository: [`docs/xetal-extensions-asks.md`](docs/xetal-extensions-asks.md),
  [`docs/xetal-graphics-asks.md`](docs/xetal-graphics-asks.md).

[<img src="docs/images/live-xetal.png" width="720" alt="The live X_eTaL models page: a contents list of the model groups, group tabs, and the ring card with its X_eTaL program beside Forma's four-view render">](https://softwarewrighter.github.io/try-forma/xetal.html)

## Models

| Model | Script | Preview |
|---|---|---|
| Mounting flange | [`models/flange.forma`](models/flange.forma) | <img src="www/files/flange.png" width="200"> |
| Spur gear pair | [`models/gears.forma`](models/gears.forma) | <img src="www/files/gears.png" width="200"> |
| Coffee mug | [`models/mug.forma`](models/mug.forma) | <img src="www/files/mug.png" width="200"> |
| Toy rocket | [`models/rocket.forma`](models/rocket.forma) | <img src="www/files/rocket.png" width="200"> |
| Side table | [`models/table.forma`](models/table.forma) | <img src="www/files/table.png" width="200"> |
| Hex bolt | [`models/bolt.forma`](models/bolt.forma) | <img src="www/files/bolt.png" width="200"> |
| 5-DOF robot arm | [`models/robot_arm.forma`](models/robot_arm.forma) | <img src="www/files/robot_arm.png" width="200"> |
| Lazy-susan turntable | [`models/turntable.forma`](models/turntable.forma) | <img src="www/files/turntable.png" width="200"> |
| Pick-and-place soldering machine | [`models/pick_and_place.forma`](models/pick_and_place.forma) | <img src="www/files/pick_and_place.png" width="200"> |
| Goblin | [`models/goblin.forma`](models/goblin.forma) | <img src="www/files/goblin.png" width="200"> |
| Elf | [`models/elf.forma`](models/elf.forma) | <img src="www/files/elf.png" width="200"> |
| Dwarf | [`models/dwarf.forma`](models/dwarf.forma) | <img src="www/files/dwarf.png" width="200"> |
| Orc | [`models/orc.forma`](models/orc.forma) | <img src="www/files/orc.png" width="200"> |
| Troll | [`models/troll.forma`](models/troll.forma) | <img src="www/files/troll.png" width="200"> |

Each model builds to `out/files/<name>.glb`, `.png` and `.svg`; the published
copies are in [`www/files/`](www/files/) (see [Build and publish](#build-and-publish)).
The characters are built from unions of ellipsoids and capsules, each material
a separate named part (skin, clothes, eyes, weapon).

## X_eTaL: Forma.xtl

[`xtl/Forma.xtl`](xtl/Forma.xtl) is an [X_eTaL](https://github.com/softwarewrighter/X_eTaL)
library that writes Forma-Pipe for you, so a model can be computed with array
programming instead of typed by hand. A shape is its call as text, an operation
is a pipe line, and a part is a shape joined with its operations by `c_at`:

```
"f:" u_se< "Forma"
plate := "plate" f:p_art (f:b_ox 4 2 0.4) c_at ("vertical" f:b_evel 0.2) c_at "steel" f:m_at 0.6 0.65 0.7
n := (f:s_cript e_nclose plate) []N_PUT "plate.forma"
```

Numbers are written with at most three decimals and no float noise; points are
3-vectors and point lists 3 x N matrices (one column a point, as X_eTaL's
`Geometry3D` has them). Put `xtl/` on `XETAL_PATH` to import it:

```bash
XETAL_PATH=xtl xetal doc --test xtl/Forma.xtl                  # its 83 doc examples
XETAL_PATH=xtl xetal run xtl/tests/smoke.xtl smoke.forma      # every shape and operation
forma eval --strict --scene --render smoke.png smoke.forma
```

### X_eTaL models

Models can also be X_eTaL programs: `models/xetal/<name>.xtl` imports
`Forma.xtl` and writes its script to the path given as its first argument
(`written := script []N_PUT d_isclose f_irst []ARGS`).
`scripts/xetal-to-forma.sh` runs each one into `models/gen/<name>.forma`
(generated, committed, not to be edited), and `scripts/build.sh` runs it first,
then builds the generated scripts with the rest. The first is
[`models/xetal/ring.xtl`](models/xetal/ring.xtl): a ring fence whose posts and
caps are placed by one computed 3 x n matrix.

The array-geometry models show what whole-array programming makes short:

| Model | How X_eTaL computes it | Preview |
|---|---|---|
| [`staircase`](models/xetal/staircase.xtl) | every step's angle and height from one index vector; the handrail is a finer helix | <img src="www/files/staircase.png" width="160"> |
| [`vase`](models/xetal/vase.xtl) | a hollow profile r(z) as one array expression, revolved; a fluted vase lofted through twisting star sections | <img src="www/files/vase.png" width="160"> |
| [`truss_bridge`](models/xetal/truss_bridge.xtl) | each truss is one zigzag path: point j on the top chord when j is even | <img src="www/files/truss_bridge.png" width="160"> |
| [`geodesic_dome`](models/xetal/geodesic_dome.xtl) | an icosahedron subdivided twice (`h:s_ubdivide^2`), edges found from an outer-product distance matrix: 250 struts, 91 hubs | <img src="www/files/geodesic_dome.png" width="160"> |

<img src="www/files/ring.png" width="200">

The castles stand on generated terrain. [`xtl/Castle.xtl`](xtl/Castle.xtl) holds
the reusable pieces (a crenellated wall between two points, a gate wall with an
arch, round and square towers, conical roofs, and terrain: a height field as a
Forma sheet with skirts), so the two castles differ only in their ground
function and layout data:

| Model | Preview |
|---|---|
| [`castle_coast`](models/xetal/castle_coast.xtl): a castle holding a headland of broken cliffs, with sea stacks, a stair down the crag to a landing stage, and translucent sea | <img src="www/files/castle_coast.png" width="220"> |
| [`castle_plains`](models/xetal/castle_plains.xtl): a concentric castle on a low rise in rolling hills, ten roofed towers on the outer ring, an inner bailey, a keep with turrets, a road winding up to the gate, and 144 trees | <img src="www/files/castle_plains.png" width="220"> |

### Rigs: models ready to animate

A rig-ready model is built at its rest pose with each moving part separate, in
the glTF group of the joint that carries it (`f:g_roup`, Forma's `group()`: the
groups nest like the joints, so the GLB's node tree is the joint tree). Beside
its script the program writes a joint table, `models/gen/<name>.joints.json`
([`xtl/Rig.xtl`](xtl/Rig.xtl)): each joint's parent, group, pivot, axis,
limits and rest angle, and the parts it carries. A player turns a joint by
rotating its group about the axis through the pivot. The table's frame is the
model's (z up); the GLB is y up, `(x, y, z) -> (x, z, -y)`, in meters
(`glbScale`).

| Model | Joints | Preview |
|---|---|---|
| [`robot_arm_rig`](models/xetal/robot_arm_rig.xtl) ([table](models/gen/robot_arm_rig.joints.json)) | waist, shoulder, elbow, wrist pitch, wrist roll | <img src="www/files/robot_arm_rig.png" width="160"> |
| [`goblin_rig`](models/xetal/goblin_rig.xtl) ([table](models/gen/goblin_rig.joints.json)) | spine, neck, head; shoulders, elbows, hips, knees, ankles (the capsule ends are the pivots, so the pivots are the skeleton) | <img src="www/files/goblin_rig.png" width="160"> |

Each table is written twice from the same arrays (`r:r_ig`): JSON for players,
and X_eTaL notation, `<name>.joints.xtln`, which a program imports with exact
types (`"a:" d_ata< "robot_arm_rig.joints.xtln"`, then `a:pivots`, `a:axes`).

### Kinematics

[`xtl/Kinematics.xtl`](xtl/Kinematics.xtl) (alias `k:`, 41 doc examples) moves
the rigs: rotations about any axis (one 3 x 3, or n x 3 x 3 for n angles at
once), 4 x 4 transforms, forward kinematics of a joint table (`k:f_orward`:
every joint's world transform for a pose), closed-form two-bone inverse
kinematics in a plane (`k:t_woBone`, the arm) and in space toward a pole
(`k:r_each`, n limbs at once), two hinges on parallel axes turned toward a
target (`k:h_inges`, a shoulder and an elbow), look-at with limits (`k:l_ookAt`, n heads at
once) and a walk cycle (`k:w_alk`: hips, knees, ankles and shoulders as sines
of a phase vector). [`xtl/tests/kinematics.xtl`](xtl/tests/kinematics.xtl), in
the gate, checks it on the rigs' own tables: forward kinematics puts the
elbow, the wrist and a finger (after wrist pitch and roll) exactly where the
hand-written `robot_arm.forma` puts them at its pose; inverse kinematics
round-trips 400 planar targets, an arm target, 50 legs and the goblin's hand.

### Animation

`anim.html` plays the rigs in Three.js (r170, vendored in
[`vendor/three/`](vendor/three/) with its license; nothing is loaded from
another site):

- **The robot arm** runs through five keyframes, eased, baked a frame at a
  time by [`models/anim/arm_poses.xtl`](models/anim/arm_poses.xtl) into
  `models/gen/arm_poses.anim.json`. At the second keyframe (the pose of
  `robot_arm.forma`) the page checks that Three.js puts every joint where
  X_eTaL's forward kinematics does (to 0.0005 mm, the rounding of the file).
- **The goblin** patrols the seaward wall walk of `castle_coast`, baked by
  [`models/anim/goblin_patrol.xtl`](models/anim/goblin_patrol.xtl): the path
  comes from the castle's own layout data (`castle_coast.xtl` now writes
  `models/gen/castle_coast.walls.xtln`), its feet on the wall top, a walk cycle
  that closes the loop. Its head turns toward the pointer and its right hand
  reaches for a clicked point **live**: [`live/goblin.xtl`](live/goblin.xtl)
  runs in the page in X_eTaL's own interpreter compiled to WebAssembly
  ([`live/`](live/), 1.3 MB, starts in about 30 ms, answers in under half a
  millisecond).

The page needs WebGL and WebAssembly, so serve it (`basic-http-server -a
0.0.0.0:8765 www`). Its script is [`web/anim.js`](web/anim.js): each joint's group turns
about the joint's axis through its pivot, and the nested groups compose the
forward kinematics.

`tools/check-rigs.mjs` (in the gate) checks each table against itself (a tree
of joints, group paths, offsets, unit axes, limits) and against the GLB (each
group is a node chain, each carried part a mesh child of its group, every mesh
carried once, every pivot inside a part of the joint or its parent).

## X_eTaL-libraries

Three models use libraries from
[X_eTaL-libraries](https://github.com/softwarewrighter/X_eTaL-libraries),
a checkout beside this repository (`../X_eTaL-libraries`), at commit
98e174e (`LIBRARIES_COMMIT`; `scripts/xetal-to-forma.sh` notes a checkout
at another commit and still runs). A program imports one with `u_se<` and
an alias, as its own libraries (`"cs:" u_se< "Csv"`); X_eTaL finds it on
`XETAL_PATH`, which needs every `libs/<Name>/src` directory, since the
libraries import each other (Csv needs Strings, Lists and Parsing):

```bash
export XETAL_PATH="xtl:$(ls -d ../X_eTaL-libraries/libs/*/src | paste -sd: -)"
xetal run models/xetal/bar_chart.xtl models/gen/bar_chart.forma
```

`scripts/xetal-to-forma.sh` sets that path itself (`XETAL_LIBRARIES` names
another checkout).

| Model | Library | What it does with it | |
| ----- | ------- | -------------------- | - |
| [`bar_chart`](models/xetal/bar_chart.xtl) | Csv | reads [`castle_visitors.csv`](models/data/castle_visitors.csv) (made-up visitors a month to the two castles): two rows of bars, the months in block letters (`text3d`), a legend | <img src="www/files/bar_chart.png" width="160"> |
| [`bottle`](models/xetal/bottle.xtl) | Polynomials | the shoulder is a smoothstep polynomial (its slope at both ends checked 0 with the derivative); the capacity is the integral of pi r^2 (776.5 ml); the 750 ml fill line is a polynomial root (z = 241.8 mm), and the wine fills to it | <img src="www/files/bottle.png" width="160"> |
| [`space_frame`](models/xetal/space_frame.xtl) | Graphs | a double-layer grid roof: 85 nodes, 288 members found from a distance matrix, made an adjacency matrix; checked one piece (components); balls sized by degree; members colored by breadth-first level from a corner | <img src="www/files/space_frame.png" width="160"> |

## The assembly cell

Four models use the robot assembly cell of
[X_eTaL-extensions](https://github.com/softwarewrighter/X_eTaL-extensions)
(`extensions/cell`), a checkout beside this repository
(`../X_eTaL-extensions`, at ecf574e, `EXTENSIONS_COMMIT`), read and never
changed: its parts library and circuits (TOML, read by
[`xtl/Toml.xtl`](xtl/Toml.xtl)) and the calls its `CellModels.xtl` writes
for Blender. `XETAL_PATH` then also needs the cell's and the blender
extension's `lib/` (`scripts/xetal-path.sh` sets it all, for the build
and the gate):

```bash
export XETAL_PATH="xtl:$(ls -d ../X_eTaL-libraries/libs/*/src | paste -sd: -):../X_eTaL-extensions/extensions/cell/lib:../X_eTaL-extensions/extensions/blender/lib"
xetal run models/xetal/cell_bench.xtl models/gen/cell_bench.forma
```

| Model | What it is | |
| ----- | ---------- | - |
| [`cell_parts`](models/xetal/cell_parts.xtl) | every part kind of the cell (`parts/*.toml`) as Forma parts ([`xtl/CellParts.xtl`](xtl/CellParts.xtl)): body, leads (a DIP's from its pin pattern), marks, in CellModels.xtl's colors | <img src="www/files/cell_parts.png" width="160"> |
| [`cell_pcb`](models/xetal/cell_pcb.xtl) | the cell's 555 LED blinker (`circuits/blinker.toml`) on a two-layer board ([`xtl/Board.xtl`](xtl/Board.xtl)): leads formed through it, resistors banded by value, routes checked to join each net and no two (Graphs) | <img src="www/files/cell_pcb.png" width="160"> |
| [`pick_and_place_pcb`](models/xetal/pick_and_place_pcb.xtl) | [`pick_and_place.forma`](models/pick_and_place.forma) read as it is, its placeholder board swapped for the blinker, the NE555 under the nozzle | <img src="www/files/pick_and_place_pcb.png" width="160"> |
| [`cell_bench`](models/xetal/cell_bench.xtl) | the cell's bench from the numbers its Blender models are built from ([`xtl/Bench.xtl`](xtl/Bench.xtl)): the arm at home, the tool rack, stage, microscope and trays where the cell's layout puts them | <img src="www/files/cell_bench.png" width="160"> |

Built both ways, the 25 models take Blender 2.2 s and 683 KB, Forma 0.16 s
and 339 KB; what else differs (colors, rigs, a bench that floats) is in
[docs/plan.md](docs/plan.md), "The assembly cell".

## The neon city

[`neon_city`](models/xetal/neon_city.xtl) is X_eTaL-extensions' city from
a seed (`extensions/blender/demos/NeonCity.xtl`, made there for Blender's
Cycles and for Three.js) built by Forma: the program imports NeonCity.xtl
and turns the rows of boxes it works out into Forma parts with
[`xtl/City.xtl`](xtl/City.xtl): 240 lots of towers with tiers and spires,
roof machines, aerials and beacons, neon bands and screens (emissive), the
street, its lamps, two bridges, the gate of the great screen, signs, and
the cars and fliers halfway through the film (instances). The same seed is
the same city; a second argument gives another:

```bash
xetal run models/xetal/neon_city.xtl models/gen/neon_city.forma 11
```

<img src="www/files/neon_city.png" width="320" alt="the neon city: two walls of towers along an avenue, in four views">

Forma builds it to a GLB in 1.0 s (1.18 MB); Blender, from the same
calls, in 2.85 s (1.84 MB, with the film's motion). The night look, the
lit windows, wet street, haze and bloom, is Cycles' shaders and does not
carry over: [docs/plan.md](docs/plan.md), "The neon city".

## Tensors as blocks

[X_eTaL-tensors](https://github.com/softwarewrighter/X_eTaL-tensors)'
libraries (Tensor, Layout, Contract) compute the tensors and
[`xtl/Blocks.xtl`](xtl/Blocks.xtl) turns them into blocks: a cube an
element, placed by the shape, colored by value or by axis, its number on
its face.

- [`tensor_rank3`](models/xetal/tensor_rank3.xtl): a 2 3 4 tensor as two
  slabs of 3 by 4, its shape, rank, size and strides above it and an
  arrow an axis.
- [`tensor_layouts`](models/xetal/tensor_layouts.xtl): a 3 by 4 matrix,
  reshaped to 2 by 6 and transposed, each above its memory: the reshape
  keeps the memory and changes the strides; the transpose, copied, moves
  the numbers (as a view it would swap the strides instead).
- [`tensor_matmul`](models/xetal/tensor_matmul.xtl): C = A B with A
  beside C and B above it, A colored by row, B by column, C by both; one
  output stands forward with the row and the column it sums.

<img src="www/files/tensor_layouts.png" width="320" alt="a matrix, its reshape and its transpose as colored numbered blocks, each above a strip of its memory, in four views">

## X_eTaL-graphics

[X_eTaL-graphics](https://github.com/softwarewrighter/X_eTaL-graphics) draws
X_eTaL arrays on the GPU (wgpu). [`tools/glb-to-gx.mjs`](tools/glb-to-gx.mjs)
turns a Forma GLB into the arrays its `gx:m_esh!` takes, and
[`gx/castle_plains.xtl`](gx/castle_plains.xtl) draws castle_plains there,
offscreen: the castle as one mesh, and its 144 trees as one tree mesh
([`plains_tree`](models/xetal/plains_tree.xtl)) at 144 instance rows, in one
draw (the places from `castle_plains.trees.xtln`, which the castle program
writes). `scripts/gx-bridge.sh`, run by the build, does it when
X_eTaL-graphics' host `xetal-xg` is built beside this repository; the
castle_plains card shows the result in an X_eTaL-graphics tab.

<img src="www/files/castle_plains.gx_near.png" width="480" alt="castle_plains drawn by X_eTaL-graphics: the gatehouse and towers above the road, trees instanced on the hills">

With `--parts` the converter keeps what X_eTaL-graphics can now draw:
light-giving materials glow (`gx:g_low!`) and meshes reused by several
nodes go as sets of full transforms (`gx:t_ransforms!`).
[`gx/neon_city.xtl`](gx/neon_city.xtl) draws the neon city that way: its
neon, screens and lamps glowing, its 244 cars and fliers as six sets, in
fog.

<img src="www/files/neon_city.gx_near.png" width="480" alt="neon_city drawn by X_eTaL-graphics: a street between dark towers, neon bands and signs glowing, cars with their headlights on">

A rig goes whole: [`gx/robot_arm_rig.xtl`](gx/robot_arm_rig.xtl) loads
robot_arm_rig's GLB as a node tree (`gx:g_ltf!`) and poses it by rows
(`gx:p_ose!`), each joint's node turned about its pivot by
[`xtl/Kinematics.xtl`](xtl/Kinematics.xtl), the joint table read with
`d_ata<`: the pose `robot_arm.forma` is built in, and a keyframe of
`arm_poses.xtl` from the side.

<img src="www/files/robot_arm_rig.gx_near.png" width="400" alt="robot_arm_rig drawn by X_eTaL-graphics from the side: the upper arm leaning back over the base, the forearm forward and up, the gripper level">

How Forma's output maps onto it, what works and what does not:
[docs/graphics-bridge.md](docs/graphics-bridge.md). What it needs to draw
Forma's models whole, and where each ask stands (X_eTaL-graphics took up
T1, T5 and T8 on 2026-12-09, T2, T3 and T6 by 2026-12-10, and T7 on
2026-12-11; T4 is planned):
[docs/xetal-graphics-asks.md](docs/xetal-graphics-asks.md).

## Preview pages

Three pages, generated by `scripts/gen-preview.py` (run at the end of
`scripts/build.sh`) and linked to each other, published in [`www/`](www/):

- `index.html`: the hand-written Forma models, each with its Forma-Pipe script,
  the build command, the render, the blueprint and an interactive 3D view,
  grouped in tabs with a contents list.
- `xetal.html`: the X_eTaL-controlled models, each with the X_eTaL program, the
  Forma-Pipe it generated and the commands (in tabs), beside the same results.
- `anim.html`: the rigs animated (see [Animation](#animation)).

Serve a site folder so the 3D view can load the models:

```bash
basic-http-server -a 0.0.0.0:8765 www   # the published site: http://127.0.0.1:8765/
basic-http-server -a 0.0.0.0:8766 out   # your latest build:   http://127.0.0.1:8766/
```

`basic-http-server` is a small static server (`cargo install
basic-http-server`); `trunk serve` works too. Bound to `0.0.0.0`, the
pages can be browsed from other machines on the same network
(`http://<this machine>:8765/`).

## Build and publish

```bash
scripts/build.sh            # build the site in out/ (not committed)
scripts/publish.py --check  # what publishing would change
scripts/publish.py          # copy what changed to www/, then commit www/
scripts/publish-pages.sh    # after committing: www/ to the gh-pages branch (the live site)
```

The live site is https://softwarewrighter.github.io/try-forma/: GitHub
Pages serves the `gh-pages` branch, which `scripts/publish-pages.sh`
replaces with `www/` (one commit, no history, plus `.nojekyll`), as the
X_eTaL repositories publish theirs. It refuses a work tree with
uncommitted changes, or a `www/` that lags the build, so the live site is
always `www/` of a commit of `main`.

A site folder holds the pages, the built files under `files/`, copies of the
sources the pages link to (`models/`, `xtl/`), and anim.html's script,
Three.js and the live WebAssembly (`anim.js`, `vendor/`, `live/`), so it can
be served as a site root. On the pages, X_eTaL sources (`.xtl`, `.xtln`) are
shown as X_eTaL renders them (`xetal render --html`: decorated and colored, not
as typed): a link to one opens a collapsed view of it in the page, which links
the file as typed. `out/` is the local build, rebuilt from scratch each time and
ignored by git. `www/` is the published site, committed, and changed only by
`scripts/publish.py`: deliberately, when a change is worth publishing. It
copies a file only when it is new or differs, and removes what the build no
longer makes. A GLB with the same JSON and the same triangles (corners
compared by position and normal, in any order) counts as unchanged: Forma's
vertex order is not deterministic for some operations (`shell` on a loft, as
in the vase), and a reordering is not worth republishing.

`scripts/build.sh` also builds `live/` (`scripts/build-live.sh`): it needs
the sibling checkout `../X_eTaL`, its Rust toolchain (`live/rust-toolchain.toml`,
with the `wasm32-unknown-unknown` target) and the `wasm-bindgen` CLI of the
version in `live/Cargo.lock` (on `PATH`, or the one trunk caches); `wasm-opt`
shrinks it when present. The build is reproducible: an unchanged build leaves
`www/live/` as it is.

The script uses the `FORMA` environment variable if set, then a sibling
checkout at `../../wrong-nebula/forma/target/release/forma`, then `forma` on
`PATH`, and finally `npx -y forma-3d` (the WASM build from npm).

### Check

```bash
scripts/check.sh
```

The gate to run before every commit. It builds every model with
`forma eval --strict` (watertight and manifold, or the build fails), validates
every GLB with the Khronos glTF validator, checks the joint tables, and tests
the model pages in jsdom: the group tabs, the model links, the view and code
tabs, the 3D viewer, the page switcher, and that every linked file exists.
It tests `anim.html` in headless Chrome: it loads, every joint of each rig has
a track and a node, the arm's joints agree with X_eTaL's forward kinematics,
the WebAssembly answers exactly as `xetal run` does, the goblin's hand and
head land on targets (IK and look-at in X_eTaL, posed by Three.js), and every
control works. It tests the pages of both `out/` and `www/`, and reports
whether `www/` lags the build (a report, not a failure: publishing is
deliberate). Last, the X_eTaL doc examples and tests, the solids checks
(`tools/solids.mjs` writes Forma's measurements of every X_eTaL model as
`.xtln`, and `xtl/tests/solids.xtl` checks them: watertight parts, castles
standing on their terrain, what touches the bench's floor, one cube a
tensor element, rig pivots inside their parts; it must also fail on a
spoiled copy; see [docs/forma-extension.md](docs/forma-extension.md),
"Now, without the extension"), and the live crate
natively against `xetal run` on 400 commands. It needs Node and npm (`brew
install node`) and Google Chrome or Chromium (`CHROME` names another); the
first run installs the tools in `tools/` (`jsdom`, `gltf-validator`).

## Copyright

Copyright (c) 2026 Michael A Wright

## License

MIT. See [`LICENSE`](LICENSE) and [`COPYRIGHT`](COPYRIGHT).
