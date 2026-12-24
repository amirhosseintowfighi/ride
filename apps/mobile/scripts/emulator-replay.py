"""Feeds packages/nav/fixtures/replay.json to the emulator as GPS, one fix a second.
usage: emulator-replay.py <online|offline> <start|ride|say>
  start  stand at the first point until killed
  ride   the whole track, then 2 s more at its end
  say    print the lines the app must speak"""
import json
import pathlib
import subprocess
import sys
import time

fixture = json.loads((pathlib.Path(__file__).parents[3] / "packages/nav/fixtures/replay.json").read_text())
leg, what = fixture[sys.argv[1]], sys.argv[2]
KNOTS = 3600 / 1852


def fix(point, mps):
    lat, lon = point
    # altitude, satellites, speed in knots
    cmd = ["adb", "emu", "geo", "fix", str(lon), str(lat), "20", "10", f"{mps * KNOTS:.2f}"]
    answer = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
    if answer.returncode or "KO" in answer.stdout:
        sys.exit(f"geo fix: {answer.stdout} {answer.stderr}")


if what == "say":
    print("\n".join(" ".join(line) for line in leg["say"]))
elif what == "start":
    while True:
        fix(leg["track"][0], 0)
        time.sleep(1)
else:
    track = leg["track"] + [leg["track"][-1]] * 2
    began = time.monotonic()
    for i, point in enumerate(track):
        time.sleep(max(0, began + i - time.monotonic()))
        fix(point, 0 if i and point == track[i - 1] or not i else fixture["speedMps"])
