# live/

The goblin's live kinematics for `anim.html`: [`goblin.xtl`](goblin.xtl), an
X_eTaL program that reads a target a line at a time and answers with joint
angles (`look X Y Z` gives the neck's yaw and the head's pitch, `reach X Y Z`
the right shoulder and elbow), run in the page by X_eTaL's own interpreter
compiled to WebAssembly.

- `src/lib.rs`: the program, `xtl/Kinematics.xtl` and the goblin's joint
  table in a store, run by `xetal-play`'s `Interactive` (a line fed, the run
  stepped to its next read); `start()` and `ask(line)` for the page.
- `src/main.rs`: the same natively, lines on standard input.
- `tests/lines.txt`: 400 commands; `scripts/check.sh` requires this crate and
  `xetal run live/goblin.xtl` to answer them identically.

Build with `scripts/build-live.sh` (into `pkg/`; `scripts/build.sh` runs it
and copies the result to `out/live/`). It builds against the sibling checkout
`../../X_eTaL` with that repository's Rust (`rust-toolchain.toml`), and needs
the `wasm-bindgen` CLI of the version in `Cargo.lock`.
