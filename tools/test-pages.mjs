// Test the generated preview pages. A model page (index.html, xetal.html) in
// jsdom: group tabs, model links, view tabs. anim.html in headless Chrome (it
// needs WebGL and WebAssembly), served from its directory: it loads, every
// joint of each rig has a track and a node, Three.js puts the arm's joints
// where X_eTaL's forward kinematics does, the live X_eTaL (WebAssembly)
// answers as xetal run does, and the controls work; a screenshot goes to
// $ANIM_SHOT (default: the system's temporary directory).
// Usage: node test-pages.mjs <page.html> [...]. Exits 1 on any failure.
// CHROME may name the browser; default: Google Chrome or Chromium.
import { JSDOM } from "jsdom";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};

function load(html, hash = "") {
  const dom = new JSDOM(html, {
    url: "http://localhost/page.html" + hash,
    runScripts: "dangerously",
    pretendToBeVisual: true,
    beforeParse(w) {
      w.IntersectionObserver = class { observe() {} disconnect() {} };
      w.HTMLElement.prototype.scrollIntoView = () => {};
      w.scrollTo = () => {};
    },
  });
  return dom.window;
}
const cards = (w) => [...w.document.querySelectorAll(".card")];
const visible = (w) => cards(w).filter((c) => !c.hidden).map((c) => c.id);
const activeTab = (w) => w.document.querySelector(".gtabs button.on")?.dataset.group;
const tick = () => new Promise((r) => setTimeout(r, 20));

async function testPage(file) {
  console.log(`== ${file}`);
  const html = fs.readFileSync(file, "utf8");
  let w = load(html);
  const all = cards(w);
  check(all.length > 0, `has model cards (${all.length})`);
  check(activeTab(w) === "all" && visible(w).length === all.length, "no hash: All tab shows every card");

  const groups = [...new Set(all.map((c) => c.dataset.group))];
  for (const g of groups) {
    w = load(html, `#g-${g}`);
    const expected = all.filter((c) => c.dataset.group === g).map((c) => c.id);
    check(activeTab(w) === g && visible(w).join() === expected.join(), `#g-${g} shows its ${expected.length} cards`);
  }

  // Each contents-list link points at a card that exists.
  const links = [...w.document.querySelectorAll("aside li a")].map((a) => a.hash.slice(1));
  check(links.length === all.length && links.every((id) => w.document.getElementById(id)), "contents list links every card");

  // A model link from another group's tab switches to the model's group.
  for (const c of all) {
    const other = groups.find((g) => g !== c.dataset.group);
    w = load(html, other ? `#g-${other}` : "");
    w.location.hash = `#${c.id}`;
    await tick();
    const ok = activeTab(w) === "all" || (activeTab(w) === c.dataset.group && !w.document.getElementById(c.id).hidden);
    check(ok, `#${c.id} shows the ${c.dataset.group} tab`);
  }

  // Clicking a group tab filters and records the hash.
  w = load(html);
  const btn = w.document.querySelector(`.gtabs button[data-group="${groups[0]}"]`);
  btn.click();
  check(w.location.hash === `#g-${groups[0]}` && activeTab(w) === groups[0], "clicking a group tab selects it");

  // Every card: render shown first; blueprint and 3D tabs switch panes; 3D adds a model-viewer.
  for (const c of cards(w)) {
    const pane = (v) => c.querySelector(`[data-pane="${v}"]`);
    const ok0 = !pane("render").hidden && pane("blueprint").hidden && pane("3d").hidden;
    c.querySelector('.tabs button[data-view="blueprint"]').click();
    const ok1 = pane("render").hidden && !pane("blueprint").hidden;
    c.querySelector('.tabs button[data-view="3d"]').click();
    const mv = c.querySelector("model-viewer");
    const ok2 = !pane("3d").hidden && mv?.getAttribute("src") === `files/${c.id}.glb`;
    check(ok0 && ok1 && ok2, `${c.id}: view tabs and 3D viewer`);
    // A model drawn through X_eTaL-graphics (scripts/gx-bridge.sh): its tab
    // shows the offscreen renders, and links the gx/ program.
    const gx = c.querySelector('.tabs button[data-view="gx"]');
    if (gx) {
      gx.click();
      const imgs = [...pane("gx").querySelectorAll("img")].map((i) => i.getAttribute("src"));
      check(!pane("gx").hidden && pane("3d").hidden && imgs.includes(`files/${c.id}.gx.png`)
        && pane("gx").querySelector('a.src') !== null,
        `${c.id}: the X_eTaL-graphics tab shows its renders (${imgs.length}) and its program`);
    }
  }

  // The page switcher links both pages and marks this one.
  const sw = [...w.document.querySelectorAll("nav.pages a")];
  const here = file.split("/").pop();
  check(sw.length === 3 && sw.filter((a) => a.classList.contains("here")).map((a) => a.getAttribute("href")).join() === here,
    `page switcher links ${sw.map((a) => a.getAttribute("href")).join(" and ")}, marks ${here}`);

  // Code tabs (X_eTaL page): each switches to its own pane.
  for (const c of cards(w).filter((c) => c.querySelector(".ctabs"))) {
    const btns = [...c.querySelectorAll(".ctabs button")];
    const ok = btns.length === 3 && btns.every((b) => {
      b.click();
      const shown = [...c.querySelectorAll("[data-codepane]")].filter((p) => !p.hidden).map((p) => p.dataset.codepane);
      return shown.join() === b.dataset.code && b.classList.contains("on");
    });
    const forma = c.querySelector('[data-codepane="forma"]').textContent;
    check(ok && !forma.startsWith("(not generated"), `${c.id}: code tabs (program, generated Forma-Pipe, commands)`);
  }

  checkLinks(w, file);
  checkFooter(w);
  checkSources(w);
}

// X_eTaL sources: no link to one is a plain link (the server sends .xtl as a
// download); each opens its view in the page, rendered by xetal render (spans
// with c-* classes, decorated names), and the file as typed is a download.
function checkSources(w) {
  const doc = w.document;
  const isSrc = (r) => /\.(xtl|xtln)$/.test(r.split("#")[0]);
  const plain = [...doc.querySelectorAll("a[href]")].filter((a) => isSrc(a.getAttribute("href"))
    && !(a.hasAttribute("download") && a.closest("details.source > summary")));
  check(plain.length === 0, `no X_eTaL source link downloads${plain.length ? ": " + plain.map((a) => a.getAttribute("href")).join(", ") : ""}`);
  const srcLinks = [...doc.querySelectorAll("a.src")];
  const bad = [];
  for (const a of srcLinks) {
    const target = doc.getElementById(a.dataset.src);
    if (!target) { bad.push(`${a.textContent}: no view`); continue; }
    const card = a.closest(".card");
    if (card) { card.hidden = false; }
    if (a.dataset.tab) {
      a.click();
      if (target.hidden || target.closest("[hidden]")) bad.push(`${a.textContent}: its tab is not shown`);
    } else {
      if (target.open) bad.push(`${a.textContent}: open before a click`);
      a.click();
      if (!target.open) bad.push(`${a.textContent}: a click does not open it`);
      a.click();
      if (target.open) bad.push(`${a.textContent}: a second click does not close it`);
    }
    const rel = target.matches("details.source") ? target.querySelector("summary a[download]")?.getAttribute("href") : null;
    if (target.matches("details.source") && !rel) bad.push(`${a.textContent}: no link to the file`);
    // A source view of an X_eTaL file is rendered; of another (a CSV), plain.
    const isXetal = target.matches("details.source") ? /\.(xtl|xtln)$/.test(rel ?? "") : target.classList.contains("xtl");
    if (isXetal) {
      const code = target.querySelector("pre code") ?? target.querySelector("code");
      const spans = code?.querySelectorAll('span[class^="c-"]').length ?? 0;
      // Rendered, not as typed: X_eTaL's assignment arrow and underlined names.
      if (spans === 0 || !/[\u2190\u0332]/.test(code.textContent)) bad.push(`${a.textContent}: not rendered`);
      if (target.matches("details.source") && !rel) bad.push(`${a.textContent}: no link to the file as typed`);
    }
  }
  check(srcLinks.length > 0 && bad.length === 0,
    `${srcLinks.length} source links open their views, rendered by xetal${bad.length ? ": " + bad.slice(0, 4).join("; ") : ""}`);
  const programs = [...doc.querySelectorAll('[data-codepane="xetal"]')];
  check(programs.every((p) => p.classList.contains("xtl") && p.querySelector('span[class^="c-"]')),
    `X_eTaL program tabs show the rendered form (${programs.length})`);
}

// Every linked local file exists.
// The footer, as the X_eTaL repositories' live pages have it: copyright, the
// license, the repository, the commits built from, and the build stamp.
function checkFooter(w) {
  const f = w.document.querySelector("footer");
  const text = f ? f.textContent.replace(/\s+/g, " ") : "";
  const repo = f && [...f.querySelectorAll("a")].some((a) => a.href === "https://github.com/softwarewrighter/try-forma");
  const build = f && f.querySelector("span.build");
  const stamp = build && /^build\(\S+ [0-9a-f]{7} \d{8}T\d{4}\)$/.test(build.textContent)
    && build.dataset.sha === build.textContent.split(" ")[1];
  const commits = f ? f.querySelectorAll('a[href*="/commit/"]').length : 0;
  check(!!f && text.includes("Copyright (c) 2026 Michael A Wright") && text.includes("MIT License") && repo && stamp && commits >= 4,
    `footer: copyright, MIT License, GitHub link, ${commits} commits built from, ${build ? build.textContent : "no build stamp"}`);
}

function checkLinks(w, file) {
  const dir = file.replace(/[^/]*$/, "");
  const refs = [...w.document.querySelectorAll("a[href], img[src], [data-glb], script[src]")]
    .map((e) => e.getAttribute("href") ?? e.getAttribute("src") ?? e.dataset.glb)
    .filter((r) => !/^(https?:|#|mailto:)/.test(r))
    .map((r) => r.split("#")[0]);
  const missing = [...new Set(refs)].filter((r) => !fs.existsSync(dir + r));
  check(missing.length === 0, `all ${new Set(refs).size} local links resolve${missing.length ? ": missing " + missing.join(", ") : ""}`);
}

// --- anim.html in headless Chrome -------------------------------------------

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
  ".wasm": "application/wasm", ".glb": "model/gltf-binary", ".png": "image/png", ".svg": "image/svg+xml" };

// The site directory over HTTP on a free port.
function serve(dir) {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "");
    const file = path.join(dir, rel);
    if (!file.startsWith(path.resolve(dir)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "text/plain" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

function chromeBinary() {
  const found = [process.env.CHROME,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((b) => b && fs.existsSync(b));
  if (!found) throw new Error("no Chrome found (set CHROME)");
  return found;
}

// A DevTools-protocol session with one page.
async function openChrome() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "try-forma-chrome-"));
  const proc = spawn(chromeBinary(), ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--window-size=1400,1000", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((ok, fail) => {
    let err = "";
    const t = setTimeout(() => fail(new Error("Chrome did not start: " + err.slice(-400))), 20000);
    proc.stderr.on("data", (d) => {
      err += d;
      const m = err.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); ok(m[1]); }
    });
  });
  const ws = new WebSocket(url);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = () => fail(new Error("no DevTools socket")); });
  let id = 0;
  const waiting = new Map(), listeners = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) {
      const { ok, fail } = waiting.get(msg.id);
      waiting.delete(msg.id);
      msg.error ? fail(new Error(msg.error.message)) : ok(msg.result);
    } else if (msg.method) listeners.forEach((l) => l(msg));
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, fail) => {
    const n = ++id;
    waiting.set(n, { ok, fail });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const page = (method, params) => send(method, params, sessionId);
  const problems = [];
  listeners.push((m) => {
    if (m.method === "Runtime.exceptionThrown") problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") problems.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error") problems.push(`${m.params.entry.text} ${m.params.entry.url ?? ""}`);
  });
  await page("Runtime.enable");
  await page("Log.enable");
  await page("Page.enable");
  await page("Emulation.setDeviceMetricsOverride", { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
  const evaluate = async (expression) => {
    const r = await page("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const close = () => {
    ws.close();
    proc.kill();
    setTimeout(() => fs.rmSync(profile, { recursive: true, force: true }), 500);
  };
  return { page, evaluate, problems, close };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(evaluate, expr, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await evaluate(expr)) return true;
    await sleep(100);
  }
  return false;
}

// What `xetal run live/goblin.xtl` answers to lines, if xetal is here.
function cliAnswers(lines) {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
  const r = spawnSync("xetal", ["run", "live/goblin.xtl"], { cwd: root, input: lines.join("\n") + "\nend\n",
    env: { ...process.env, XETAL_PATH: "xtl" }, encoding: "utf8" });
  if (r.status !== 0) return null;
  return r.stdout.trim().split("\n").slice(1, 1 + lines.length);
}

async function testAnim(file) {
  console.log(`== ${file}`);
  const html = fs.readFileSync(file, "utf8");
  const w = new JSDOM(html).window;
  const sw = [...w.document.querySelectorAll("nav.pages a")];
  check(sw.length === 3 && sw.filter((a) => a.classList.contains("here")).map((a) => a.getAttribute("href")).join() === "anim.html",
    "page switcher links the three pages, marks anim.html");
  checkLinks(w, file);
  checkFooter(w);
  checkSources(load(html));

  const dir = path.dirname(path.resolve(file));
  const server = await serve(dir);
  let chrome;
  try {
    chrome = await openChrome();
  } catch (e) {
    check(false, `headless Chrome: ${e.message}`);
    server.close();
    return;
  }
  const { page, evaluate, problems } = chrome;
  try {
    // ANIM_URL runs these checks on a deployed anim.html instead (the live
    // site: ANIM_URL=https://softwarewrighter.github.io/try-forma/anim.html).
    await page("Page.navigate", { url: process.env.ANIM_URL || `http://127.0.0.1:${server.address().port}/anim.html` });
    const loaded = await until(evaluate, "!!(window.anim && window.anim.ready)");
    const ready = loaded && await evaluate("window.anim.ready");
    const errs = loaded ? await evaluate("window.anim.errors") : ["page did not start"];
    check(ready === true && errs.length === 0, `page loads both rigs${errs.length ? ": " + errs.join("; ") : ""}`);
    if (!ready) return;
    const live = await until(evaluate, "window.anim.goblin.live !== 'starting'");
    const liveState = await evaluate("window.anim.goblin.live");
    check(live && liveState === "ready", `live X_eTaL (WebAssembly) starts: ${liveState}`);

    // Tracks for every joint, each joint's node found.
    const gen = path.join(dir, "models/gen");
    const tables = { arm: "robot_arm_rig", goblin: "goblin_rig" };
    const tracks = { arm: "arm_poses", goblin: "goblin_patrol" };
    for (const k of ["arm", "goblin"]) {
      const s = await evaluate(`(({frames, joints, tableJoints, found, columns}) => ({frames, joints, tableJoints, found, columns}))(window.anim.${k})`);
      const table = JSON.parse(fs.readFileSync(path.join(gen, `${tables[k]}.joints.json`), "utf8"));
      const track = JSON.parse(fs.readFileSync(path.join(gen, `${tracks[k]}.anim.json`), "utf8"));
      const names = table.joints.map((j) => j.name);
      const rows = track.angles ?? track.track;
      const extra = k === "goblin" ? 4 : 0;
      check(s.found === names.length && s.joints.join() === names.join() && s.tableJoints.join() === names.join()
        && s.frames === rows.length && rows.every((r) => r.length === names.length + extra) && s.columns === names.length + extra,
        `${k}: a track for each of the ${names.length} joints of ${tables[k]} (${rows.length} frames), and its node in the GLB`);
    }
    const fk = await evaluate("window.anim.arm.check");
    check(fk.err < 1e-3, `arm: Three.js puts the joints where X_eTaL's FK does (to ${fk.err.toExponential(1)} ${fk.units})`);

    // The live program answers as the command line does.
    const lines = ["look 2 -2 0.88", "look -1 1 3", "reach -0.2 -0.3 0.7", "reach 0 0 -3"];
    const wasm = await evaluate(`${JSON.stringify(lines)}.map((l) => window.anim.goblin.ask(l))`);
    const cli = cliAnswers(lines);
    check(cli ? wasm.join() === cli.join() : wasm.every((a, i) => a.startsWith(lines[i].split(" ")[0])),
      `live: WebAssembly answers ${cli ? "as xetal run does" : "(xetal not found to compare)"}: ${wasm.join(" | ")}`);

    // Controls. Play and pause: time stops, then runs again.
    const t = (k) => evaluate(`window.anim.${k}.time`);
    const click = (id) => evaluate(`document.getElementById("${id}").click()`);
    for (const k of ["arm", "goblin"]) {
      await click(`${k}-play`);
      const a = await t(k); await sleep(300); const b = await t(k);
      await click(`${k}-play`);
      // The page moves by frame time: wait for the clock, not a fixed time.
      await until(evaluate, `window.anim.${k}.time !== ${JSON.stringify(b)}`, 5000);
      const c = await t(k);
      check(a === b && c !== b && await evaluate(`window.anim.${k}.playing`), `${k}: Pause stops the clock, Play runs it`);
    }
    await evaluate(`(() => { const s = document.getElementById("arm-time"); s.value = "60"; s.dispatchEvent(new Event("input")); })()`);
    await until(evaluate, "Math.abs(window.anim.arm.frame - 60) < 1e-6 && !window.anim.arm.playing", 5000);
    const scrub = await evaluate("[window.anim.arm.frame, window.anim.arm.playing]");
    check(Math.abs(scrub[0] - 60) < 1e-6 && scrub[1] === false, "arm: the slider picks a frame and pauses");
    await click("arm-play");

    // The pointer over the goblin's view: the head turns (live answers).
    const box = await evaluate(`(() => { const r = document.getElementById("goblin-view").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
    await evaluate(`document.getElementById("goblin-view").scrollIntoView()`);
    const at = await evaluate(`(() => { const r = document.getElementById("goblin-view").getBoundingClientRect(); return [r.left + r.width * 0.62, r.top + r.height * 0.4]; })()`);
    const asks0 = await evaluate("window.anim.goblin.asks");
    await page("Input.dispatchMouseEvent", { type: "mouseMoved", x: at[0], y: at[1] });
    await sleep(600);
    const look = await evaluate("[window.anim.goblin.asks, window.anim.goblin.look.neck, window.anim.goblin.look.head]");
    check(look[0] > asks0 && (Math.abs(look[1]) > 0.5 || Math.abs(look[2]) > 0.5),
      `goblin: the pointer turns the head (neck ${look[1].toFixed(1)}, head ${look[2].toFixed(1)} degrees)`);
    await evaluate(`document.getElementById("goblin-look").click()`);
    await sleep(800);
    const off = await evaluate("[window.anim.goblin.looking, window.anim.goblin.look.neck, window.anim.goblin.look.head]");
    check(off[0] === false && Math.abs(off[1]) < Math.abs(look[1]) && Math.abs(off[2]) <= Math.abs(look[2]) + 1e-9,
      "goblin: unchecking 'look at the pointer' turns the head back");
    await evaluate(`document.getElementById("goblin-look").click()`);

    // A click: the right arm reaches (weight up, shoulder from IK), then drops.
    // Under load a synthetic click can be lost: one more try before failing;
    // pass on what until saw (the weight may start falling right after).
    let reached = false;
    for (let tries = 0; tries < 2 && !reached; tries++) {
      await page("Input.dispatchMouseEvent", { type: "mousePressed", x: at[0], y: at[1], button: "left", clickCount: 1 });
      await page("Input.dispatchMouseEvent", { type: "mouseReleased", x: at[0], y: at[1], button: "left", clickCount: 1 });
      reached = await until(evaluate, "window.anim.goblin.reach.weight > 0.9", 5000);
    }
    const reach = await evaluate("[window.anim.goblin.reach.weight, window.anim.goblin.reach.shoulder, !!window.anim.goblin.reach.target]");
    check(reach[2] && reached, `goblin: a click makes the right arm reach (weight ${reach[0].toFixed(2)}, shoulder ${reach[1].toFixed(1)} degrees)`);
    const shot = process.env.ANIM_SHOT ?? os.tmpdir();
    const png = await page("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(shot, "anim-goblin.png"), Buffer.from(png.data, "base64"));
    await click("goblin-drop");
    await until(evaluate, "window.anim.goblin.reach.weight < 0.1", 5000);
    const dropped = await evaluate("window.anim.goblin.reach.weight");
    check(dropped < 0.1, `goblin: 'Drop the reach' lowers the arm (weight ${dropped.toFixed(2)})`);

    // Reach end to end: paused, the goblin reaches for points in front of
    // it (its own frame); IK in X_eTaL (WebAssembly) gives the angles and
    // Three.js poses the rig: the wrist (the forearm's end, at rest
    // -0.27 -0.1 0.36) lands on the target in the plane the arm swings in
    // (the hinges turn about x, so y and z).
    await click("goblin-play");
    for (const target of [[-0.2, -0.3, 0.7], [-0.2, -0.1, 0.95]]) {
      const f0 = await evaluate("window.anim.frames");
      await evaluate(`window.anim.goblin.reachAt(${JSON.stringify(target)})`);
      await until(evaluate, `window.anim.frames > ${f0} + 3 && window.anim.goblin.reach.weight > 0.9999`, 8000);
      const wrist = await evaluate(`window.anim.goblin.carried("elbow_r", [-0.27, -0.1, 0.36])`);
      const miss = Math.hypot(wrist[1] - target[1], wrist[2] - target[2]);
      check(miss < 0.002, `goblin: the right hand reaches (${target.join(", ")}) to ${(miss * 1000).toFixed(2)} mm (IK in X_eTaL, FK in Three.js)`);
    }
    await click("goblin-drop");

    // Look-at end to end: the head's forward direction (-y at rest, from the
    // eyes at 0 -0.17 0.96) turns toward targets within the neck's and the
    // head's limits.
    for (const target of [[2, -2, 0.9], [-1.5, -1, 1.6], [0.3, -2, 0.2]]) {
      const f0 = await evaluate("window.anim.frames");
      await evaluate(`window.anim.goblin.lookAtLocal(${JSON.stringify(target)})`);
      await until(evaluate, `window.anim.frames > ${f0} + 40`, 15000);
      const eye = await evaluate(`window.anim.goblin.carried("head", [0, -0.17, 0.96])`);
      const ahead = await evaluate(`window.anim.goblin.carried("head", [0, -1.17, 0.96])`);
      const f = ahead.map((c, i) => c - eye[i]), d = target.map((c, i) => c - eye[i]);
      const cos = f.reduce((a, c, i) => a + c * d[i], 0) / Math.hypot(...f) / Math.hypot(...d);
      const off = Math.acos(Math.min(1, cos)) * 180 / Math.PI;
      check(off < 0.5, `goblin: the head looks at (${target.join(", ")}) to ${off.toFixed(2)} degrees (look-at in X_eTaL, FK in Three.js)`);
    }
    await click("goblin-play");

    // A drag turns the camera and is not a click.
    const az0 = await evaluate("window.anim.goblin.reach.until");
    await page("Input.dispatchMouseEvent", { type: "mousePressed", x: at[0], y: at[1], button: "left", clickCount: 1 });
    await page("Input.dispatchMouseEvent", { type: "mouseMoved", x: at[0] + 80, y: at[1] + 10, button: "left", buttons: 1 });
    await page("Input.dispatchMouseEvent", { type: "mouseReleased", x: at[0] + 80, y: at[1] + 10, button: "left", clickCount: 1 });
    check(await evaluate("window.anim.goblin.reach.until") === az0, "goblin: a drag turns the camera without reaching");
    await evaluate(`document.getElementById("goblin-follow").click()`);
    check(await evaluate("window.anim.goblin.follow") === false, "goblin: 'camera follows' unchecks");
    await evaluate(`document.getElementById("goblin-follow").click()`);

    await evaluate("window.scrollTo(0, 0)");
    await sleep(300);
    const png2 = await page("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(shot, "anim-arm.png"), Buffer.from(png2.data, "base64"));
    const frames = await evaluate("window.anim.frames");
    const stats = await evaluate("[window.anim.goblin.asks, window.anim.goblin.askMs / window.anim.goblin.asks, window.anim.goblin.startMs]");
    console.log(`     ${frames} frames drawn; live: started in ${stats[2].toFixed(0)} ms, ${stats[0]} answers, ${stats[1].toFixed(2)} ms each; screenshots in ${shot}`);
    check(problems.length === 0, `no errors in the console${problems.length ? ": " + problems.slice(0, 3).join("; ") : ""}`);
  } catch (e) {
    check(false, `anim.html: ${e.message}`);
  } finally {
    chrome.close();
    server.close();
  }
}

const pages = process.argv.slice(2);
for (const p of pages.length ? pages : ["../out/index.html"]) {
  if (p.endsWith("anim.html")) await testAnim(p);
  else await testPage(p);
}
console.log(failures ? `${failures} check(s) failed` : "all page checks passed");
process.exit(failures ? 1 : 0);
