// Check every joint table (models/gen/<name>.joints.json) against itself
// and against its model's GLB (out/files/<name>.glb).
// Usage: node check-rigs.mjs <gen dir> <out dir>. Exits 1 on any problem.
//
// The table: joint names are unique; every parent is null or a joint, and
// the parents form a tree; each joint's group is its parent's group (the
// root's for a null parent) plus "/" and its name; offset is pivot minus
// the parent's pivot (the origin for a null parent); the axis is a unit
// vector; min <= rest <= max.
// The GLB: each group path is a chain of nodes from the scene's root; each
// part a joint (or the root) carries is a child node of its group with a
// mesh; every mesh node of the scene is carried exactly once; each joint's
// pivot (in GLB coordinates: y up, times glbScale) lies inside the bounds
// of a part it or its parent carries: a joint is where the two meet.
import fs from "node:fs";
import path from "node:path";

const genDir = process.argv[2] ?? "../models/gen";
const outDir = process.argv[3] ?? "../out/files";
const tables = fs.readdirSync(genDir).filter((f) => f.endsWith(".joints.json")).sort();
let failed = 0;

function readGlbJson(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: not a GLB`);
  const len = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + len).toString("utf8"));
}

const near = (a, b) => Math.abs(a - b) < 1e-3;

for (const t of tables) {
  const name = t.replace(/\.joints\.json$/, "");
  const problems = [];
  const bad = (m) => problems.push(m);
  let table;
  try {
    table = JSON.parse(fs.readFileSync(path.join(genDir, t), "utf8"));
  } catch (e) {
    console.log(`FAIL ${t}: ${e.message}`);
    failed++;
    continue;
  }
  if (table.model !== name) bad(`model is "${table.model}", the file says "${name}"`);
  const joints = table.joints ?? [];
  const byName = new Map();
  for (const j of joints) {
    if (byName.has(j.name)) bad(`joint ${j.name} appears twice`);
    byName.set(j.name, j);
  }
  for (const j of joints) {
    const parent = j.parent === null ? null : byName.get(j.parent);
    if (j.parent !== null && !parent) bad(`${j.name}: parent ${j.parent} is not a joint`);
    // The parents must reach the root without a cycle.
    let k = j, steps = 0;
    while (k && k.parent !== null && steps <= joints.length) { k = byName.get(k.parent); steps++; }
    if (steps > joints.length) bad(`${j.name}: its parents form a cycle`);
    const pg = parent ? parent.group : table.root.group;
    if (j.group !== `${pg}/${j.name}`) bad(`${j.name}: group ${j.group}, expected ${pg}/${j.name}`);
    const pp = parent ? parent.pivot : [0, 0, 0];
    if (!j.offset.every((o, i) => near(o, j.pivot[i] - pp[i]))) bad(`${j.name}: offset ${j.offset} is not pivot - parent pivot`);
    const len = Math.hypot(...j.axis);
    if (!near(len, 1)) bad(`${j.name}: axis ${j.axis} is not a unit vector`);
    const [lo, hi] = j.limits;
    if (!(lo <= j.rest && j.rest <= hi)) bad(`${j.name}: rest ${j.rest} outside limits ${lo}..${hi}`);
  }

  // The GLB's node tree.
  const glbFile = path.join(outDir, `${name}.glb`);
  if (!fs.existsSync(glbFile)) {
    bad(`no ${glbFile}`);
  } else {
    const gltf = readGlbJson(glbFile);
    const nodes = gltf.nodes ?? [];
    const roots = gltf.scenes[gltf.scene ?? 0].nodes;
    const find = (groupPath) => {
      let level = roots, node = null;
      for (const part of groupPath.split("/")) {
        node = level.map((i) => nodes[i]).find((n) => n.name === part && !("mesh" in n));
        if (!node) return null;
        level = node.children ?? [];
      }
      return node;
    };
    // A mesh node's bounds: its POSITION accessor's min and max, through the
    // node's own scale and translation (Forma's shared meshes use these).
    const bounds = (n) => {
      const acc = gltf.accessors[gltf.meshes[n.mesh].primitives[0].attributes.POSITION];
      const s = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0];
      const a = acc.min.map((v, i) => v * s[i] + t[i]), b = acc.max.map((v, i) => v * s[i] + t[i]);
      return [a.map((v, i) => Math.min(v, b[i])), a.map((v, i) => Math.max(v, b[i]))];
    };
    const scale = table.glbScale ?? 1;
    const toGlb = ([x, y, z]) => [x * scale, z * scale, -y * scale];
    const carried = new Map();
    const carriers = [{ name: "(root)", group: table.root.group, parts: table.root.parts }, ...joints];
    for (const c of carriers) {
      const g = find(c.group);
      if (!g) { bad(`${c.name}: no group node ${c.group} in the GLB`); continue; }
      const kids = (g.children ?? []).map((i) => nodes[i]);
      for (const p of c.parts) {
        if (!kids.some((n) => n.name === p && "mesh" in n)) bad(`${c.name}: part ${p} is not a mesh child of ${c.group}`);
        carried.set(p, (carried.get(p) ?? 0) + 1);
      }
      if (c.pivot) {
        const q = toGlb(c.pivot), tol = 0.002;
        const parent = c.parent === null ? carriers[0] : byName.get(c.parent);
        const mine = new Set([...c.parts, ...(parent ? parent.parts : [])]);
        const inside = nodes.filter((n) => "mesh" in n && mine.has(n.name)).some((n) => {
          const [lo, hi] = bounds(n);
          return q.every((v, i) => v >= lo[i] - tol && v <= hi[i] + tol);
        });
        if (!inside) bad(`${c.name}: pivot ${c.pivot} is not inside a part of it or its parent`);
      }
    }
    for (const n of nodes.filter((n) => "mesh" in n)) {
      const k = carried.get(n.name) ?? 0;
      if (k !== 1) bad(`part ${n.name} is carried ${k} times`);
    }
  }

  if (problems.length) {
    console.log(`FAIL ${t}`);
    for (const p of problems) console.log(`       ${p}`);
    failed++;
  } else {
    const parts = joints.reduce((s, j) => s + j.parts.length, table.root.parts.length);
    console.log(`ok   ${t.padEnd(28)} ${joints.length} joints, ${parts} parts`);
  }
}
console.log(`${tables.length - failed}/${tables.length} joint tables valid`);
process.exit(failed ? 1 : 0);
