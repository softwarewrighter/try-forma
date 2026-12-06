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
| Goblin, elf, dwarf, orc, troll | `models/{goblin,elf,dwarf,orc,troll}.forma` | Organic characters: `def` helpers for ellipsoids (`sphere` → `scale` → `rot` → `move`) and capsules (`tube` + spheres), many-way `add` unions, `smooth()` shading, one part per material, emissive eyes |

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
