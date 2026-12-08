# The bridge to X_eTaL-graphics

How Forma's output maps onto X_eTaL-graphics (`../X_eTaL-graphics`, read at
6611d8d, 2026-12-05; never changed from here), what works today and what
does not. The asks that follow from it are in
[graphics-asks.md](graphics-asks.md).

## The two sides

**Forma** writes a GLB per model:

- metres, y up (Forma's model (x, y, z) is glTF's (x, z, -y));
- one node a named part (`keep`, `outer_tower_3`, `leaves`);
- POSITION and NORMAL, no texture coordinates;
- a material per part, its base color as a linear factor (Forma converts
  the sRGB color it was given), metallic and roughness, and alpha for a
  translucent one (castle_coast's sea);
- a mesh reused by moving it: the castles' tower roofs are one mesh drawn by
  14 nodes, each with its own translation and scale;
- rig models (saga step 7): the parts nested in groups, one group a joint,
  with the joint table beside the GLB (`<name>.joints.json`, `.joints.xtln`).

**X_eTaL-graphics** draws through `extension/lib/Graphics.xtl` (`"gx:" u_se<
"Graphics"`), run by its host `xetal-xg` (X_eTaL-extensions' `xetal-x` with
the graphics package linked in):

| call | takes |
| ---- | ----- |
| `vertices gx:m_esh! indices` (Graphics.xtl:42) | n by 12 Floats a vertex: x y z, normal x y z, red green blue, u v, texture layer (0 plain); Int indices, three a triangle, counterclockwise outside, **16-bit** (crates/graphics-arrays/src/mesh.rs:63) |
| `mesh gx:i_nstances! rows` (Graphics.xtl:61) | n by 8: x y z, yaw (degrees about y), scale (one number), red green blue multiplying the mesh's colors; all drawn in one draw |
| `(set c_at first) gx:r_ows! rows` | rows rewritten in place, so a frame sends only what moved |
| `gx:c_amera! @`, `camera gx:e_ye! x y z yaw pitch`, `gx:f_og!` | a first-person eye (70 degrees, 0.05 to 1000 m) |
| `gx:t_arget! w h`, `(target c_at camera) gx:r_ender! items`, `target gx:s_ave! path` | offscreen drawing to a PNG (an sRGB target: vertex colors are linear, as Forma's) |
| `gx:w_indow!`, `gx:n_ext!`, `gx:c_ontrols!` | a native window, its events and the keys and mouse |

So the frames agree (y up, metres) and so do the colors (linear). A Forma
GLB maps onto `gx:m_esh!` by flattening it: every node's mesh moved by its
node's transform, its normals by the inverse transpose, its material's base
color on each vertex, u v and layer 0.

## What works today

- `tools/glb-to-gx.mjs IN.glb OUT.xtl [--skip node,...]` does that
  flattening and writes the arrays as an X_eTaL library (`l:vertices`,
  `l:indices`, `l:low`, `l:high`). It is a library, not an `.xtln`: the
  X_eTaL that X_eTaL-graphics pins (bcdd3530, 111 commits behind
  `../X_eTaL` today) has no `d_ata<` and no `[]ARGS`. It reports each mesh
  drawn by several nodes and whether those nodes could be instance rows.
- `models/xetal/castle_plains.xtl` plants its trees with `c:t_rees`
  (`xtl/Castle.xtl`) and writes their places as data,
  `models/gen/castle_plains.trees.xtln`. `models/xetal/plains_tree.xtl` is
  one tree at the origin, the same function: the tree mesh.
- `gx/castle_plains.xtl` draws the castle through X_eTaL-graphics: the castle
  without its trees as one lit mesh (51,704 vertices, 69,240 triangles) and
  the tree (224 vertices) at 144 instance rows in one draw, from two eyes,
  offscreen at 1280 by 720, to two PNGs. On Metal (M1 Ultra) the whole run,
  loading the 5 MB of arrays included, takes 0.8 s, and the PNGs are the same
  byte for byte from run to run.
- `scripts/gx-bridge.sh` (run by `scripts/build.sh`) converts, runs
  `xetal-xg` when it is built (`../X_eTaL-graphics/host/target/release/`,
  or `XETAL_XG`), and copies the PNGs to `files/castle_plains.gx.png` and
  `castle_plains.gx_near.png`: the castle_plains card on xetal.html shows
  them in an X_eTaL-graphics tab. Without `xetal-xg` it writes the arrays and
  says what is missing; the page then has no such tab. This repository never
  builds `xetal-xg` (`scripts/host.sh build` there does).

Instancing is not only faster here, it is what makes the castle fit: the
castle with its trees flattened is 83,960 vertices, more than 16-bit indices
reach, and `gx:m_esh!` refuses it. Without its trees it is 51,704, and the
trees cost 224 vertices and 144 rows.

## What does not map yet

- **Reused meshes with more than a turn about y.** Of the 14 roof nodes, 4
  could be instance rows; 10 are scaled unevenly (1.71 by 1.92 by 1.71: a
  wider, taller roof on the outer towers). An instance row has one scale and
  a yaw, so they are flattened into the castle mesh. Ask T1.
- **Rigs.** A rig is parts whose transforms compose down a tree of joints
  (saga steps 7 and 9; anim.html draws them in Three.js, moving each joint's
  group). Drawn with instance rows, each part would need its whole world
  transform computed in X_eTaL each frame, and rows cannot hold one: a
  shoulder turns about x, not y. Asks T1 and T2.
- **glTF itself.** Every model goes through the converter, losing the node
  names, the hierarchy, the reuse and the materials beyond their color.
  X_eTaL-graphics plans glTF import in Saga 5. Ask T3.
- **Skinning.** Forma's rigs are rigid parts (a part a joint), which T2
  covers; a skinned character (one mesh bent by weighted joints) needs Saga
  5's skeletal animation. Ask T4.
- **Large meshes.** 16-bit indices: 65,536 vertices a mesh. castle_coast
  (41,331) and castle_plains without trees fit; a finer terrain would not.
  Ask T5.
- **Materials.** Metallic, roughness and alpha are dropped (the sea draws
  opaque); there is no texture coordinate to put Forma's colors on a
  texture. Saga 5 plans PBR materials. Ask T6.
- **Light-giving materials.** Forma's emissive color (the goblin's eyes)
  is dropped: the shaders light every mesh by the one sun. Ask T8.
- **The pinned X_eTaL.** No `d_ata<` (`.xtln`) and no program arguments, so
  data is turned into libraries and the output paths are fixed. Ask T7.

## What X_eTaL-graphics has, and plans

Done (its docs/plan.md): Sagas 1 and 1b (wgpu on Metal, Vulkan, DX12, GL;
offscreen and windowed; macOS and Linux), Saga 2 (the X_eTaL bridge: the
extension, the facade, `xetal-xg`, the triangle, the turning cube and the
maze written in X_eTaL), Saga 2b (first-person camera, textures, grid
levels, sprites, fog), Saga 3 (instancing from transform arrays, rows
updated in place, MSAA and fog against moire, the benchmark lab).

Planned: Saga 4, the same demos in the browser (WebGPU); Saga 5, "realistic
rendering": glTF rooms, a skybox, clustered forward point lights and
particles; then PBR materials (glTF metal and roughness), normal maps,
shadow maps, HDR, image-based lighting, SSAO, MSAA then TAA, skeletal
animation (`08-animation`), decals, **glTF import**, and **the castle
scene** (`09-castle`); Saga 6, the evolving-game integration; Saga 7,
terrain from X_eTaL height fields with LOD and GPU-culled vegetation
instancing.

Its castle scene and this repository's castles meet there: castle_plains is
already terrain from a height field, pieces seated on it and trees to
instance. With asks T1 to T3 met, a Forma castle would load as glTF and keep
its parts, its roofs as instances and its trees as rows; with T2, the goblin
on castle_coast's wall walk could be drawn there as anim.html draws it, its
joint angles from the same X_eTaL kinematics (xtl/Kinematics.xtl).
