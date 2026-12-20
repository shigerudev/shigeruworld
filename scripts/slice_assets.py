#!/usr/bin/env python3
"""Slice SHIGERU WORLD source sheets into aligned, transparent game assets."""

from __future__ import annotations

import json
import os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC = os.path.join(ROOT, "public", "assets")
OUT = os.path.join(ROOT, "public", "game")


def ensure(path: str) -> None:
    os.makedirs(path, exist_ok=True)


def load_rgba(rel: str) -> Image.Image:
    return Image.open(os.path.join(SRC, rel)).convert("RGBA")


def load_rgb(rel: str) -> Image.Image:
    return Image.open(os.path.join(SRC, rel)).convert("RGB")


def chroma(im: Image.Image, bg: tuple[int, int, int], tol: int = 38) -> Image.Image:
    im = im.convert("RGBA")
    px = im.load()
    w, h = im.size
    br, bgc, bb = bg
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if abs(r - br) + abs(g - bgc) + abs(b - bb) <= tol:
                px[x, y] = (r, g, b, 0)
    return im


def trim(im: Image.Image, pad: int = 1) -> Image.Image:
    bbox = im.getbbox()
    if not bbox:
        return im
    x0, y0, x1, y1 = bbox
    x0 = max(0, x0 - pad)
    y0 = max(0, y0 - pad)
    x1 = min(im.width, x1 + pad)
    y1 = min(im.height, y1 + pad)
    return im.crop((x0, y0, x1, y1))


def paste_centered(canvas: Image.Image, sprite: Image.Image, cell_w: int, cell_h: int, col: int, row: int) -> None:
    sprite = trim(sprite, 1)
    # Keep a consistent foot alignment inside the cell.
    x = col * cell_w + max(0, (cell_w - sprite.width) // 2)
    y = row * cell_h + max(0, cell_h - sprite.height - 2)
    canvas.paste(sprite, (x, y), sprite)


def save_sheet(frames: list[list[Image.Image]], dest: str, cell_w: int, cell_h: int) -> dict:
    rows = len(frames)
    cols = max(len(r) for r in frames)
    sheet = Image.new("RGBA", (cols * cell_w, rows * cell_h), (0, 0, 0, 0))
    for r, row in enumerate(frames):
        for c, fr in enumerate(row):
            paste_centered(sheet, fr, cell_w, cell_h, c, r)
    ensure(os.path.dirname(dest))
    sheet.save(dest)
    return {"file": os.path.relpath(dest, os.path.join(ROOT, "public")), "frameWidth": cell_w, "frameHeight": cell_h, "cols": cols, "rows": rows}


def crop_box(im: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    x0, y0, x1, y1 = box
    return im.crop((x0, y0, x1 + 1, y1 + 1))


def slice_grid_portraits(rel: str, cols: int, rows: int, inset: int, names: list[str], prefix: str) -> dict:
    im = load_rgb(rel)
    w, h = im.size
    cw, ch = w // cols, h // rows
    out = {}
    for i, name in enumerate(names):
        c, r = i % cols, i // cols
        box = (c * cw + inset, r * ch + inset, (c + 1) * cw - inset, (r + 1) * ch - inset)
        crop = im.crop(box)
        dest = os.path.join(OUT, "portraits", f"{prefix}{name}.png")
        ensure(os.path.dirname(dest))
        crop.save(dest)
        out[name] = os.path.relpath(dest, os.path.join(ROOT, "public"))
    return out


def slice_icon_grid(rel: str, cols: int, rows: int, names: list[str], folder: str) -> dict:
    im = load_rgba(rel)
    # Content is not a perfect even grid; use measured outer bounds then equal cells.
    bbox = im.getbbox() or (0, 0, im.width, im.height)
    x0, y0, x1, y1 = bbox
    cw = (x1 - x0) / cols
    ch = (y1 - y0) / rows
    out = {}
    for i, name in enumerate(names):
        c, r = i % cols, i // cols
        box = (
            int(x0 + c * cw),
            int(y0 + r * ch),
            int(x0 + (c + 1) * cw),
            int(y0 + (r + 1) * ch),
        )
        crop = trim(im.crop(box), 2)
        dest = os.path.join(OUT, folder, f"{name}.png")
        ensure(os.path.dirname(dest))
        crop.save(dest)
        out[name] = os.path.relpath(dest, os.path.join(ROOT, "public"))
    return out


def extract_props(rel: str, bg: tuple[int, int, int], names: dict[int, str], min_w: int = 28, min_h: int = 28) -> dict:
    """Extract dilated connected props, keyed by sorted component index."""
    src = load_rgb(rel)
    keyed = chroma(src, bg, 40)
    w, h = keyed.size
    px = keyed.load()
    mask = bytearray(w * h)
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 20:
                mask[y * w + x] = 1

    # Drop hairline grid rules that glue neighboring props together.
    for y in range(h):
        row = y * w
        count = sum(mask[row : row + w])
        if 0 < count < 18:
            for x in range(w):
                mask[row + x] = 0
    for x in range(w):
        count = sum(mask[y * w + x] for y in range(h))
        if 0 < count < 18:
            for y in range(h):
                mask[y * w + x] = 0

    radius = 3
    dil = bytearray(w * h)
    tmp = bytearray(w * h)
    for y in range(h):
        row = y * w
        pref = [0] * (w + 1)
        for x in range(w):
            pref[x + 1] = pref[x] + mask[row + x]
        for x in range(w):
            a = max(0, x - radius)
            b = min(w - 1, x + radius)
            if pref[b + 1] - pref[a]:
                tmp[row + x] = 1
    for x in range(w):
        pref = [0] * (h + 1)
        for y in range(h):
            pref[y + 1] = pref[y] + tmp[y * w + x]
        for y in range(h):
            a = max(0, y - radius)
            b = min(h - 1, y + radius)
            if pref[b + 1] - pref[a]:
                dil[y * w + x] = 1

    visited = bytearray(w * h)
    comps = []
    for y in range(h):
        for x in range(w):
            i = y * w + x
            if not dil[i] or visited[i]:
                continue
            stack = [i]
            visited[i] = 1
            minx = maxx = x
            miny = maxy = y
            while stack:
                j = stack.pop()
                cy, cx = divmod(j, w)
                if cx < minx:
                    minx = cx
                if cx > maxx:
                    maxx = cx
                if cy < miny:
                    miny = cy
                if cy > maxy:
                    maxy = cy
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        k = ny * w + nx
                        if dil[k] and not visited[k]:
                            visited[k] = 1
                            stack.append(k)
            if (maxx - minx + 1) >= min_w and (maxy - miny + 1) >= min_h:
                comps.append((minx, miny, maxx, maxy))
    comps.sort(key=lambda c: (c[1] // 18, c[0]))

    out = {}
    zone = os.path.splitext(os.path.basename(rel))[0]
    for idx, name in names.items():
        if idx >= len(comps):
            print(f"WARN missing prop {zone}[{idx}] {name} (have {len(comps)})")
            continue
        x0, y0, x1, y1 = comps[idx]
        # Expand a couple pixels so outlines are not clipped, then chroma again.
        x0 = max(0, x0 - 2)
        y0 = max(0, y0 - 2)
        x1 = min(w - 1, x1 + 2)
        y1 = min(h - 1, y1 + 2)
        crop = chroma(src.crop((x0, y0, x1 + 1, y1 + 1)), bg, 40)
        crop = trim(crop, 1)
        dest = os.path.join(OUT, "props", f"{name}.png")
        ensure(os.path.dirname(dest))
        crop.save(dest)
        out[name] = os.path.relpath(dest, os.path.join(ROOT, "public"))
    print(f"{rel}: extracted {len(out)}/{len(names)} named props from {len(comps)} comps")
    return out


def save_tile(rel: str, box: tuple[int, int, int, int], name: str, size: int = 32) -> str:
    im = load_rgb(rel).crop(box).resize((size, size), Image.NEAREST)
    dest = os.path.join(OUT, "tiles", f"{name}.png")
    ensure(os.path.dirname(dest))
    im.save(dest)
    return os.path.relpath(dest, os.path.join(ROOT, "public"))


def main() -> None:
    ensure(OUT)
    manifest: dict = {"chars": {}, "props": {}, "tiles": {}, "portraits": {}, "icons": {}, "ui": {}}

    # --- Player: 4 dirs x 3 frames, measured component boxes ---
    player = load_rgba("cast/sprites_player.png")
    player_boxes = [
        [(178, 8, 338, 238), (431, 8, 591, 244), (684, 8, 845, 244)],
        [(181, 521, 329, 740), (434, 521, 585, 739), (687, 521, 838, 740)],
        [(183, 771, 335, 995), (435, 771, 588, 992), (688, 771, 844, 992)],
        [(179, 263, 336, 496), (434, 263, 591, 499), (689, 263, 844, 499)],
    ]
    frames = [[crop_box(player, b) for b in row] for row in player_boxes]
    manifest["chars"]["player"] = save_sheet(frames, os.path.join(OUT, "chars", "player.png"), 168, 244)

    # --- Hugo + Tutuke ---
    hugo = load_rgba("proofs/sprites_hugo_tutuke.png")
    hugo_boxes = [
        [(294, 7, 392, 150), (463, 7, 562, 151), (631, 7, 729, 150)],
        [(295, 306, 382, 442), (465, 304, 552, 441), (632, 304, 719, 441)],
        [(302, 447, 390, 580), (472, 448, 560, 580), (640, 448, 728, 580)],
        [(296, 155, 391, 297), (465, 153, 560, 298), (633, 154, 728, 300)],
    ]
    tutuke_boxes = [
        [(296, 603, 387, 692), (463, 603, 557, 693), (632, 603, 728, 694)],
        [(275, 820, 394, 906), (447, 819, 565, 900), (617, 819, 736, 904)],
        [(274, 924, 398, 1007), (446, 924, 566, 1006), (621, 923, 740, 1006)],
        [(296, 704, 387, 804), (465, 705, 557, 806), (633, 703, 727, 805)],
    ]
    manifest["chars"]["hugo"] = save_sheet(
        [[crop_box(hugo, b) for b in row] for row in hugo_boxes],
        os.path.join(OUT, "chars", "hugo.png"),
        108,
        156,
    )
    manifest["chars"]["tutuke"] = save_sheet(
        [[crop_box(hugo, b) for b in row] for row in tutuke_boxes],
        os.path.join(OUT, "chars", "tutuke.png"),
        132,
        112,
    )

    # --- Amelia + house pets. Amelia has idle+walk rows; pets have one frame per dir. ---
    ap = load_rgba("cast/sprites_amelia_pets.png")
    amelia_idle = [(104, 27, 258, 227), (330, 27, 483, 227), (555, 27, 698, 228), (767, 27, 910, 228)]
    amelia_walk = [(104, 251, 258, 455), (330, 251, 483, 456), (555, 251, 698, 454), (767, 251, 906, 454)]
    # dirs on sheet: down, up, left, right. Reorder to down, left, right, up.
    order = [0, 2, 3, 1]
    amelia_frames = []
    for d in order:
        amelia_frames.append([crop_box(ap, amelia_idle[d]), crop_box(ap, amelia_walk[d]), crop_box(ap, amelia_idle[d])])
    manifest["chars"]["amelia"] = save_sheet(amelia_frames, os.path.join(OUT, "chars", "amelia.png"), 164, 214)

    pet_rows = {
        "mew": [(126, 491, 239, 646), (344, 491, 459, 646), (541, 491, 691, 643), (765, 491, 913, 643)],
        "isis": [(125, 676, 237, 829), (346, 676, 455, 832), (540, 676, 698, 829), (752, 676, 911, 828)],
        "sajani": [(114, 863, 247, 994), (320, 863, 447, 1001), (504, 872, 694, 994), (746, 873, 931, 994)],
    }
    for name, boxes in pet_rows.items():
        # sheet order down, up, left, right
        ordered = [boxes[0], boxes[2], boxes[3], boxes[1]]
        frames = []
        for b in ordered:
            fr = crop_box(ap, b)
            frames.append([fr, fr, fr])
        cell_w = 200 if name == "sajani" else 168
        cell_h = 148 if name == "sajani" else 164
        manifest["chars"][name] = save_sheet(frames, os.path.join(OUT, "chars", f"{name}.png"), cell_w, cell_h)

    # --- Family: Mami, Saulo, Dax. 3 walk frames. ---
    fam = load_rgba("cast/sprites_family.png")
    fam_cols = [(330, 430), (460, 560), (595, 695)]
    family_rows = {
        "mami": [(5, 108), (211, 300), (304, 390), (110, 209)],  # down, left, right, up
        "saulo": [(399, 468), (544, 614), (616, 686), (471, 542)],
        "dax": [(688, 774), (866, 944), (947, 1022), (777, 865)],
    }
    for name, rows in family_rows.items():
        frames = []
        for y0, y1 in rows:
            frames.append([fam.crop((x0, y0, x1, y1)) for x0, x1 in fam_cols])
        cell = (84, 112) if name == "mami" else (76, 96) if name == "dax" else (68, 80)
        manifest["chars"][name] = save_sheet(frames, os.path.join(OUT, "chars", f"{name}.png"), cell[0], cell[1])

    # --- Friends ---
    fr = load_rgba("cast/sprites_friends.png")
    friend_boxes = {
        "dash": [
            [(156, 24, 225, 133), (257, 24, 328, 133), (358, 24, 428, 133)],
            [(148, 259, 222, 367), (252, 260, 324, 367), (355, 260, 429, 367)],
            [(153, 378, 227, 483), (256, 378, 331, 483), (360, 378, 433, 483)],
            [(156, 138, 225, 250), (258, 139, 328, 250), (359, 139, 429, 250)],
        ],
        "pao": [
            [(588, 25, 670, 133), (693, 24, 773, 134), (790, 25, 876, 134)],
            [(588, 261, 668, 366), (691, 261, 773, 366), (796, 260, 876, 366)],
            [(584, 378, 664, 483), (688, 378, 769, 483), (792, 377, 872, 483)],
            [(588, 140, 670, 250), (693, 140, 772, 251), (793, 140, 875, 251)],
        ],
        "orsy": [
            [(156, 532, 226, 646), (256, 533, 328, 646), (358, 532, 429, 646)],
            [(152, 778, 222, 886), (256, 778, 326, 886), (362, 780, 431, 887)],
            [(152, 898, 220, 1007), (256, 898, 326, 1006), (359, 899, 428, 1006)],
            [(156, 651, 226, 767), (256, 652, 328, 767), (358, 651, 428, 767)],
        ],
        "neih": [
            [(584, 536, 669, 649), (692, 536, 774, 650), (795, 536, 878, 649)],
            [(584, 782, 667, 887), (691, 781, 771, 887), (799, 782, 878, 887)],
            [(584, 900, 662, 1007), (688, 900, 769, 1006), (797, 900, 876, 1007)],
            [(588, 656, 669, 769), (692, 657, 773, 769), (795, 657, 877, 769)],
        ],
    }
    for name, rows in friend_boxes.items():
        frames = [[crop_box(fr, b) for b in row] for row in rows]
        manifest["chars"][name] = save_sheet(frames, os.path.join(OUT, "chars", f"{name}.png"), 96, 124)

    # --- Rescue pets: 6 cols = down, down2, up, up2, left, right ---
    rp = load_rgba("world/pets_rescue_sprites.png")
    rescue_rows = {
        "chispita": [(44, 23, 170, 157), (214, 23, 336, 157), (382, 23, 496, 158), (534, 17, 653, 159), (688, 24, 814, 154), (847, 25, 985, 155)],
        "nube": [(51, 182, 163, 333), (218, 182, 328, 333), (387, 183, 483, 333), (544, 182, 639, 332), (688, 184, 814, 332), (846, 183, 988, 330)],
        "koda": [(61, 350, 151, 494), (226, 351, 319, 495), (394, 347, 474, 499), (551, 348, 623, 502), (679, 354, 822, 509), (843, 352, 998, 507)],
        "axolux": [(33, 518, 177, 637), (206, 519, 342, 640), (370, 510, 494, 651), (529, 510, 652, 652), (674, 516, 825, 640), (839, 515, 1004, 639)],
        "noctis": [(43, 659, 161, 811), (212, 658, 328, 812), (376, 659, 489, 813), (529, 658, 635, 813), (673, 658, 803, 809), (843, 659, 989, 810)],
        "byte": [(48, 839, 157, 995), (214, 839, 324, 999), (385, 836, 474, 996), (539, 835, 625, 996), (674, 839, 806, 992), (833, 840, 990, 990)],
    }
    for name, boxes in rescue_rows.items():
        down = [crop_box(rp, boxes[0]), crop_box(rp, boxes[1]), crop_box(rp, boxes[0])]
        up = [crop_box(rp, boxes[2]), crop_box(rp, boxes[3]), crop_box(rp, boxes[2])]
        left = [crop_box(rp, boxes[4]), crop_box(rp, boxes[4]), crop_box(rp, boxes[4])]
        right = [crop_box(rp, boxes[5]), crop_box(rp, boxes[5]), crop_box(rp, boxes[5])]
        manifest["chars"][name] = save_sheet([down, left, right, up], os.path.join(OUT, "chars", f"{name}.png"), 176, 172)

    # --- Tiles ---
    apt_bg = (15, 24, 35)
    mami_bg = (16, 26, 37)
    street_bg = (12, 20, 31)
    dream_bg = (7, 12, 18)
    rave_bg = (4, 10, 17)

    manifest["tiles"]["apt_floor"] = save_tile("world/tileset_apartment.png", (21, 14, 133, 115), "apt_floor")
    manifest["tiles"]["apt_floor_b"] = save_tile("world/tileset_apartment.png", (148, 15, 258, 116), "apt_floor_b")
    manifest["tiles"]["apt_wall"] = save_tile("world/tileset_apartment.png", (22, 132, 128, 226), "apt_wall")
    manifest["tiles"]["mami_floor"] = save_tile("world/tileset_mami_house.png", (17, 13, 129, 115), "mami_floor")
    manifest["tiles"]["mami_floor_b"] = save_tile("world/tileset_mami_house.png", (150, 13, 261, 114), "mami_floor_b")
    manifest["tiles"]["mami_wall"] = save_tile("world/tileset_mami_house.png", (15, 132, 124, 247), "mami_wall")
    manifest["tiles"]["road"] = save_tile("world/tileset_street_park.png", (16, 14, 87, 90), "road")
    manifest["tiles"]["road_line"] = save_tile("world/tileset_street_park.png", (100, 14, 172, 92), "road_line")
    manifest["tiles"]["sidewalk"] = save_tile("world/tileset_street_park.png", (16, 104, 90, 180), "sidewalk")
    manifest["tiles"]["grass"] = save_tile("world/tileset_street_park.png", (16, 196, 78, 258), "grass")
    manifest["tiles"]["grass_b"] = save_tile("world/tileset_street_park.png", (90, 196, 150, 258), "grass_b")
    manifest["tiles"]["path"] = save_tile("world/tileset_street_park.png", (430, 196, 500, 258), "path")

    # Dream / rave floor samples from the first solid tile rows.
    manifest["tiles"]["dream_floor"] = save_tile("world/tileset_dreamworld.png", (18, 40, 90, 112), "dream_floor")
    manifest["tiles"]["dream_floor_b"] = save_tile("world/tileset_dreamworld.png", (100, 40, 172, 112), "dream_floor_b")
    manifest["tiles"]["rave_floor"] = save_tile("finale/tileset_dreamworld_rave.png", (20, 46, 88, 110), "rave_floor")
    manifest["tiles"]["rave_floor_b"] = save_tile("finale/tileset_dreamworld_rave.png", (100, 46, 168, 110), "rave_floor_b")

    # --- Props ---
    apt_names = {
        15: "apt_window",
        16: "apt_window_b",
        19: "apt_door",
        24: "apt_rug_round",
        26: "apt_rug",
        28: "apt_cushion",
        33: "apt_sofa",
        35: "apt_bed_a",
        36: "apt_bed_b",
        37: "apt_bed_c",
        38: "apt_bed_d",
        39: "apt_bowl_food",
        40: "apt_bowl_water",
        44: "apt_plant",
        45: "apt_plant_b",
        50: "apt_shelf_small",
        53: "apt_diffuser",
        55: "apt_crystal",
        59: "apt_sleep_cat",
        62: "apt_books",
        64: "apt_notebook",
    }
    # Manual crops for pieces that dilation glued together or split.
    manual_apt = {
        "apt_eye_rug": (394, 370, 590, 524),
        "apt_desk": (239, 522, 444, 712),
        "apt_tv": (450, 530, 611, 714),
        "apt_bookshelf": (634, 503, 754, 706),
        "apt_lamp": (763, 524, 865, 706),
        "apt_table": (866, 553, 1009, 682),
        "apt_console": (470, 620, 560, 700),
    }
    manifest["props"].update(extract_props("world/tileset_apartment.png", apt_bg, apt_names, 36, 36))
    apt_im = load_rgb("world/tileset_apartment.png")
    for name, box in manual_apt.items():
        crop = trim(chroma(apt_im.crop(box), apt_bg, 40), 1)
        dest = os.path.join(OUT, "props", f"{name}.png")
        crop.save(dest)
        manifest["props"][name] = os.path.relpath(dest, os.path.join(ROOT, "public"))

    mami_manual = {
        "mami_window": (771, 148, 886, 249),
        "mami_door": (903, 147, 1012, 251),
        "mami_plant_hang": (516, 147, 625, 249),
        "mami_shelf_wall": (640, 149, 758, 249),
        "mami_rug": (857, 269, 988, 346),
        "mami_sofa": (216, 400, 402, 523),
        "mami_lamp": (394, 384, 492, 517),
        "mami_fridge": (777, 377, 865, 524),
        "mami_pantry": (892, 378, 1010, 523),
        "mami_sink": (10, 551, 182, 678),
        "mami_counter": (195, 545, 394, 678),
        "mami_stove": (413, 522, 555, 679),
        "mami_comal": (714, 573, 828, 676),
        "mami_table": (8, 700, 470, 900),
        "mami_bed": (493, 705, 619, 895),
        "mami_photos": (881, 737, 1005, 844),
        "mami_toybox": (648, 737, 769, 851),
        "mami_flowers": (803, 915, 866, 1013),
        "mami_pot": (414, 925, 491, 1012),
        "mami_basket": (669, 924, 780, 1010),
    }
    mami_im = load_rgb("world/tileset_mami_house.png")
    for name, box in mami_manual.items():
        crop = trim(chroma(mami_im.crop(box), mami_bg, 42), 1)
        dest = os.path.join(OUT, "props", f"{name}.png")
        ensure(os.path.dirname(dest))
        crop.save(dest)
        manifest["props"][name] = os.path.relpath(dest, os.path.join(ROOT, "public"))

    street_manual = {
        "tree": (8, 270, 120, 450),
        "tree_pink": (125, 270, 230, 450),
        "bush": (360, 300, 426, 362),
        "flowers": (430, 300, 498, 362),
        "building_cafe": (8, 374, 165, 534),
        "building_tech": (173, 374, 323, 534),
        "building_shop": (332, 374, 477, 534),
        "lamp": (12, 545, 70, 640),
        "bench": (540, 560, 640, 630),
        "playground": (16, 640, 180, 745),
        "swing": (193, 642, 364, 742),
        "seesaw": (382, 670, 552, 740),
        "sandbox": (855, 667, 1011, 744),
        "pump": (19, 763, 213, 1016),
        "workbench": (218, 752, 476, 1016),
        "dj": (479, 752, 760, 1016),
        "easel": (770, 752, 1016, 1016),
        "fence": (732, 405, 826, 497),
    }
    street_im = load_rgb("world/tileset_street_park.png")
    for name, box in street_manual.items():
        crop = trim(chroma(street_im.crop(box), street_bg, 42), 1)
        dest = os.path.join(OUT, "props", f"{name}.png")
        crop.save(dest)
        manifest["props"][name] = os.path.relpath(dest, os.path.join(ROOT, "public"))

    dream_manual = {
        "dream_portal": (20, 460, 250, 700),
        "dream_brain": (250, 460, 430, 620),
        "dream_bust": (430, 460, 560, 640),
        "dream_mirror": (560, 460, 700, 640),
        "dream_crystal": (700, 470, 790, 640),
        "dream_crystal_b": (790, 470, 880, 640),
        "dream_crystal_c": (880, 470, 980, 640),
        "dream_lantern": (900, 620, 1010, 710),
        "dream_lotus": (20, 710, 160, 830),
        "dream_lotus_b": (160, 710, 300, 830),
        "dream_island": (300, 710, 430, 830),
        "dream_bench": (700, 860, 820, 960),
        "dream_book": (900, 860, 1010, 970),
    }
    dream_im = load_rgb("world/tileset_dreamworld.png")
    for name, box in dream_manual.items():
        crop = trim(chroma(dream_im.crop(box), dream_bg, 34), 1)
        dest = os.path.join(OUT, "props", f"{name}.png")
        crop.save(dest)
        manifest["props"][name] = os.path.relpath(dest, os.path.join(ROOT, "public"))

    rave_manual = {
        "rave_pump": (8, 430, 210, 720),
        "rave_dj": (212, 466, 445, 705),
        "rave_stage": (450, 430, 760, 710),
        "rave_speaker": (772, 465, 895, 705),
        "rave_speaker_b": (898, 464, 1020, 705),
        "rave_disco": (819, 850, 920, 955),
    }
    rave_im = load_rgb("finale/tileset_dreamworld_rave.png")
    for name, box in rave_manual.items():
        crop = trim(chroma(rave_im.crop(box), rave_bg, 32), 1)
        dest = os.path.join(OUT, "props", f"{name}.png")
        crop.save(dest)
        manifest["props"][name] = os.path.relpath(dest, os.path.join(ROOT, "public"))

    # Rave effects: crop a few clean pieces by measured boxes.
    fx = load_rgba("finale/sprites_rave_effects.png")
    fx_boxes = {
        "fx_note": (95, 290, 185, 401),
        "fx_hearts": (336, 484, 616, 601),
        "fx_stars": (751, 473, 881, 599),
        "fx_ring": (123, 650, 468, 752),
        "fx_spark": (72, 812, 196, 946),
        "fx_balloon": (625, 794, 719, 985),
        "fx_confetti": (95, 26, 439, 256),
    }
    for name, box in fx_boxes.items():
        crop = trim(crop_box(fx, box), 1)
        dest = os.path.join(OUT, "fx", f"{name}.png")
        ensure(os.path.dirname(dest))
        crop.save(dest)
        manifest["props"][name] = os.path.relpath(dest, os.path.join(ROOT, "public"))

    # --- Portraits ---
    manifest["portraits"].update(
        slice_grid_portraits("proofs/portrait_hugo.png", 2, 2, 36, ["hugo", "hugo_think", "hugo_laugh", "hugo_calm"], "")
    )
    manifest["portraits"].update(
        slice_grid_portraits("proofs/portrait_amelia.png", 2, 2, 32, ["amelia", "amelia_soft", "amelia_laugh", "amelia_warm"], "")
    )
    manifest["portraits"].update(
        slice_grid_portraits("cast/portrait_player.png", 2, 2, 36, ["player", "player_wow", "player_ready", "player_happy"], "")
    )
    manifest["portraits"].update(
        slice_grid_portraits("cast/portrait_mami.png", 2, 2, 36, ["mami", "mami_spoon", "mami_laugh", "mami_dish"], "")
    )
    manifest["portraits"].update(
        slice_grid_portraits("cast/portrait_saulo.png", 2, 2, 36, ["saulo", "saulo_wow", "saulo_think", "saulo_laugh"], "")
    )
    manifest["portraits"].update(
        slice_grid_portraits("cast/portrait_dax.png", 2, 2, 36, ["dax", "dax_listen", "dax_hype", "dax_dj"], "")
    )
    manifest["portraits"].update(
        slice_grid_portraits("cast/portrait_dash_pao.png", 2, 2, 36, ["dash", "dash_sing", "pao", "pao_cheer"], "")
    )
    manifest["portraits"].update(
        slice_grid_portraits("cast/portrait_orsy_neih.png", 2, 2, 36, ["orsy", "orsy_fix", "neih", "neih_idea"], "")
    )
    manifest["portraits"].update(
        slice_grid_portraits("cast/portrait_sajani.png", 2, 2, 40, ["sajani", "sajani_tilt", "sajani_happy", "sajani_sleep"], "")
    )
    manifest["portraits"].update(
        slice_grid_portraits(
            "proofs/portraits_pets.png",
            3,
            1,
            18,
            ["tutuke", "mew", "isis"],
            "",
        )
    )
    # portraits_pets is a single row of 3 tall cards; slice_grid with rows=1 uses full height.
    manifest["portraits"].update(
        slice_grid_portraits(
            "world/pets_rescue_portraits.png",
            3,
            2,
            32,
            ["chispita", "nube", "koda", "axolux", "noctis", "byte"],
            "",
        )
    )
    manifest["portraits"].update(
        slice_grid_portraits(
            "finale/portraits_ai_agents.png",
            2,
            2,
            36,
            ["sentinell", "ataraxia", "aura", "kaikei"],
            "",
        )
    )

    # --- Icons ---
    manifest["icons"].update(
        slice_icon_grid(
            "ui/ui_badges_items.png",
            4,
            3,
            [
                "badge_identity",
                "badge_psychologist",
                "badge_developer",
                "badge_philosophy",
                "badge_sos",
                "badge_justice",
                "badge_home",
                "badge_music",
                "badge_play",
                "badge_repair",
                "badge_design",
                "badge_pets",
            ],
            "icons",
        )
    )
    manifest["icons"].update(
        slice_icon_grid(
            "finale/items_pet_lures.png",
            4,
            3,
            [
                "item_bone",
                "item_laser",
                "item_yarn",
                "item_coffee",
                "item_dish",
                "item_journal",
                "item_controller",
                "item_vinyl",
                "item_arrow",
                "item_usb",
                "item_trophy",
                "item_crystal",
            ],
            "icons",
        )
    )

    # UI plates copied for React overlays.
    for rel, name in [
        ("ui/title_screen.png", "title_screen.png"),
        ("finale/ui_shigerugear.png", "shigerugear.png"),
        ("finale/ui_hugo_pc.png", "hugo_pc.png"),
    ]:
        im = Image.open(os.path.join(SRC, rel))
        dest = os.path.join(OUT, "ui", name)
        ensure(os.path.dirname(dest))
        im.save(dest)
        manifest["ui"][name] = os.path.relpath(dest, os.path.join(ROOT, "public"))

    with open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print("Wrote", os.path.join(OUT, "manifest.json"))


if __name__ == "__main__":
    main()
