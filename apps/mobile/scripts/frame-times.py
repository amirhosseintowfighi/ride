#!/usr/bin/env python3
"""Reads frame times out of Android's own reports.
  frame-times.py ui  < `dumpsys gfxinfo <pkg>`                    the interface
  frame-times.py map < `dumpsys SurfaceFlinger --timestats -dump`  the map: it draws on a surface of
                                                                  its own, which gfxinfo doesn't see
Prints «frames p50 p90» (ms), or fails when there is nothing to read."""
import re
import sys

PAUSE_MS = 250  # between two swipes the map draws nothing; that is not a slow frame


def ui(text):
    frames = re.search(r"Total frames rendered: (\d+)", text)
    p = [re.search(rf"{n}th percentile: (\d+)ms", text) for n in (50, 90)]
    if not frames or not all(p):
        sys.exit("no gfxinfo")
    return int(frames[1]), int(p[0][1]), int(p[1][1])


def on_map(text):
    best = None
    for layer in text.split("layerName = ")[1:]:
        name = layer.split("\n", 1)[0]
        hist = re.search(r"present2present histogram is as below:\s*\n(.*)", layer)
        if "SurfaceView" not in name or not hist:
            continue
        counts = [(int(a), int(b)) for a, b in re.findall(r"(\d+)ms=(\d+)", hist[1])]
        counts = [(ms, n) for ms, n in counts if ms < PAUSE_MS]
        total = sum(n for _, n in counts)
        if total and (best is None or total > best[0]):
            best = (total, *(percentile(counts, total * q) for q in (0.5, 0.9)))
    if not best:
        sys.exit("no map surface: " + ", ".join(re.findall(r"layerName = (.*)", text))[:400])
    return best


def percentile(counts, rank):
    seen = 0
    for ms, n in sorted(counts):
        seen += n
        if seen >= rank:
            return ms


if __name__ == "__main__":
    print(*{"ui": ui, "map": on_map}[sys.argv[1]](sys.stdin.read()))
