"""Debug picture of the derived rooms (tools/ifc/out/labels.*): python tools/ifc/rooms.py out.png [x0 z0 x1 z1] [scale]"""
import json, struct, sys, random, os
from PIL import Image, ImageDraw, ImageFont
here = os.path.join(os.path.dirname(__file__), "out")
meta = json.load(open(os.path.join(here, "labels.json")))
w, h, res = meta["w"], meta["h"], meta["res"]
ox, oz = meta["origin"]
raw = open(os.path.join(here, "labels.bin"), "rb").read()
lab = struct.unpack("<%dh" % (w * h), raw)
out = sys.argv[1]
x0, z0, x1, z1 = [float(v) for v in sys.argv[2:6]] if len(sys.argv) > 5 else (ox, oz, ox + w * res, oz + h * res)
k = int(sys.argv[6]) if len(sys.argv) > 6 else 1
random.seed(7)
cols = {}
def col(i):
    if i not in cols:
        cols[i] = (random.randint(150, 245), random.randint(150, 245), random.randint(150, 245))
    return cols[i]
i0, j0 = int((x0 - ox) / res), int((z0 - oz) / res)
i1, j1 = int((x1 - ox) / res), int((z1 - oz) / res)
img = Image.new("RGB", (i1 - i0, j1 - j0), "white")
px = img.load()
for j in range(j0, j1):
    for i in range(i0, i1):
        if 0 <= i < w and 0 <= j < h:
            l = lab[j * w + i]
            px[i - i0, j - j0] = (20, 20, 20) if l == -1 else (255, 255, 255) if l == -2 else (255, 120, 120) if l == -3 else col(l)
img = img.resize(((i1 - i0) * k, (j1 - j0) * k), Image.NEAREST)
d = ImageDraw.Draw(img)
font = ImageFont.truetype("arial.ttf", 11)
P = lambda x, z: ((x - x0) / res * k, (z - z0) / res * k)
for p in meta["props"]:
    c = {"rack": (200, 120, 0), "fitout": (120, 60, 0), "utility": (0, 80, 200)}.get(p["cls"])
    if not c: continue
    at = p["at"]
    for n in range(0, len(at), 2):
        x, y = P(at[n], at[n + 1])
        d.rectangle([x - 2, y - 2, x + 2, y + 2], fill=c)
for dr in meta["doors"]:
    x, y = P(dr["x"], dr["z"])
    c = (220, 0, 0) if dr["cls"] == "door-clean" else (0, 0, 220) if dr["cls"] == "door" else (0, 150, 0)
    d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=c)
for r in meta["rooms"]:
    if not (x0 <= r["x"] <= x1 and z0 <= r["z"] <= z1): continue
    x, y = P(r["x"], r["z"])
    t = r["id"][1:].lstrip("0")
    d.text((x - 8, y - 6), t, fill=(0, 0, 0), font=font)
    if r["area"] > 25:
        d.text((x - 8, y + 5), "%d" % r["area"], fill=(90, 0, 120), font=font)
img.save(out)
print(out, img.size)
