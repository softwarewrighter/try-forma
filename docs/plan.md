# Plan: demoing Forma's capabilities

[Forma](https://github.com/wrong-nebula/forma) is a small pure-Rust headless 3D
modeling engine (CLI, WASM/npm, MCP server) driven by a declarative pipe
language, `Forma-Pipe`. This repo tries it out by building small, self-contained
models, each one chosen to show a specific group of features.

Each demo is one `models/<name>.forma` script. `scripts/build.sh` turns it into
`out/<name>.glb` (3D), `out/<name>.png` (4-view studio render) and
`out/<name>.svg` (dimensioned blueprint).

## Phase 1: core modeling (done)

| Demo | File | Capabilities shown |
|---|---|---|
| Mounting flange | `models/flange.forma` | `box`, semantic `bevel(vertical)`, `cut` with batched `at=[...]` holes, PBR `mat` |
| Spur gear pair | `models/gears.forma` | `units("mm")`, scalar parameters, `def` macros, list comprehensions, involute `gear`, `_tmp` local helpers, multi-part scene |
| Coffee mug | `models/mug.forma` | `shell(open_top)`, `bevel(bottom_rim)`, `arc_tube` handle, boolean `add` |
| Toy rocket | `models/rocket.forma` | `revolve` lathe profile, `extrude2d`, `radial` patterning, `cone`, axis-aligned `cyl` |
| Side table | `models/table.forma` | Multi-part furniture assembly, `bevel(outer_rim)`, batch placement, cut-outs |
| Hex bolt | `models/bolt.forma` | `cyl(segs=6)` hex head, helical `thread`, `align_z0` |
| 5-DOF robot arm | `models/robot_arm.forma` | Forward kinematics in the script: joint angles `j1..j5` drive `cos`/`sin` link placement; transforms applied in order (roll, aim, move, waist rotation) |
| Lazy-susan turntable | `models/turntable.forma` | `pipe` races, a ring of 28 bearing balls from a `def ring(...)` comprehension, translucent glass (`alpha`, `transmission`, `ior`) |
| Pick-and-place soldering machine | `models/pick_and_place.forma` | 18-part assembly, position scalars `gx/gy/gz` for the gantry, rows of parts from comprehensions, solder wire as a `tube` along a `bezier`, emissive screen and iron tip |
| Goblin, elf, dwarf, orc, troll | `models/{goblin,elf,dwarf,orc,troll}.forma` | Organic characters: `def` helpers for ellipsoids (`sphere` -> `scale` -> `rot` -> `move`) and capsules (`tube` + spheres), many-way `add` unions, `smooth()` shading, one part per material, emissive eyes |

Note for characters: mirrored left/right limbs can line up exactly with the
other side's overlaps and break the watertight check; moving one side by a few
millimetres fixes it.

Forma-Pipe has no nested comprehensions and no `%`/`floor`, so grids are built
one row at a time (`add(..., at=[... for i in range(n)])` per row).

Checks for every demo: `WT=ok NM=0` (watertight, manifold), and look over the
4-view PNG.

## Phase 2: verification and diagnostics

- **Lint / critique:** fix the warnings the rocket and table currently raise
  (`FLOATING_SHELL`, `PART_INTERSECTION`, `EXTREME_ASPECT`), using `on(base)`,
  `align(...)` and unions, to show `forma lint --json` going clean.
- **Spatial queries:** `section(part, z)` on the mug (wall area per slice),
  `clearance(pinion, wheel)` on the gears to show backlash.
- **Feature extraction:** `forma inspect out/flange.stl` to list planes, bores
  and wall thickness.
- **Strict rollback:** a deliberately broken script that `--strict` rejects.

## Phase 3: advanced geometry (`forma spec --topic ...`)

- `curves`: a `sweep` of a profile along a `bezier` path (e.g. a bent handrail
  or a wire coat hook).
- `deform`: `twist`/`taper` on an extruded star (a twisted vase).
- `loft`: a bottle that changes from a square base to a round neck.
- `subsurf(crease=true)`: a smooth organic shape with sharp rims kept.
- `text3d`: an embossed name plate cut into a plaque.
- `pattern_linear` / `array`: a perforated vent grille.
- `remesh` / `decimate`: a level-of-detail series of one model.

## Phase 4: export formats and interfaces

- **Exports:** the same part to `.step` (analytic B-Rep, opens in CAD),
  `.3mf`/`.stl` (3D printing), `.obj`.
- **Views:** `--view iso|front|top` single renders next to `quad`.
- **Import round trip:** `load("out/mug.glb") | decimate(0.5)`.
- **WASM / npm:** run the same scripts with `npx -y forma-3d` (no Rust build).
- **MCP:** register `forma-mcp` with Claude Code and build a model one step at
  a time with `eval` / `tx checkpoint` / `export`, recording the session.

## Phase 5: presentation

- Character polish: `subsurf` for softer skin, `deform("lattice")` for posing,
  `group()` hierarchy so the limbs could later be rigged (e.g. with BoneDry).
- A gallery in the README with each demo's PNG and the script beside it.
- Optionally a small static web page (GitHub Pages) with a glTF viewer
  (`<model-viewer>`) loading the `.glb` files.
- Timing table: run `scripts/build.sh` with `time` to show the per-model cost
  in milliseconds.

## Next goal: X_eTaL generates the inputs for Forma

Write the models as [X_eTaL](https://github.com/softwarewrighter/X_eTaL)
programs that print Forma-Pipe, instead of writing Forma-Pipe by hand. Array
programming suits geometry: rings, grids, lattices, profiles and poses are
whole-array expressions, and the X_eTaL ecosystem already has the pieces:

| Repo | What it gives this goal |
|---|---|
| `../X_eTaL` | the language and `xetal run`; standard libraries `Geometry3D` (3 x N point matrices, rotations), `Svg` (a model for a text-emitting library), `Turtle` |
| `../X_eTaL-libraries` | 31 libraries (`Polynomials`, `Graphs`, `Csv`, `Stats`, matrices, ...), for profiles, truss connectivity and data-driven models |
| `../X_eTaL-extensions` | `cell` (an assembly bench: arm, turntable, iron, parts library in `parts/*.toml`), `blender` (X_eTaL writes `bpy` Python and runs Blender: the path Forma can replace), `three` / `NeonCity` (a city from a seed) |
| `../X_eTaL-tensors` | tensor shapes and layouts, to draw as 3D blocks |
| `../X_eTaL-graphics` | a wgpu renderer; a later consumer of Forma's GLB output |

### Spike result (2026-12-06)

A 7-line X_eTaL program printed a ring of eight `cyl` posts as Forma-Pipe, and
`forma eval --strict` built it watertight. Problems found:

- `xetal run` also prints the value of every top-level expression, so the
  Forma text has to be separated from the rest of the output.
- `f_ormat` of a float gives full precision and noise (`3.06e-15`); coordinates
  need rounding to a fixed number of decimals.
- A top-level `p_rint!` prints twice (the print and the value).
- Language notes: `r_ange n` is 1..n; a top-level function is named `u:f_oo`
  (program) or `h:f_oo` (helper); a lambda is mapped with `'{ i -> ... } m_ap`.

### Forma.xtl (saga step 2)

`xtl/Forma.xtl`: numbers (three decimals, no noise), points and point
matrices, the shapes (box, cyl, cone, sphere, torus, pipe, revolve,
extrude2d, tube, loft, text3d), keyword arguments (`f:w_ith`, `f:k_w`,
`f:a_t`, `f:a_tAll`), operations (move, rot, scale, add, cut, intersect,
bevel, shell, smooth, mat), parts and scripts. 76 doc examples; a smoke
program uses every shape and operation and builds watertight. Output goes to
a file with `[]N_PUT`, which also answers the spike's printing problems.

### Pipeline (saga step 3)

`models/xetal/*.xtl` -> `scripts/xetal-to-forma.sh` -> `models/gen/*.forma`
-> `scripts/build.sh` -> `out/`. The first model, `ring.xtl`, places its
posts and caps from one computed 3 x n matrix. Its first run had a bug that
reading the generated script made obvious: `f:m_ove 0 0 6 + h - 6` moved by
`(34, 34, 40)`, because the sum applies to the whole strand (right to left).
Generated Forma text is easy to review, which is a point in favor of
generating text over driving an API.

### Array geometry (saga step 5)

Four models: `staircase`, `vase` (turned and fluted), `truss_bridge`,
`geodesic_dome`. What X_eTaL made easy: a whole ring, helix or zigzag is one
expression over an index vector; the dome's edges come from an outer-product
distance matrix (`'- t_able`) and `w_here`, and subdividing twice is a
superscript power, `h:s_ubdivide^2`. What was awkward: right-to-left
evaluation caught me twice more (`(p_i @) / 180 / f_loat m` divides 180 by m
first; a computed coordinate needs `c_at`); a parenthesized value does not
strand with literals (`(outer - inner) c_at 0.36 0.05`); `m_ap` results are
boxed, so `f:j_oined` (added to Forma.xtl) joins them. Forma took 250
shortened tubes in one part (disjoint unions) in 1.3 s and `shell` hollowed
a lofted, twisted vase.

### Castles (saga step 6, the user's request)

`castle_coast` and `castle_plains` on generated terrain, from a new library,
`xtl/Castle.xtl` (26 doc examples): walls, gate walls, round and square
towers, roofs, a terrain helper, and a two-argument arctangent (X_eTaL has only
`a_tan`); `Forma.xtl` gained `f:s_heet`. Each piece is its own part, so the
only booleans are inside a piece. Terrain lessons: a Forma `sheet` folded down
at its edges into skirts passes through itself when thickened, so the skirts
are four separate vertical sheets; noise with a period near the grid spacing,
or a narrow spike, also self-intersects when thickened, so crags need periods
of several cells and sea stacks flat tops. One more right-to-left slip: `a +
(b) * c + d` multiplies b by c + d. Each piece is seated with the same ground
function that shapes the terrain (lowest ground under it minus 3, highest plus
its height). Forma finding: its GLB export of the fluted vase (a lofted,
shelled solid) is not byte-for-byte deterministic between runs; every other
model is, so the vase's GLB changed bytes on every build (see "Build output
and the published site").

### Rig-ready export (saga step 7)

`robot_arm_rig` and `goblin_rig`: parts at the rest pose, nested in glTF
groups by joint, and a joint table each (`xtl/Rig.xtl`, 11 doc examples;
`f:g_roup` in Forma.xtl). Findings: Forma's `group("a/b")` makes glTF nodes
with no transform of their own, so parts stay in model coordinates and the
pivots go in the table (a player rotates a group about its pivot, as a skin
uses bind matrices); Forma writes the GLB y up and in meters, so the table
carries `glbScale`; Forma's mesh deduplication reuses one mesh for parts of
the same shape (the three pins) through node scale and translation. The rest
pose of the arm is upright with the forearm level, every link square to the
axes; the goblin's rest pose is the original's. The rig checker's first run
found the wrist-roll pivot off its part, and the rule "a pivot lies in a part
of the joint or of its parent" (a joint is where the two meet).

### Build output and the published site (saga step 8, the user's request)

`out/` is local build output, rebuilt from scratch and gitignored; `www/` is
the published site, committed and changed only by `scripts/publish.py`. Both
are site roots: the two pages, `files/` (GLB, PNG, SVG) and copies of the
linked sources. Publishing copies a file only when it changed meaningfully.
The cause of the vase's churn, traced: its `fluted` part is `loft | shell`;
the loft alone is byte-stable, the shell is not, and a shelled cylinder is
(Forma's shell has a fast path for z-prisms and otherwise subtracts a cavity
with a boolean, where a `HashMap` iteration order leaks into vertex order).
Two runs give the same vertices and the same 6,140 triangles, numbered
differently, so publish compares GLBs by JSON and triangle corners (position
and normal) in any order.

### Kinematics (saga step 9)

`xtl/Kinematics.xtl` (38 doc examples) and `xtl/tests/kinematics.xtl` (12
checks, in the gate). The rigs now describe their joints as arrays and
`r:r_ig` writes the table as JSON and as `.xtln`, X_eTaL's data notation,
which `d_ata<` imports with exact types, so the tests (and the animation
baking to come) run on the rigs' real data; the refactor left every
generated `.forma` and `.json` byte-identical. Findings: X_eTaL has no
`acos` (atan2 of sqrt(1 - c^2) and c), and an atan2 had to be written
(the half-angle formula, elementwise); a guard cannot sit inside an
assignment; `p_ower` over a tuple state builds the joint transforms in order.
Forward kinematics is per pose (a chain is sequential); the elementwise parts
(two-bone IK, look-at, the walk cycle, rotations for many angles, moving many
points) take vectors, so many characters update in one call. Two of the test's
own mistakes were caught by making checks fail first: inverted direction
checks, and targets out of the leg's reach.

### Animated preview (saga step 10)

`anim.html` (generated by `gen-preview.py`, script `web/anim.js`, Three.js r170
vendored from X_eTaL-extensions' three extension with its license). The arm's
poses and the goblin's patrol are baked by X_eTaL programs in `models/anim/`
(run by `xetal-to-forma.sh`, checked by `--check`) into per-frame JSON tracks;
the castle program now also writes its wall walks as data
(`castle_coast.walls.xtln`), which the patrol reads. Three.js poses a rig by
giving each joint's group T(pivot) R(axis, angle - rest) T(-pivot): the groups
are nested as the joints are, so the scene graph composes the forward
kinematics, and the page checks it against X_eTaL's (`k:f_orward`) at the
arm's built pose.

Running X_eTaL live in the page was within reach and is done: `live/` is a
crate of about 120 lines on X_eTaL's own browser engine (`xetal-play`'s
`Interactive`, a store of the program, `Kinematics.xtl` and the goblin's
table, `libraries_in_store`), built for wasm32 with the cached `wasm-bindgen`
CLI and `wasm-opt` (1.3 MB). What it took:

- It builds against `../X_eTaL` directly, not X_eTaL-extensions' shell: the
  extensions vendor an X_eTaL from before `.xtln` data files.
- `[]E_VENT` events carry at most two numbers, and a target is three, so the
  program reads lines (`[]R_EAD`, `look X Y Z`) and parses them with
  `n_umbers`; the page feeds a line and steps the run to its next read.
- X_eTaL has no tail calls yet (its step 226), so the loop recurses once per
  thousand lines (`p_ower` over a block).
- A leak found on the way: `k:h_inges` as first written, with two local
  functions, grew memory about 5.5 KB a call (300 MB after 50 000 calls);
  hoisting them to `h:` helpers made it flat. `k:f_orward` and `k:r_each`,
  with one local function each, do not leak. Worth reporting upstream.
- `wasm-bindgen`'s library and CLI versions must match exactly: the crate's
  lockfile pins the CLI trunk caches (0.2.130).

In the page it starts in about 30 ms and answers in 0.2 to 0.4 ms (look-at
aims twice: the eyes move as the neck and head turn), so the head follows the
pointer every frame. The gate checks the WebAssembly against `xetal run`
(the same answers, in Chrome and natively on 400 commands), and the hand and
the gaze end to end in Three.js (to 0.02 mm and 0.3 degrees).

### The assembly cell (saga step 14)

The cell extension (`../X_eTaL-extensions/extensions/cell`, read at
ecf574e4, `EXTENSIONS_COMMIT`; never changed from here) simulates a robot
bench that builds circuits. Its parts library is TOML (`parts/*.toml`),
its circuits too (`circuits/*.toml`), and its 3D models are X_eTaL calls
into Blender (`lib/CellModels.xtl` writes Python for
`models/cell_models.py`). Four models here use all of it from X_eTaL:

- `xtl/Toml.xtl` (alias `tm:`) reads the small TOML the cell writes
  (tables, arrays of tables, numbers, texts, number arrays); 17 doc tests.
- `xtl/CellParts.xtl` (`cp:`): every part kind from its TOML file as
  Forma parts (body, leads, marks), a DIP's pins worked out from its pin
  pattern as the simulator does (`rust/src/parts.rs`), colored as
  CellModels.xtl colors them (its `cm:parts` call read back), a resistor's
  bands from its value (`cm:b_ands`); and leads formed for a board.
  `cell_parts` is the whole library: 12 kinds, 35 parts.
- `xtl/Board.xtl` (`bd:`): the cell's 555 LED blinker
  (`circuits/blinker.toml`: 8 parts, 7 nets) on a two-layer board laid
  out here: traces along x on the top, along y on the bottom, a via at
  each turn, so traces cross only on different layers. The cell's own
  board mode (`blinker-2d`, one layer of wire) needs 8 jumpers; two layers
  need none: 15 routes, 10 vias. The library checks the routes with
  `Graphs` (`g:c_omponents`): each net one piece, no two nets joined.
  `cell_pcb` is the board; `pick_and_place_pcb` reads
  `models/pick_and_place.forma` as it is, leaves out its placeholder
  board and chips, moves the gantry over the board and lays the board in
  the fixture with its NE555 still under the nozzle.
- `xtl/Bench.xtl` (`bn:`) reads the very calls CellModels.xtl writes for
  Blender (`cm:tools`, `cm:fixtures`, `cm:arm`) and draws them with Forma:
  each shape moved and turned in its node, its node in its parent, up to
  the model; the arm built as `build_arm` builds it, its pivots from
  `rigs/arm.toml` (Denavit-Hartenberg rows), posable. `cell_bench` places
  everything where the cell's layout (`rust/src/layout.rs`) says: the arm
  at home, the rack with the eight tools in their slots, the stage and
  vise, the microscope's gantry, two trays, the blinker's kit in the
  pockets its circuit file gives.

**Forma against Blender, the same 25 models from the same numbers**
(M1 Ultra; Blender 5.3 run in a scratch directory with the cell's own
launcher and script, its `*.in.json` copied from the cell's last run):

| | Blender (CellModels.xtl, cell_models.py) | Forma (Bench.xtl, CellParts.xtl) |
| --- | --- | --- |
| write the inputs | X_eTaL writes the Python | X_eTaL writes 25 Forma-Pipe files: 0.34 s |
| build 25 GLBs | 2.2 s (0.85 s of it Blender starting) | 0.16 s (25 `forma eval --strict`) |
| check | 1.5 s more: each GLB read back against its rig | in the build: watertight, manifold |
| GLB bytes | 683,316 | 339,092 |
| meshes stored | 222 | 86 |
| triangles drawn | 8,264 | 9,242 |

- **File size and meshes.** Forma stores a shape once and draws it again
  by node: the rack's 16 posts are one mesh, the tray's 8 pockets another.
  Blender writes a mesh an object. Forma draws a few more triangles: its
  tubes have 12 sides where `cell_models.py` gives leads 8.
- **Looks.** The same shapes in the same places; Blender's stills are
  EEVEE renders under a sun, Forma's previews its quad views, with a
  blueprint SVG beside them. The colors were not the same at first:
  Blender takes a material's color as linear and its glTF keeps it, Forma
  takes sRGB and converts, so CellModels' numbers came out darker in Forma.
  `cp:s_rgb` converts them; both GLBs now hold the same base colors.
- **Rigs.** Blender's models carry the cell's asset contract: one node a
  joint, placed and turned, its local z the axis, and its check reads the
  pivots back. Forma's groups are nodes without transforms (parts stay in
  model coordinates), so its arm cannot be posed by turning a node: the
  Forma bench is a picture of the cell, not an asset its player can drive.
  The pose is chosen when the Forma-Pipe is written (`bn:a_rmModel` takes
  joint angles).
- **Writing it.** CellModels.xtl and cell_models.py are about 660 lines,
  X_eTaL and Python; Bench.xtl and CellParts.xtl are about 600, X_eTaL
  only, and need no Blender. Reading the cell's own TOML and its Python
  calls back from X_eTaL took a TOML reader of about 100 lines.
- **Found on the way.** Put together, the bench shows what the separate
  models never did: the fixtures float at their working heights. The
  microscope's posts stand at z 92, 292 mm above the floor the arm stands
  on (z -200); the stage's base ends at z -120 and the trays at -150. In
  the cell each model is placed alone (`layout.rs`), so nothing holds them
  up; a bench top or pedestals would.

### The neon city (saga step 15)

X_eTaL-extensions' neon city (`extensions/blender/demos/NeonCity.xtl`,
alias `nc:`; the same city in Three.js, `three/demos/city.xtl`) is worked
out as arrays from a seed: 240 lots, each tower's height, footprint, tier,
spire and skin from a hash of its number and the seed, then roofs, neon,
screens, the street, bridges, signs and traffic, as rows of boxes that
`Cycles.xtl` writes into Blender's Python. `models/xetal/neon_city.xtl`
imports NeonCity.xtl itself (its `blender/demos` folder is on XETAL_PATH)
and calls the same functions (`nc:l_ots`, `nc:t_owers`, `nc:r_oofs`,
`nc:b_ands`, `nc:s_creens`, `nc:c_ars`, `nc:f_liers`). The street
furniture is in values NeonCity.xtl does not export, so its expressions
are copied (a first copy misread their right-to-left order: 120 blocks of
sidewalk for 60). `xtl/City.xtl` (alias `ct:`, 12 doc tests) turns those
rows into Forma parts, one a material joined by `add`, the
light-giving materials emissive; the signs into `text3d` letters (stacked
ones one below another), and the traffic into `inst` sets of a car and a
flier made once.

The same seed is the same city: seed 7 writes byte-identical Forma-Pipe
and GLB run after run; `xetal run models/xetal/neon_city.xtl out.forma 11`
writes another (1,055 of 1,377 lines differ, another skyline). Two choices
for Forma's previews, which frame every part: the ground is the city's
footprint (300 by 560 m) where Blender's is a 1400 m horizon for its
flying camera, and the traffic stands where the film has it halfway (at
the start the fliers wait 330 m out).

**Forma against Blender, the same city from the same calls** (M1 Ultra,
Blender 5.3 run in a scratch directory with the extension's launcher, the
screens' media read from the extension; three runs each, under load):

| | Blender (Cycles.xtl's Python) | Forma (City.xtl's Forma-Pipe) |
| --- | --- | --- |
| X_eTaL writes the input | 0.08 s (125 KB of Python) | 0.40 s (1,377 lines) |
| build | 1.0 s starting, 0.2 s building the scene | 0.98 s, booleans and watertight checks included |
| GLB | 1.6 s exporting: 1,839,368 bytes | in the build: 1,184,724 bytes |
| total to a GLB | 2.85 s | 1.0 s (1.4 s with X_eTaL) |
| meshes, triangles drawn | 51, 27,488 | 42, 25,970 |
| materials (emissive) | 29 (22) | 27 (19) |

- **Size.** The geometry is the same within 6 percent. Blender's GLB is
  larger by its texture coordinates (309 KB) and the film's motion: 70
  animations (the cars, the fliers, the camera). Forma's is a still scene.
- **Time.** Blender builds the scene in memory faster (0.2 s: it makes
  boxes and does not join or check them); starting it and exporting a GLB
  cost 2.6 s. Forma's whole path is a second.
- **Looks.** Not close, and not for geometry: the night is Cycles' shaders.
  A rough Cycles still (640 by 360, 16 samples, Metal: 12 s for two) shows
  lit windows on every facade (`cy:f_acade` works them out on the wall),
  wet street mirroring the neon (`cy:w_et`), screens playing slides and
  videos, haze, steam and bloom. Forma has no procedural shaders, no
  textures, no lights or volumes: its towers are flat-colored boxes, its
  neon, screens, lamps and beacons emissive colors (glTF
  `emissiveFactor`, so a viewer with bloom makes them glow). The same
  tiers, spires, aerials, bands, signs and traffic stand in both.
- **What carries over.** Everything NeonCity.xtl decides (where, how big,
  which skin, which color) came through unchanged; everything Cycles.xtl
  draws with shaders did not. A Forma city that looked like the film would
  need lit windows as geometry (a strip of emissive boxes a floor: tens of
  thousands of boxes) or textures, which Forma does not write.

### Tensors as blocks (saga step 17)

X_eTaL-tensors (at 711c32f, TENSORS_COMMIT; read, never changed) has six
libraries written for the X_eTaL it pins (bcdd3530); Tensor, Layout and
Contract run unchanged on the newer `../X_eTaL` this repository uses.
scripts/xetal-path.sh puts every `libs/*/src` of it on XETAL_PATH.

- **`xtl/Blocks.xtl`** (alias `bk:`, 15 doc tests): `bk:g_rid` places a
  tensor of rank 1 to 3 (last axis along x, the one before down z, the
  first back along y), `bk:r_amp` colors values (blue, teal, yellow),
  `bk:c_ubes` makes a part a block, `bk:n_umbers` writes values on their
  faces, `bk:l_abel` / `bk:f_lat` stand or lay words, `bk:a_rrow` points
  along an axis.
- **`tensor_rank3`**: `2 3 4 r_eshape tn:a_range 24`, its shape, rank and
  size from Tensor, its strides (12 4 1) from Layout's `ly:s_trides`, an
  arrow an axis (X_eTaL-tensors counts axes from 1).
- **`tensor_layouts`**: the 3 by 4 matrix in the middle, `2 6
  tn:r_eshapeTo` to its left, `2 1 tn:p_ermute` to its right, each with
  its memory strip from `ly:f_lat`. The reshape's strip is the matrix's
  (strides 6 1 for 4 1); the transpose's, copied, reads 0 4 8 1 5 9 ...
  (strides 3 1), and the note under it gives `ly:t_ransposeView`'s
  strides (1 4): the same transpose with no data moved.
- **`tensor_matmul`**: `a cn:m_atmul b`, 2 by 3 times 3 by 4. A sits
  left of C (rows line up), B above C (columns line up); A is colored by
  row, B by column, C by the mean of the two. C 1 4 (5), A's row 1 and
  B's column 4 stand 0.4 forward.
- **Found.** Forma's font has no `=`, `+`, `x` sign or comma, so the
  labels say "BY" and "GIVES". Names bind once in X_eTaL (`a :=` again is
  an error; `a!` is a variable). The 512-pixel four-view is small for the
  wide layouts model; `forma render --view front --size 1400` reads well,
  and the 3D tab is there on the page.

### X_eTaL-graphics catches up (saga step 16)

On 2026-12-09 X_eTaL-graphics (6611d8d to 3d2787a) took up three of the
asks in docs/graphics-asks.md, read from this repository at 07b7426 (the
drafts were never filed): 32-bit mesh indices (T5), `gx:g_low!` for light
a mesh or set gives off (T8), and `gx:t_ransforms!`, instance rows with a
full transform (T1). It planned T2, T3, T4 and T6 as its Saga 5's first
steps; T7 waits for X_eTaL-extensions' pin. The asks file (now
docs/xetal-graphics-asks.md) opens
with a table of where each ask stands.

- **The converter.** `tools/glb-to-gx.mjs --parts` writes a GLB as parts:
  the meshes drawn once flattened into one plain mesh and one mesh a
  light-giving material (glowed by the GLB's `emissiveFactor`), and each
  mesh drawn by several nodes as one `gx:t_ransforms!` set, a node's
  transform decomposed into position, quaternion and three scales. The
  library carries `l:d_raw @`, which makes them and gives their ids, so a
  program does not change with the GLB. Without `--parts` the output is
  byte for byte what it was (castle_plains, plains_tree).
- **The neon city drawn there.** `gx/neon_city.xtl`: 24 parts, 21 glowing
  (17 flattened meshes, and the headlights, tail lights and fliers' under
  lights as sets), 244 vehicles as six sets, 25,970 triangles drawn, in
  fog, from the skyline and from the street; about 0.65 s a run on Metal
  (M1 Ultra), the 3 MB of arrays included, 24 draws a view. The card's
  X_eTaL-graphics tab shows both views.
- **Large meshes.** castle_plains flattened with its trees (83,960
  vertices), refused before, draws as one mesh in one draw (1.5 s a run,
  the 8 MB of arrays included).
- **Still apart from Cycles.** The renderer's light is fixed (one sun, a
  little ambient), so the city draws lit, as at dusk; the glow shows, but
  without bloom (Saga 5 step 5) or a dark sky. A light the program sets
  would be the next small ask if the city should be at night.

### Wrap-up: what the saga found (step 18)

Done: 21 X_eTaL models (and two animation programs) write their Forma-Pipe
through `xtl/Forma.xtl`; all build `--strict`. They are on `xetal.html`
in groups (array geometry, castles, rigs, libraries, the cell, the neon
city, tensors), the rigs move on `anim.html` (one of them driven live by
X_eTaL compiled to WebAssembly), and two are drawn by X_eTaL-graphics.
Ten X_eTaL libraries were written here (Forma, Castle, Rig, Kinematics,
Toml, CellParts, Board, Bench, City, Blocks), each with doc tests, and
the code of four sibling repos was used as it is, never changed:
X_eTaL-libraries (Csv, Polynomials, Graphs), X_eTaL-extensions (the
cell's TOML and CellModels.xtl, NeonCity.xtl), X_eTaL-tensors (Tensor,
Layout, Contract), X_eTaL-graphics (drawing the output).

**What X_eTaL made easier**

- Repetition is a whole-array expression: a ring, a helix, a zigzag
  truss, a grid of blocks or 240 city lots is one expression over an
  index vector, so the programs are short and the counts are free.
- Structure from arrays: the dome's edges from an outer-product distance
  matrix, a subdivision applied twice as `^2`, a board's routes checked
  with `Graphs`, a rig's joints as arrays that both the model and the
  kinematics read.
- Reuse across repos: CellModels.xtl's calls, NeonCity.xtl's city and
  the tensor libraries came through unchanged; the decisions (where, how
  big, which color) are written once and drawn by Blender, Three.js,
  Forma and X_eTaL-graphics alike.
- Text as the interface: the generated Forma-Pipe is committed and easy
  to read, so a wrong move or a misread expression showed up in the diff
  (the ring's first bug, the city's sidewalk). Same seed, same bytes.
- Data between programs: `.xtln` and `d_ata<` carry a rig's table or the
  castle's wall walks to the next program with exact types.

**What X_eTaL made harder**

- Right-to-left evaluation, about once a model: `0 0 6 + h` adds to all
  three, `a + (b) * c + d` multiplies by `c + d`, copied expressions must
  be read the same way.
- Stranding: a variable and a literal do not strand, nor a parenthesized
  value (`c_at` instead); `m_ap` boxes its results (`f:j_oined`).
- Types: Int and Float do not mix, a Bool does no arithmetic, a name
  binds once, three or more arguments go as one tuple.
- Missing pieces written here: `acos`, `atan2` (`k:a_tan2`), a TOML
  reader; events carry two numbers at most.
- The runtime: local functions can leak memory a call (hoisted to `h:`
  helpers in live code), no tail calls (loop in blocks), strings are one
  line, a library and a program differing only by case are one file on
  macOS.
- Pins: X_eTaL-extensions and X_eTaL-graphics pin older X_eTaL commits
  than this repository uses, so their hosts cannot run every program
  here.

**Forma limitations met**

- The font: A-Z, 0-9, space and `- . _ :`; no `=`, `+`, comma or
  brackets; 64 characters a call. Forma is not ours to change, so labels
  use words ("BY", "GIVES").
- The language: no nested comprehensions, no `%` or `floor` (the
  arithmetic is done in X_eTaL instead).
- Watertightness: mirrored unions can break it (move one side a few
  millimetres); a thickened sheet with sharp or short-period relief
  passes through itself; skirts must be separate sheets.
- Groups are nodes without transforms: parts stay in model coordinates,
  so a Forma rig is posed by its table, not by turning a node.
- Looks: flat colors and emissive factors only, no textures, lights,
  procedural shaders or animation in the GLB; colors are taken as sRGB
  (Blender's are linear: convert).
- Output: `shell` on a loft is not byte-deterministic (publish compares
  triangles); the 512-pixel four-view is small for wide models.
- None of these stopped a model; each has a workaround written down
  above or in CLAUDE.md.

**The native extension question.** Proposed: docs/forma-extension.md (the
design; the asks are E1 and E2 in docs/xetal-extensions-asks.md)
describes a `forma` extension for X_eTaL-extensions (`fm:e_val!`,
`fm:m_easure!`, `fm:l_int!`) that runs the `forma` program with
`--json`, as the blender extension runs Blender, so a program can check
and fit its own solids. It waits on X_eTaL-extensions moving its X_eTaL
pin, and is not filed from here.

### Solids checked from X_eTaL (saga step 20)

The forma extension waits on X_eTaL-extensions (asks E1, E2), so the
checks it would allow run in two passes now: tools/solids.mjs writes
Forma's measurements of every X_eTaL model as .xtln, and
xtl/tests/solids.xtl checks what the models promise, as arrays (the
details in docs/forma-extension.md, "Now, without the extension"). 15
checks in the gate, each shown to fail on spoiled data. Found: the
clip's two pads touch nothing in the cell bench, and the microscope's
body stands apart from its carriage; besides the 122 fixture parts known
to stand on nothing. X_eTaL notes: `[]X_GET` reads data at run time
where `d_ata<` reads it at compile time, so one program walks every
model; reachability is a closure of a Bool touch matrix (`'| '& i_nner`
under `p_ower`); a reduce takes its function quoted (`'m_in r_/`).

### Rigs in X_eTaL-graphics (saga step 21)

X_eTaL-graphics took up T7 on 2026-12-11 (57465fc: X_eTaL c8b09e7a,
ahead of X_eTaL-extensions' pin; `xetal-xg` passes `[]ARGS`), after T2,
T3 and T6 the day before. Used here: `gx/robot_arm_rig.xtl` loads the
rig's GLB whole (`gx:g_ltf!`, 15 nodes) and poses it by rows
(`gx:p_ose!`). Forma's groups carry no transforms, so a joint's node row
is the turn about its pivot, T(p) R T(-p): `k:a_bout` with the axis and
pivot moved into the GLB's frame (x z -y, times glbScale), the
translation its last column, the quaternion from the axis and half the
angle less the rest; the other nodes keep their rest rows (one `s_elect`
from the rest rows stacked on the turned ones). It ran right the first
time: the pose robot_arm.forma is built in draws as Forma's render of
it. 0.14 s a run, both pictures. castle_plains reads its trees with
`d_ata<` and every gx program takes its output paths as arguments; the
near castle view changed a little with the new host (the old program
draws the same new picture).

### Phases

1. **Gate:** `scripts/check.sh`: every model builds `--strict`, every GLB passes
   the glTF validator, the preview page's tabs work (jsdom).
2. **`Forma.xtl` library** (`xtl/Forma.xtl`, alias `f:`): numbers, points and
   point lists as Forma text, primitives, pipe operations, materials, named
   parts, one joined script; doc examples tested with `xetal doc --test`.
3. **Pipeline:** `models/xetal/*.xtl` -> `models/gen/*.forma` -> `out/`, and a
   clean way to get only the Forma text out of `xetal run`.
4. **New preview page `xetal.html`** for X_eTaL-controlled models: each X_eTaL
   program beside the Forma-Pipe it generated and the results (render,
   blueprint, 3D), linked to and from `index.html`.
5. **Array geometry demos:** a spiral staircase, a vase from a computed revolve
   profile, a truss bridge, a geodesic dome of struts (`Geometry3D`).
6. **Castles** (added by the user): a coastal castle and a plains castle on
   generated terrain, from reusable pieces in `xtl/Castle.xtl`. Done.
7. **Game assets, animation and NPCs** (added by the user after the castles):
   - *Rig-ready export:* the robot arm and the goblin as parts in local frames
     with a joint table (the goblin's capsules are its bones).
   - *`xtl/Kinematics.xtl`:* transforms, forward kinematics, closed-form
     two-bone inverse kinematics, look-at, a walk cycle; vectorized.
   - *Animated preview page:* Three.js (vendored) drives the rigs: the arm
     through poses, a goblin patrolling the coastal castle's walls, looking
     at the mouse and reaching for a click.
   - *Bridge to X_eTaL-graphics:* Forma output as `gx:m_esh!` arrays and
     instance rows (the plains trees), and the asks for full-rotation
     instances, hierarchies, glTF import and skinning.
8. **Libraries:** data-driven models with `X_eTaL-libraries` (a 3D bar chart
   from `Csv`, a profile from `Polynomials`, a truss from `Graphs`).
9. **Cell parts and bench:** the `cell` parts library (`dip8`, `to92`, resistors,
   LEDs, ...) as Forma components; populate the pick-and-place PCB from it, and
   build the cell's bench (arm, turntable, stations) from `CellModels.xtl`
   numbers instead of Blender. Done: see "The assembly cell" above.
10. **Neon city:** the city from a seed (`NeonCity.xtl`) as a Forma scene; compare
   time and size with the Blender path. Done: see "The neon city" above.
11. **Graphics catch-up:** X_eTaL-graphics' answers to asks T1, T5 and T8
   used by the bridge; the neon city drawn there. Done: see "X_eTaL-graphics
   catches up" above.
12. **Tensors:** tensor shapes and memory layouts from `X_eTaL-tensors` as 3D block
   models. Done: see "Tensors as blocks" above.
13. **Wrap-up:** README, plan, findings (what X_eTaL made easier or harder), and
    whether a native `forma` extension in `X_eTaL-extensions` (`f:e_val!`
    returning Forma's observation) is worth proposing. Done: see "Wrap-up"
    above; the extension is proposed in docs/forma-extension.md.
