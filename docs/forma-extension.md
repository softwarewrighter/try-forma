# Proposal: a native `forma` extension for X_eTaL-extensions

Status: proposed (saga step 18, 2026-12-09; the user chose to propose it).
This is the design. The asks themselves, one per repository, are
[xetal-extensions-asks.md](xetal-extensions-asks.md) (E1 the extension,
E2 the X_eTaL pin) and [forma-asks.md](forma-asks.md) (F1, the font;
not needed for the extension). They are drafts, not filed: whether and
when they go out is the user's decision. Each repository's own agent
does its part; nothing here changes X_eTaL-extensions or Forma.

| Repository | Work | When |
| --- | --- | --- |
| X_eTaL-extensions | E1: `extensions/forma`; E2: move its X_eTaL pin | first |
| try-forma | use it: "try-forma's side" below | after E1 and E2 land |
| Forma | F1, the font (optional, separate) | any time |

## What it is for

In try-forma an X_eTaL program writes Forma-Pipe text, and a shell
script runs `forma eval --strict` on it afterwards. The program never
sees what Forma made of its text. It works: 21 models, all watertight.
What the program cannot do is look at the result and act on it:

- **Check itself.** `xtl/Forma.xtl`'s 83 doc examples test the text it
  writes, not the solids. A doc example that said "this box is
  watertight, volume 6, size 1 2 3" would test both.
- **Fit things to what was built.** `xtl/Blocks.xtl` works out a
  label's width from the font's pitch (6/7 of the height a character);
  `xtl/Castle.xtl` seats a piece on the ground from the ground function,
  not from the piece. With Forma's bounding boxes, a program places by
  what Forma actually built: a label scaled to its block, a roof on the
  tower it is given.
- **Search.** The castles' terrain needed noise periods of several grid
  cells, or the thickened sheet passes through itself and `--strict`
  fails. That was found by trial, by hand. A program could try a
  period, ask Forma whether the sheet is watertight, and back off.
- **Find what the pictures hid.** Put together, the cell bench showed
  that the fixtures float (the microscope's posts stand 292 mm above
  the floor). `forma lint --report-disjoint` reports every pair of
  parts as touching, intersecting or apart, with the distance
  (`arm_plate<->scope_beam=DISJOINT(689.9866)`); a test in X_eTaL could
  require that every fixture touches the bench.

## How: run the `forma` program, as the blender extension runs Blender

X_eTaL-extensions' `extensions/blender` finds a Blender program and runs
it (`bl:r_un!`), returning text. A `forma` extension would do the same
with the `forma` program and its `--json` output, rather than linking
Forma's Rust crates (`forma-lang`'s `eval_script` returns the same
`Observation` in process):

- **No code dependency either way.** X_eTaL-extensions would not build
  Forma, and its Cargo.lock would not carry Forma's dependencies; Forma
  changes on its own schedule (try-forma builds against a sibling
  checkout, at 089f2df as this is written).
- **The same Forma as the build.** It finds the program the way
  try-forma's `scripts/build.sh` does: `FORMA`, then `forma` on the
  `PATH`, then nothing (the facade says "" and the program can skip).
- **Fast enough.** A small model evaluates in about 40 ms with the
  process start (ring: 44 ms); the 25 cell models in 0.16 s. Linking in
  process would save the start, a few milliseconds a call, and could
  come later behind the same functions.

## The functions

The ABI (docs/abi-v1.md there) has Bool, Int, Float, Text and arrays,
no records, and two arguments at most. So a report comes back as text
and the numbers as a Float matrix, a row a part, with the names in the
same order (Forma sorts parts by name).

| Function | Signature | What it gives |
| --- | --- | --- |
| `fm:a_bout @` | unit -> text | the extension's name and version |
| `fm:f_orma @` | unit -> text | the `forma` program found, or "" |
| `script fm:e_val! flags` | text text -> text | `forma eval` of the script with the flags (`--strict`, `--unit mm`, ...): Forma's text report, "OK [ms] parts=N" and a line a part, or its error |
| `script fm:n_ames! flags` | text text -> text | the part names, one a line, in the rows' order |
| `script fm:m_easure! flags` | text text -> Float matrix | a row a part: watertight (1 or 0), non-manifold edges, boundary edges, components, genus, volume, surface area, bbox min x y z, bbox max x y z (13 columns) |
| `script fm:l_int! flags` | text text -> text | `forma lint` with the flags (`--report-disjoint`, `--contact-tolerance 0.5`): its findings and contacts |
| `script fm:b_uild! out` | text text -> text | `forma eval --scene --out out` (and `--render` when out ends in .png): what it wrote, or the error |

Paths are confined to the working directory, as the blender extension
confines them. The script goes to Forma on standard input (`forma eval
-`), so nothing is written for an evaluation.

A facade `lib/FormaRun.xtl` (alias `fm:`) would bind them with
`ffi:b_ind<`. It must not be called `Forma.xtl`: try-forma's
`xtl/Forma.xtl` (alias `f:`) writes the text, and both are on
XETAL_PATH. The step that asked for this named it `f:e_val!`; that
would be `fm:e_val!`, beside the library that writes the text.

## How try-forma would use it

```
"f:" u_se< "Forma"
"fm:" u_se< "FormaRun"
box := "box" f:p_art f:b_ox 1 2 3
row := 1 s_elect (f:s_cript e_nclose box) fm:m_easure! "--strict"
## row: 1 0 0 1 0 6 22 -0.5 -1 -1.5 0.5 1 1.5
```

- **Doc examples on solids** in `Forma.xtl`, `Castle.xtl` and
  `Blocks.xtl`: each shape's example also gives its watertightness and
  size.
- **A gate step in X_eTaL**: `xtl/tests/solids.xtl` evaluates every
  generated script and checks what the models promise (the castles'
  pieces stand on the terrain, the bench's fixtures touch something,
  the rigs' pivots lie in their parts), beside `xtl/tests/kinematics.xtl`.
- **The terrain search** in `c:t_errain`: halve the noise amplitude
  until the sheet is watertight, and say so.

## What stands in the way

- **The pinned X_eTaL.** Extensions run in X_eTaL-extensions' host
  `xetal-x`, built on the X_eTaL it pins (bcdd3530). try-forma's models
  run on a newer one (98e174e): the rigs and the animation read `.xtln`
  data with `d_ata<`, which the pin lacks. Ask E2 moves the pin
  (X_eTaL-graphics' ask T7 waits on the same move).
- **Two kinds of run.** Plain `xetal run` has no extensions, so
  `Forma.xtl` must not import `FormaRun.xtl`; the checks go in their own
  files, run with `xetal-x`, and are skipped when it is not built.
- **Text in, text out.** The report is parsed back in X_eTaL only where
  the matrix does not carry it (lint's contacts). A records type in the
  ABI (demo-extensions has one) would make this a table, not text.

## try-forma's side (after E1 and E2)

Work for this repository's agent once the extension is there:

1. `scripts/xetal-path.sh`: find `xetal-x` (beside X_eTaL-extensions, as
   `gx-bridge.sh` finds `xetal-xg`) and put `extensions/forma/lib` on
   XETAL_PATH for it; never build it from here.
2. `xtl/tests/solids.xtl`, run with `xetal-x` by `scripts/check.sh` and
   skipped (with a line saying so) when `xetal-x` or `forma` is missing:
   every generated script measured, and the promises checked (castle
   pieces on the terrain, bench fixtures touching something, rig pivots
   inside their parts).
3. Doc examples on solids in `Forma.xtl`, `Castle.xtl` and `Blocks.xtl`
   only if `xetal doc --test` can run them with the extension; otherwise
   they stay in `xtl/tests/`.
4. The terrain search in `c:t_errain`, as a separate step: it changes
   generated models, so it is published and looked at like any model
   change.
