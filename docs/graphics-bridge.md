# The bridge to X_eTaL-graphics

How Forma's output maps onto X_eTaL-graphics (`../X_eTaL-graphics`, read at
3d2787a, 2026-12-09; never changed from here), what works today and what
does not. The asks that follow from it are in
[xetal-graphics-asks.md](xetal-graphics-asks.md).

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
| `vertices gx:m_esh! indices` (Graphics.xtl:42) | n by 12 Floats a vertex: x y z, normal x y z, red green blue, u v, texture layer (0 plain); Int indices, three a triangle, counterclockwise outside; 16-bit while they fit, 32-bit past 65,536 vertices (graphics-math's `Indices`) |
| `mesh gx:i_nstances! rows` (Graphics.xtl:61) | n by 8: x y z, yaw (degrees about y), scale (one number), red green blue multiplying the mesh's colors; all drawn in one draw |
| `mesh gx:t_ransforms! rows` | n by 13: x y z, a quaternion qx qy qz qw (0 0 0 0 hides), three scales, red green blue; scaled, turned, then moved, as glTF's nodes; one draw |
| `thing gx:g_low! r g b` | light a mesh, grid or set gives off (glTF's emissive), after the lighting and before the fog; a set's times each row's color |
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
  `l:indices`, `l:low`, `l:high`). It reports each mesh drawn by several
  nodes. (It was a library because X_eTaL-graphics' X_eTaL had no
  `d_ata<`; since its T7, 2026-12-11, it has, and the castle's trees come
  in as `.xtln`.)
- `tools/glb-to-gx.mjs IN.glb OUT.xtl --parts` (saga step 16) keeps what
  flattening loses where X_eTaL-graphics can now draw it. The meshes drawn
  by one node are flattened, into one plain mesh and one mesh a
  light-giving material, glowed by the GLB's `emissiveFactor` (`gx:g_low!`,
  ask T8). Each mesh drawn by several nodes stays in its own frame and goes
  as one `gx:t_ransforms!` set, a row a node, its transform decomposed into
  position, quaternion and three scales (ask T1). The library holds a
  function, `l:d_raw @`, that makes them all and gives their ids for
  `gx:r_ender!`, so a program does not change with the GLB's parts.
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
- `gx/neon_city.xtl` (saga step 16) draws the neon city (saga step 15) from
  `--parts`: 18 meshes drawn once (17 of them glowing: neon bands, screens,
  signs, lamps, beacons, the great sign), and the 244 cars and fliers as six
  sets of full transforms (bodies, headlights and tail lights; the lights
  glowing), 41,186 vertices and 25,970 triangles drawn, in fog, from two
  eyes: the skyline and the street at a car's height. 24 draws a view; the
  whole run, the 3 MB of arrays included, takes about 0.7 s on Metal.
- `scripts/gx-bridge.sh` (run by `scripts/build.sh`) converts, runs
  `xetal-xg` when it is built (`../X_eTaL-graphics/host/target/release/`,
  or `XETAL_XG`), and copies the PNGs to `files/<model>.gx.png` and
  `<model>.gx_near.png`: the castle_plains and neon_city cards on xetal.html
  show them in an X_eTaL-graphics tab, and it prints each run's time. Without `xetal-xg` it writes the arrays and
  says what is missing; the page then has no such tab. This repository never
  builds `xetal-xg` (`scripts/host.sh build` there does).

Until 2026-12-09 instancing was also what made the castle fit: flattened
with its trees it is 83,960 vertices, past 16-bit indices, and `gx:m_esh!`
refused it. With 32-bit indices (ask T5) it now draws as one mesh in one
draw; the trees still go as 144 rows of a 224-vertex tree, which is less
to send.

## What does not map yet

- **Rigs.** A rig is parts whose transforms compose down a tree of joints
  (saga steps 7 and 9; anim.html draws them in Three.js, moving each joint's
  group). Drawn with instance rows, each part would need its whole world
  transform computed in X_eTaL each frame. Full-transform rows (T1) can
  now hold one, so that works today with the math in X_eTaL
  (xtl/Kinematics.xtl); a node tree composed in the renderer is ask T2,
  done in its Saga 5 step 1 (`gx:t_ree!`, `gx:p_ose!`). Used since saga
  step 21: gx/robot_arm_rig.xtl poses robot_arm_rig by rows, each joint's
  node turned about its pivot (`k:a_bout`, moved into the GLB's frame: y
  up, metres) less its rest angle, as anim.html turns each joint's group.
  The pose models/robot_arm.forma is built in draws as Forma renders it.
- **glTF itself.** Every model goes through the converter, losing the node
  names, the hierarchy, the reuse and the materials beyond their color.
  Ask T3: glTF import with the nodes is done in X_eTaL-graphics' Saga 5
  step 2 (`gx:g_ltf!`); robot_arm_rig is loaded that way (15 nodes, 7
  draws), the others still go through the converter.
- **Skinning.** Forma's rigs are rigid parts (a part a joint), which T2
  covers; a skinned character (one mesh bent by weighted joints) needs Saga
  5's skeletal animation. Ask T4.
- **Materials.** Metallic, roughness and alpha are dropped (the sea draws
  opaque); there is no texture coordinate to put Forma's colors on a
  texture. Ask T6: metal-roughness and alpha are done in X_eTaL-graphics'
  Saga 5 step 3 (read from GLBs), not yet used here (the converter drops
  them).
- **Night.** Light-giving materials glow now (T8), but the renderer's light
  is fixed (one sun, a little ambient) and the background is the fog's
  color, so the neon city draws lit, as at dusk, not at night as Cycles
  draws it; and there is no bloom yet (Saga 5 step 5, hdr).
- **Light-giving materials in the plain converter.** Without `--parts` a
  model is one mesh, so its emissive colors are dropped (the goblin's eyes);
  `--parts` glows them.
- **The pinned X_eTaL.** Was: no `d_ata<` and no program arguments. Ask
  T7, done 2026-12-11 (57465fc): data come in as `.xtln`, output paths as
  arguments.

## What X_eTaL-graphics has, and plans

Done (its docs/plan.md): Sagas 1 and 1b (wgpu on Metal, Vulkan, DX12, GL;
offscreen and windowed; macOS and Linux), Saga 2 (the X_eTaL bridge: the
extension, the facade, `xetal-xg`, the triangle, the turning cube and the
maze written in X_eTaL), Saga 2b (first-person camera, textures, grid
levels, sprites, fog), Saga 3 (instancing from transform arrays, rows
updated in place, MSAA and fog against moire, the benchmark lab; and, from
this repository's asks, 32-bit indices, glow and full-transform rows).

Planned: Saga 4, the same demos in the browser (WebGPU); Saga 5, "realistic
rendering" (its steps proposed 2026-12-09 with this repository's asks first:
node trees, glTF import, materials, then rooms, shadows, HDR, skinning and
the castle): glTF rooms, a skybox, clustered forward point lights and
particles; then PBR materials (glTF metal and roughness), normal maps,
shadow maps, HDR, image-based lighting, SSAO, MSAA then TAA, skeletal
animation (`08-animation`), decals, **glTF import**, and **the castle
scene** (`09-castle`); Saga 6, the evolving-game integration; Saga 7,
terrain from X_eTaL height fields with LOD and GPU-culled vegetation
instancing.

Its castle scene and this repository's castles meet there: castle_plains is
already terrain from a height field, pieces seated on it and trees to
instance. With T1, T2 and T3 met (T2 and T3 used for the robot arm), a Forma castle would load as
glTF and keep its parts, its roofs as instances and its trees as rows; with T2, the goblin
on castle_coast's wall walk could be drawn there as anim.html draws it, its
joint angles from the same X_eTaL kinematics (xtl/Kinematics.xtl).
