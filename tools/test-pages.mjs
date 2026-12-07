// Test a generated preview page in jsdom: group tabs, model links, view tabs.
// Usage: node test-pages.mjs <page.html> [...]. Exits 1 on any failure.
import { JSDOM } from "jsdom";
import fs from "node:fs";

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
  }

  // The page switcher links both pages and marks this one.
  const sw = [...w.document.querySelectorAll("nav.pages a")];
  const here = file.split("/").pop();
  check(sw.length === 2 && sw.filter((a) => a.classList.contains("here")).map((a) => a.getAttribute("href")).join() === here,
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

  // Every linked local file exists.
  const dir = file.replace(/[^/]*$/, "");
  const refs = [...w.document.querySelectorAll("a[href], img[src], [data-glb]")]
    .map((e) => e.getAttribute("href") ?? e.getAttribute("src") ?? e.dataset.glb)
    .filter((r) => !/^(https?:|#|mailto:)/.test(r));
  const missing = [...new Set(refs)].filter((r) => !fs.existsSync(dir + r));
  check(missing.length === 0, `all ${new Set(refs).size} local links resolve${missing.length ? ": missing " + missing.join(", ") : ""}`);
}

const pages = process.argv.slice(2);
for (const p of pages.length ? pages : ["../out/index.html"]) await testPage(p);
console.log(failures ? `${failures} check(s) failed` : "all page checks passed");
process.exit(failures ? 1 : 0);
