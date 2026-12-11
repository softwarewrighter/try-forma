# Asks of X_eTaL-extensions

What try-forma needs from X_eTaL-extensions so its X_eTaL programs can
check and fit the solids Forma builds from them, in the form of that
repository's docs/xetal-asks.md. Found while wrapping up the xetal-to-forma
saga (try-forma docs/plan.md, "Wrap-up"). The design behind E1 is
[forma-extension.md](forma-extension.md); what try-forma does once these
land is its last section.

X_eTaL-extensions is read here, at ecf574e4 (EXTENSIONS_COMMIT), and never
changed from this repository. These asks are drafts, not filed: whether and
when they go there is the user's decision. Each is work for that
repository's own agent; none needs a change in X_eTaL or Forma.

Where they stand (2026-12-09):

| Ask | What | X_eTaL-extensions | Used here |
| --- | ---- | ----------------- | --------- |
| E1 | a `forma` extension: run Forma on a script, return its report | not filed | |
| E2 | move the X_eTaL pin past `d_ata<` | not filed (X_eTaL-graphics moved its own past it: T7, 57465fc) | |

Paths below are in X_eTaL-extensions unless marked try-forma.

## E1. A `forma` extension

Found: in try-forma an X_eTaL program writes Forma-Pipe text and a shell
script runs `forma eval --strict` on it afterwards, so the program never
sees what Forma built. It cannot test its solids (try-forma's Forma.xtl
has 83 doc examples, all on text), place things by their real size (a
label's width is worked out from the font's pitch), search (the castles'
terrain noise was tuned by hand until the thickened sheet stopped passing
through itself), or check an assembly (the cell bench's fixtures float
292 mm above the floor; `forma lint --report-disjoint` says which parts
touch, which are apart and by how much).

- **Ask E1** (X_eTaL-extensions): `extensions/forma`, built like
  `extensions/blender`: a Rust crate that finds the `forma` program
  (`FORMA`, then `forma` on the PATH; "" when there is none) and runs it,
  the script on standard input (`forma eval --json -`), and a facade
  `lib/FormaRun.xtl`, alias `fm:` (not `Forma.xtl`: try-forma's library
  of that name, alias `f:`, writes the text and is on the same path).
  The functions, within ABI V1 (arity 2 at most, no records):

  | Function | Signature | What it gives |
  | --- | --- | --- |
  | `fm:a_bout @` | unit -> text | the extension's name and version |
  | `fm:f_orma @` | unit -> text | the `forma` program found, or "" |
  | `script fm:e_val! flags` | text text -> text | Forma's report ("OK [ms] parts=N", a line a part), or its error |
  | `script fm:n_ames! flags` | text text -> text | the part names, one a line, in the rows' order (sorted) |
  | `script fm:m_easure! flags` | text text -> Float matrix | a row a part: watertight (1 or 0), non-manifold edges, boundary edges, components, genus, volume, surface area, bbox min x y z, bbox max x y z (13 columns) |
  | `script fm:l_int! flags` | text text -> text | `forma lint` with the flags (`--report-disjoint`): findings and contacts |
  | `script fm:b_uild! out` | text text -> text | `forma eval --scene --out out` (`--render` for a .png): what it wrote, or the error |

  Output paths confined to the working directory, as `bl:w_rite!`
  confines them. Tests can skip when `fm:f_orma @` is "", as the blender
  extension's do without Blender.

  Expected, for a 1 by 2 by 3 box (measured with Forma 089f2df):

  ```
  "fm:" u_se< "FormaRun"
  "block = box(1, 2, 3)" fm:m_easure! "--strict"
  ## 1 0 0 1 0 6 22 -0.5 -1 -1.5 0.5 1 1.5
  ```

  Why run the program and not link Forma's crates (`forma-lang`'s
  `eval_script` gives the same observation in process): no Forma code or
  dependencies in this repository's build, and the same Forma the models
  are built with. A run costs about 40 ms with the process start
  (try-forma's ring: 44 ms; its 25 cell models: 0.16 s in all).

## E2. An X_eTaL pin with `d_ata<`

Found: extensions run in `xetal-x`, built on the X_eTaL in XETAL_COMMIT
(bcdd3530). try-forma runs on a newer X_eTaL (`../X_eTaL` at ce7c608c): its rigs and
animation programs import `.xtln` data with `d_ata<`, which bcdd3530 does
not have, so they cannot run in `xetal-x`. Programs using E1 would mostly
be checks (try-forma's `xtl/tests/`), and those read the rigs' tables.
X_eTaL-graphics no longer waits on it: it took up T7 itself (57465fc,
2026-12-11), pinning X_eTaL c8b09e7a, newer than this repository's
bcdd3530, with the rule that its X_eTaL is the same as this repository's
or newer; this repository's SDK and loader still build there.

- **Ask E2** (X_eTaL-extensions): move XETAL_COMMIT to an X_eTaL with
  `d_ata<` and `.xtln` (ce7c608c or later; X_eTaL-graphics uses
  c8b09e7a), as its README's "Moving to a
  newer X_eTaL" describes.
