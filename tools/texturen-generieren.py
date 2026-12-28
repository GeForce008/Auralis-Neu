#!/usr/bin/env python3
"""Prozedurale 1024-PBR-Texturen fuer Auralis Neu (eigene Arbeit, keine Lizenzfragen).
v1.2.0: Palette entsaettigt/erdig (Gras Oliv statt Knallgruen, Putz
Greige, Stroh grau-braun, Sand gedaempft) – Hoehen/Normalen unveraendert,
nur die Diffuse-Farben. Danach Diff-KTX2 neu kodieren:
toktx --encode etc1s --clevel 4 --qlevel 192 --genmipmap --assign_oetf srgb
Erzeugt diff/nor/rough je Set als PNG nach tools/texturen-src/, danach KTX2 via toktx.
Nahtlos kachelbar durch periodisches Value-Noise (Wrap)."""
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter

S = 1024
# Quellen liegen in tools/texturen-src/ (KTX2 danach nach public/texturen/).
# Frueher zeigte OUT faelschlich auf public/texturen-src.
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "texturen-src")
os.makedirs(OUT, exist_ok=True)

# Optional nur einzelne Sets erzeugen, z. B.:  python3 texturen-generieren.py sand moss thatch
# Ohne Argument werden alle Sets erzeugt (bestehende PNG werden dann ueberschrieben).
WANTED = set(sys.argv[1:]) or None
KNOWN = {"grass", "dirt", "cobble", "stone", "brick", "plaster", "planks", "roof",
         "sand", "moss", "thatch"}
if WANTED and not WANTED <= KNOWN:
    sys.exit(f"Unbekannte Sets: {sorted(WANTED - KNOWN)} (bekannt: {sorted(KNOWN)})")

def want(name):
    return WANTED is None or name in WANTED

def noise_layer(cells, seed):
    rnd = random.Random(seed)
    grid = [[rnd.random() for _ in range(cells)] for _ in range(cells)]
    img = Image.new("L", (S, S))
    px = img.load()
    for y in range(S):
        gy = y / S * cells
        y0, fy = int(gy) % cells, gy - int(gy)
        y1 = (y0 + 1) % cells
        sy = fy * fy * (3 - 2 * fy)
        for x in range(S):
            gx = x / S * cells
            x0, fx = int(gx) % cells, gx - int(gx)
            x1 = (x0 + 1) % cells
            sx = fx * fx * (3 - 2 * fx)
            v = (grid[y0][x0] * (1 - sx) + grid[y0][x1] * sx) * (1 - sy) + \
                (grid[y1][x0] * (1 - sx) + grid[y1][x1] * sx) * sy
            px[x, y] = int(v * 255)
    return img

def fbm(seed, octaves=(4, 8, 16, 32, 64)):
    acc = None
    amp, total = 1.0, 0.0
    for i, c in enumerate(octaves):
        layer = noise_layer(c, seed + i * 101)
        if acc is None:
            acc = [float(v) * amp for v in layer.getdata()]
        else:
            acc = [a + float(v) * amp for a, v in zip(acc, layer.getdata())]
        total += amp; amp *= 0.55
    img = Image.new("L", (S, S))
    img.putdata([max(0, min(255, int(v / total))) for v in acc])
    return img

def colorize(gray, stops):
    """stops: [(pos0..1,(r,g,b)),...]"""
    lut = []
    for i in range(256):
        t = i / 255
        for j in range(len(stops) - 1):
            p0, c0 = stops[j]; p1, c1 = stops[j + 1]
            if p0 <= t <= p1:
                f = 0 if p1 == p0 else (t - p0) / (p1 - p0)
                lut.append(tuple(int(c0[k] + (c1[k] - c0[k]) * f) for k in range(3)))
                break
        else:
            lut.append(stops[-1][1])
    img = Image.new("RGB", (S, S))
    img.putdata([lut[v] for v in gray.getdata()])
    return img

def normal_from_height(h, strength=2.0):
    px = h.load()
    img = Image.new("RGB", (S, S)); out = img.load()
    for y in range(S):
        for x in range(S):
            dx = (px[(x + 1) % S, y] - px[(x - 1) % S, y]) / 255 * strength
            dy = (px[x, (y + 1) % S] - px[x, (y - 1) % S]) / 255 * strength
            inv = 1 / math.sqrt(dx * dx + dy * dy + 1)
            out[x, y] = (int((-dx * inv * 0.5 + 0.5) * 255),
                         int((dy * inv * 0.5 + 0.5) * 255),  # OpenGL-Gruen
                         int((inv * 0.5 + 0.5) * 255))
    return img

def bricks(seed, bw, bh, mortar, palette, jitter=0.12):
    rnd = random.Random(seed)
    img = Image.new("RGB", (S, S), mortar); d = ImageDraw.Draw(img)
    hgt = Image.new("L", (S, S), 40); dh = ImageDraw.Draw(hgt)
    rows = S // bh
    for r in range(rows + 1):
        off = (bw // 2) if r % 2 else 0
        for cx in range(-1, S // bw + 1):
            x0 = cx * bw + off; y0 = r * bh
            base = palette[rnd.randrange(len(palette))]
            f = 1 + rnd.uniform(-jitter, jitter)
            col = tuple(max(0, min(255, int(c * f))) for c in base)
            d.rectangle([x0 + 3, y0 + 3, x0 + bw - 4, y0 + bh - 4], fill=col)
            dh.rectangle([x0 + 3, y0 + 3, x0 + bw - 4, y0 + bh - 4], fill=200)
    grain = fbm(seed + 7, (32, 64, 128))
    img = Image.blend(img, colorize(grain, [(0, (40, 40, 40)), (1, (215, 215, 215))]), 0.18)
    hgt = Image.blend(hgt, grain, 0.25)
    return img, hgt

def planks(seed):
    rnd = random.Random(seed)
    img = Image.new("RGB", (S, S), (52, 36, 22)); d = ImageDraw.Draw(img)
    hgt = Image.new("L", (S, S), 60); dh = ImageDraw.Draw(hgt)
    pw = S // 6
    for i in range(6):
        base = (112 + rnd.randint(-16, 16), 80 + rnd.randint(-12, 12), 52 + rnd.randint(-9, 9))
        d.rectangle([i * pw + 2, 0, (i + 1) * pw - 3, S], fill=base)
        dh.rectangle([i * pw + 2, 0, (i + 1) * pw - 3, S], fill=190)
        for _ in range(46):  # Maserung
            x = i * pw + rnd.randint(6, pw - 8)
            shade = tuple(max(0, c - rnd.randint(18, 44)) for c in base)
            d.line([(x, 0), (x + rnd.randint(-6, 6), S)], fill=shade, width=2)
    grain = fbm(seed + 3, (64, 128))
    img = Image.blend(img, colorize(grain, [(0, (60, 60, 60)), (1, (200, 200, 200))]), 0.15)
    return img, Image.blend(hgt, grain, 0.2)

def speckle(img, seed, count, shades, rmax=2):
    """Feine Koerner/Punkte, nahtlos durch Wrap-Kopien an den Raendern."""
    rnd = random.Random(seed)
    d = ImageDraw.Draw(img)
    for _ in range(count):
        x, y = rnd.randrange(S), rnd.randrange(S)
        r = rnd.randint(1, rmax)
        col = shades[rnd.randrange(len(shades))]
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                d.ellipse([x + ox - r, y + oy - r, x + ox + r, y + oy + r], fill=col)
    return img

def sand(seed):
    base = fbm(seed, (4, 8, 32, 128))
    img = colorize(base, [(0, (158, 132, 94)), (0.5, (190, 164, 120)), (1, (214, 192, 150))])
    # Windrippeln: periodische Sinusbaender, durch Noise verzerrt (Wrap in y)
    warp = fbm(seed + 5, (8, 16))
    wp = warp.load(); px = img.load()
    for y in range(S):
        for x in range(S):
            t = math.sin((y + (wp[x, y] - 128) * 0.55) / S * math.pi * 2 * 22)
            f = 1 + t * 0.045
            r, g, b = px[x, y]
            px[x, y] = (min(255, int(r * f)), min(255, int(g * f)), min(255, int(b * f)))
    speckle(img, seed + 9, 11000, [(168, 142, 102), (202, 178, 134), (214, 192, 150), (154, 130, 92)], rmax=1)
    height = Image.blend(fbm(seed + 13, (64, 128, 256)), base, 0.35)
    return img, height

def moss(seed):
    """Moosiger Stein: Steinwand-Basis mit gruenen Moosflecken (auch Waldboden)."""
    d, h = bricks(seed, 256, 128, (40, 44, 36), [(96, 98, 88), (84, 88, 78), (106, 106, 94)], 0.12)
    patch = fbm(seed + 3, (4, 8, 16, 32))
    mask = patch.point(lambda v: 0 if v < 118 else min(255, (v - 118) * 4))
    mask = mask.filter(ImageFilter.GaussianBlur(6))
    green = colorize(fbm(seed + 7, (16, 32, 64, 128)),
                     [(0, (30, 48, 26)), (0.5, (52, 78, 38)), (1, (92, 116, 58))])
    img = Image.composite(green, d, mask)
    speckle(img, seed + 11, 4200, [(44, 70, 34), (70, 96, 48), (92, 114, 62)], rmax=1)
    height = Image.blend(h, fbm(seed + 17, (32, 64, 128)), 0.3)
    return img, height

def thatch(seed):
    """Strohdach: senkrechte Halme mit Bindungsreihen, nahtlos (Wrap-Kopien)."""
    rnd = random.Random(seed)
    img = Image.new("RGB", (S, S), (132, 104, 60)); d = ImageDraw.Draw(img)
    hgt = Image.new("L", (S, S), 120); dh = ImageDraw.Draw(hgt)
    for _ in range(5200):
        x = rnd.randrange(S)
        drift = rnd.randint(-14, 14)
        tone = rnd.randint(-42, 42)
        col = (max(0, min(255, 156 + tone)), max(0, min(255, 124 + tone * 4 // 5)),
               max(0, min(255, 70 + tone // 2)))
        wdt = rnd.choice((2, 2, 3))
        for ox in (-S, 0, S):
            d.line([(x + ox, -8), (x + ox + drift, S + 8)], fill=col, width=wdt)
            dh.line([(x + ox, -8), (x + ox + drift, S + 8)], fill=120 + tone, width=wdt)
    for row in range(4):  # Bindungsreihen (Schattenkante je Lage)
        y = row * (S // 4)
        d.rectangle([0, y, S, y + 14], fill=(92, 70, 38))
        d.rectangle([0, y + 14, S, y + 20], fill=(172, 140, 84))
        dh.rectangle([0, y, S, y + 16], fill=70)
    grain = fbm(seed + 3, (64, 128))
    img = Image.blend(img, colorize(grain, [(0, (62, 50, 30)), (1, (196, 172, 122))]), 0.14)
    return img, Image.blend(hgt, grain, 0.2)

def save_set(name, diff, height, rough_base=210):
    diff.save(f"{OUT}/{name}_diff.png")
    normal_from_height(height).save(f"{OUT}/{name}_nor.png")
    rough = Image.blend(Image.new("L", (S, S), rough_base), height, 0.18)
    rough.convert("RGB").save(f"{OUT}/{name}_rough.png")
    print("Set", name)

# Gras
if want("grass"):
    g = fbm(11); save_set("grass", colorize(g, [(0, (34, 52, 26)), (0.5, (58, 84, 40)), (1, (102, 124, 66))]), g)
# Erde
if want("dirt"):
    g = fbm(23); save_set("dirt", colorize(g, [(0, (50, 38, 26)), (0.5, (82, 62, 42)), (1, (118, 94, 66))]), g)
# Kopfsteinpflaster (Ziegelraster, grau)
if want("cobble"):
    d, h = bricks(31, 128, 128, (42, 42, 46), [(96, 98, 104), (84, 86, 94), (108, 108, 114), (76, 80, 88)], 0.16)
    save_set("cobble", d, h)
# Steinwand
if want("stone"):
    d, h = bricks(41, 256, 128, (46, 44, 42), [(108, 104, 98), (92, 88, 84), (118, 114, 106)], 0.1)
    save_set("stone", d, h)
# Ziegel
if want("brick"):
    d, h = bricks(53, 170, 64, (128, 116, 102), [(128, 66, 50), (140, 74, 54), (116, 58, 44)], 0.14)
    save_set("brick", d, h)
# Putz
if want("plaster"):
    g = fbm(67, (4, 8, 16, 64)); save_set("plaster", colorize(g, [(0, (148, 134, 112)), (0.5, (182, 168, 144)), (1, (206, 194, 168))]), g)
# Holzplanken
if want("planks"):
    d, h = planks(71); save_set("planks", d, h)
# Dachschindeln
if want("roof"):
    d, h = bricks(83, 128, 96, (36, 30, 28), [(92, 52, 42), (82, 46, 38), (102, 58, 46)], 0.15)
    save_set("roof", d, h)
# Sand (Strand/Hafen, Stufe 2)
if want("sand"):
    d, h = sand(97); save_set("sand", d, h, rough_base=232)
# Moosiger Stein / Waldboden (Stufe 2)
if want("moss"):
    d, h = moss(103); save_set("moss", d, h, rough_base=238)
# Strohdach (Stufe 2)
if want("thatch"):
    d, h = thatch(109); save_set("thatch", d, h, rough_base=242)
print("fertig ->", OUT)
