#!/usr/bin/env python3
"""
Static integrity check: no browser, runs in well under a second.

The browser suite only loads what the tests import, so src/main.js — which
wires the whole page together and is never imported by a test — would ship a
broken import unnoticed. This closes that gap.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PROBLEMS: list[str] = []


def rel(p: pathlib.Path) -> str:
    return str(p.relative_to(ROOT))


js_files = sorted([*ROOT.glob("src/**/*.js"), *ROOT.glob("tests/**/*.js")])

exports: dict[pathlib.Path, set[str]] = {}
for f in js_files:
    body = f.read_text()
    names = set(
        re.findall(r"^\s*export\s+(?:async\s+)?(?:class|function|const|let|var)\s+(\w+)", body, re.M)
    )
    # `export { a, b as c }` and re-exports: the checker used to miss these and
    # report a real export as missing.
    for group in re.findall(r"^\s*export\s*\{([^}]*)\}", body, re.M):
        for part in group.split(","):
            part = part.strip()
            if not part:
                continue
            names.add(part.split(" as ")[-1].strip())
    exports[f.resolve()] = names

# 1. Every import resolves to a real file and a real export.
for f in js_files:
    body = f.read_text()
    for names, spec in re.findall(r"^\s*import\s*\{([^}]*)\}\s*from\s*['\"]([^'\"]+)['\"]", body, re.M):
        target = (f.parent / spec).resolve()
        if not target.exists():
            PROBLEMS.append(f"{rel(f)}: imports missing file {spec!r}")
            continue
        for name in (n.strip() for n in names.split(",") if n.strip()):
            if name not in exports.get(target, set()):
                PROBLEMS.append(f"{rel(f)}: {name!r} is not exported by {spec!r}")
    for spec in re.findall(r"^\s*import\s+['\"]([^'\"]+)['\"]", body, re.M):
        if not (f.parent / spec).resolve().exists():
            PROBLEMS.append(f"{rel(f)}: side-effect import of missing file {spec!r}")

# 2. Relative specifiers must carry the .js extension — browsers do not guess.
for f in js_files:
    for spec in re.findall(r"from\s*['\"](\.[^'\"]+)['\"]", f.read_text()):
        if not spec.endswith(".js"):
            PROBLEMS.append(f"{rel(f)}: bare specifier {spec!r} will 404 in a browser")

# 3. Every asset referenced by a page exists.
for page in (ROOT / "index.html", ROOT / "tests/index.html"):
    html = page.read_text()
    for ref in re.findall(r'(?:src|href)="\./([^"]+)"', html):
        if not (page.parent / ref).exists():
            PROBLEMS.append(f"{rel(page)}: references missing {ref}")

# 4. Every element main.js reaches for exists in the page it reaches into.
index_ids = set(re.findall(r'id="([^"]+)"', (ROOT / "index.html").read_text()))
for sel in re.findall(r"\$\('#([\w-]+)'\)", (ROOT / "src/main.js").read_text()):
    if sel not in index_ids:
        PROBLEMS.append(f"src/main.js: #{sel} does not exist in index.html")

harness_ids = set(re.findall(r'id="([^"]+)"', (ROOT / "tests/index.html").read_text()))
for sel in re.findall(r"querySelector\('#([\w-]+)'\)", (ROOT / "tests/harness.js").read_text()):
    if sel not in harness_ids:
        PROBLEMS.append(f"tests/harness.js: #{sel} does not exist in tests/index.html")

# 5. The project is deliberately buildless; a .ts file means that slipped.
for stray in ROOT.glob("src/**/*.ts"):
    PROBLEMS.append(f"{rel(stray)}: TypeScript file in a buildless project")

if PROBLEMS:
    print("static check FAILED")
    for p in PROBLEMS:
        print(f"  {p}")
    sys.exit(1)

print(f"static check ok ({len(js_files)} modules)")
