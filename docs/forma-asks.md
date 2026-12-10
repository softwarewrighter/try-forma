# Asks of Forma

What try-forma would like from Forma (`../../wrong-nebula/forma`, read
here at 089f2df, never changed from this repository). Found while building
the X_eTaL models (try-forma docs/plan.md, "Wrap-up": Forma limitations
met). These are drafts, not filed: whether and when they go there is the
user's decision, as a Forma issue or pull request. Every other limitation
met has a workaround here and is not asked for.

Where they stand (2026-12-09):

| Ask | What | Forma | Used here |
| --- | ---- | ----- | --------- |
| F1 | more characters in `text3d` | not filed | |

## F1. Symbols in `text3d`'s font

Found: `text3d` draws A-Z, 0-9, space and `- . _ :` (lower case as
capitals) and refuses anything else. The tensor models' labels cannot say
`C = A B`, `(2, 3, 4)` or `2x3 * 3x4 = 2x4`; they say "MATMUL: 2 3 BY 3 4
GIVES 2 4". Its font is a 5 by 7 bitmap a character, one `match` arm each
(`crates/forma-core/src/primitives.rs`, `make_text_3d`), and each row of
set pixels is a separate box, so a new glyph stays watertight whatever its
shape (`X` and `Z` already have diagonals).

- **Ask F1** (Forma): glyphs for `= + , ( ) / * < > [ ] '`, with the
  character list updated in the doc comment, the "unsupported
  character(s)" error and the language spec, and a test that each builds
  `--strict`. For example:

  ```rust
  '=' => [0, 0, 0b11111, 0, 0b11111, 0, 0],
  '+' => [0, 0b00100, 0b00100, 0b11111, 0b00100, 0b00100, 0],
  ```

  Once there, try-forma's `xtl/Blocks.xtl` labels and the tensor models
  can say what they mean.
