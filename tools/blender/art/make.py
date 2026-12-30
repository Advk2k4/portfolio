"""Draws the decal images used by bike.py and the job sheets used by garage.py (needs Pillow):  python tools/blender/art/make.py

Shapes are traced off the side photo in the same photo pixels as bike.py.
"""

import math
import os

from PIL import Image, ImageChops, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
GOLD = (212, 178, 96)
GREY = (74, 78, 85)

# ---- the hexagon maze: (region it fades over, strength, light shapes)
TANK = [
    [(702, 382), (704, 379), (709, 377), (709, 389), (704, 387)],
    [(715, 390), (715, 373.5), (735, 365.5), (755, 378), (755, 390), (748, 390), (748, 382), (735, 373), (722, 379), (722, 390)],
    [(727, 390), (727, 383.5), (733, 380.5), (737, 380.5), (742, 384.5), (742, 390)],
    [(743, 362), (765, 353), (771, 353.5), (788, 365), (788, 390), (775, 390), (781, 384), (781, 369), (769, 360), (758, 365), (762, 368), (769, 367), (774, 372), (774, 378), (769, 382), (769, 391), (761, 391), (761, 376)],
    [(795, 390), (795, 361), (780, 351), (788, 346), (803, 355), (803, 361), (831, 375), (858, 361), (852, 357), (890, 343), (905, 340), (923, 345), (922, 355), (905, 348), (896, 347), (871, 361), (879, 366), (896, 355), (905, 356), (916, 363), (916, 372), (910, 373), (909, 367), (898, 361), (887, 368.5), (892, 371.5), (898, 368.5), (904, 373), (899, 378), (884, 378), (863, 367), (838, 381), (829, 381), (803, 367), (803, 373), (826, 384), (838, 390)],
    [(808, 353), (815, 350), (831, 359.5), (848, 351), (860, 353), (831, 368)],
    [(850, 390), (850, 382), (863, 374), (880, 384), (902, 384), (912, 378), (918, 378), (908, 389)],
]
PANEL = [
    [(536, 541), (538, 519), (546, 519), (546, 539), (575, 554), (600, 541), (600, 519), (607, 519), (607, 546), (575, 566)],
    [(551, 519), (551, 537), (575, 548), (594, 536), (594, 519), (589, 519), (589, 533), (575, 542), (557, 533), (557, 519)],
    [(564, 519), (564, 531), (572, 535.5), (583, 530), (583, 519)],
    [(505, 518), (516, 527), (531, 519)],
    [(521, 531), (530, 538), (532, 538), (532, 524)],
    [(580, 568), (608, 551), (606, 560), (590, 575)],
]
AIRBOX = [  # centre lines, 7 px wide
    [(686, 405), (686, 466)],
    [(672, 405), (672, 438), (645, 424)],
    [(700, 405), (700, 436), (722, 425)],
    [(656, 445), (679, 459)],
    [(698, 463), (698, 452), (722, 439)],
    [(638, 480), (670, 463)],
    [(684, 488), (684, 480), (724, 459)],
    [(636, 496), (671, 477), (671, 500), (646, 514)],
    [(684, 512), (684, 500), (704, 489), (724, 500)],
    [(684, 526), (704, 505), (716, 511)],
]
X0, Y0, X1, Y1, S = 480, 335, 945, 580, 4  # keep in step with PATTERN_BOX in bike.py
LX0, LY0, LX1, LY1, LS = 508, 482, 594, 520, 16  # LETTER_BOX


def pattern():
    ss = 3
    a = Image.new("L", ((X1 - X0) * S * ss, (Y1 - Y0) * S * ss), 0)
    d = ImageDraw.Draw(a)
    for shapes, v in ((TANK, 255), (PANEL, 235)):
        for p in shapes:
            d.polygon([((x - X0) * S * ss, (y - Y0) * S * ss) for x, y in p], fill=v)
    box = Image.new("L", a.size, 0)
    e = ImageDraw.Draw(box)
    for line in AIRBOX:
        e.line([((x - X0) * S * ss, (y - Y0) * S * ss) for x, y in line], fill=70, width=7 * S * ss, joint="curve")
    inside = Image.new("L", a.size, 0)
    ImageDraw.Draw(inside).ellipse([(642 - X0) * S * ss, (410 - Y0) * S * ss, (718 - X0) * S * ss, (520 - Y0) * S * ss], fill=255)
    a.paste(box, (0, 0), ImageChops.multiply(inside, box.point(lambda v: 255 if v else 0)))
    a = a.resize((a.width // ss, a.height // ss), Image.LANCZOS)
    px = a.load()
    for y in range(a.height):  # it fades out upwards, on the tank and on the side panel
        q = Y0 + y / S
        for x in range(a.width):
            v = px[x, y]
            if not v:
                continue
            p = X0 + x / S
            f = (q - 340) / 26 if q < 400 else (q - 516) / 26 if p < 625 else 1
            px[x, y] = int(v * max(0.0, min(1.0, f)))
    im = Image.new("RGBA", a.size, GREY + (0,))
    im.putalpha(a)
    im.save(os.path.join(HERE, "pattern.png"), optimize=True)


def lettering():
    ss = 3
    k = LS * ss
    a = Image.new("L", ((LX1 - LX0) * k, (LY1 - LY0) * k), 0)
    d = ImageDraw.Draw(a)
    font = ImageFont.truetype(os.path.join(HERE, "Yellowtail-Regular.ttf"), 26 * k)

    def word(text, x0, x1, y0, y1):
        b = font.getbbox(text)
        t = Image.new("L", (b[2] - b[0], b[3] - b[1]), 0)
        ImageDraw.Draw(t).text((-b[0], -b[1]), text, font=font, fill=255)
        t = t.resize((int((x1 - x0) * k), int((y1 - y0) * k)), Image.LANCZOS)
        at = (int((x0 - LX0) * k), int((y0 - LY0) * k))
        a.paste(255, at, t)

    bar = lambda x0, x1, y0, y1: d.rounded_rectangle([(x0 - LX0) * k, (y0 - LY0) * k, (x1 - LX0) * k, (y1 - LY0) * k], radius=0.5 * k, fill=255)  # noqa: E731
    word("Goan", 512.5, 549, 486, 512.5)
    word("Classic", 545, 589.5, 485.5, 506)
    bar(532, 549, 487.4, 489.6)
    bar(571, 589, 487.4, 489.6)
    bar(524, 589, 507, 509.2)
    small = ImageFont.load_default(int(7.8 * k))
    for ch, x in (("3", 542), ("5", 553.3), ("0", 564.6)):
        d.text(((x - LX0) * k, (514.7 - LY0) * k), ch, font=small, fill=255, anchor="mm", stroke_width=int(0.35 * k))
    for x in (532, 575):
        d.ellipse([(x - 0.8 - LX0) * k, (514 - LY0) * k, (x + 0.8 - LX0) * k, (515.6 - LY0) * k], fill=255)
    a = a.resize((a.width // ss, a.height // ss), Image.LANCZOS)
    im = Image.new("RGBA", a.size, GOLD + (0,))
    im.putalpha(a)
    im.save(os.path.join(HERE, "lettering.png"), optimize=True)


# ---- the six job sheets over the garage workbench, in CASE_ORDER (lib/caseStudies.js)
SHEETS = [("MicroVibe", "bars"), ("TinyTemp", "board"), ("Digit recognition\non an FPGA", "digit"), ("3x3 mesh\nnetwork-on-chip", "mesh"), ("Custom VLSI\naccumulator", "layout"), ("Fooling a brain-\ncomputer interface", "eeg")]


def sheets():
    w, h, ss = 384, 503, 2
    W, H_ = w * ss, h * ss
    im = Image.new("RGB", (W * 6, H_))
    ink, faint, blue = (34, 36, 42), (176, 168, 148), (40, 82, 170)
    for i, (title, kind) in enumerate(SHEETS):
        c = Image.new("RGB", (W, H_), (233, 226, 208))
        d = ImageDraw.Draw(c)
        for g in range(0, W, 32):  # engineering paper
            d.line([(g, 0), (g, H_)], fill=(219, 213, 197), width=1)
        for g in range(0, H_, 32):
            d.line([(0, g), (W, g)], fill=(219, 213, 197), width=1)
        d.rectangle([28, 28, W - 29, H_ - 29], outline=ink, width=4)
        d.line([(28, 700), (W - 29, 700)], fill=ink, width=4)
        size = 78 if "\n" not in title else 62
        d.multiline_text((56, 850), title, font=ImageFont.load_default(size), fill=ink, anchor="lm", spacing=10, stroke_width=1)
        x0, y0, x1, y1 = 90, 100, W - 90, 640
        if kind == "bars":
            for k in range(14):
                v = 0.25 + 0.7 * abs(math.sin(k * 0.9 + 0.5)) * math.exp(-((k - 5) / 7) ** 2)
                x = x0 + k * 42
                d.rectangle([x, y1 - v * 480, x + 26, y1], fill=blue if k in (4, 5, 6) else ink)
        elif kind == "board":
            d.rounded_rectangle([x0 + 40, y0 + 40, x1 - 40, y1 - 40], 30, outline=ink, width=8)
            d.rectangle([330, 300, 440, 440], outline=ink, width=8)
            for k in range(4):
                for sx, e in ((330, 170), (440, 600)):
                    y = 318 + k * 34
                    d.line([(sx, y), ((sx + e) / 2, y), (e, 190 + k * 110)], fill=blue, width=7)
                    d.ellipse([e - 13, 177 + k * 110, e + 13, 203 + k * 110], outline=ink, width=6)
        elif kind == "digit":
            seven = ["0111110", "0000010", "0000110", "0001100", "0001000", "0011000", "0010000"]
            for r, line in enumerate(seven):
                for q, v in enumerate(line):
                    b = [112 + q * 78, 92 + r * 78, 184 + q * 78, 164 + r * 78]
                    d.rectangle(b, fill=ink if v == "1" else None, outline=faint, width=3)
        elif kind == "mesh":
            for a in range(3):
                for b in range(3):
                    x, y = 170 + a * 214, 160 + b * 200
                    if a < 2:
                        d.line([(x, y), (x + 214, y)], fill=blue, width=10)
                    if b < 2:
                        d.line([(x, y), (x, y + 200)], fill=blue, width=10)
            for a in range(3):
                for b in range(3):
                    x, y = 170 + a * 214, 160 + b * 200
                    d.rectangle([x - 48, y - 48, x + 48, y + 48], fill=(233, 226, 208), outline=ink, width=8)
        elif kind == "layout":
            for k in range(6):
                d.rectangle([x0, y0 + 20 + k * 90, x1, y0 + 56 + k * 90], fill=(196, 178, 138), outline=ink, width=4)
            for k in range(9):
                x = x0 + 30 + k * 64
                d.rectangle([x, y0, x + 20, y1], fill=blue if k % 3 == 1 else ink)
        else:
            for k in range(5):
                pts = [(x, 150 + k * 110 + 34 * math.sin(x * 0.045 + k) * math.sin(x * 0.013 + k * 2) + (60 if k == 2 and 380 < x < 420 else 0) * math.sin((x - 380) / 40 * 2 * math.pi)) for x in range(x0, x1, 4)]
                d.line(pts, fill=blue if k == 2 else ink, width=7)
        im.paste(c, (i * W, 0))
    im.resize((w * 6, h), Image.LANCZOS).save(os.path.join(HERE, "..", "..", "..", "public", "hero", "sheets.webp"), quality=84)


pattern()
lettering()
sheets()
