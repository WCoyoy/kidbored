#!/usr/bin/env python3
"""
Regenerate every screenshot in design/screenshots/.

    python3 design/capture.py

No dependencies beyond the Chrome that is already installed. Each shot is the
real app, driven from design/capture.html, so a screenshot cannot drift from
what the app actually does -- it IS what the app did, a moment ago.

MANIFEST.md records which commit each batch came from, so a stale set is
visible rather than silently misleading.
"""
import datetime
import http.server
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import tempfile
import threading

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "design" / "screenshots"
WIDTH, HEIGHT = 1440, 900

CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "google-chrome-stable", "google-chrome", "chromium-browser", "chromium",
]

# name, query, min KB, what a designer is looking at
#
# min_kb is a floor on how much is expected to be in the shot. Running nine
# browsers back to back occasionally produces a frame captured before the
# canvas has composited, which comes out near-empty; the size check spots that
# and the shot is retaken. Sparse-by-design shots carry a low floor of their
# own rather than a blanket one.
SHOTS = [
    ("01-start-screen", "scene=start", 80,
     "What a parent sees first. Age, session length, music, and the honest note about how good the lock can be."),
    ("02-toddler-song-early", "age=toddler&music=song&presses=14", 90,
     "Toddler + A song, about ten seconds in. The screen is still mostly empty."),
    ("03-toddler-song-full", "age=toddler&music=song&presses=120&gap=18", 300,
     "The same session after a few minutes. Everything the child pressed is still there -- the screen never clears."),
    ("04-toddler-groove", "age=toddler&music=groove&presses=70&gap=20", 300,
     "Toddler + The groove. Identical visuals; the difference is what you hear."),
    ("05-preschool-prompt", "age=preschool&music=song&presses=0", 8,
     "Preschool at the start. The target letter breathes behind an empty screen — this is the clearest it ever gets."),
    ("05b-preschool-letters", "age=preschool&music=song&presses=30", 90,
     "Preschool after a little play. Pressed letters are stamped where the key physically sits on the keyboard."),
    ("06-preschool-full", "age=preschool&music=song&presses=110&gap=18", 150,
     "Preschool later in a session: the target letter now competing against everything already painted."),
    ("07-pause-screen", "age=toddler&music=song&presses=40&scene=pause", 60,
     "What a parent gets when they leave fullscreen. Continue is a tap; Start over and Back to menu need a hold, so a child cannot wipe their own drawing."),
    ("08-quiet-mode", "age=toddler&music=off&presses=70&gap=20", 300,
     "Quiet. Same picture, no music."),
]


def find_chrome():
    explicit = os.environ.get("CHROME")
    if explicit:
        return explicit if os.access(explicit, os.X_OK) else None
    for c in CHROME_CANDIDATES:
        if os.access(c, os.X_OK):
            return c
        found = shutil.which(c)
        if found:
            return found
    return None


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, *a):
        pass


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def main():
    chrome = find_chrome()
    if not chrome:
        print("No Chromium-family browser found. Set CHROME=/path/to/chrome.", file=sys.stderr)
        return 127

    OUT.mkdir(parents=True, exist_ok=True)
    port = free_port()
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    # The last commit that changed the APP, not HEAD. Naming HEAD was circular:
    # committing the screenshots moves HEAD, so the manifest immediately named
    # a commit that was not the one it was generated from -- and after an
    # amend, one that did not exist at all.
    APP = ["src", "index.html"]
    commit = subprocess.run(["git", "log", "-1", "--format=%h", "--", *APP], cwd=ROOT,
                            capture_output=True, text=True).stdout.strip() or "unknown"
    dirty = subprocess.run(["git", "status", "--porcelain", "--", *APP], cwd=ROOT,
                           capture_output=True, text=True).stdout.strip()

    failures = []
    for name, query, min_kb, _caption in SHOTS:
        target = OUT / f"{name}.png"
        size = 0
        for attempt in range(1, 4):
            profile = tempfile.mkdtemp()
            cmd = [
                chrome, "--headless=new", "--disable-gpu", "--no-first-run",
                "--no-default-browser-check", "--disable-extensions", "--mute-audio",
                "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars",
                # Wait for every compositor stage before drawing, or the frame
                # can be grabbed before the canvas has made it to the screen.
                "--run-all-compositor-stages-before-draw",
                f"--user-data-dir={profile}",
                f"--window-size={WIDTH},{HEIGHT}",
                f"--screenshot={target}",
                # Virtual time fast-forwards the harness's waits, so a shot
                # that plays 120 keys does not take two real minutes.
                "--virtual-time-budget=20000",
                *os.environ.get("CHROME_FLAGS", "").split(),
                f"http://127.0.0.1:{port}/design/capture.html?{query}",
            ]
            subprocess.run(cmd, capture_output=True, timeout=180)
            shutil.rmtree(profile, ignore_errors=True)
            size = target.stat().st_size if target.exists() else 0
            if size >= min_kb * 1024:
                suffix = "" if attempt == 1 else f"  (took {attempt} tries)"
                print(f"  ok      {name}.png  ({size // 1024} KB){suffix}")
                break
            print(f"  thin    {name}.png  ({size // 1024} KB, wanted {min_kb}+) — retaking")
        else:
            failures.append(name)
            print(f"  FAILED  {name}  ({size // 1024} KB after 3 tries)")

    server.shutdown()

    stamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    lines = [
        "# Screenshot manifest",
        "",
        "Generated by `python3 design/capture.py` — do not edit by hand.",
        "",
        f"- **Captured:** {stamp}",
        f"- **App version:** `{commit}` — the last commit that changed the app"
        + ("  **(plus uncommitted changes to the app when these were taken)**" if dirty else ""),
        f"- **Viewport:** {WIDTH}x{HEIGHT}",
        "",
        "If these look out of date, they are: rerun the script.",
        "",
        "| Shot | What it is |",
        "| --- | --- |",
    ]
    for name, _q, _min, caption in SHOTS:
        lines.append(f"| [`{name}.png`](./{name}.png) | {caption} |")
    (OUT / "MANIFEST.md").write_text("\n".join(lines) + "\n")

    if failures:
        print(f"\n{len(failures)} shot(s) failed: {', '.join(failures)}")
        return 1
    print(f"\n{len(SHOTS)} screenshots written to design/screenshots/ from commit {commit}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
