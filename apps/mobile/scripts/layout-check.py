"""Reads a uiautomator dump and prints layout faults: text past the side padding, or text on text.
usage: layout-check.py <screen width px> <side padding px> [testID]  < dump.xml
With a testID only what is inside that element counts: a panel hides the page behind it, the dump doesn't.
A Text that runs off the screen is reported cut at the edge, so it always crosses the padding."""
import html
import re
import sys
from xml.etree import ElementTree

width, pad = int(sys.argv[1]), int(sys.argv[2])
dump = sys.stdin.read()
if len(sys.argv) > 3:
    root = ElementTree.fromstring(dump[dump.index("<hierarchy") : dump.index("</hierarchy>") + 12])
    panel = next((n for n in root.iter("node") if n.get("resource-id") == sys.argv[3]), None)
    dump = "" if panel is None else ElementTree.tostring(panel, encoding="unicode")
boxes = []
for node in re.findall(r"<node [^>]*>", dump):
    text = re.search(r' text="([^"]+)"', node)
    box = re.search(r'bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"', node)
    if text and box:
        x1, y1, x2, y2 = map(int, box.groups())
        if x2 > x1 and y2 > y1:
            boxes.append((html.unescape(text.group(1))[:40], x1, y1, x2, y2))
faults = [f"past the side: «{t}» {x1}..{x2}" for t, x1, _, x2, _ in boxes if x1 < pad - 2 or x2 > width - pad + 2]
for i, (t, x1, y1, x2, y2) in enumerate(boxes):
    for u, a1, b1, a2, b2 in boxes[i + 1 :]:
        if min(x2, a2) - max(x1, a1) > 4 and min(y2, b2) - max(y1, b1) > 4:
            faults.append(f"overlap: «{t}» and «{u}»")
if not boxes:
    faults.append("no text at all")
print("\n".join(faults))
sys.exit(1 if faults else 0)
