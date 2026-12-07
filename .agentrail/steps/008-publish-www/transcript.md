# Transcript: step 008-publish-www

- session: `c33b2aa5-0a4b-40d2-a813-d74b49969dd1`
- log lines: 2735–3048 (314 lines)
- log sha256: `3293cd1bce9322b0e6a003d6cc846639bb63bd8ecec3c7b0aabaebee13e8258c` (the log's first 3048 lines)
- commits: 8a4c10a56867a45ff3a6f96410e62b08860d4dc1
- tokens: 70 input, 24954 output, 6692579 cache read, 63384 cache write

Prompts and replies only. Tool calls, tool results, thinking and metadata are
omitted; the full log is kept outside the repository (`agentrail sessions path`).

---

**Assistant** · 2026-12-07T20:35:53.746Z

Committed. Now the step record, then push:

Step 7 (rig-ready export) is finished, committed and pushed, and the full check passes. The robot arm and the goblin now come as rigs: their moving parts are separate, and each has a joint table describing how they turn.

**The two rigs** (in the new Rigs tab on `xetal.html`, each with a link to its joint table):
- **`robot_arm_rig`:**
  - 5 joints: waist, shoulder, elbow, wrist pitch, wrist roll.
  - 9 parts, built in an upright rest pose (upper arm vertical, forearm level).
- **`goblin_rig`:**
  - 13 joints: spine, neck and head, plus a shoulder, elbow, hip, knee and ankle on each side.
  - 16 parts. The ends of each limb capsule are the joint points, so those points form its skeleton.
  - It looks the same as the original goblin; I checked its render.

**How they're built**
- Each part sits in a glTF group named after the joint that moves it. The groups nest the way the joints do, so the GLB's node tree is the joint tree.
- Beside each model's script, the program writes `models/gen/<name>.joints.json`. For each joint it gives the parent, pivot point, axis, angle limits, rest angle and the parts it moves.
- To animate, a player rotates a joint's group about its pivot.
- New pieces:
  - `xtl/Rig.xtl` writes the tables (11 tested examples).
  - `f:g_roup` in `Forma.xtl` puts a part into a group.
  - `tools/check-rigs.mjs`, now part of `scripts/check.sh`, checks each table against its GLB.
- The checker caught a real mistake on its first run: the wrist-roll pivot wasn't on any part. I moved it to where the gripper meets the wrist. I also checked that the checker rejects a deliberately broken table.

**Things the next steps need to know about Forma's output:**
- Groups carry no position or rotation of their own, so the parts stay in model coordinates. That's why the pivots live in the table and not in the GLB.
- The GLB is Y-up and in metres, so the arm, modelled in millimetres, needs a scale factor. The table records it as `glbScale`.
- Forma reuses one mesh for parts of the same shape, such as the arm's three joint pins. This is harmless.

As before, `out/vase.glb` shows as modified after every build. I left it out of the commit.

Next is step 8, `xtl/Kinematics.xtl`: positioning links from joint angles, two-bone limb reaching, turning to look at a point, and a walk cycle. It will be tested against these joint tables. Say "go" to start it.

---

**User** · 2026-12-07T21:29:34.243Z

should ./out be gitignored?

---

**Assistant** · 2026-12-07T21:29:46.524Z

I'd ignore part of it, not all of it.

**Why `out/` is committed now:** the README shows `out/*.png` images, and GitHub can only display them if they're in the repo. The preview pages also link to the `.glb` and `.svg` files.

**What it costs:**
- `out/` is 25 MB across 69 files: 13 MB of SVG blueprints, 11 MB of GLBs and 2.1 MB of PNGs.
- Every model change commits new copies of its files, so the history keeps growing. `.git` is already 12 MB.
- `out/vase.glb` comes out slightly different on every build even when the vase hasn't changed. That's why it keeps showing as modified.
- Everything in `out/` can be rebuilt with `scripts/build.sh` in a few seconds.
- The pages aren't published (GitHub Pages isn't enabled on this repo), so only someone who has built the repo locally uses the GLB and SVG links anyway.

**Recommendation:**
- Keep `out/*.png` committed so the README images still show on GitHub.
- Add `out/*.glb` and `out/*.svg` to `.gitignore` and remove them from git with `git rm --cached`. That drops about 24 MB from future commits and ends the vase noise.
- The preview pages would then need a `scripts/build.sh` before opening them, which you do anyway. `check.sh` builds first, so its tests that every linked file exists still pass.
- One caveat: if you later publish the pages on GitHub Pages, they'll need the GLBs. A small Actions workflow could build them there, so the repo still wouldn't have to store them.

Files already in history stay there unless you rewrite history, which I wouldn't do for 12 MB.

Want me to make that change? It would be its own small commit, and I'd update the README and the `CLAUDE.md` note that says `out/` is committed.

---

**User** · 2026-12-07T21:30:06.437Z

why does vase change?

---

**Assistant** · 2026-12-07T21:30:15.468Z

The changes are confined to the fluted vase's vertex positions and normals. I'll measure how large they are, and check which operations the fluted part uses:

Same vertices, different order. Next I'll check whether the triangle indices change along with them, which decides whether the mesh is truly the same:

Same triangles, different numbering. To find which operation does it, I'll build the fluted part with and without `shell` and `smooth`, three times each:

`shell` is the cause: the loft alone is stable, and adding `shell(0.35)` makes it vary. A shelled cylinder stays stable, though. I'll look at how Forma implements `shell`:

The cylinder takes a quick path for straight-sided (prism) shapes. The loft takes the general path, which cuts out a cavity with a boolean. I'll look for hash-set iteration in those two places:

Forma doesn't use threads, so the variation must come from iterating a Rust `HashMap`, whose order is randomized per process. I'll look at where the shell path loops over its maps:

The vase's shape doesn't change. Forma just writes the same triangles in a different order on each run, and that's enough to change the file's bytes.

**What I measured:**
- Of the vase's two parts, only `fluted` differs between runs.
- Across runs the GLB has the same size and the same JSON header; only the binary vertex data differs.
- Comparing two runs, the fluted part has the same set of vertices (same positions and normals), just in a different order.
- The index buffer changes to match, so every triangle is the same. I checked all 6,140 by their corners: each run gives the same triangles.
- The rendered vase and its strict-check results are identical every time.

**Which operation does it:** I rebuilt each variant three times.

| Variant | Same bytes every run? |
|---|---|
| `loft` alone | yes |
| `loft \| smooth()` | yes |
| `loft \| shell(0.35)` | **no** |
| `cyl \| shell \| smooth` | yes |
| `revolve \| smooth`, `sphere \| smooth` | yes |

So `shell()` on a curved, non-prism shape triggers it.

**Likely cause in Forma's source:**
- `shell_solid` in `forma-core/src/ops.rs` has a fast path for straight-sided shapes: it offsets the 2D outline. That's why the shelled cylinder (and the mug) stay stable.
- A loft goes down the general path instead, which builds a cavity and subtracts it with a boolean. That code uses Rust `HashMap`s, and Forma doesn't use threads.
- Rust randomizes `HashMap` iteration order in each process, so somewhere on that path the iteration order leaks into vertex numbering.
- I didn't pin down the exact line. The engine's own comments call the boolean code "zero-HashMap", so the leak is probably in the shell's cavity construction or the mesh adjacency it uses.

**Why only the vase:** it's the only model with a shell on a non-prism shape.

**What to do about it:**
- This is a small determinism bug for Forma upstream. The fix there is to iterate in sorted order (`BTreeMap`, or sort the keys) on that path. I won't change the sibling repo from here, per the project rules. I can write up a bug report with the three-line reproduction above if you'd like to file it.
- In this repo it's one more reason to stop committing the GLBs, as discussed. Otherwise, leaving `vase.glb` out of commits, as I've been doing, is harmless.

---

**User** · 2026-12-07T21:31:42.978Z

maybe have a ./www folder for things that are "published" (generally once or if/when actually changed) and move "blessed" binary artifacts there deliberately, and gitignore ./out and ignore changes that are not determinstic or that do not warrant re-publishing

---

**Assistant** · 2026-12-07T21:32:01.308Z

That's a cleaner split than mine. `out/` becomes a local build area, and `www/` becomes the published site, refreshed only by a deliberate step that copies across real changes. It's unplanned work, so I'll add it to the saga as its own step ahead of the kinematics step, then do it.

I'll check how the page tests find files, since the site will move into a directory:

Next `build.sh`, which now assembles the whole site in `out/`:

Now `scripts/publish.py`, which publishes only meaningful changes:

Next: ignore `out/`, stop tracking the old root pages and `out/`, then build and do the first publish:

The first publish added 108 files. Now the point of all this: rebuild without changing anything, and check what publishing would do:

The vase bytes differ, but publishing keeps the published copy. Now the opposite case: a real geometry change must not be hidden. I'll nudge one vertex in a copy and compare:

A one-centimetre move counts as a change. Now the full gate:

The gate passes, covering both `out/` and `www/`. Next the docs: README image paths and the build and preview instructions:

I'll confirm every README image resolves under `www/`, run the gate, then commit:
