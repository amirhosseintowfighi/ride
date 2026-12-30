#!/usr/bin/env python3
"""Reads frame times out of Android's own reports.
  frame-times.py ui  < `dumpsys gfxinfo <pkg> framestats`         the interface
  frame-times.py map < `dumpsys SurfaceFlinger --timestats -dump`  the map: it draws on a surface of
                                                                  its own, which gfxinfo doesn't see
Prints «frames p50 p90» (ms), or fails when there is nothing to read."""
import re
import sys

PAUSE_MS = 1000  # between two swipes the map draws nothing; that is not a slow frame


def ui(text):
    """`framestats` lists the last 120 frames of every window with exact times in nanoseconds."""
    times = []
    for block in text.split("---PROFILEDATA---")[1::2]:
        rows = [line.strip().strip(",").split(",") for line in block.strip().splitlines()]
        if not rows:
            continue
        head = rows[0]
        flags, begin, end = (head.index(n) for n in ("Flags", "IntendedVsync", "FrameCompleted"))
        for r in rows[1:]:
            # other flags: the first frame of a window and the like
            if len(r) == len(head) and r[flags] == "0" and int(r[end]) > int(r[begin]):
                times.append((int(r[end]) - int(r[begin])) / 1e6)
    if len(times) < 20:
        sys.exit(f"only {len(times)} frames in framestats")
    counts = [(round(t), 1) for t in times]
    return len(times), percentile(counts, len(times) * 0.5), percentile(counts, len(times) * 0.9)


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
        sys.exit("no frames of the map surface:\n" + text[:6000])
    return best


def percentile(counts, rank):
    seen = 0
    for ms, n in sorted(counts):
        seen += n
        if seen >= rank:
            return ms


if __name__ == "__main__":
    print(*{"ui": ui, "map": on_map}[sys.argv[1]](sys.stdin.read()))
