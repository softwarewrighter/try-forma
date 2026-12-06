#!/usr/bin/env python3
"""Generate index.html: a preview page for every model in models/.

For each model it shows the Forma-Pipe source, the build command, the 4-view
render and the SVG blueprint, with links to the .forma, .glb, .png and .svg
files and an interactive 3D view of the .glb.
"""
import html
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
MODELS = sorted((ROOT / "models").glob("*.forma"))

# Tabs on the page: (id, label, model names in display order).
# A model not listed here goes under "Other".
GROUPS = [
    ("mechanical", "Mechanical parts", ["flange", "gears", "bolt", "robot_arm", "turntable", "pick_and_place"]),
    ("objects", "Everyday objects", ["mug", "table", "rocket"]),
    ("characters", "Characters", ["goblin", "elf", "dwarf", "orc", "troll"]),
]

CMD = ("forma eval --strict --critique --scene \\\n"
       "  --out out/{n}.glb --render out/{n}.png --draw out/{n}.svg \\\n"
       "  models/{n}.forma")


def title_of(src: str, name: str) -> str:
    first = src.splitlines()[0] if src else ""
    return first.lstrip("# ").strip() if first.startswith("#") else name


def grouped():
    by_name = {p.stem: p for p in MODELS}
    groups, seen = [], set()
    for gid, label, names in GROUPS:
        paths = [by_name[n] for n in names if n in by_name]
        seen.update(p.stem for p in paths)
        if paths:
            groups.append((gid, label, paths))
    rest = [p for p in MODELS if p.stem not in seen]
    if rest:
        groups.append(("other", "Other", rest))
    return groups


def card(path: pathlib.Path, gid: str) -> str:
    n = path.stem
    src = path.read_text()
    desc = html.escape(title_of(src, n))
    return f"""
<section class="card" id="{n}" data-group="{gid}">
  <header>
    <h2>{n}</h2>
    <p>{desc}</p>
    <nav>
      <a href="models/{n}.forma">{n}.forma</a>
      <a href="out/{n}.glb" download>{n}.glb</a>
      <a href="out/{n}.png">{n}.png</a>
      <a href="out/{n}.svg">{n}.svg</a>
    </nav>
  </header>
  <div class="body">
    <div class="code">
      <h3>Input</h3>
      <pre><code>{html.escape(src)}</code></pre>
      <h3>Command</h3>
      <pre class="cmd"><code>{html.escape(CMD.format(n=n))}</code></pre>
    </div>
    <div class="views">
      <div class="tabs" role="tablist">
        <button class="on" data-view="render">Render</button>
        <button data-view="blueprint">Blueprint</button>
        <button data-view="3d">3D</button>
      </div>
      <div class="pane" data-pane="render">
        <a href="out/{n}.png"><img src="out/{n}.png" alt="{n}: front, right, top and iso views" loading="lazy"></a>
      </div>
      <div class="pane" data-pane="blueprint" hidden>
        <a href="out/{n}.svg"><img src="out/{n}.svg" alt="{n}: dimensioned blueprint" loading="lazy"></a>
      </div>
      <div class="pane" data-pane="3d" hidden data-glb="out/{n}.glb"></div>
    </div>
  </div>
</section>"""


PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>try-forma: model previews</title>
<script type="module" src="https://unpkg.com/@google/model-viewer@3/dist/model-viewer.min.js"></script>
<style>
  :root {{
    --bg: #f6f7f9; --fg: #1d2330; --muted: #5d6677; --card: #fff;
    --line: #dde1e8; --code: #f1f3f6; --accent: #2f6fd1;
  }}
  @media (prefers-color-scheme: dark) {{
    :root {{
      --bg: #14171d; --fg: #e4e7ee; --muted: #9aa3b4; --card: #1c2028;
      --line: #2c323d; --code: #232832; --accent: #7aa7f0;
    }}
  }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; background: var(--bg); color: var(--fg);
    font: 15px/1.5 system-ui, -apple-system, Segoe UI, sans-serif; }}
  .layout {{ max-width: 1400px; margin: 0 auto; padding: 32px 20px 64px;
    display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 28px; }}
  @media (max-width: 1000px) {{ .layout {{ grid-template-columns: 1fr; }} aside {{ position: static !important; }} }}
  aside {{ position: sticky; top: 16px; align-self: start; max-height: calc(100vh - 32px); overflow-y: auto; }}
  aside h2 {{ font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); margin: 0 0 8px; }}
  aside ol {{ list-style: none; margin: 0 0 14px; padding: 0; }}
  aside li a {{ display: block; padding: 3px 10px; border-radius: 6px; color: var(--fg);
    text-decoration: none; font-size: 14px; }}
  aside li a:hover {{ background: var(--card); }}
  aside li a.current {{ background: var(--accent); color: #fff; }}
  aside .group {{ font-weight: 600; font-size: 13px; margin: 0 0 4px; }}
  aside .group a {{ color: var(--fg); text-decoration: none; }}
  .gtabs {{ display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 24px; border-bottom: 1px solid var(--line); }}
  .gtabs button {{ font: inherit; padding: 8px 14px; cursor: pointer; background: none; border: 0;
    border-bottom: 2px solid transparent; color: var(--muted); margin-bottom: -1px; }}
  .gtabs button.on {{ color: var(--fg); border-bottom-color: var(--accent); font-weight: 600; }}
  .gtabs .count {{ color: var(--muted); font-weight: 400; font-size: 12px; margin-left: 4px; }}
  h1 {{ margin: 0 0 4px; font-size: 28px; }}
  .lead {{ color: var(--muted); margin: 0 0 16px; max-width: 70ch; }}
  a {{ color: var(--accent); }}
  .card {{ background: var(--card); border: 1px solid var(--line); border-radius: 12px;
    margin-bottom: 28px; overflow: hidden; scroll-margin-top: 16px; }}
  .card header {{ padding: 16px 20px; border-bottom: 1px solid var(--line); }}
  .card h2 {{ margin: 0; font-size: 20px; }}
  .card header p {{ margin: 2px 0 8px; color: var(--muted); }}
  .card nav {{ display: flex; flex-wrap: wrap; gap: 14px; font: 13px ui-monospace, Menlo, monospace; }}
  .body {{ display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }}
  @media (max-width: 860px) {{ .body {{ grid-template-columns: 1fr; }} }}
  .code {{ padding: 16px 20px; border-right: 1px solid var(--line); min-width: 0; }}
  h3 {{ margin: 0 0 6px; font-size: 12px; text-transform: uppercase;
    letter-spacing: .06em; color: var(--muted); }}
  pre {{ margin: 0 0 16px; padding: 12px 14px; background: var(--code); border-radius: 8px;
    overflow-x: auto; font: 12.5px/1.5 ui-monospace, Menlo, monospace; }}
  .views {{ padding: 16px 20px; min-width: 0; }}
  .tabs {{ display: flex; gap: 6px; margin-bottom: 10px; }}
  .tabs button {{ font: inherit; font-size: 13px; padding: 4px 12px; cursor: pointer;
    border: 1px solid var(--line); border-radius: 6px; background: transparent; color: var(--fg); }}
  .tabs button.on {{ background: var(--accent); border-color: var(--accent); color: #fff; }}
  .pane img {{ display: block; width: 100%; height: auto; border-radius: 8px;
    border: 1px solid var(--line); background: #fff; }}
  model-viewer {{ width: 100%; aspect-ratio: 1; border-radius: 8px;
    border: 1px solid var(--line); background: #eef1f5; }}
  .note {{ color: var(--muted); font-size: 13px; }}
  footer {{ color: var(--muted); font-size: 13px; margin-top: 40px; }}
</style>
</head>
<body>
<div class="layout">
<aside>
  <h2>Contents</h2>
  {toc}
</aside>
<main>
  <h1>try-forma</h1>
  <p class="lead">Models built with <a href="https://github.com/wrong-nebula/forma">Forma</a>,
  a pure-Rust headless 3D modeling engine. Each card shows the Forma-Pipe input, the command
  that built it, and the results: a 4-view studio render, a dimensioned SVG blueprint and
  the glTF model (open the 3D tab to turn it).</p>
  <div class="gtabs" role="tablist">{tabs}</div>
  {cards}
  <p class="note">The 3D tab loads the .glb with &lt;model-viewer&gt;. Browsers block that
  from a file:// page; serve the folder instead, e.g. <code>python3 -m http.server</code>.</p>
  <footer>Generated by <code>scripts/gen-preview.py</code>. Copyright (c) 2026 Michael A Wright. MIT License.</footer>
</main>
</div>
<script>
  // Group tabs: show one group's cards (or all). The URL hash keeps the choice:
  // #g-<group> selects a tab, #<model> selects that model's tab and scrolls to it.
  const cards = [...document.querySelectorAll(".card")];
  const gbtns = [...document.querySelectorAll(".gtabs button")];
  function showGroup(g) {{
    gbtns.forEach(b => b.classList.toggle("on", b.dataset.group === g));
    cards.forEach(c => c.hidden = !(g === "all" || c.dataset.group === g));
  }}
  function fromHash() {{
    const h = decodeURIComponent(location.hash.slice(1));
    if (h.startsWith("g-")) {{ showGroup(h.slice(2)); window.scrollTo(0, 0); return; }}
    const card = h && document.getElementById(h);
    if (card && card.classList.contains("card")) {{
      showGroup(gbtns.some(b => b.classList.contains("on") && b.dataset.group === "all") ? "all" : card.dataset.group);
      card.scrollIntoView();
    }} else showGroup("all");
  }}
  gbtns.forEach(b => b.addEventListener("click", () => {{ history.replaceState(null, "", "#g-" + b.dataset.group); showGroup(b.dataset.group); }}));
  window.addEventListener("hashchange", fromHash);
  fromHash();
  // Highlight the card in view in the contents list.
  const links = new Map([...document.querySelectorAll("aside li a")].map(a => [a.hash.slice(1), a]));
  const io = new IntersectionObserver(es => es.forEach(e => {{
    if (e.isIntersecting) links.forEach((a, id) => a.classList.toggle("current", id === e.target.id));
  }}), {{ rootMargin: "-20% 0px -70% 0px" }});
  cards.forEach(c => io.observe(c));

  document.querySelectorAll(".views").forEach(views => {{
    views.querySelectorAll(".tabs button").forEach(btn => {{
      btn.addEventListener("click", () => {{
        views.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b === btn));
        views.querySelectorAll(".pane").forEach(p => {{
          const show = p.dataset.pane === btn.dataset.view;
          p.hidden = !show;
          if (show && p.dataset.glb && !p.firstChild) {{
            const mv = document.createElement("model-viewer");
            mv.setAttribute("src", p.dataset.glb);
            mv.setAttribute("camera-controls", "");
            mv.setAttribute("auto-rotate", "");
            mv.setAttribute("shadow-intensity", "1");
            mv.setAttribute("alt", "3D view of " + p.dataset.glb);
            p.appendChild(mv);
          }}
        }});
      }});
    }});
  }});
</script>
</body>
</html>
"""


def main() -> None:
    groups = grouped()
    toc = "".join(
        f'<p class="group"><a href="#g-{gid}">{html.escape(label)}</a></p><ol>'
        + "".join(f'<li><a href="#{p.stem}">{p.stem}</a></li>' for p in paths)
        + "</ol>"
        for gid, label, paths in groups)
    tabs = f'<button data-group="all">All<span class="count">{len(MODELS)}</span></button>' + "".join(
        f'<button data-group="{gid}">{html.escape(label)}<span class="count">{len(paths)}</span></button>'
        for gid, label, paths in groups)
    cards = "".join(card(p, gid) for gid, _, paths in groups for p in paths)
    out = ROOT / "index.html"
    out.write_text(PAGE.format(toc=toc, tabs=tabs, cards=cards))
    print(f"wrote {out.relative_to(ROOT)} ({len(MODELS)} models)")


if __name__ == "__main__":
    main()
