#!/usr/bin/env python3
"""
Headless test runner.

Deliberately does NOT use --virtual-time-budget. Virtual time starves
OfflineAudioContext: the first startRendering() resolves and every later one
hangs forever, which makes rendered-audio assertions impossible. So the suite
runs in real time and the page POSTs its results back here when it finishes.
"""
import argparse
import http.server
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time

ROOT = pathlib.Path(__file__).resolve().parent.parent

CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "google-chrome-stable",
    "google-chrome",
    "chromium-browser",
    "chromium",
]

results: list[str] = []
done = threading.Event()


def find_chrome() -> str | None:
    explicit = os.environ.get("CHROME")
    if explicit:
        return explicit if os.access(explicit, os.X_OK) else None
    for candidate in CHROME_CANDIDATES:
        if os.access(candidate, os.X_OK):
            return candidate
        found = shutil.which(candidate)
        if found:
            return found
    return None


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def do_POST(self):
        if self.path != "/__results":
            self.send_error(404)
            return
        length = int(self.headers.get("Content-Length", 0))
        results.append(self.rfile.read(length).decode("utf-8", "replace"))
        self.send_response(204)
        self.end_headers()
        done.set()

    def log_message(self, *a):
        pass


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--timeout", type=float, default=180.0)
    ap.add_argument("--page", default="/tests/")
    args = ap.parse_args()

    chrome = find_chrome()
    if not chrome:
        print("No Chromium-family browser found. Set CHROME=/path/to/chrome.", file=sys.stderr)
        return 127

    port = free_port()
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    profile = tempfile.mkdtemp()
    flags = [
        chrome,
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        "--mute-audio",
        "--autoplay-policy=no-user-gesture-required",
        f"--user-data-dir={profile}",
        *os.environ.get("CHROME_FLAGS", "").split(),
        f"http://127.0.0.1:{port}{args.page}",
    ]
    browser = subprocess.Popen(flags, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    try:
        finished = done.wait(args.timeout)
    finally:
        browser.terminate()
        try:
            browser.wait(timeout=10)
        except subprocess.TimeoutExpired:
            browser.kill()
        server.shutdown()
        shutil.rmtree(profile, ignore_errors=True)

    if not finished:
        print(f"KIDBORED-RESULT total=0 passed=0 failed=1")
        print(f"FAIL harness :: no results posted within {args.timeout:g}s (suite hung?)")
        return 1

    report = results[0].strip()
    print(report)
    return 0 if "failed=0" in report else 1


if __name__ == "__main__":
    sys.exit(main())
