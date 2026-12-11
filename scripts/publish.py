#!/usr/bin/env python3
"""Publish the built site: copy what changed meaningfully from out/ to www/.

out/ is local build output (scripts/build.sh; not committed); www/ is the
published site (committed). Publishing is deliberate: run it when a change
is worth publishing, then commit www/.

A file is copied when it is new or differs; a file in www/ that the build no
longer makes is removed. A GLB counts as unchanged when its JSON is the same
and so are its triangles, compared as position and normal corners in any
order: Forma's vertex order is not deterministic for some operations (shell
on a loft, as in the vase), and a reordering alone is not a change.

Usage:
  scripts/publish.py            publish (after scripts/build.sh)
  scripts/publish.py --check    report what publishing would change; exit 0
  scripts/publish.py --strict   the same, but exit 1 if www/ is stale
"""
import array
import filecmp
import json
import pathlib
import re
import shutil
import struct
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "out"
DST = ROOT / "www"


def glb_parts(path: pathlib.Path):
    """A GLB's JSON chunk (parsed) and its binary chunk."""
    b = path.read_bytes()
    if b[:4] != b"glTF":
        raise ValueError(f"{path}: not a GLB")
    n = struct.unpack_from("<I", b, 12)[0]
    j = json.loads(b[20:20 + n])
    rest = 20 + n
    binary = b[rest + 8:] if len(b) > rest + 8 else b""
    return j, binary


def accessor(j, binary, ai):
    """An accessor's values as a flat list (float or int components)."""
    acc = j["accessors"][ai]
    view = j["bufferViews"][acc["bufferView"]]
    width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[acc["type"]]
    code = {5126: "f", 5125: "I", 5123: "H", 5121: "B"}[acc["componentType"]]
    start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    stride = view.get("byteStride", 0)
    size = array.array(code).itemsize
    if stride and stride != width * size:
        vals = []
        for i in range(acc["count"]):
            o = start + i * stride
            vals.extend(array.array(code, binary[o:o + width * size]))
        return vals
    return list(array.array(code, binary[start:start + acc["count"] * width * size]))


def glb_signature(path: pathlib.Path):
    """What a GLB shows: its JSON without buffer layout, and per primitive
    the sorted triangles, each the sorted (position, normal) of its corners."""
    j, binary = glb_parts(path)
    meshes = []
    for mesh in j.get("meshes", []):
        prims = []
        for pr in mesh["primitives"]:
            attrs = pr["attributes"]
            pos = accessor(j, binary, attrs["POSITION"])
            nrm = accessor(j, binary, attrs["NORMAL"]) if "NORMAL" in attrs else None
            idx = accessor(j, binary, pr["indices"]) if "indices" in pr else list(range(len(pos) // 3))

            def corner(k):
                p = tuple(round(v, 5) for v in pos[3 * k:3 * k + 3])
                q = tuple(round(v, 4) for v in nrm[3 * k:3 * k + 3]) if nrm else ()
                return p + q

            tris = sorted(tuple(sorted(corner(idx[i + c]) for c in range(3)))
                          for i in range(0, len(idx) - 2, 3))
            prims.append(tris)
        meshes.append(prims)
    shape = {k: v for k, v in j.items() if k not in ("buffers", "bufferViews", "accessors")}
    return json.dumps(shape, sort_keys=True), meshes


BUILD = re.compile(r'<span class="build"[^>]*>[^<]*</span>')


def strip_build(path: pathlib.Path) -> str:
    """A page's text without its footer's build stamp (host, commit, time), which
    changes every build: pages are compared without it."""
    return BUILD.sub("", path.read_text(errors="replace"))


def same(a: pathlib.Path, b: pathlib.Path) -> tuple[bool, str]:
    """Whether b (published) can stay as it is given a (built), and why."""
    if filecmp.cmp(a, b, shallow=False):
        return True, "identical"
    if a.suffix == ".html" and strip_build(a) == strip_build(b):
        return True, "only the build stamp differs"
    if a.suffix == ".glb":
        try:
            if glb_signature(a) == glb_signature(b):
                return True, "same geometry, vertex order differs"
        except (ValueError, KeyError, struct.error) as e:
            return False, f"unreadable GLB ({e})"
    return False, "changed"


def main() -> int:
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    if mode not in ("", "--check", "--strict"):
        print(__doc__)
        return 2
    dry = mode in ("--check", "--strict")
    if not (SRC / "index.html").exists():
        print("publish: out/ has no site; run scripts/build.sh first", file=sys.stderr)
        return 1
    built = {p.relative_to(SRC) for p in SRC.rglob("*") if p.is_file() and p.name != ".DS_Store"}
    published = {p.relative_to(DST) for p in DST.rglob("*") if p.is_file()} if DST.exists() else set()
    added, updated, kept = [], [], []
    for rel in sorted(built):
        a, b = SRC / rel, DST / rel
        if not b.exists():
            added.append(rel)
            continue
        ok, why = same(a, b)
        if not ok:
            updated.append(rel)
        elif why != "identical":
            kept.append((rel, why))
    removed = sorted(published - built)

    verb = "would " if dry else ""
    for rel in added:
        print(f"   {verb}add     www/{rel}")
    for rel in updated:
        print(f"   {verb}update  www/{rel}")
    for rel in removed:
        print(f"   {verb}remove  www/{rel}")
    for rel, why in kept:
        print(f"   keep    www/{rel} ({why})")
    if not dry:
        for rel in added + updated:
            (DST / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(SRC / rel, DST / rel)
        for rel in removed:
            (DST / rel).unlink()
        for d in sorted((p for p in DST.rglob("*") if p.is_dir()), reverse=True):
            if not any(d.iterdir()):
                d.rmdir()
    changes = len(added) + len(updated) + len(removed)
    unchanged = len(built) - len(added) - len(updated)
    if dry:
        state = "up to date" if changes == 0 else f"stale: {changes} file(s) to publish"
        print(f"www/ {state} ({unchanged} unchanged)")
        return 1 if (mode == "--strict" and changes) else 0
    print(f"published: {len(added)} added, {len(updated)} updated, {len(removed)} removed, "
          f"{unchanged} unchanged")
    return 0


if __name__ == "__main__":
    sys.exit(main())
