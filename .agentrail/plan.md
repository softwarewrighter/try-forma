# xetal-to-forma

Saga 1 of try-forma (docs/plan.md, "Next goal: X_eTaL generates the inputs
for Forma"): write models as X_eTaL programs that print Forma-Pipe, built by
Forma into GLB / PNG / SVG, and shown on a new preview page, xetal.html.

Sources: ../X_eTaL (language, xetal run, lib/Geometry3D.xtl, lib/Svg.xtl as
the model for a text-emitting library), ../X_eTaL-libraries,
../X_eTaL-extensions (extensions/cell parts and CellModels.xtl,
extensions/blender and NeonCity.xtl), ../X_eTaL-tensors. Forma:
../../wrong-nebula/forma (forma spec, SKILL.md).

Spike findings (docs/plan.md): xetal run also prints every top-level value;
f_ormat gives float noise; a top-level p_rint! prints twice.

Rules: scripts/check.sh is the gate (all models build --strict, glTF
validator clean, preview pages pass their jsdom tests); run it before every
commit; look at every new model's 4-view PNG before calling it done; docs
ASCII-only; commit .agentrail with the work; push.

## Steps

1. check-gate -- scripts/check.sh: build all models --strict, validate GLBs,
   jsdom test of index.html; dev tools (jsdom, gltf-validator) in a
   package.json under tools/.
2. forma-lib -- xtl/Forma.xtl (alias f:): numbers, points, primitives, pipe
   ops, materials, named parts, a joined script; doc examples tested.
3. pipeline -- models/xetal/*.xtl -> models/gen/*.forma -> out/; clean
   extraction of the Forma text; wired into build.sh and check.sh.
4. xetal-page -- xetal.html: each X_eTaL program, its generated Forma-Pipe
   and the results; linked to and from index.html; jsdom tested.
5. array-demos -- spiral staircase, computed-profile vase, truss bridge,
   geodesic dome.
6. library-demos -- models from X_eTaL-libraries (Csv bar chart,
   Polynomials profile, Graphs truss).
7. cell-parts -- the cell parts library as Forma components; a populated
   PCB; the cell bench from CellModels.xtl numbers.
8. neon-city -- NeonCity from a seed as a Forma scene; compare with Blender.
9. tensor-blocks -- tensor shapes and layouts as 3D blocks.
10. wrap-up -- README, plan, findings, and the native-extension question.
