// Validate every .glb in a directory with the Khronos glTF validator.
// Usage: node validate-glb.mjs <dir>. Exits 1 if any file has an error.
import validator from "gltf-validator";
import fs from "node:fs";
import path from "node:path";

const dir = process.argv[2] ?? "../out";
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".glb")).sort();
if (files.length === 0) {
  console.error(`no .glb files in ${dir}`);
  process.exit(1);
}
let failed = 0;
for (const f of files) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(dir, f)));
  const report = await validator.validateBytes(bytes);
  const { numErrors, numWarnings, messages } = report.issues;
  const status = numErrors === 0 ? "ok  " : "FAIL";
  console.log(`${status} ${f.padEnd(24)} errors=${numErrors} warnings=${numWarnings}`);
  for (const m of messages.filter((m) => m.severity === 0).slice(0, 5)) {
    console.log(`       ${m.code}: ${m.message} (${m.pointer ?? ""})`);
  }
  if (numErrors > 0) failed++;
}
console.log(`${files.length - failed}/${files.length} GLB files valid`);
process.exit(failed ? 1 : 0);
