"""Writes the simulated reference ride: reference.gpx (what a phone would record) and
reference.json (what really happened). The truth is computed here from the path itself, before noise
is added, and shares no code with the stats engine. Not a real road.
usage: make_reference.py   (deterministic)"""
import json
import math
import pathlib
import random
from datetime import datetime, timedelta, timezone

here = pathlib.Path(__file__).parent
rnd = random.Random(7)
M_LAT = 6371008.8 * math.pi / 180
LAT0, LON0 = 36.5, 51.3
T0 = datetime(2026, 5, 1, 4, 30, tzinfo=timezone.utc)

# (seconds, target km/h): towns, a pass with bends, traffic lights, a photo stop below 3 minutes
PLAN = [(60, 40), (25, 0), (300, 80), (400, 55), (100, 0), (500, 60), (300, 95), (40, 0), (240, 45)]

x = y = 0.0
v = dist = climb = moving = top = 0.0
t = 0
truth = []
for seconds, kph in PLAN:
    for _ in range(seconds):
        # ten steps a second, so the truth is much finer than the recording
        for _ in range(10):
            dv = max(-0.3, min(0.15, kph / 3.6 - v))
            v = max(0.0, v + dv)
            step = v * 0.1
            # bends get tight between 6 and 14 km (radius down to about 15 m)
            s = dist
            tight = 6000 < s < 14000
            heading = 1.2 * math.sin(s / (45 if tight else 700)) * (1.3 if tight else 1) + 0.4 * math.sin(s / 2500)
            x += step * math.sin(heading)
            y += step * math.cos(heading)
            dist += step
            if v > 0.3:
                moving += 0.1
            top = max(top, v)
        t += 1
        # one climb of 620 m up to 15 km, then down, with a dip of 90 m on the way
        alt = 1000 + 620 * (1 - math.cos(math.pi * min(dist, 15000) / 15000)) / 2
        if dist > 15000:
            alt -= 200 * (1 - math.cos(math.pi * min(dist - 15000, 8000) / 8000)) / 2
        if 9000 < dist < 11000:
            alt -= 90 * (1 - math.cos(2 * math.pi * (dist - 9000) / 2000)) / 2
        truth.append((t, x, y, alt, v))

alts = [p[3] for p in truth]
climb = sum(max(0, b - a) for a, b in zip(alts, alts[1:]))

# Noise of a phone: errors drift slowly (seconds apart they are nearly the same) plus a little jitter.
ex = ey = ez = 0.0
points = []
for t, x, y, alt, v in truth:
    ex = 0.97 * ex + rnd.gauss(0, 0.9)
    ey = 0.97 * ey + rnd.gauss(0, 0.9)
    ez = 0.98 * ez + rnd.gauss(0, 0.8)
    if rnd.random() < 0.01:
        continue  # a fix that never came
    lat = LAT0 + (y + ey + rnd.gauss(0, 0.3)) / M_LAT
    lon = LON0 + (x + ex + rnd.gauss(0, 0.3)) / (M_LAT * math.cos(math.radians(LAT0)))
    points.append((t, lat, lon, alt + ez + rnd.gauss(0, 0.5)))
# one wild fix, 4 km off
i = len(points) // 3
points[i] = (points[i][0], points[i][1] + 0.036, points[i][2], points[i][3])

rows = "\n".join(
    f'      <trkpt lat="{la:.6f}" lon="{lo:.6f}"><ele>{al:.1f}</ele><time>{(T0 + timedelta(seconds=t)).strftime("%Y-%m-%dT%H:%M:%SZ")}</time></trkpt>'
    for t, la, lo, al in points
)
(here / "reference.gpx").write_text(
    f'''<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="make_reference.py" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>Simulated reference ride, not a real road</name>
    <trkseg>
{rows}
    </trkseg>
  </trk>
</gpx>
'''
)
(here / "reference.json").write_text(
    json.dumps(
        {
            "about": "What really happened on the simulated ride in reference.gpx, from make_reference.py",
            "distanceM": round(dist, 1),
            "elapsedS": t - 1,
            "movingS": round(moving, 1),
            "maxKph": round(top * 3.6, 1),
            "gainM": round(climb, 1),
            "minAltM": round(min(alts), 1),
            "maxAltM": round(max(alts), 1),
        },
        indent=2,
    )
    + "\n"
)
