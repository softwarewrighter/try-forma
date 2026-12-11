#!/usr/bin/env python3
"""Generate the preview pages into a site directory (default out/).

index.html: every hand-written model in models/*.forma, with its Forma-Pipe
source and build command. xetal.html: every X_eTaL-controlled model,
models/xetal/<name>.xtl, with the X_eTaL program, the Forma-Pipe it generated
(models/gen/<name>.forma) and the commands. On both, each card shows the
results: the 4-view render, the SVG blueprint and an interactive 3D view of the
.glb, with links to every file. anim.html: the rigs animated in Three.js by
kinematics computed in X_eTaL (its script is web/anim.js). The pages link to
each other.

X_eTaL sources (.xtl, .xtln) are shown as X_eTaL renders them (decorated, by
`xetal render --html`, syntax-colored), not as typed: a link to one opens a
collapsed view of it in the page (the server sends such files as downloads),
which links the file as typed. Links to Forma-Pipe sources open the card's
own source the same way.

A site directory holds the pages, the built files under files/ (GLB, PNG,
SVG) and copies of the sources the pages link to (models/, xtl/), so it can
be served as a site root. scripts/build.sh builds out/; scripts/publish.py
copies what changed to www/, the published site.

Usage: gen-preview.py [SITE_DIR]
"""
import datetime
import html
import pathlib
import re
import socket
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MODELS = sorted((ROOT / "models").glob("*.forma"))
XETAL_MODELS = sorted((ROOT / "models" / "xetal").glob("*.xtl"))

# Tabs on each page: (id, label, model names in display order).
# A model not listed goes under "Other".
GROUPS = [
    ("mechanical", "Mechanical parts", ["flange", "gears", "bolt", "robot_arm", "turntable", "pick_and_place"]),
    ("objects", "Everyday objects", ["mug", "table", "rocket"]),
    ("characters", "Characters", ["goblin", "elf", "dwarf", "orc", "troll"]),
]
XETAL_GROUPS = [
    ("basics", "Basics", ["ring"]),
    ("arrays", "Array geometry", ["staircase", "vase", "truss_bridge", "geodesic_dome"]),
    ("castles", "Castles", ["castle_coast", "castle_plains", "plains_tree"]),
    ("rigs", "Rigs", ["robot_arm_rig", "goblin_rig"]),
    ("libraries", "Library demos", ["bar_chart", "bottle", "space_frame"]),
    ("cell", "The assembly cell", ["cell_parts", "cell_pcb", "pick_and_place_pcb", "cell_bench"]),
    ("city", "The neon city", ["neon_city"]),
    ("tensors", "Tensors as blocks", ["tensor_rank3", "tensor_layouts", "tensor_matmul"]),
]

# The libraries of X_eTaL-libraries (../X_eTaL-libraries, at LIBRARIES_COMMIT):
# a program importing one needs every libs/<Name>/src on XETAL_PATH.
LIBS_PATH = "xtl:$(ls -d ../X_eTaL-libraries/libs/*/src | paste -sd: -)"


# X_eTaL-extensions' libraries (../X_eTaL-extensions, at EXTENSIONS_COMMIT):
# the cell's CellModels.xtl and the Bpy.xtl it imports, the blender demos'
# NeonCity.xtl and its Cycles.xtl (scripts/xetal-path.sh).
EXT_PATH = ("../X_eTaL-extensions/extensions/cell/lib:../X_eTaL-extensions/extensions/blender/lib:"
            "../X_eTaL-extensions/extensions/blender/demos")
EXT_LIBS = {"CellModels", "Bpy", "Blender", "Cycles", "NeonCity"}

# X_eTaL-tensors' libraries (../X_eTaL-tensors, at TENSORS_COMMIT): every
# libs/<Name>/src (scripts/xetal-path.sh).
TEN_PATH = "$(ls -d ../X_eTaL-tensors/libs/*/src | paste -sd: -)"
TEN_LIBS = {"Tensor", "Layout", "Contract", "Neural", "Conv", "Quantize"}


def imports(src: str, seen=None) -> list:
    """The libraries a program imports, its xtl/ libraries' imports with them,
    in the order first met."""
    seen = [] if seen is None else seen
    for n in re.findall(r'u_se< "([A-Za-z]+)"', src):
        if n in seen:
            continue
        seen.append(n)
        lib = ROOT / "xtl" / f"{n}.xtl"
        if lib.exists():
            imports(lib.read_text(), seen)
    return seen


def uses_libraries(src: str) -> bool:
    """Does the program need X_eTaL-libraries (a library not in xtl/ nor the
    cell extension's)?"""
    return any(not (ROOT / "xtl" / f"{n}.xtl").exists() and n not in EXT_LIBS | TEN_LIBS
               for n in imports(src))


def uses_extensions(src: str) -> bool:
    """Does the program need the cell extension's libraries?"""
    return any(n in EXT_LIBS for n in imports(src))


def xetal_path(src: str) -> str:
    """XETAL_PATH for a program, as scripts/xetal-path.sh sets it."""
    path = LIBS_PATH if uses_libraries(src) else "xtl"
    return (path + (":" + EXT_PATH if uses_extensions(src) else "")
            + (":" + TEN_PATH if any(n in TEN_LIBS for n in imports(src)) else ""))

XETAL_CMD = ("XETAL_PATH=xtl xetal run models/xetal/{n}.xtl models/gen/{n}.forma\n"
             "forma eval --strict --critique --scene \\\n"
             "  --out out/files/{n}.glb --render out/files/{n}.png --draw out/files/{n}.svg \\\n"
             "  models/gen/{n}.forma")

CMD = ("forma eval --strict --critique --scene \\\n"
       "  --out out/files/{n}.glb --render out/files/{n}.png --draw out/files/{n}.svg \\\n"
       "  models/{n}.forma")


def title_of(src: str, name: str) -> str:
    """The first comment line: `# ...` in Forma, `## ...` in X_eTaL."""
    first = src.splitlines()[0] if src else ""
    return first.lstrip("# ").strip() if first.startswith("#") else name


def xetal_summary(src: str, name: str) -> str:
    """An X_eTaL program's opening `##` paragraph, up to its `Run:` line."""
    words = []
    for line in src.splitlines():
        if not line.startswith("##") or line.lstrip("# ").startswith("Run:"):
            break
        words.append(line.lstrip("# ").strip())
    return " ".join(words) or name


# --- X_eTaL sources, rendered ------------------------------------------------

_RENDERED = {}


def rendered(rel: str) -> str:
    """An X_eTaL source (path from the repo root) as HTML, decorated by
    `xetal render --html --rainbow`: spans with classes c-builtin, c-number,
    ... (SOURCE_CSS colors them), escaped."""
    if rel not in _RENDERED:
        r = subprocess.run(["xetal", "render", "--html", "--rainbow", str(ROOT / rel)],
                           capture_output=True, text=True)
        if r.returncode != 0:
            sys.exit(f"gen-preview: xetal render {rel} failed:\n{r.stderr}")
        _RENDERED[rel] = r.stdout.rstrip("\n")
    return _RENDERED[rel]


def src_id(scope: str, rel: str) -> str:
    return "src-" + re.sub(r"[^a-z0-9]+", "-", f"{scope} {rel}".lower()).strip("-")


class Sources:
    """The X_eTaL sources one part of a page (a card, the lead) links to:
    `link` gives the link, which opens the source's collapsed view, and
    `panels` the views, to be placed under the links."""

    def __init__(self, scope: str):
        self.scope, self.rels = scope, []

    def link(self, rel: str, label: str = "") -> str:
        if rel not in self.rels:
            self.rels.append(rel)
        sid = src_id(self.scope, rel)
        return f'<a href="#{sid}" class="src" data-src="{sid}">{html.escape(label or rel.split("/")[-1])}</a>'

    def panels(self) -> str:
        return "".join(
            f'\n<details class="source" id="{src_id(self.scope, rel)}">'
            f'<summary><span class="path">{html.escape(rel)}</span> '
            + (f'<span class="how">as X_eTaL renders it</span> <a href="{rel}" download>as typed</a></summary>'
               f'<pre class="xtl"><code>{rendered(rel)}</code></pre></details>'
               if rel.endswith((".xtl", ".xtln")) else
               f'<a href="{rel}" download>the file</a></summary>'
               f'<pre><code>{html.escape((ROOT / rel).read_text())}</code></pre></details>')
            for rel in self.rels)


# Token colors from X_eTaL's own doc site (xetal doc --out), light and dark;
# local fonts only (JuliaMono if installed: it has every glyph the decorated
# form uses).
SOURCE_CSS = """
  :root {{ --builtin: #1f5fbf; --userfunc: #1e7a34; --libfunc: #0b7d8a; --lambdaarg: #9b2f9b;
    --number: #9a6a00; --string: #8a6d00; --symbol: #2c6fb8; --macro: #9a6a00; --doc: #2f7a40;
    --dim: #626874; --error: #c62828; --d0: #6b6b6b; --d1: #c25e00; --d2: #c2307a; --d3: #20242c; }}
  @media (prefers-color-scheme: dark) {{
    :root {{ --builtin: #5b9cff; --userfunc: #3fbf5f; --libfunc: #22b8c8; --lambdaarg: #d25fd2;
      --number: #e0b400; --string: #e8d27a; --symbol: #7fbfff; --macro: #e0b400; --doc: #8fc79a;
      --dim: #8a90a0; --error: #ff6b6b; --d0: #9a9a9a; --d1: #ff9a3c; --d2: #ffa8d2; --d3: #f4f4f4; }}
  }}
  pre.xtl, pre.xtl code {{ font-family: "JuliaMono", "DejaVu Sans Mono", ui-monospace, Menlo, Consolas, monospace; }}
  .c-builtin {{ color: var(--builtin); }} .c-userfunc {{ color: var(--userfunc); }}
  .c-libfunc {{ color: var(--libfunc); }} .c-lambdaarg {{ color: var(--lambdaarg); }}
  .c-number, .c-exponent {{ color: var(--number); }} .c-string {{ color: var(--string); }}
  .c-symbol {{ color: var(--symbol); }} .c-quote {{ font-weight: bold; }}
  .c-comment {{ color: var(--dim); }} .c-macro {{ color: var(--macro); font-weight: bold; }}
  .c-doc {{ color: var(--doc); font-style: italic; }} .c-heading {{ color: var(--doc); font-weight: bold; }}
  .c-applied {{ text-decoration: underline; text-decoration-thickness: .14em; text-underline-offset: .18em; }}
  .c-depth0 {{ color: var(--d0); }} .c-depth1 {{ color: var(--d1); }} .c-depth2 {{ color: var(--d2); }} .c-depth3 {{ color: var(--d3); }}
  .c-unmatched {{ color: var(--error); text-decoration: underline wavy; }} .c-error {{ color: var(--error); }}
  details.source {{ margin: 10px 0 0; border: 1px solid var(--line); border-radius: 8px; background: var(--code); }}
  details.source > summary {{ cursor: pointer; padding: 6px 12px; font: 13px ui-monospace, Menlo, monospace; }}
  details.source .how {{ color: var(--muted); font-family: system-ui, sans-serif; margin: 0 6px; }}
  details.source pre {{ margin: 0; border-radius: 0 0 8px 8px; border-top: 1px solid var(--line);
    max-height: 70vh; overflow: auto; font-size: 12.5px; line-height: 1.5; }}
  a.src::after {{ content: " \\25BE"; font-size: .85em; }}
"""

# A link to a source opens its view (or, data-tab, its card's code tab) and
# scrolls to it; again, closes it. A URL naming a view opens it.
SOURCE_JS = """
<script>
  function showSource(a) {{
    if (a.dataset.tab) {{
      const card = a.closest(".card");
      card.querySelector(`.ctabs button[data-code="${{a.dataset.tab}}"]`)?.click();
      const pane = card.querySelector(`[data-codepane="${{a.dataset.tab}}"], #${{a.dataset.src}}`);
      pane?.scrollIntoView({{ block: "nearest" }});
      return;
    }}
    const d = document.getElementById(a.dataset.src);
    d.open = !d.open;
    if (d.open) d.scrollIntoView({{ block: "nearest" }});
  }}
  document.querySelectorAll("a.src").forEach(a => a.addEventListener("click", e => {{
    e.preventDefault();
    showSource(a);
  }}));
  function sourceFromHash() {{
    const d = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (d && d.matches("details.source")) {{ d.open = true; d.scrollIntoView(); }}
  }}
  window.addEventListener("hashchange", sourceFromHash);
  sourceFromHash();
</script>"""


def grouped(models, group_spec):
    by_name = {p.stem: p for p in models}
    groups, seen = [], set()
    for gid, label, names in group_spec:
        paths = [by_name[n] for n in names if n in by_name]
        seen.update(p.stem for p in paths)
        if paths:
            groups.append((gid, label, paths))
    rest = [p for p in models if p.stem not in seen]
    if rest:
        groups.append(("other", "Other", rest))
    return groups


# The site being written (main sets it): a view tab shows only what was built.
SITE = ROOT / "out"

GITHUB = "https://github.com/softwarewrighter"


def head(repo: pathlib.Path):
    """The commit checked out in a sibling repository, or None."""
    r = subprocess.run(["git", "-C", str(repo), "rev-parse", "HEAD"], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else None


def pinned(name: str):
    f = ROOT / name
    return f.read_text().strip() if f.exists() else None


def footer(extra: str = "") -> str:
    """The pages' footer, as the X_eTaL repositories' live pages have it: copyright,
    license, the repository, the commits the site was built from, and the build
    (host, this repository's commit, UTC time; data-sha for scripts that check
    which build is live). scripts/publish.py ignores the build span when it
    compares pages, so a page is republished only when its content changes."""
    sep = '<span class="sep">&middot;</span>'
    sha = head(ROOT) or "0000000"
    deps = [("Forma", "https://github.com/wrong-nebula/forma", head(ROOT / "../../wrong-nebula/forma")),
            ("X_eTaL", f"{GITHUB}/X_eTaL", head(ROOT / "../X_eTaL")),
            ("X_eTaL-libraries", f"{GITHUB}/X_eTaL-libraries", pinned("LIBRARIES_COMMIT")),
            ("X_eTaL-extensions", f"{GITHUB}/X_eTaL-extensions", pinned("EXTENSIONS_COMMIT")),
            ("X_eTaL-tensors", f"{GITHUB}/X_eTaL-tensors", pinned("TENSORS_COMMIT")),
            ("X_eTaL-graphics", f"{GITHUB}/X_eTaL-graphics", head(ROOT / "../X_eTaL-graphics"))]
    items = ["<span>Copyright (c) 2026 Michael A Wright</span>",
             '<span><a href="https://github.com/softwarewrighter/try-forma/blob/main/LICENSE">MIT License</a></span>',
             f'<a href="{GITHUB}/try-forma">GitHub</a>']
    items += [f'<span>{name} <a href="{url}/commit/{c}">{c[:7]}</a></span>' for name, url, c in deps if c]
    if extra:
        items.append(f"<span>{extra}</span>")
    host = socket.gethostname().split(".")[0]
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M")
    items.append(f'<span class="build" data-sha="{sha[:7]}">build({host} {sha[:7]} {stamp})</span>')
    return "<footer>\n  " + f"{sep}\n  ".join(items) + "\n</footer>"

# Models drawn through X_eTaL-graphics by a gx/ program (scripts/gx-bridge.sh):
# name -> (program, caption).
GX = {
    "castle_plains": ("gx/castle_plains.xtl",
                      "Drawn by X_eTaL-graphics (wgpu, offscreen) from X_eTaL: the castle as one lit "
                      "mesh (gx:m_esh!, Forma's GLB as arrays) and its 144 trees as one tree mesh "
                      "(plains_tree) at 144 instance rows in one draw (gx:i_nstances!)."),
    "neon_city": ("gx/neon_city.xtl",
                  "Drawn by X_eTaL-graphics (wgpu, offscreen) from X_eTaL, in fog: Forma's GLB as "
                  "parts (tools/glb-to-gx.mjs --parts), its neon, screens, lamps and beacons glowing "
                  "(gx:g_low!, from the GLB's emissive colors) and its 244 cars and fliers as six "
                  "sets of full transforms (gx:t_ransforms!), each vehicle turned its own way. "
                  "The renderer's light is fixed, so the city is not at night."),
    "robot_arm_rig": ("gx/robot_arm_rig.xtl",
                      "Drawn by X_eTaL-graphics (wgpu, offscreen) from X_eTaL: Forma's GLB loaded "
                      "whole as a node tree (gx:g_ltf!) and posed by rows (gx:p_ose!) that the "
                      "program works out from the joint table with xtl/Kinematics.xtl, as anim.html "
                      "poses it in Three.js: the pose robot_arm.forma is built in, and another "
                      "keyframe of arm_poses.xtl seen from the side."),
}


def gx_tab(n: str, srcs: "Sources | None"):
    """The X_eTaL-graphics view tab and pane, when the bridge drew the model."""
    if n not in GX or srcs is None or not (SITE / "files" / f"{n}.gx.png").exists():
        return "", ""
    program, caption = GX[n]
    shots = "".join(
        f'<a href="files/{n}.{s}.png"><img src="files/{n}.{s}.png" alt="{n} drawn by X_eTaL-graphics" loading="lazy"></a>'
        for s in ("gx", "gx_near") if (SITE / "files" / f"{n}.{s}.png").exists())
    return ('\n        <button data-view="gx">X_eTaL-graphics</button>',
            f'\n      <div class="pane gx" data-pane="gx" hidden>{shots}'
            f'<p class="note">{html.escape(caption)} The program: {srcs.link(program, program)}; '
            f'see docs/graphics-bridge.md.</p></div>')


def views(n: str, srcs: "Sources | None" = None) -> str:
    """The results column: render, blueprint and 3D view tabs (and the
    X_eTaL-graphics tab, for a model drawn through it)."""
    gx_button, gx_pane = gx_tab(n, srcs)
    return f"""
    <div class="views">
      <div class="tabs" role="tablist">
        <button class="on" data-view="render">Render</button>
        <button data-view="blueprint">Blueprint</button>
        <button data-view="3d">3D</button>{gx_button}
      </div>
      <div class="pane" data-pane="render">
        <a href="files/{n}.png"><img src="files/{n}.png" alt="{n}: front, right, top and iso views" loading="lazy"></a>
      </div>
      <div class="pane" data-pane="blueprint" hidden>
        <a href="files/{n}.svg"><img src="files/{n}.svg" alt="{n}: dimensioned blueprint" loading="lazy"></a>
      </div>
      <div class="pane" data-pane="3d" hidden data-glb="files/{n}.glb"></div>{gx_pane}
    </div>"""


def results_links(n: str, srcs: Sources) -> str:
    links = (f'<a href="files/{n}.glb" download>{n}.glb</a>\n'
             f'      <a href="files/{n}.png">{n}.png</a>\n'
             f'      <a href="files/{n}.svg">{n}.svg</a>')
    # A rig-ready model also has its joint table beside its script.
    if (ROOT / "models" / "gen" / f"{n}.joints.json").exists():
        links += f'\n      <a href="models/gen/{n}.joints.json">{n}.joints.json</a>'
    if (ROOT / "models" / "gen" / f"{n}.joints.xtln").exists():
        links += f'\n      {srcs.link(f"models/gen/{n}.joints.xtln")}'
    return links


def card(path: pathlib.Path, gid: str) -> str:
    """A hand-written Forma model: its source and command beside the results."""
    n = path.stem
    src = path.read_text()
    desc = html.escape(title_of(src, n))
    srcs = Sources(n)
    links = results_links(n, srcs)
    return f"""
<section class="card" id="{n}" data-group="{gid}">
  <header>
    <h2>{n}</h2>
    <p>{desc}</p>
    <nav>
      <a href="#{n}-input" class="src" data-src="{n}-input" data-tab="input">{n}.forma</a>
      {links}
    </nav>{srcs.panels()}
  </header>
  <div class="body">
    <div class="code">
      <h3>Input</h3>
      <pre id="{n}-input"><code>{html.escape(src)}</code></pre>
      <h3>Command</h3>
      <pre class="cmd"><code>{html.escape(CMD.format(n=n))}</code></pre>
    </div>{views(n)}
  </div>
</section>"""


def xetal_card(path: pathlib.Path, gid: str) -> str:
    """An X_eTaL-controlled model: the program, the Forma-Pipe it generated
    and the commands (code tabs), beside the results."""
    n = path.stem
    src = path.read_text()
    gen_path = ROOT / "models" / "gen" / f"{n}.forma"
    gen = gen_path.read_text() if gen_path.exists() else "(not generated yet: run scripts/build.sh)"
    desc = html.escape(xetal_summary(src, n))
    srcs = Sources(n)
    cmd = XETAL_CMD.format(n=n)
    if xetal_path(src) != "xtl":
        cmd = cmd.replace("XETAL_PATH=xtl ", f'XETAL_PATH="{xetal_path(src)}" \\\n  ', 1)
    # The data files a program reads (models/data/), as source views.
    data = "".join(f"\n      {srcs.link(d)}" for d in sorted(set(re.findall(r'"(models/data/[^"]+)"', src))))
    # The libraries of xtl/ it imports (but Forma.xtl, which every one does).
    libs = "".join(f"\n      {srcs.link(f'xtl/{m}.xtl')}" for m in imports(src)
                   if m != "Forma" and (ROOT / "xtl" / f"{m}.xtl").exists())
    links = results_links(n, srcs) + data + libs
    results = views(n, srcs)
    return f"""
<section class="card" id="{n}" data-group="{gid}">
  <header>
    <h2>{n}</h2>
    <p>{desc}</p>
    <nav>
      <a href="#{n}-program" class="src" data-src="{n}-program" data-tab="xetal">{n}.xtl</a>
      <a href="#{n}-forma" class="src" data-src="{n}-forma" data-tab="forma">{n}.forma</a>
      {links}
    </nav>{srcs.panels()}
  </header>
  <div class="body">
    <div class="code">
      <div class="ctabs" role="tablist">
        <button class="on" data-code="xetal">X_eTaL program</button>
        <button data-code="forma">Generated Forma-Pipe</button>
        <button data-code="cmd">Commands</button>
      </div>
      <pre data-codepane="xetal" id="{n}-program" class="xtl"><code>{rendered(f"models/xetal/{n}.xtl")}</code></pre>
      <pre data-codepane="forma" id="{n}-forma" hidden><code>{html.escape(gen)}</code></pre>
      <pre data-codepane="cmd" class="cmd" hidden><code>{html.escape(cmd)}</code></pre>
      <p class="note">{gen.count(chr(10))} lines of Forma-Pipe from {src.count(chr(10))} lines of X_eTaL.</p>
    </div>{results}
  </div>
</section>"""


PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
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
  .layout {{ margin: 0; padding: 20px 24px 64px;
    display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 24px; }}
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
  .body {{ display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); }}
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
  .pane.gx img {{ margin-bottom: 10px; }}
  .pane img {{ display: block; width: 100%; height: auto; border-radius: 8px;
    border: 1px solid var(--line); background: #fff; }}
  model-viewer {{ width: 100%; height: calc(100vh - 120px); min-height: 560px; border-radius: 8px;
    border: 1px solid var(--line); background: #eef1f5; }}
  .note {{ color: var(--muted); font-size: 13px; }}
  .pages {{ display: flex; gap: 6px; margin: 0 0 18px; }}
  .pages a {{ padding: 5px 14px; border: 1px solid var(--line); border-radius: 999px;
    text-decoration: none; color: var(--fg); background: var(--card); font-size: 14px; }}
  .pages a.here {{ background: var(--accent); border-color: var(--accent); color: #fff; }}
  .ctabs {{ display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }}
  .ctabs button {{ font: inherit; font-size: 13px; padding: 4px 12px; cursor: pointer;
    border: 1px solid var(--line); border-radius: 6px; background: transparent; color: var(--fg); }}
  .ctabs button.on {{ background: var(--fg); border-color: var(--fg); color: var(--bg); }}
  .code pre[data-codepane] {{ max-height: calc(100vh - 160px); overflow: auto; }}
  footer {{ color: var(--muted); font-size: 13px; margin-top: 40px; padding-top: 12px; border-top: 1px solid var(--line); }}
  footer .sep {{ margin: 0 6px; }}
  footer a {{ color: var(--accent); }}
{source_css}</style>
</head>
<body>
<div class="layout">
<aside>
  <h2>Contents</h2>
  {toc}
</aside>
<main>
  <nav class="pages">{switcher}</nav>
  <h1>{heading}</h1>
  <p class="lead">{lead}</p>{lead_panels}
  <div class="gtabs" role="tablist">{tabs}</div>
  {cards}
  <p class="note">The 3D tab loads the .glb with &lt;model-viewer&gt;. Browsers block that
  from a file:// page; serve the folder instead, e.g. <code>basic-http-server -a 0.0.0.0:8765 www</code>.</p>
  {footer}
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

  // Code tabs (X_eTaL page): program, generated Forma-Pipe, commands.
  document.querySelectorAll(".code").forEach(code => {{
    code.querySelectorAll(".ctabs button").forEach(btn => {{
      btn.addEventListener("click", () => {{
        code.querySelectorAll(".ctabs button").forEach(b => b.classList.toggle("on", b === btn));
        code.querySelectorAll("[data-codepane]").forEach(p => p.hidden = p.dataset.codepane !== btn.dataset.code);
      }});
    }});
  }});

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
</script>{source_js}
</body>
</html>
"""


PAGES = [
    # (file, title, heading, lead, models, groups, card builder)
    ("index.html", "try-forma: Forma models", "try-forma: Forma models",
     'Models written by hand in Forma-Pipe and built with '
     '<a href="https://github.com/wrong-nebula/forma">Forma</a>, a pure-Rust headless 3D '
     'modeling engine. Each card shows the input, the command that built it, and the '
     'results: a 4-view studio render, a dimensioned SVG blueprint and the glTF model '
     '(open the 3D tab to turn it).',
     MODELS, GROUPS, card),
    ("xetal.html", "try-forma: X_eTaL models", "try-forma: X_eTaL models",
     'Models computed by <a href="https://github.com/softwarewrighter/X_eTaL">X_eTaL</a> '
     'programs: each program imports {{xtl/Forma.xtl}} and writes '
     'a Forma-Pipe script, which Forma builds. Each card shows the program, the script it '
     'generated and the commands, beside the results.',
     XETAL_MODELS, XETAL_GROUPS, xetal_card),
]


# The animations on anim.html (each a card there).
ANIMATIONS = ["arm", "goblin"]


def switcher(here: str) -> str:
    links = []
    for f, label, models in (("index.html", "Forma models", MODELS),
                             ("xetal.html", "X_eTaL models", XETAL_MODELS),
                             ("anim.html", "Animation", ANIMATIONS)):
        cls = ' class="here"' if f == here else ""
        links.append(f'<a href="{f}"{cls}>{label} ({len(models)})</a>')
    return "".join(links)


ANIM_PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>try-forma: animation</title>
<link rel="icon" href="data:,">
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
  main {{ padding: 20px 24px 64px; }}
  h1 {{ margin: 0 0 4px; font-size: 28px; }}
  .lead {{ color: var(--muted); margin: 0 0 16px; max-width: 90ch; }}
  a {{ color: var(--accent); }}
  .pages {{ display: flex; gap: 6px; margin: 0 0 18px; }}
  .pages a {{ padding: 5px 14px; border: 1px solid var(--line); border-radius: 999px;
    text-decoration: none; color: var(--fg); background: var(--card); font-size: 14px; }}
  .pages a.here {{ background: var(--accent); border-color: var(--accent); color: #fff; }}
  .card {{ background: var(--card); border: 1px solid var(--line); border-radius: 12px;
    margin-bottom: 28px; overflow: hidden; }}
  .card header {{ padding: 16px 20px; border-bottom: 1px solid var(--line); }}
  .card h2 {{ margin: 0; font-size: 20px; }}
  .card header p {{ margin: 2px 0 8px; color: var(--muted); max-width: 110ch; }}
  .card nav {{ display: flex; flex-wrap: wrap; gap: 14px; font: 13px ui-monospace, Menlo, monospace; }}
  canvas {{ display: block; width: 100%; touch-action: none; cursor: grab; }}
  #arm-view {{ height: calc(70vh); min-height: 420px; }}
  #goblin-view {{ height: calc(100vh - 140px); min-height: 560px; cursor: crosshair; }}
  .controls {{ display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; padding: 12px 20px;
    border-top: 1px solid var(--line); font-size: 14px; }}
  .controls button {{ font: inherit; padding: 4px 14px; cursor: pointer; border: 1px solid var(--line);
    border-radius: 6px; background: transparent; color: var(--fg); }}
  .controls input[type=range] {{ width: min(420px, 50vw); }}
  .status {{ color: var(--muted); font-variant-numeric: tabular-nums; }}
  .error {{ color: #c0392b; white-space: pre-wrap; }}
  footer {{ color: var(--muted); font-size: 13px; margin-top: 40px; padding-top: 12px; border-top: 1px solid var(--line); }}
  footer .sep {{ margin: 0 6px; }}
  footer a {{ color: var(--accent); }}
{source_css}</style>
<script type="importmap">{{"imports": {{"three": "./vendor/three/three.module.min.js"}}}}</script>
</head>
<body>
<main>
  <nav class="pages">{switcher}</nav>
  <h1>try-forma: animation</h1>
  <p class="lead">The rigs from the X_eTaL page, moved by kinematics written in X_eTaL
  ({lead_kinematics}). The motions are baked ahead of
  time by X_eTaL programs into per-frame tracks; the goblin's head and arm also answer
  the pointer live, from an X_eTaL program running in this page, compiled to
  WebAssembly. Drawn with Three.js (vendored: nothing is loaded from another site).</p>{lead_panels}

  <section class="card" id="arm">
    <header>
      <h2>Robot arm: a sequence of poses</h2>
      <p>Five keyframes of joint angles, eased from one to the next, played on the arm's
      rig. The second keyframe is the pose <a href="index.html#robot_arm">robot_arm.forma</a>
      is built in; at it the page compares where Three.js puts each joint with where
      X_eTaL's forward kinematics puts it.</p>
      <nav>{arm_poses}
        <a href="models/gen/arm_poses.anim.json">arm_poses.anim.json</a>
        <a href="models/gen/robot_arm_rig.joints.json">robot_arm_rig.joints.json</a>
        <a href="files/robot_arm_rig.glb">robot_arm_rig.glb</a></nav>{arm_panels}
    </header>
    <canvas id="arm-view"></canvas>
    <div class="controls">
      <button id="arm-play">Pause</button>
      <input type="range" id="arm-time" min="0" max="1" step="1" value="0" aria-label="frame">
      <span id="arm-pose" class="status"></span>
      <span id="arm-check" class="status"></span>
    </div>
  </section>

  <section class="card" id="goblin">
    <header>
      <h2>Goblin on the wall walk: walk cycle, look-at, reach</h2>
      <p>The goblin patrols the seaward wall walk of
      {castle_coast} (the path from the castle's
      own layout data, its feet on the wall top), turning about at the towers; its legs and
      arms swing in a walk cycle. Move the pointer over the view and its head turns toward
      it, within the neck's limits; click and its right hand reaches for the point (two-bone
      IK, clamped). Drag to turn the camera, scroll to zoom.</p>
      <nav>{goblin_patrol}
        <a href="models/gen/goblin_patrol.anim.json">goblin_patrol.anim.json</a>
        {goblin_live}
        {walls}
        <a href="models/gen/goblin_rig.joints.json">goblin_rig.joints.json</a>
        <a href="files/goblin_rig.glb">goblin_rig.glb</a>
        <a href="files/castle_coast.glb">castle_coast.glb</a></nav>{goblin_panels}
    </header>
    <canvas id="goblin-view"></canvas>
    <div class="controls">
      <button id="goblin-play">Pause</button>
      <label><input type="checkbox" id="goblin-follow" checked> camera follows</label>
      <label><input type="checkbox" id="goblin-look" checked> look at the pointer</label>
      <button id="goblin-drop">Drop the reach</button>
      <span id="goblin-live" class="status"></span>
      <span id="goblin-answer" class="status"></span>
    </div>
  </section>
  <p id="anim-error" class="error" hidden></p>
  <p class="status">WebGL and WebAssembly modules do not load from a file:// page; serve the
  folder instead, e.g. <code>basic-http-server -a 0.0.0.0:8765 www</code>.</p>
  {footer}
</main>
<script type="module" src="anim.js"></script>{source_js}
</body>
</html>
"""


def write_anim(site) -> None:
    out = site / "anim.html"
    lead, arm, goblin = Sources("lead"), Sources("arm"), Sources("goblin")
    links = dict(
        lead_kinematics=lead.link("xtl/Kinematics.xtl", "xtl/Kinematics.xtl"),
        arm_poses=arm.link("models/anim/arm_poses.xtl"),
        castle_coast=goblin.link("models/xetal/castle_coast.xtl", "castle_coast"),
        goblin_patrol=goblin.link("models/anim/goblin_patrol.xtl"),
        goblin_live=goblin.link("live/goblin.xtl", "live/goblin.xtl"),
        walls=goblin.link("models/gen/castle_coast.walls.xtln"))
    out.write_text(ANIM_PAGE.format(switcher=switcher("anim.html"), **links,
                                    lead_panels=lead.panels(), arm_panels=arm.panels(),
                                    goblin_panels=goblin.panels(),
                                    footer=footer('the script <a href="anim.js">anim.js</a>; Three.js r170 '
                                                  '(<a href="vendor/three/LICENSE">MIT</a>)'),
                                    source_css=SOURCE_CSS.format(), source_js=SOURCE_JS.format()))
    print(f"wrote {out.relative_to(ROOT)} ({len(ANIMATIONS)} animations)")


def write_page(site, file, title, heading, lead, models, group_spec, builder) -> None:
    groups = grouped(models, group_spec)
    toc = "".join(
        f'<p class="group"><a href="#g-{gid}">{html.escape(label)}</a></p><ol>'
        + "".join(f'<li><a href="#{p.stem}">{p.stem}</a></li>' for p in paths)
        + "</ol>"
        for gid, label, paths in groups)
    tabs = f'<button data-group="all">All<span class="count">{len(models)}</span></button>' + "".join(
        f'<button data-group="{gid}">{html.escape(label)}<span class="count">{len(paths)}</span></button>'
        for gid, label, paths in groups)
    cards = "".join(builder(p, gid) for gid, _, paths in groups for p in paths)
    lead_srcs = Sources("lead")
    lead = re.sub(r"\{\{([^}]+)\}\}", lambda m: lead_srcs.link(m[1], m[1]), lead)
    out = site / file
    out.write_text(PAGE.format(title=title, heading=heading, lead=lead, switcher=switcher(file),
                               toc=toc, tabs=tabs, cards=cards, lead_panels=lead_srcs.panels(), footer=footer(),
                               source_css=SOURCE_CSS.format(), source_js=SOURCE_JS.format()))
    print(f"wrote {out.relative_to(ROOT)} ({len(models)} model{'' if len(models) == 1 else 's'})")


def main() -> None:
    global SITE
    site = ROOT / (sys.argv[1] if len(sys.argv) > 1 else "out")
    SITE = site
    site.mkdir(parents=True, exist_ok=True)
    for page in PAGES:
        write_page(site, *page)
    write_anim(site)


if __name__ == "__main__":
    main()
