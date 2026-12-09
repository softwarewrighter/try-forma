#!/usr/bin/env node
// glb-to-gx: a Forma GLB as the arrays X_eTaL-graphics' gx:m_esh! takes,
// written as an X_eTaL library (docs/graphics-bridge.md):
//
//   l:vertices  n by 12 Floats: x y z, the normal's x y z, red green blue,
//               u v (0: Forma writes no texture coordinates), texture layer 0
//   l:indices   Ints, three a triangle, counterclockwise seen from outside
//   l:low l:high  the corners of the bounding box (x y z each)
//
// in glTF's frame, which is the renderer's: metres, y up (Forma's model
// (x, y, z) is (x, z, -y) here). Every node's mesh goes in, moved by its
// node's transform (Forma reuses a mesh by moving it: the castles' roofs);
// a vertex's color is its material's base color. The pinned X_eTaL of
// X_eTaL-graphics has no d_ata< for .xtln, so this is a library, imported
// with "m:" u_se< "Name" (its directory on XETAL_PATH).
//
//   node tools/glb-to-gx.mjs IN.glb OUT.xtl [--skip node,node,...] [--parts]
//
// Prints a line about the mesh and, for each mesh drawn by more than one
// node, how many nodes draw it.
//
// With --parts the GLB is written as parts instead of one mesh, and the
// library draws them itself (X_eTaL-graphics' asks T1, T5 and T8):
//
//   l:d_raw @   makes every part and gives their ids, for gx:r_ender!:
//               - the meshes drawn by one node, flattened as above, one
//                 mesh for the plain materials and one a light-giving
//                 (emissive) material, made to glow with gx:g_low!;
//               - each mesh drawn by more than one node, in its own frame,
//                 as one gx:t_ransforms! set: a row a node (x y z, its turn
//                 as a quaternion, three scales, white), glowing if its
//                 material is emissive.
//   l:low l:high  the bounding box, as above
//
// Meshes may pass 65,536 vertices (gx:m_esh! takes 32-bit indices then).
import fs from "node:fs";

const args = process.argv.slice(2);
const skipAt = args.indexOf("--skip");
const skip = new Set(skipAt >= 0 ? args.splice(skipAt, 2)[1].split(",") : []);
const partsAt = args.indexOf("--parts");
const parts = partsAt >= 0;
if (parts) args.splice(partsAt, 1);
const [input, output] = args;
if (!input || !output) {
  console.error("usage: glb-to-gx.mjs IN.glb OUT.xtl [--skip node,node,...] [--parts]");
  process.exit(2);
}

// --- GLB ----------------------------------------------------------------------
const glb = fs.readFileSync(input);
if (glb.readUInt32LE(0) !== 0x46546c67) throw new Error(`${input}: not a GLB`);
const jsonLength = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString("utf8"));
const binStart = 20 + jsonLength + 8;
const bin = glb.subarray(binStart, binStart + glb.readUInt32LE(20 + jsonLength));

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(accessorIndex) {
  const a = gltf.accessors[accessorIndex];
  const view = gltf.bufferViews[a.bufferView];
  const k = COMPONENTS[a.type];
  const size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType];
  const stride = view.byteStride || k * size;
  const base = (view.byteOffset || 0) + (a.byteOffset || 0);
  const get = {
    5126: (o) => bin.readFloatLE(o), 5125: (o) => bin.readUInt32LE(o),
    5123: (o) => bin.readUInt16LE(o), 5121: (o) => bin.readUInt8(o),
  }[a.componentType];
  const out = new Array(a.count * k);
  for (let i = 0; i < a.count; i++)
    for (let c = 0; c < k; c++) out[i * k + c] = get(base + i * stride + c * size);
  return out;
}

// --- transforms (column-major 4x4, as glTF) -------------------------------------
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) {
  const m = new Array(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) m[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return m;
}
function local(node) {
  if (node.matrix) return node.matrix;
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const r = [
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w),
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w),
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y),
  ];
  return [r[0] * sx, r[1] * sx, r[2] * sx, 0, r[3] * sy, r[4] * sy, r[5] * sy, 0,
    r[6] * sz, r[7] * sz, r[8] * sz, 0, tx, ty, tz, 1];
}
// The normal matrix: the inverse transpose of the upper 3x3.
function normalMatrix(m) {
  const a = [m[0], m[1], m[2]], b = [m[4], m[5], m[6]], c = [m[8], m[9], m[10]];
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const bc = cross(b, c), ca = cross(c, a), ab = cross(a, b);
  const det = a[0] * bc[0] + a[1] * bc[1] + a[2] * bc[2];
  // Rows of the inverse are bc, ca, ab over det; its transpose has them as columns.
  return [bc, ca, ab].map((v) => v.map((x) => x / det));
}
// A transform as a gx:t_ransforms! row's first ten numbers: x y z, the turn
// as a unit quaternion qx qy qz qw, the scales along x y z (no shear: Forma
// writes none; a mirror goes in the x scale).
function decompose(m) {
  const col = (i) => [m[i], m[i + 1], m[i + 2]];
  const cols = [col(0), col(4), col(8)];
  const sc = cols.map((v) => Math.hypot(...v));
  const d = m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
  if (d < 0) sc[0] = -sc[0];
  const [a, b, c] = cols.map((v, k) => v.map((x) => x / sc[k]));
  // Rotation matrix r[row][col], columns a b c.
  const r = (i, j) => [a, b, c][j][i];
  const t = r(0, 0) + r(1, 1) + r(2, 2);
  let q;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    q = [(r(2, 1) - r(1, 2)) / s, (r(0, 2) - r(2, 0)) / s, (r(1, 0) - r(0, 1)) / s, s / 4];
  } else if (r(0, 0) > r(1, 1) && r(0, 0) > r(2, 2)) {
    const s = Math.sqrt(1 + r(0, 0) - r(1, 1) - r(2, 2)) * 2;
    q = [s / 4, (r(0, 1) + r(1, 0)) / s, (r(0, 2) + r(2, 0)) / s, (r(2, 1) - r(1, 2)) / s];
  } else if (r(1, 1) > r(2, 2)) {
    const s = Math.sqrt(1 + r(1, 1) - r(0, 0) - r(2, 2)) * 2;
    q = [(r(0, 1) + r(1, 0)) / s, s / 4, (r(1, 2) + r(2, 1)) / s, (r(0, 2) - r(2, 0)) / s];
  } else {
    const s = Math.sqrt(1 + r(2, 2) - r(0, 0) - r(1, 1)) * 2;
    q = [(r(0, 2) + r(2, 0)) / s, (r(1, 2) + r(2, 1)) / s, s / 4, (r(1, 0) - r(0, 1)) / s];
  }
  return [m[12], m[13], m[14], ...q, ...sc];
}

// --- flatten ---------------------------------------------------------------------
// The nodes drawing each mesh, with their whole transforms.
const users = new Map(); // mesh -> [{name, m}]
const order = []; // [{mesh, m}], as the nodes come
const scene = gltf.scenes[gltf.scene ?? 0];
function visit(i, parent) {
  const node = gltf.nodes[i];
  const m = mul(parent, local(node));
  if (skip.has(node.name)) return;
  if (node.mesh !== undefined) {
    users.set(node.mesh, [...(users.get(node.mesh) ?? []), { name: node.name, m }]);
    order.push({ mesh: node.mesh, m });
  }
  for (const c of node.children ?? []) visit(c, m);
}
for (const n of scene.nodes) visit(n, IDENTITY);

// A group: one gx:m_esh!, its vertices and indices.
const group = () => ({ vertices: [], indices: [] });
const glowOf = (p) => gltf.materials?.[p.material]?.emissiveFactor ?? [0, 0, 0];
const glowing = (g) => g.some((c) => c > 0);

// The mesh's primitives (those passing keep), moved by m, added to g.
function add(g, mesh, m, keep = () => true) {
  const nm = normalMatrix(m);
  for (const p of gltf.meshes[mesh].primitives) {
    if ((p.mode ?? 4) !== 4 || !keep(p)) continue;
    const pos = read(p.attributes.POSITION);
    const nor = p.attributes.NORMAL !== undefined ? read(p.attributes.NORMAL) : null;
    const mat = gltf.materials?.[p.material];
    const [r, gr, b] = mat?.pbrMetallicRoughness?.baseColorFactor ?? [0.8, 0.8, 0.8, 1];
    const first = g.vertices.length;
    for (let v = 0; v < pos.length / 3; v++) {
      const [px, py, pz] = pos.slice(v * 3, v * 3 + 3);
      const x = m[0] * px + m[4] * py + m[8] * pz + m[12];
      const y = m[1] * px + m[5] * py + m[9] * pz + m[13];
      const z = m[2] * px + m[6] * py + m[10] * pz + m[14];
      let n = [0, 1, 0];
      if (nor) {
        const [nx, ny, nz] = nor.slice(v * 3, v * 3 + 3);
        n = [0, 1, 2].map((k) => nm[0][k] * nx + nm[1][k] * ny + nm[2][k] * nz);
        const l = Math.hypot(...n) || 1;
        n = n.map((c) => c / l);
      }
      g.vertices.push([x, y, z, ...n, r, gr, b, 0, 0, 0]);
    }
    const idx = p.indices !== undefined ? read(p.indices) : [...Array(pos.length / 3).keys()];
    // A mirroring transform turns the winding: keep counterclockwise outside.
    const det = m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b2, c] = idx.slice(t, t + 3).map((k) => k + first);
      g.indices.push(...(det < 0 ? [a, c, b2] : [a, b2, c]));
    }
  }
}

// What is written: groups, each a mesh, maybe glowing, maybe a set of rows.
const out = []; // {name, g, glow, rows}
if (!parts) {
  const g = group();
  for (const { mesh, m } of order) add(g, mesh, m);
  out.push({ name: "", g });
} else {
  // Meshes drawn once: flattened, a group a light-giving color (plain first).
  const byGlow = new Map();
  const flat = (key) => byGlow.get(key) ?? byGlow.set(key, { g: group(), glow: JSON.parse(key) }).get(key);
  flat("[0,0,0]");
  for (const [mesh, us] of users) {
    if (us.length !== 1) continue;
    const keys = new Set(gltf.meshes[mesh].primitives.map((p) => JSON.stringify(glowOf(p).map((c) => +c.toFixed(4)))));
    for (const key of keys)
      add(flat(key).g, mesh, us[0].m, (p) => JSON.stringify(glowOf(p).map((c) => +c.toFixed(4))) === key);
  }
  for (const [, f] of byGlow) if (f.g.vertices.length) out.push({ name: `m${out.length}`, ...f });
  // Meshes drawn more than once: a set of rows (a mesh's glow is its first
  // primitive's; Forma gives a part one material).
  for (const [mesh, us] of users) {
    if (us.length === 1) continue;
    const g = group();
    add(g, mesh, IDENTITY);
    const glow = glowOf(gltf.meshes[mesh].primitives[0]);
    out.push({ name: `m${out.length}`, g, glow, rows: us.map((u) => [...decompose(u.m), 1, 1, 1]), us, of: us[0].name });
  }
}
if (out.every((o) => o.g.vertices.length === 0)) throw new Error(`${input}: no triangles`);

// --- write -----------------------------------------------------------------------
// A Float always with its point (X_eTaL does not mix Int and Float in a strand);
// four decimals is a tenth of a millimetre in metres.
function float(x) {
  const t = (Math.round(x * 1e4) / 1e4).toFixed(4).replace(/0+$/, "").replace(/\.$/, ".0");
  return t === "-0.0" ? "0.0" : t;
}
// The box of what is drawn: every flattened vertex, and each set's mesh at its rows.
const points = [];
for (const o of out) {
  if (!o.rows) { for (const v of o.g.vertices) points.push(v); continue; }
  for (const u of o.us)
    for (const v of o.g.vertices)
      points.push([0, 1, 2].map((k) => u.m[k] * v[0] + u.m[4 + k] * v[1] + u.m[8 + k] * v[2] + u.m[12 + k]));
}
const low = [0, 1, 2].map((k) => points.reduce((a, v) => Math.min(a, v[k]), Infinity));
const high = [0, 1, 2].map((k) => points.reduce((a, v) => Math.max(a, v[k]), -Infinity));
const name = input.split("/").pop();
const nv = out.reduce((a, o) => a + o.g.vertices.length, 0);
const nt = out.reduce((a, o) => a + o.g.indices.length / 3, 0);
const drawn = out.reduce((a, o) => a + (o.g.indices.length / 3) * (o.rows ? o.rows.length : 1), 0);
const left = skip.size ? `; left out: ${[...skip].join(", ")}` : "";
const meshArrays = (o, v, i) => [
  `${v} := ${o.g.vertices.length} 12 r_eshape ${o.g.vertices.map((x) => x.map(float).join(" ")).join("  ")}`,
  `${i} := ${o.g.indices.length} r_eshape ${o.g.indices.join(" ")}`,
];
let lines;
if (!parts) {
  lines = [
    `## ${name} as gx:m_esh! arrays, by tools/glb-to-gx.mjs: do not edit.`,
    `## ${nv} vertices, ${nt} triangles${left}.`,
    `## Metres, y up (glTF's frame and the renderer's). vertices gx:m_esh! indices.`,
    ...meshArrays(out[0], "l:vertices", "l:indices"),
  ];
} else {
  const sets = out.filter((o) => o.rows);
  lines = [
    `## ${name} as X_eTaL-graphics parts, by tools/glb-to-gx.mjs --parts: do not edit.`,
    `## ${out.length - sets.length} meshes drawn once and ${sets.length} gx:t_ransforms! sets` +
      ` (${sets.reduce((a, o) => a + o.rows.length, 0)} rows); ${nv} vertices,` +
      ` ${drawn} triangles drawn${left}.`,
    `## Metres, y up (glTF's frame and the renderer's). l:d_raw @ makes them`,
    `## (after gx:o_pen!) and gives their ids, for gx:r_ender!.`,
    `"gx:" u_se< "Graphics"`,
  ];
  for (const o of out) {
    lines.push(`## ${o.rows ? `${o.of} and ${o.rows.length - 1} more: a set` : "drawn once"}` +
      `${glowing(o.glow) ? `, glowing ${o.glow.map(float).join(" ")}` : ""}.`);
    lines.push(...meshArrays(o, `l:${o.name}v`, `l:${o.name}i`));
    if (o.rows) lines.push(`l:${o.name}t := ${o.rows.length} 13 r_eshape ${o.rows.map((r) => r.map(float).join(" ")).join("  ")}`);
  }
  const body = [];
  for (const o of out) {
    body.push(`  ${o.name} := l:${o.name}v gx:m_esh! l:${o.name}i`);
    if (glowing(o.glow)) body.push(`  _ := ${o.name} gx:g_low! ${o.glow.map(float).join(" ")}`);
    if (o.rows) body.push(`  ${o.name}s := ${o.name} gx:t_ransforms! l:${o.name}t`);
  }
  body.push(`  ${out.map((o) => o.rows ? `${o.name}s` : o.name).join(" c_at ")}`);
  lines.push(`l:d_raw := { u ->`, ...body, `}`);
}
lines.push(`l:low := ${low.map(float).join(" ")}`, `l:high := ${high.map(float).join(" ")}`);
fs.writeFileSync(output, lines.join("\n") + "\n");

console.log(`${input} -> ${output}: ${nv} vertices, ${nt} triangles` +
  (parts ? ` (${drawn} drawn) in ${out.length} parts, ${out.filter((o) => glowing(o.glow ?? [0])).length} glowing` : "") +
  `, box ${low.map((x) => x.toFixed(1)).join(" ")} .. ${high.map((x) => x.toFixed(1)).join(" ")}`);
if (!parts)
  for (const [mesh, us] of users)
    if (us.length > 1)
      console.log(`  mesh ${mesh} is drawn by ${us.length} nodes (${us[0].name}, ...): --parts draws them as one gx:t_ransforms! set`);
