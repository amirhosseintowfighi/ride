"""A simulated ride to record: leg 1 goes 800 m north and climbs 80 m, leg 2 goes 600 m east.
usage: emulator-ride.py <stand <0|1|2>|leg <1|2>|check <ride.json>>
  stand  stay at the start, the corner or the end until killed
  leg    one leg, one fix a second
  check  compare the saved ride with what was ridden; prints the result"""
import json
import math
import subprocess
import sys
import time

M_LAT = 111_195.0
LAT, LON = 37.215, 49.33
M_LON = M_LAT * math.cos(math.radians(LAT))
N, E = (40, 20), (40, 15)  # seconds, m/s


def leg(which):
    if which == 1:
        return [(i * N[1], 0, 100 + 2 * i, N[1]) for i in range(1, N[0] + 1)]
    return [(N[0] * N[1], i * E[1], 180, E[1]) for i in range(1, E[0] + 1)]


STANDS = [(0, 0, 100, 0), leg(1)[-1][:3] + (0,), leg(2)[-1][:3] + (0,)]


def fix(p):
    north, east, alt, mps = p
    # altitude, satellites, speed in knots
    cmd = ["adb", "emu", "geo", "fix", f"{LON + east / M_LON:.7f}", f"{LAT + north / M_LAT:.7f}"]
    cmd += [str(alt), "10", f"{mps * 3600 / 1852:.2f}"]
    answer = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
    if answer.returncode or "KO" in answer.stdout:
        sys.exit(f"geo fix: {answer.stdout} {answer.stderr}")


what, arg = sys.argv[1:3]
if what == "stand":
    while True:
        fix(STANDS[int(arg)])
        time.sleep(1)
elif what == "leg":
    began = time.monotonic()
    for i, point in enumerate(leg(int(arg))):
        time.sleep(max(0, began + i - time.monotonic()))
        fix(point)
else:
    ride = json.load(open(arg))
    wanted = {
        "distanceM": (1400, 45),
        "movingS": (80, 8),
        "maxKph": (72, 5),
        # heights are averaged over 100 m, so the first and last 50 m of the climb are missing
        "gainM": (70, 12),
    }
    found = {k: ride[k] for k in wanted}
    print(" ".join(f"{k}={v:.1f}" if v is not None else f"{k}=none" for k, v in found.items()))
    sys.exit(any(v is None or abs(v - wanted[k][0]) > wanted[k][1] for k, v in found.items()))
