# Transcript: step 019-asks-files

- session: `c33b2aa5-0a4b-40d2-a813-d74b49969dd1`
- log lines: 10048–10375 (328 lines)
- log sha256: `87c6747fa82d0087c17911ee3e459166237da842c1da5dd405e572dff6901722` (the log's first 10375 lines)
- commits: cc93af809808be7045697204b380006f38f3f0f2
- tokens: 82 input, 21997 output, 4824833 cache read, 235700 cache write

Prompts and replies only. Tool calls, tool results, thinking and metadata are
omitted; the full log is kept outside the repository (`agentrail sessions path`).

---

**Assistant** · 2026-12-09T23:03:41.887Z

Step 18 (wrap-up) is done, and with it the `xetal-to-forma` saga. The gate passed, and everything is committed and pushed (`7ebec25`, `2e2c08f`).

**The Forma extension proposal** (`docs/forma-extension.md`), written as a proposal since that's what you picked:
- **What it adds:** X_eTaL programs could check their own solids. Today a shell script runs Forma after the program is finished, so the program never sees the result.
  - Doc tests could check the solids, not just the text.
  - Labels and roofs could be sized from what Forma actually built.
  - The castle terrain could tune itself until it's watertight, which I did by trial and error.
  - A test could require that the bench's fixtures touch something. `forma lint --report-disjoint` already reports which parts touch or are apart, with distances.
- **How it works:** like the blender extension, it runs the `forma` program with `--json`, so neither repo needs the other's code. Each call costs about 40 ms.
- **Functions:** `fm:e_val!`, `fm:m_easure!` (one row of numbers per part), `fm:l_int!` and `fm:b_uild!`. They use `fm:` rather than `f:` because our `xtl/Forma.xtl` already has that alias.
- **Blocker:** extensions run on the older X_eTaL that X_eTaL-extensions pins, which can't read the `.xtln` data our rigs use. Graphics ask T7 waits on the same pin.
- **Font:** a last section covers adding the missing symbols, a small separate change to Forma.

I haven't filed it with X_eTaL-extensions; that's up to you.

**Other updates:**
- **`docs/plan.md`** has a new "Wrap-up" section:
  - What's done: 21 models and ten libraries, using four sibling repos without changing them.
  - What X_eTaL made easier: shapes as array expressions, reuse across repos, generated text that's easy to review.
  - What it made harder: right-to-left slips, joining values, type rules, older X_eTaL versions pinned in sibling repos.
  - Each Forma limitation I ran into and its workaround.
- **`README.md`** now opens with the pipeline in one diagram, the three pages, build/check/publish, and links to the findings and the proposal.
- **`CLAUDE.md`** has a pointer to both.
- **Small fixes:** I corrected Forma.xtl's doc example count (83, not 82) and replaced two old non-ASCII arrows in the plan with ASCII.

I didn't change X_eTaL-extensions or Forma; both show no local changes. There are no more steps.

---

**User** · 2026-12-10T00:42:17.481Z

so is there a ./docs/xetal-extensions-asks.md?  does this require changes in two (or more?) repos (each agent can only edit its repo)

---

**Assistant** · 2026-12-10T00:42:31.477Z

No, there's no `docs/xetal-extensions-asks.md`. `docs/` has only `forma-extension.md`, `graphics-asks.md`, `graphics-bridge.md` and `plan.md`. The proposal is a design note, not an ask list in the style of `graphics-asks.md`. Its two requests are mixed together, and they're for different repos.

The extension needs two repos changed, and the font is a third:

1. **X_eTaL-extensions does most of the work.** Its agent would:
   - Add `extensions/forma`: a Rust crate that finds and runs the `forma` program (like `extensions/blender/rust/src/lib.rs` does for Blender), the `lib/FormaRun.xtl` facade, and tests.
   - Move its X_eTaL pin. The pin is its own `XETAL_COMMIT` file (bcdd3530; its README describes how to move it), so that's work in that repo too. X_eTaL itself needs no change.
2. **try-forma then uses it** (this repo's agent, after step 1 lands):
   - Wire `xetal-x` and the extension's `lib/` into `scripts/xetal-path.sh`.
   - Add `xtl/tests/solids.xtl` and a gate step that skips when `xetal-x` isn't built, as `gx-bridge.sh` does.
3. **Forma, only for the font.** It's separate and optional: the `= + , ( )` glyphs in `make_text_3d`. The extension doesn't need any Forma change, because `forma eval -` already reads a script from standard input and `--json` already exists.

I'd split the proposal the way the graphics work is set up:
- `docs/xetal-extensions-asks.md`: numbered asks (the `forma` extension, the pin move), each with what's asked, why, and a status table. You'd hand it to that repo's agent.
- `docs/forma-asks.md`: the font ask.
- `docs/forma-extension.md` keeps the design, and the plan's to-do for try-forma's side (step 2).

The saga is complete, so this would be a small follow-up commit outside it. Should I make that split?

---

**User** · 2026-12-10T00:43:04.480Z

yes, do the split and commit

---

**Assistant** · 2026-12-10T00:43:14.242Z

Two things to check while splitting: the proposal's table says 15 columns, but its list (and the example row) has 13. I'll also confirm that `forma eval -` reads standard input.

Standard input works and the example numbers match. Now writing the two ask files.

I need to check the part syntax used in the E1 example against real generated Forma-Pipe.

Now I'll trim the design note so it points at the asks.

Now the pointers in the README, plan and CLAUDE.md.

I split the proposal into one ask file per repository and committed and pushed it as `e7ec3c7`. The gate passed before the commit.

- **`docs/xetal-extensions-asks.md`** is the file you'd hand to X_eTaL-extensions' agent. It has two asks:
  - **E1:** the `forma` extension: `extensions/forma`, the `FormaRun.xtl` facade, the functions, and the expected result for a 1×2×3 box.
  - **E2:** move that repo's X_eTaL pin to one with `d_ata<`. X_eTaL-graphics' ask T7 waits on the same move.
- **`docs/forma-asks.md`** is for Forma. It has one ask, F1: the font symbols. It's optional; the extension doesn't need it.
- **`docs/forma-extension.md`** keeps the design. It now opens with a table of which repo does what, in order:
  1. X_eTaL-extensions does E1 and E2.
  2. try-forma then uses it, and a new section, "try-forma's side", lists that work: the path wiring, a gate test that skips when the extension isn't built, and the terrain search.
  3. Forma's F1 can happen any time.

The README, the plan and CLAUDE.md now point to the three ask files: T for graphics, E for extensions, F for Forma.

Two fixes I caught while splitting:
- The table said `fm:m_easure!` returns 15 columns; it's 13.
- The example used a `part` keyword Forma doesn't have. It now uses `block = box(1, 2, 3)`, which I ran through `forma eval -` to confirm the numbers in the doc.

None of the asks are filed. X_eTaL-extensions and Forma are unchanged.

---

**User** · 2026-12-11T22:02:23.605Z

can you proceed or are you blocked?  ETA until a live demo?

---

**Assistant** · 2026-12-11T22:02:35.635Z

The X_eTaL-extensions plan mentions one of the asks. Let me look at that, and at what's new in Forma.

For the Forma extension, yes, I'm blocked. Its work is in X_eTaL-extensions, and nothing has happened there yet. Without it there's no live demo, so I can't give you an ETA.

**Where each repo stands:**

| Repo | Since the asks | Effect |
|---|---|---|
| X_eTaL-extensions | 6 small commits (toolchain, `xetal-x` fixes), all older than the asks. Still pinned to X_eTaL bcdd3530 and has no `extensions/forma`. | E1 and E2 haven't started. |
| Forma (upstream) | 143 commits not pulled here, including crates renamed `forma-*` → `sculta-*`. The font is unchanged. | F1 isn't done. Pulling it in would be work of its own. |
| X_eTaL-graphics | Saga 5 steps 4–5 (materials, rooms) | Unrelated to these asks. |

Pulling in the new Forma is separate from the extension. I'd check it with the gate before rebuilding here.

**What I can do without them:** the same checks, run in two passes inside try-forma:
1. A script runs `forma eval --json` on every generated model and writes the numbers as `.xtln` data.
2. An X_eTaL test, `xtl/tests/solids.xtl`, reads that data and checks what the models promise: castle pieces stand on the terrain, the bench fixtures touch something, rig pivots lie inside their parts. It goes in the gate.

That shows the checks working now. It isn't the real thing: a program still can't call Forma while it runs, so the terrain search, which tries settings until the sheet is watertight, has to wait for E1. Later, `xtl/tests/solids.xtl` would switch to calling the extension directly. My estimate is one to two hours.

**The real extension demo:** E1 is about half a day for X_eTaL-extensions' agent. E2 is harder to estimate, because moving the pin may break their own golden tests. After both land, try-forma's side is about an hour. Someone has to hand them `docs/xetal-extensions-asks.md` first; I can't do that from here.

The saga is complete, so the two-pass checks would be a new saga step. Should I add it and start? Or did you mean a different live demo?

---

**User** · 2026-12-11T22:05:00.699Z

yes, add the step and start; where are the asks documented?  we cannot easily makge changes in forma repo (not ours).  I expect your two ask files to be in your ./docs/xetal-{extensions,graphics}-asks.md

---

**Assistant** · 2026-12-11T22:05:08.182Z

X_eTaL-graphics' saga refers to `docs/graphics-asks.md` by name, so I'll rename it and leave a one-line pointer file at the old path. Now checking how to add a step to a completed saga.
