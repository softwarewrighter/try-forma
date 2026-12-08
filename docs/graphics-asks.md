# Asks of X_eTaL-graphics

What try-forma needs from X_eTaL-graphics to draw Forma's models, rigs and
castles there, in the form of that repository's docs/xetal-asks.md. Found
while building the bridge ([graphics-bridge.md](graphics-bridge.md): Forma
GLBs as `gx:m_esh!` arrays, castle_plains drawn with its trees instanced).
X_eTaL-graphics is read here, at 6611d8d (2026-12-05), and never changed
from this repository. Asks are drafts: filing one there is the user's
decision. None is filed yet.

Re-checked 2026-12-08: X_eTaL-graphics is still at 6611d8d (its remote's
HEAD too), so every "Answered" below still holds. Added since the drafts:
evidence from the assembly cell (saga step 14: the cell's parts, board and
bench drawn by Forma) and the neon city (step 15, under way), and ask T8,
light-giving materials.

Paths below are in X_eTaL-graphics unless marked try-forma.

## Instances and transforms

### 1. Instance rows that turn every way

Answered: a row is x y z, yaw, scale, red green blue
(crates/graphics-arrays/src/instances.rs:6, `INSTANCE_FLOATS = 8`;
extension/lib/Graphics.xtl:56-61): one turn, about y, and one scale.

Found: Forma reuses a mesh by moving it. castle_plains draws its roof mesh
from 14 nodes; 4 fit a row, 10 are scaled unevenly (1.71 by 1.92 by 1.71,
the outer towers' roofs) and must be flattened into the castle mesh
(try-forma tools/glb-to-gx.mjs reports this for every GLB). A rig's parts
turn about any axis: the goblin's shoulder turns about x.

Found since (2026-12-08): the cell's bench (try-forma cell_bench) stores 43
meshes for 193 nodes, where Blender's models of the same bench store a mesh
an object (Forma 86 meshes, Blender 222, for the cell's 25 models; try-forma
docs/plan.md, "The assembly cell"): the rack's 16 posts are one mesh, the
tray's pockets another, and so on, each placed by a node. The neon city
(X_eTaL-extensions' NeonCity.xtl, seed 7) is over 1,000 boxes: 424 make
its towers, 427 stand on the roofs, about 220 make the street. Each box
has its own width, depth and height. With three scales a row, one unit-box
mesh would draw the whole city as instances; with one scale, every box is
mesh data of its own.

- **Ask T1** (X_eTaL-graphics): a second row layout for `gx:i_nstances!`
  and `gx:r_ows!` with a full transform: x y z, a rotation (a quaternion,
  x y z w, or yaw pitch roll), three scales, red green blue (13 Floats), or
  a 4 by 4 matrix (16, then the color). The 8-Float row stays for the
  common case.

### 2. Parent and child transforms, for rigid-part rigs

Not settled: there is no hierarchy; every mesh and instance is placed in
the world.

Found: try-forma's rigs (robot_arm_rig, goblin_rig; try-forma
docs/plan.md, saga steps 7 and 9) are parts in a tree of joints. Each joint
turns about its axis through its pivot, and its children follow. The joint
table holds parent, pivot, axis, limits and rest angle a joint. anim.html
draws them in Three.js by setting one local transform a joint and letting
the scene graph compose them; the tracks are a row of joint angles a frame
(try-forma models/gen/*.anim.json).

Found since (2026-12-08): the assembly cell's arm is a third such rig, given
as Denavit-Hartenberg rows (X_eTaL-extensions extensions/cell/rigs/arm.toml).
Its Blender models keep the cell's asset contract: one node a joint, its
local z the axis, so its player poses the arm by turning nodes. T2 would
let X_eTaL-graphics play the same rows.

- **Ask T2** (X_eTaL-graphics): a node tree, made once: meshes, each with a
  parent (an index, 0 none) and a rest transform. Then a call per frame with
  one local transform a node (a row as in T1), so a frame of a 13-joint
  goblin is a 13-row array and the composition runs in the renderer. A
  variant that takes joint angles about fixed axes and pivots (the joint
  table as it is) would let a track drive it with no math in the program.

## Assets

### 3. glTF import with the node hierarchy

Not settled: glTF import is planned for Saga 5 (docs/plan.md, "Saga 5 --
realistic rendering", moved there from Saga 2b), its scope not yet written.

Found: Forma's GLBs carry what the bridge now loses by flattening: names
(one node a part: `keep`, `outer_tower_3`), mesh reuse by node transforms,
nesting (a rig's groups), and materials (base color, metallic, roughness,
alpha).

- **Ask T3** (X_eTaL-graphics): `gx:g_ltf! path` loads a GLB keeping its
  nodes as a T2 tree, and gives their names (or a name's index), so a
  program can move one by name (`"shoulder_r"`). Meshes drawn by several
  nodes are loaded once. Forma's GLBs (glTF 2.0, POSITION and NORMAL, no
  texture coordinates, no textures, pass the Khronos validator) are a ready
  test set: try-forma's www/files/*.glb.

### 4. Skinning

Not settled: skeletal animation is planned for Saga 5 (`08-animation`).

- **Ask T4** (X_eTaL-graphics, later): skinned meshes (glTF JOINTS_0 and
  WEIGHTS_0, inverse bind matrices) posed by the same per-frame joint rows
  as T2, so a program animates a rigid rig and a skinned one the same way.
  Rigid parts (T2) first: Forma's rigs need only that.

### 5. Meshes over 65,536 vertices

Answered: indices are 16-bit (crates/graphics-arrays/src/mesh.rs:63-79);
a larger mesh is refused ("index ... is out of range").

Found: castle_plains with its trees is 83,960 vertices, refused; without
them, 51,704 (the trees go as instances). A height field a little finer than
castle_plains' 110 by 110 grid would pass the limit by itself.

- **Ask T5** (X_eTaL-graphics, small): 32-bit indices when a mesh has more
  than 65,536 vertices (wgpu's `IndexFormat::Uint32`; every profile
  supports it).

### 6. Material parameters

Answered: a vertex has a color and a texture layer (mesh.rs:6, 12 Floats);
lighting is one directional light, diffuse, plus a little ambient (shaders/wgsl/lit.wgsl), with no metallic or roughness and no transparency.

Found: Forma's materials have a color, metallic, roughness and alpha;
castle_coast's sea is translucent (alpha 0.55, transmission 0.4) and draws opaque.

- **Ask T6** (X_eTaL-graphics, with Saga 5's PBR): a material per mesh (or
  per instance set): metallic, roughness and alpha, drawn translucent after
  the opaque meshes, as glTF's `alphaMode: BLEND`.

### 7. Materials that give off light

Not settled: lit.wgsl and instanced.wgsl shade with one directional
light and a little ambient, then fog; sprites are unlit but cut out of
sprite art. No material gives off light of its own.

Found: Forma's materials have an emissive color (`mat(..., emissive=(r,
g, b))`), written to the GLB as glTF's `emissiveFactor`: the goblin's eyes
(try-forma www/files/goblin.glb). The neon city lights itself: its neon
bands, screens, lamps, beacons and signs are all light-giving
materials (NeonCity.xtl, Cycles.xtl's `cy:n_eon` and `cy:s_creen`), and
at night under fog they are most of what shows. Drawn by lit.wgsl they
would be dark boxes.

- **Ask T8** (X_eTaL-graphics, small): an emissive color per mesh (or a
  vertex flag, as the texture layer is), added after the lighting and
  before the fog, and read from glTF's `emissiveFactor` once T3 loads
  GLBs. A glow around bright pixels (bloom) can come later with Saga 5.

## Pinning

### 8. A pinned X_eTaL with data files and program arguments

Answered: XETAL_COMMIT is bcdd3530, which X_eTaL-extensions' pin
(EXTENSIONS_COMMIT ecf574e4) pairs with; `xetal-xg` runs programs with that
X_eTaL.

Found: it has no `d_ata<` for `.xtln` data files and no `[]ARGS`. try-forma
writes its data as `.xtln` (joint tables, the castle's wall walks and trees)
and its programs take their output path as an argument; for `xetal-xg` the
data are rewritten as libraries and the output paths are fixed in the
program.

- **Ask T7** (X_eTaL-graphics with X_eTaL-extensions): move the pins to an
  X_eTaL with `d_ata<` and `[]ARGS` when X_eTaL-extensions moves its own (the
  pins pair, scripts/pins.sh --check), and have `xetal-xg` pass the words
  after the program to it as `xetal run` does.
