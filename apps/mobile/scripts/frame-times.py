#!/usr/bin/env python3
"""Reads frame times out of Android's own reports.
  frame-times.py ui  < `dumpsys gfxinfo <pkg> framestats`         the interface
  frame-times.py map < `dumpsys SurfaceFlinger --latency <layer>`   the map: it draws on a surface of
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
    """--latency: the refresh time, then wished, real and ready time of the last 128 frames (ns)."""
    never = 2**63 - 1
    rows = [[int(v) for v in line.split()] for line in text.splitlines()[1:]]
    shown = sorted(r[1] for r in rows if len(r) == 3 and 0 < r[1] < never)
    gaps = [(round((b - a) / 1e6), 1) for a, b in zip(shown, shown[1:])]
    gaps = [g for g in gaps if g[0] < PAUSE_MS]
    if len(gaps) < 20:
        sys.exit(f"only {len(gaps)} frames of the map in:\n{text[:1500]}")
    return len(gaps), percentile(gaps, len(gaps) * 0.5), percentile(gaps, len(gaps) * 0.9)


def percentile(counts, rank):
    seen = 0
    for ms, n in sorted(counts):
        seen += n
        if seen >= rank:
            return ms


if __name__ == "__main__":
    print(*{"ui": ui, "map": on_map}[sys.argv[1]](sys.stdin.read()))
