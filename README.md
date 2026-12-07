# try-forma

Experiments with [Forma](https://github.com/wrong-nebula/forma), a small
pure-Rust headless 3D modeling engine for AI agents. Forma reads a short
declarative pipe language (`Forma-Pipe`: `box(...) | bevel(...) | cut(...)`),
builds watertight solid meshes in milliseconds, and exports `.glb`, `.step`,
`.3mf`, `.stl` and `.obj`. It also renders a 4-view PNG preview and a
dimensioned SVG blueprint, with no GPU needed.

This repo holds a set of small models that each show a different group of
Forma features. See [`docs/plan.md`](docs/plan.md) for the demo plan.

## Models

| Model | Script | Preview |
|---|---|---|
| Mounting flange | [`models/flange.forma`](models/flange.forma) | <img src="out/flange.png" width="200"> |
| Spur gear pair | [`models/gears.forma`](models/gears.forma) | <img src="out/gears.png" width="200"> |
| Coffee mug | [`models/mug.forma`](models/mug.forma) | <img src="out/mug.png" width="200"> |
| Toy rocket | [`models/rocket.forma`](models/rocket.forma) | <img src="out/rocket.png" width="200"> |
| Side table | [`models/table.forma`](models/table.forma) | <img src="out/table.png" width="200"> |
| Hex bolt | [`models/bolt.forma`](models/bolt.forma) | <img src="out/bolt.png" width="200"> |
| 5-DOF robot arm | [`models/robot_arm.forma`](models/robot_arm.forma) | <img src="out/robot_arm.png" width="200"> |
| Lazy-susan turntable | [`models/turntable.forma`](models/turntable.forma) | <img src="out/turntable.png" width="200"> |
| Pick-and-place soldering machine | [`models/pick_and_place.forma`](models/pick_and_place.forma) | <img src="out/pick_and_place.png" width="200"> |
| Goblin | [`models/goblin.forma`](models/goblin.forma) | <img src="out/goblin.png" width="200"> |
| Elf | [`models/elf.forma`](models/elf.forma) | <img src="out/elf.png" width="200"> |
| Dwarf | [`models/dwarf.forma`](models/dwarf.forma) | <img src="out/dwarf.png" width="200"> |
| Orc | [`models/orc.forma`](models/orc.forma) | <img src="out/orc.png" width="200"> |
| Troll | [`models/troll.forma`](models/troll.forma) | <img src="out/troll.png" width="200"> |

Each model builds to `out/<name>.glb`, `out/<name>.png` and `out/<name>.svg`.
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
XETAL_PATH=xtl xetal doc --test xtl/Forma.xtl                  # its 82 doc examples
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
| [`staircase`](models/xetal/staircase.xtl) | every step's angle and height from one index vector; the handrail is a finer helix | <img src="out/staircase.png" width="160"> |
| [`vase`](models/xetal/vase.xtl) | a hollow profile r(z) as one array expression, revolved; a fluted vase lofted through twisting star sections | <img src="out/vase.png" width="160"> |
| [`truss_bridge`](models/xetal/truss_bridge.xtl) | each truss is one zigzag path: point j on the top chord when j is even | <img src="out/truss_bridge.png" width="160"> |
| [`geodesic_dome`](models/xetal/geodesic_dome.xtl) | an icosahedron subdivided twice (`h:s_ubdivide^2`), edges found from an outer-product distance matrix: 250 struts, 91 hubs | <img src="out/geodesic_dome.png" width="160"> |

<img src="out/ring.png" width="200">

The castles stand on generated terrain. [`xtl/Castle.xtl`](xtl/Castle.xtl) holds
the reusable pieces (a crenellated wall between two points, a gate wall with an
arch, round and square towers, conical roofs, and terrain: a height field as a
Forma sheet with skirts), so the two castles differ only in their ground
function and layout data:

| Model | Preview |
|---|---|
| [`castle_coast`](models/xetal/castle_coast.xtl): a castle holding a headland of broken cliffs, with sea stacks, a stair down the crag to a landing stage, and translucent sea | <img src="out/castle_coast.png" width="220"> |
| [`castle_plains`](models/xetal/castle_plains.xtl): a concentric castle on a low rise in rolling hills, ten roofed towers on the outer ring, an inner bailey, a keep with turrets, a road winding up to the gate, and 140 trees | <img src="out/castle_plains.png" width="220"> |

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
| [`robot_arm_rig`](models/xetal/robot_arm_rig.xtl) ([table](models/gen/robot_arm_rig.joints.json)) | waist, shoulder, elbow, wrist pitch, wrist roll | <img src="out/robot_arm_rig.png" width="160"> |
| [`goblin_rig`](models/xetal/goblin_rig.xtl) ([table](models/gen/goblin_rig.joints.json)) | spine, neck, head; shoulders, elbows, hips, knees, ankles (the capsule ends are the pivots, so the pivots are the skeleton) | <img src="out/goblin_rig.png" width="160"> |

`tools/check-rigs.mjs` (in the gate) checks each table against itself (a tree
of joints, group paths, offsets, unit axes, limits) and against the GLB (each
group is a node chain, each carried part a mesh child of its group, every mesh
carried once, every pivot inside a part of the joint or its parent).

## Preview pages

Two pages, generated by `scripts/gen-preview.py` (run at the end of
`scripts/build.sh`) and linked to each other:

- `index.html`: the hand-written Forma models, each with its Forma-Pipe script,
  the build command, the render, the blueprint and an interactive 3D view,
  grouped in tabs with a contents list.
- `xetal.html`: the X_eTaL-controlled models, each with the X_eTaL program, the
  Forma-Pipe it generated and the commands (in tabs), beside the same results.

Serve the folder so the 3D view can load the models:

```bash
python3 -m http.server 8765   # then open http://127.0.0.1:8765/ or /xetal.html
```

## Build

```bash
scripts/build.sh
```

The script uses the `FORMA` environment variable if set, then a sibling
checkout at `../../wrong-nebula/forma/target/release/forma`, then `forma` on
`PATH`, and finally `npx -y forma-3d` (the WASM build from npm).

### Check

```bash
scripts/check.sh
```

The gate to run before every commit. It builds every model with
`forma eval --strict` (watertight and manifold, or the build fails), validates
every `out/*.glb` with the Khronos glTF validator, checks the joint tables,
and tests both preview pages
in jsdom: the group tabs, the model links, the view and code tabs, the 3D
viewer, the page switcher, and that every linked file exists. It needs Node and npm (`brew install node`); the
first run installs the tools in `tools/` (`jsdom`, `gltf-validator`).

## Copyright

Copyright (c) 2026 Michael A Wright

## License

MIT. See [`LICENSE`](LICENSE) and [`COPYRIGHT`](COPYRIGHT).
