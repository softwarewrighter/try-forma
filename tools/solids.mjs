#!/usr/bin/env node
// Forma's observations of the X_eTaL models, as X_eTaL data (.xtln), for
// xtl/tests/solids.xtl: the first pass of a two-pass check, standing in
// for the forma extension asked of X_eTaL-extensions (docs/forma-extension.md,
// docs/xetal-extensions-asks.md E1). For every models/gen/*.forma it runs
// `forma eval --strict --json` and writes OUT/<name>.xtln:
//   names    the parts, sorted as Forma sorts them
//   measure  a row a part, the columns of fm:m_easure!: watertight (1 or
//            0), non-manifold edges, boundary edges, components, genus,
//            volume, surface area, bbox min x y z, bbox max x y z
// and, for the models in LINTED, `forma lint --report-disjoint --json`:
//   touch    a row a pair of parts that touch or overlap (from 1)
// and, for a rig (models/gen/<name>.joints.json):
//   pivots   a row a joint (x y z); jointParent (0 for the root);
//   partJoint  the joint each part belongs to (0 for none)
// OUT/index.xtln lists them: models, linted, rigs.
//
// With SPOILED it also writes the same data there with five faults, one a
// check, so the gate can prove that solids.xtl fails on each (see SPOILS).
//
// Usage: node tools/solids.mjs FORMA OUT [SPOILED]

import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join, basename } from "node:path";

const [forma, out, spoiled] = process.argv.slice(2);
if (!forma || !out) {
  console.error("usage: node tools/solids.mjs FORMA OUT [SPOILED]");
  process.exit(2);
}
const GEN = "models/gen";
// Lint's contact check is complete on these (it stops at a pair budget on
// the cell bench, which solids.xtl checks by bounding boxes instead).
const LINTED = ["castle_coast", "castle_plains"];

// The faults --spoil puts in, one a check in solids.xtl.
const SPOILS = {
  ring: (d) => { d.measure[0][0] = 0; },                       // a part not watertight
  castle_plains: (d) => {                                     // a turret off its keep
    const i = d.names.indexOf("keep_turret_1") + 1;
    d.touch = d.touch.filter(([a, b]) => a !== i && b !== i);
  },
  cell_bench: (d) => {                                        // a new floating part
    const i = d.names.indexOf("arm_plate");
    d.measure[i][9] += 1000; d.measure[i][12] += 1000;
  },
  tensor_rank3: (d) => {                                      // a block missing
    const i = d.names.indexOf("cell_24");
    d.names.splice(i, 1); d.measure.splice(i, 1);
  },
  robot_arm_rig: (d) => { d.pivots[2][0] += 500; },           // a pivot in no part
};

function run(args) {
  return JSON.parse(execFileSync(forma, args, { encoding: "utf8", maxBuffer: 1 << 28 }));
}

// X_eTaL numbers: Floats always with a point, so the type is Float.
const float = (x) => {
  const s = (Math.round(x * 10000) / 10000).toString();
  return /[.e]/.test(s) ? s : s + ".0";
};
const text = (s) => JSON.stringify(s); // names are plain ASCII
const texts = (v) => (v.length === 1 ? `1 r_eshape e_nclose ${text(v[0])}` : v.map(text).join(" "));
const matrix = (rows, cell) => `${rows.length} ${rows[0].length} r_eshape ${rows.flat().map(cell).join(" ")}`;
const ints = (v) => (v.length === 1 ? `1 r_eshape ${v[0]}` : v.join(" "));

mkdirSync(out, { recursive: true });
if (spoiled) mkdirSync(spoiled, { recursive: true });
const models = [], rigs = [];
for (const file of readdirSync(GEN).filter((f) => f.endsWith(".forma")).sort()) {
  const name = basename(file, ".forma");
  const path = join(GEN, file);
  const parts = run(["eval", "--strict", "--json", path]).parts;
  const d = { names: Object.keys(parts).sort() };
  d.measure = d.names.map((n) => {
    const p = parts[n];
    return [p.watertight ? 1 : 0, p.non_manifold_edges, p.boundary_edges, p.components, p.genus,
      p.volume, p.surface_area, ...p.bbox_min, ...p.bbox_max];
  });
  if (LINTED.includes(name)) {
    const lint = run(["lint", "--report-disjoint", "--json", path]);
    if (lint.findings.some((f) => f.code === "CONTACT_CHECK_INCOMPLETE")) {
      throw new Error(`${name}: forma lint did not check every pair`);
    }
    d.touch = lint.contacts.filter((c) => c.kind !== "Disjoint")
      .map((c) => [d.names.indexOf(c.a) + 1, d.names.indexOf(c.b) + 1]);
  }
  const jfile = join(GEN, `${name}.joints.json`);
  if (existsSync(jfile)) {
    const t = JSON.parse(readFileSync(jfile, "utf8"));
    const jn = t.joints.map((j) => j.name);
    d.pivots = t.joints.map((j) => j.pivot);
    d.jointParent = t.joints.map((j) => (j.parent ? jn.indexOf(j.parent) + 1 : 0));
    d.partJoint = d.names.map((n) => t.joints.findIndex((j) => j.parts.includes(n)) + 1);
    rigs.push(name);
  }
  write(out, name, file, d, "");
  if (spoiled) {
    const bad = structuredClone(d);
    if (SPOILS[name]) SPOILS[name](bad);
    write(spoiled, name, file, bad, ", spoiled");
  }
  models.push(name);
}
for (const dir of spoiled ? [out, spoiled] : [out]) {
  writeFileSync(join(dir, "index.xtln"), [
    "## The models tools/solids.mjs observed.",
    `models := ${texts(models)}`,
    `linted := ${texts(LINTED)}`,
    `rigs := ${texts(rigs)}`,
  ].join("\n") + "\n");
}
console.log(`${models.length} models observed${spoiled ? ", and spoiled" : ""}`);

function write(dir, name, file, d, note) {
  const lines = [
    `## Forma's observation of models/gen/${file} (tools/solids.mjs${note}).`,
    `names := ${texts(d.names)}`,
    `measure := ${matrix(d.measure, float)}`,
  ];
  if (d.touch) lines.push(`touch := ${matrix(d.touch, String)}`);
  if (d.pivots) {
    lines.push(`pivots := ${matrix(d.pivots, float)}`);
    lines.push(`jointParent := ${ints(d.jointParent)}`);
    lines.push(`partJoint := ${ints(d.partJoint)}`);
  }
  writeFileSync(join(dir, `${name}.xtln`), lines.join("\n") + "\n");
}
