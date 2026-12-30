"""Draws the two decal images used by bike.py (needs Pillow):  python tools/blender/art/make.py

Shapes are traced off the side photo in the same photo pixels as bike.py.
"""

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


pattern()
lettering()
