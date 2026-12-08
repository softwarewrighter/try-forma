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
//   node tools/glb-to-gx.mjs IN.glb OUT.xtl [--skip node,node,...]
//
// Prints a line about the mesh and, for each mesh drawn by more than one
// node, whether those nodes could be instance rows (translation, a turn
// about y and one scale) or not.
import fs from "node:fs";

const args = process.argv.slice(2);
const skipAt = args.indexOf("--skip");
const skip = new Set(skipAt >= 0 ? args.splice(skipAt, 2)[1].split(",") : []);
const [input, output] = args;
if (!input || !output) {
  console.error("usage: glb-to-gx.mjs IN.glb OUT.xtl [--skip node,node,...]");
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
// Could this node be an instance row of gx:i_nstances! (x y z, yaw, scale)?
function rowFits(m) {
  const col = (i) => [m[i], m[i + 1], m[i + 2]];
  const len = (v) => Math.hypot(...v);
  const [x, y, z] = [col(0), col(4), col(8)];
  const s = len(x);
  const same = Math.abs(len(y) - s) < 1e-5 * s && Math.abs(len(z) - s) < 1e-5 * s;
  const upright = Math.abs(y[0]) < 1e-5 * s && Math.abs(y[2]) < 1e-5 * s && y[1] > 0;
  return same && upright;
}

// --- flatten ---------------------------------------------------------------------
const vertices = [], indices = [];
const users = new Map(); // mesh -> [{name, matrix}]
const scene = gltf.scenes[gltf.scene ?? 0];
function visit(i, parent) {
  const node = gltf.nodes[i];
  const m = mul(parent, local(node));
  if (skip.has(node.name)) return;
  if (node.mesh !== undefined) {
    users.set(node.mesh, [...(users.get(node.mesh) ?? []), { name: node.name, m }]);
    const nm = normalMatrix(m);
    for (const p of gltf.meshes[node.mesh].primitives) {
      if ((p.mode ?? 4) !== 4) continue;
      const pos = read(p.attributes.POSITION);
      const nor = p.attributes.NORMAL !== undefined ? read(p.attributes.NORMAL) : null;
      const mat = gltf.materials?.[p.material];
      const [r, g, b] = mat?.pbrMetallicRoughness?.baseColorFactor ?? [0.8, 0.8, 0.8, 1];
      const first = vertices.length;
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
        vertices.push([x, y, z, ...n, r, g, b, 0, 0, 0]);
      }
      const idx = p.indices !== undefined ? read(p.indices) : [...Array(pos.length / 3).keys()];
      // A mirroring transform turns the winding: keep counterclockwise outside.
      const det = m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
      for (let t = 0; t < idx.length; t += 3) {
        const [a, b2, c] = idx.slice(t, t + 3).map((k) => k + first);
        indices.push(...(det < 0 ? [a, c, b2] : [a, b2, c]));
      }
    }
  }
  for (const c of node.children ?? []) visit(c, m);
}
for (const n of scene.nodes) visit(n, IDENTITY);
if (vertices.length === 0) throw new Error(`${input}: no triangles`);

// --- write -----------------------------------------------------------------------
// A Float always with its point (X_eTaL does not mix Int and Float in a strand);
// four decimals is a tenth of a millimetre in metres.
function float(x) {
  const t = (Math.round(x * 1e4) / 1e4).toFixed(4).replace(/0+$/, "").replace(/\.$/, ".0");
  return t === "-0.0" ? "0.0" : t;
}
const low = [0, 1, 2].map((k) => Math.min(...vertices.map((v) => v[k])));
const high = [0, 1, 2].map((k) => Math.max(...vertices.map((v) => v[k])));
const name = input.split("/").pop();
const lines = [
  `## ${name} as gx:m_esh! arrays, by tools/glb-to-gx.mjs: do not edit.`,
  `## ${vertices.length} vertices, ${indices.length / 3} triangles${skip.size ? `; left out: ${[...skip].join(", ")}` : ""}.`,
  `## Metres, y up (glTF's frame and the renderer's). vertices gx:m_esh! indices.`,
  `l:vertices := ${vertices.length} 12 r_eshape ${vertices.map((v) => v.map(float).join(" ")).join("  ")}`,
  `l:indices := ${indices.length} r_eshape ${indices.join(" ")}`,
  `l:low := ${low.map(float).join(" ")}`,
  `l:high := ${high.map(float).join(" ")}`,
];
fs.writeFileSync(output, lines.join("\n") + "\n");

const shared = [...users.entries()].filter(([, us]) => us.length > 1);
console.log(`${input} -> ${output}: ${vertices.length} vertices, ${indices.length / 3} triangles` +
  `, box ${low.map((x) => x.toFixed(1)).join(" ")} .. ${high.map((x) => x.toFixed(1)).join(" ")}`);
if (vertices.length > 65536)
  console.log(`  more than 65,536 vertices: gx:m_esh! takes 16-bit indices, so this mesh is refused; ` +
    `split it, or draw repeated parts as instances (docs/graphics-asks.md, Ask T5)`);
for (const [mesh, us] of shared) {
  const fit = us.filter((u) => rowFits(u.m)).length;
  console.log(`  mesh ${mesh} is drawn by ${us.length} nodes (${us[0].name}, ...): ` +
    `${fit} could be instance rows, ${us.length - fit} need more than yaw and one scale`);
}
