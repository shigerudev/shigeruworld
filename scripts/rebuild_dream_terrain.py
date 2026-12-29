#!/usr/bin/env python3
"""Surgical Mundo Onírico collision patch.

Starts from the known-good c3b93ef dream mask, then:
  - blocks open pond water (east + west) from the base art
  - opens body-wide stepping-stone crossings connected at both banks
  - lightly blocks cliff-rim / hanging-plant edges on the east plateau
  - keeps non-pond cells unchanged so paths/fountain/brain stay reachable

Also writes after-* overlays and a noctis spot suggestion.
"""

from __future__ import annotations

import base64
import re
import subprocess
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "public/__cursor/assets/scenes/06_dreamworld/base/dreamworld_base_clean.png"
MAP = ROOT / "public/assets/maps/map_dreamworld.png"
TERRAIN_TS = ROOT / "src/game/terrain.ts"
OUT_DIR = Path("/cursor/stores/self/dream-collisions")
CELL = 4
HALF_W = 12
HALF_H = 14

# East stepping stones (map px), N/NW bank → SE plateau. Centers sit on the art disks.
EAST_STONES = [
    (1178, 552),
    (1198, 574),
    (1220, 600),
    (1240, 622),
]
# Soft bank ramps where stones meet grass/path.
EAST_BANKS = [
    # NW bank: keep the approach from the stone path onto the first stepping stone.
    (1120, 535),
    (1135, 538),
    (1150, 542),
    (1162, 540),
    (1168, 555),
    (1178, 552),
    # SE bank onto plateau + Noctis floor.
    (1235, 640),
    (1228, 620),
    (1220, 640),
    (1220, 655),
    (1210, 670),
    (1205, 655),
    (1200, 685),
    (1200, 660),
    (1190, 675),
    (1215, 680),
    (1185, 700),
    (1205, 698),
    (1225, 710),
]

# West pond crossing toward axolux bank (mirror of east).
WEST_STONES = [
    (310, 575),
    (288, 565),
    (266, 558),
    (244, 555),
    (222, 558),
]
WEST_BANKS = [(330, 585), (315, 575), (280, 560), (250, 555), (220, 555), (205, 555), (190, 565), (165, 545)]


def dilate(mask: np.ndarray, iters: int = 1) -> np.ndarray:
    m = mask.copy()
    for _ in range(iters):
        pad = np.pad(m, 1, constant_values=False)
        m = (
            m
            | pad[:-2, 1:-1]
            | pad[2:, 1:-1]
            | pad[1:-1, :-2]
            | pad[1:-1, 2:]
            | pad[:-2, :-2]
            | pad[:-2, 2:]
            | pad[2:, :-2]
            | pad[2:, 2:]
        )
    return m


def paint_disk(mask: np.ndarray, cx: int, cy: int, radius: int, value: bool = True) -> None:
    h, w = mask.shape
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            if dx * dx + dy * dy > radius * radius:
                continue
            x, y = cx + dx, cy + dy
            if 0 <= x < w and 0 <= y < h:
                mask[y, x] = value


def paint_capsule(mask: np.ndarray, points: list[tuple[int, int]], radius: int, value: bool = True) -> None:
    for i in range(len(points) - 1):
        x0, y0 = points[i]
        x1, y1 = points[i + 1]
        steps = max(abs(x1 - x0), abs(y1 - y0), 1)
        for s in range(steps + 1):
            t = s / steps
            paint_disk(
                mask,
                int(round(x0 + (x1 - x0) * t)),
                int(round(y0 + (y1 - y0) * t)),
                radius,
                value,
            )


def load_orig_blocked(h: int, w: int) -> np.ndarray:
    text = subprocess.check_output(["git", "show", "c3b93ef:src/game/terrain.ts"], text=True)
    m = re.search(r'dream: \{ cell: (\d+), cols: (\d+), rows: (\d+), bits: "([^"]+)"', text)
    if not m:
        raise SystemExit("could not parse original dream terrain")
    cell, cols, rows = int(m.group(1)), int(m.group(2)), int(m.group(3))
    raw = base64.b64decode(m.group(4))
    blocked = np.zeros((rows, cols), dtype=np.uint8)
    for i in range(cols * rows):
        blocked[i // cols, i % cols] = (raw[i >> 3] >> (i & 7)) & 1
    # Expand to pixel mask (blocked=True means non-walkable).
    pix = np.repeat(np.repeat(blocked.astype(bool), cell, 1), cell, 0)
    return pix[:h, :w]


def pond_water_color(arr: np.ndarray) -> np.ndarray:
    """Tight open-water color detector (must be AND-ed with a pond bowl polygon)."""
    rgb = arr[:, :, :3].astype(np.float32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    bright = (r + g + b) / 3
    void = (bright < 28) & (b < 45)
    deep = (b > 55) & (b > r + 18) & (bright < 85) & (r < 80) & (~void)
    # Mid-tone pond water Hugo stood on (right of lily).
    mid = (b > 90) & (b > r + 22) & (b >= g - 5) & (bright < 120) & (r < 100) & (g < 110) & (~void)
    return dilate(deep | mid, 1)


def polygon_mask(h: int, w: int, poly: list[tuple[int, int]], expand: int = 0) -> np.ndarray:
    img = Image.new("L", (w, h), 0)
    ImageDraw.Draw(img).polygon(poly, fill=1)
    mask = np.array(img).astype(bool)
    if expand <= 0:
        return mask
    out = mask.copy()
    pad = np.pad(mask, expand, constant_values=False)
    for dy in range(-expand, expand + 1):
        for dx in range(-expand, expand + 1):
            out |= pad[expand + dy : expand + dy + h, expand + dx : expand + dx + w]
    return out


def rim_hang(arr: np.ndarray) -> np.ndarray:
    rgb = arr[:, :, :3].astype(np.float32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    bright = (r + g + b) / 3
    void = (bright < 28) & (b < 45)
    near_void = dilate(void, 4)
    hang = (~void) & near_void & (r > 90) & (g < r * 0.72) & (bright < 160)
    rim_dark = (~void) & near_void & (bright < 55)
    return hang | rim_dark


# East pond bowl — stays below the north path and inside the shoreline.
EAST_POND_POLY = [
    (1028, 575),
    (1045, 555),
    (1075, 545),
    (1110, 542),
    (1145, 548),
    (1170, 558),
    (1195, 572),
    (1215, 590),
    (1235, 610),
    (1250, 635),
    (1255, 655),
    (1245, 670),
    (1225, 675),
    (1195, 670),
    (1160, 675),
    (1120, 670),
    (1085, 655),
    (1055, 635),
    (1035, 610),
]

WEST_POND_POLY = [
    (150, 575),
    (175, 555),
    (210, 545),
    (250, 542),
    (290, 548),
    (325, 560),
    (345, 580),
    (350, 615),
    (340, 650),
    (310, 670),
    (260, 675),
    (210, 665),
    (170, 640),
    (150, 610),
]


def encode_bits(blocked: np.ndarray) -> str:
    rows, cols = blocked.shape
    total = rows * cols
    raw = bytearray((total + 7) // 8)
    flat = blocked.reshape(-1)
    for i, bit in enumerate(flat):
        if bit:
            raw[i >> 3] |= 1 << (i & 7)
    return base64.b64encode(bytes(raw)).decode("ascii")


def body_blocked_pix(walk: np.ndarray, mx: float, my: float) -> bool:
    h, w = walk.shape
    if mx < HALF_W + 3 or my < HALF_H + 3 or mx > w - HALF_W - 3 or my > h - 3:
        return True
    left = int(mx - HALF_W)
    right = int(mx + HALF_W - 1)
    top = int(my - HALF_H)
    bottom = int(my - 1)
    if left < 0 or top < 0 or right >= w or bottom >= h:
        return True
    return not walk[top : bottom + 1, left : right + 1].all()


def body_blocked_cells(blocked: np.ndarray, mx: float, my: float) -> bool:
    rows, cols = blocked.shape
    left = int((mx - HALF_W) / CELL)
    right = int((mx + HALF_W - 1) / CELL)
    top = int((my - HALF_H) / CELL)
    bottom = int((my - 1) / CELL)
    for gy in range(top, bottom + 1):
        for gx in range(left, right + 1):
            if gx < 0 or gy < 0 or gx >= cols or gy >= rows or blocked[gy, gx]:
                return True
    return False


def reachable_cells(blocked: np.ndarray, start: tuple[int, int]) -> set[tuple[int, int]]:
    q = deque([start])
    seen = {start}
    while q:
        x, y = q.popleft()
        for dx, dy in ((4, 0), (-4, 0), (0, 4), (0, -4)):
            nx, ny = x + dx, y + dy
            if (nx, ny) in seen:
                continue
            if body_blocked_cells(blocked, nx, ny):
                continue
            seen.add((nx, ny))
            q.append((nx, ny))
    return seen


def load_dream_solids() -> list[tuple[float, float, float, float]]:
    """Parse dream placement solids from sceneCatalog (map space)."""
    text = (ROOT / "src/game/sceneCatalog.ts").read_text()
    # Prefer the dream scene object (baseKey), not the texture catalog entry.
    i = text.find('"baseKey": "scene_06_dreamworld_base_dreamworld_base_clean_png"')
    if i < 0:
        i = text.find('"id": "water_pond_left"')
    j = text.find('\n  "rave": {', i + 1)
    if j < 0:
        j = text.find('"rave": {', i + 1)
    block = text[i:j]
    solids: list[tuple[float, float, float, float]] = []
    for m in re.finditer(
        r'"solids"\s*:\s*\[(.*?)\]',
        block,
        flags=re.S,
    ):
        chunk = m.group(1)
        for s in re.finditer(
            r'"x"\s*:\s*([-\d.]+)\s*,\s*"y"\s*:\s*([-\d.]+)\s*,\s*"w"\s*:\s*([-\d.]+)\s*,\s*"h"\s*:\s*([-\d.]+)',
            chunk,
        ):
            solids.append(tuple(map(float, s.groups())))  # type: ignore[arg-type]
    return solids


def hits_solid(solids: list[tuple[float, float, float, float]], mx: float, my: float) -> bool:
    left = mx - HALF_W
    right = mx + HALF_W
    top = my - HALF_H
    bottom = my
    for sx, sy, sw, sh in solids:
        if left < sx + sw and right > sx and top < sy + sh and bottom > sy:
            return True
    return False


def reachable_with_solids(
    blocked: np.ndarray,
    solids: list[tuple[float, float, float, float]],
    start: tuple[int, int],
) -> set[tuple[int, int]]:
    q = deque([start])
    seen = {start}
    while q:
        x, y = q.popleft()
        for dx, dy in ((4, 0), (-4, 0), (0, 4), (0, -4)):
            nx, ny = x + dx, y + dy
            if (nx, ny) in seen:
                continue
            if body_blocked_cells(blocked, nx, ny):
                continue
            if hits_solid(solids, nx, ny):
                continue
            seen.add((nx, ny))
            q.append((nx, ny))
    return seen


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    base = np.array(Image.open(BASE).convert("RGBA"))
    h, w = base.shape[:2]
    orig_walk = ~load_orig_blocked(h, w)  # True = walkable
    walk = orig_walk.copy()

    water_color = pond_water_color(base)
    rim = rim_hang(base)
    east_bowl = polygon_mask(h, w, EAST_POND_POLY, expand=3)
    west_bowl = polygon_mask(h, w, WEST_POND_POLY, expand=3)
    water = (east_bowl | west_bowl) & water_color

    # East plateau cliff rim only (south hanging plants + far-east void edge).
    # Do NOT paint the open plateau floor around the bench.
    east_rim_roi = np.zeros((h, w), dtype=bool)
    east_rim_roi[755:940, 1080:1500] = True
    east_rim_roi[640:940, 1340:1530] = True
    # Old Noctis perch on the SE rim / hanging plants.
    for cx, cy, rad in ((1318, 738, 28), (1295, 750, 24), (1340, 720, 22), (1360, 700, 20)):
        paint_disk(east_rim_roi, cx, cy, rad, True)

    # Block open water in pond bowls only.
    walk[water] = False

    # Open stepping-stone crossings (player-body width).
    bridges = np.zeros((h, w), dtype=bool)
    paint_capsule(bridges, EAST_STONES, 15, True)
    paint_capsule(bridges, WEST_STONES, 15, True)
    for cx, cy in EAST_BANKS + WEST_BANKS:
        paint_disk(bridges, cx, cy, 18, True)
    walk |= bridges

    # Re-assert void never walkable; light rim block on east plateau only.
    rgb = base[:, :, :3].astype(np.float32)
    bright = rgb.mean(2)
    void = (bright < 28) & (rgb[:, :, 2] < 45)
    walk &= ~void
    walk[east_rim_roi & rim] = False
    # Keep bridges even if a rim heuristic overlaps a bank ramp.
    walk |= bridges & ~void

    # Preserve original walkable floor outside pond bowls / SE rim (path regressions).
    preserve = orig_walk & ~water & ~(east_rim_roi & rim) & ~void
    walk |= preserve
    walk |= bridges & ~void

    # Downsample to cells: blocked if mostly non-walkable.
    cols, rows = w // CELL, h // CELL
    blocked = np.ones((rows, cols), dtype=np.uint8)
    for gy in range(rows):
        for gx in range(cols):
            patch = walk[gy * CELL : (gy + 1) * CELL, gx * CELL : (gx + 1) * CELL]
            # Prefer walkable when a cell straddles a bridge edge so body-wide
            # corridors survive encoding.
            if patch.mean() >= 0.45:
                blocked[gy, gx] = 0

    # Force bridge cells open after encode (belt-and-suspenders).
    for points, rad in ((EAST_STONES, 15), (WEST_STONES, 15)):
        tmp = np.zeros((h, w), dtype=bool)
        paint_capsule(tmp, points, rad, True)
        for cy, cx in zip(*np.where(tmp)):
            blocked[cy // CELL, cx // CELL] = 0
    for cx, cy in EAST_BANKS + WEST_BANKS:
        for dy in range(-16, 17):
            for dx in range(-16, 17):
                if dx * dx + dy * dy > 16 * 16:
                    continue
                x, y = cx + dx, cy + dy
                if 0 <= x < w and 0 <= y < h:
                    blocked[y // CELL, x // CELL] = 0

    # Force water cells blocked (except bridge).
    bridge_cells = np.zeros((rows, cols), dtype=bool)
    for gy in range(rows):
        for gx in range(cols):
            if blocked[gy, gx] == 0:
                # mark later
                pass
    tmp = np.zeros((h, w), dtype=bool)
    paint_capsule(tmp, EAST_STONES, 15, True)
    paint_capsule(tmp, WEST_STONES, 15, True)
    for cx, cy in EAST_BANKS + WEST_BANKS:
        paint_disk(tmp, cx, cy, 16, True)
    for gy in range(rows):
        for gx in range(cols):
            y0, x0 = gy * CELL, gx * CELL
            patch_water = water[y0 : y0 + CELL, x0 : x0 + CELL]
            patch_bridge = tmp[y0 : y0 + CELL, x0 : x0 + CELL]
            if patch_water.mean() >= 0.35 and patch_bridge.mean() < 0.2:
                blocked[gy, gx] = 1

    # Bridges / banks always win after water forcing.
    paint_capsule(tmp, EAST_STONES, 15, True)
    paint_capsule(tmp, WEST_STONES, 15, True)
    for cx, cy in EAST_BANKS + WEST_BANKS:
        paint_disk(tmp, cx, cy, 18, True)
    for cy, cx in zip(*np.where(tmp)):
        blocked[cy // CELL, cx // CELL] = 0

    solids = load_dream_solids()
    # Shrink oversize fountain / crystal footprints for reachability analysis only
    # (catalog is patched separately). Here use catalog as-is first.
    reach = reachable_with_solids(blocked, solids, (768, 790))
    print("reachable body+solids samples", len(reach))

    pois = {
        "spawn": (768, 790),
        "portal": (768, 900),
        "fountain": (760, 640),
        "axolux": (133, 533),
        "byte": (1067, 533),
        "shrine": (404, 490),
        "stone_mid": (1198, 574),
        "plateau": (1205, 698),
        "water_open": (1080, 600),
        "old_noctis": (1318, 738),
        "hugo_water": (1060, 600),
        "hugo_lily": (1040, 590),
    }
    for name, (x, y) in pois.items():
        stand = not body_blocked_cells(blocked, x, y) and not hits_solid(solids, x, y)
        ok = any(abs(x - ax) <= 24 and abs(y - ay) <= 24 for ax, ay in reach)
        print(f"{name:12s} stand={stand} reach={ok}")

    # Choose Noctis on open east plateau floor, away from rim/props/water.
    preferred = (1205, 698)
    if (
        not body_blocked_cells(blocked, *preferred)
        and not hits_solid(solids, *preferred)
        and any(abs(preferred[0] - ax) <= 24 and abs(preferred[1] - ay) <= 24 for ax, ay in reach)
    ):
        noctis = preferred
    else:
        noctis_cands: list[tuple[float, int, int]] = []
        for ax, ay in reach:
            if ax < 1160 or ax > 1280 or ay < 670 or ay > 740:
                continue
            if water[min(h - 1, ay), min(w - 1, ax)] or void[min(h - 1, ay + 24), min(w - 1, ax)]:
                continue
            if hits_solid(solids, ax, ay):
                continue
            bright_v = float(base[ay, ax, :3].astype(np.float32).mean())
            if bright_v < 65:
                continue
            pen = abs(ax - 1205) * 0.15 + abs(ay - 698) * 0.25
            noctis_cands.append((bright_v - pen, ax, ay))
        noctis_cands.sort(reverse=True)
        if not noctis_cands:
            raise SystemExit("no noctis candidates on east plateau")
        noctis = (noctis_cands[0][1], noctis_cands[0][2])
    print("noctis ->", noctis, "stand", not body_blocked_cells(blocked, *noctis) and not hits_solid(solids, *noctis))

    bits = encode_bits(blocked)
    text = TERRAIN_TS.read_text()

    def _repl(match: re.Match[str]) -> str:
        return f'{match.group(1)}{CELL}{match.group(3)}{cols}{match.group(5)}{rows}{match.group(7)}{bits}{match.group(9)}'

    text2, n = re.subn(
        r'(dream: \{ cell: )(\d+)(, cols: )(\d+)(, rows: )(\d+)(, bits: ")([^"]+)(")',
        _repl,
        text,
        count=1,
    )
    if n != 1:
        raise SystemExit("failed to patch terrain.ts dream mask")
    TERRAIN_TS.write_text(text2)
    print("patched terrain.ts", cols, rows, "bits", len(bits))

    # Overlays from assembled map for readability.
    vis = np.array(Image.open(MAP).convert("RGBA")) if MAP.exists() else base.copy()
    walk_cells = np.repeat(np.repeat(blocked == 0, CELL, 1), CELL, 0)[:h, :w]

    def save_overlay(path: Path, title: str) -> None:
        out = vis.copy()
        wm = walk_cells
        out[wm, 1] = np.clip(out[wm, 1].astype(np.int16) * 0.55 + 120, 0, 255).astype(np.uint8)
        bad = (~wm) & (vis[:, :, :3].astype(np.float32).sum(2) / 3 > 40)
        out[bad, 0] = np.clip(out[bad, 0].astype(np.int16) * 0.45 + 160, 0, 255).astype(np.uint8)
        out[bad, 1] = np.clip(out[bad, 1].astype(np.int16) * 0.4 + 30, 0, 255).astype(np.uint8)
        # Highlight residual walkable water (should be near-zero).
        leak = water & wm
        out[leak, 0] = 0
        out[leak, 1] = 255
        out[leak, 2] = 255
        img = Image.fromarray(out)
        draw = ImageDraw.Draw(img)
        draw.text((12, 12), title, fill=(255, 255, 255, 255))
        for name, (x, y) in {**pois, "noctis": noctis}.items():
            draw.ellipse((x - 6, y - 6, x + 6, y + 6), outline=(255, 255, 255, 255), width=2)
            draw.text((x + 8, y - 8), name, fill=(255, 255, 255, 255))
        for x, y in EAST_STONES + WEST_STONES:
            draw.ellipse((x - 10, y - 10, x + 10, y + 10), outline=(0, 255, 0, 255), width=2)
        sx, sy = 768, 790
        draw.rectangle((sx - HALF_W, sy - HALF_H, sx + HALF_W, sy), outline=(255, 255, 0, 255), width=2)
        img.save(path)

    save_overlay(OUT_DIR / "after-full.png", "AFTER surgical dream collisions")
    for name, box in {
        "pond-east": (900, 480, 1400, 820),
        "fountain": (550, 380, 1000, 700),
        "noctis-plateau": (1050, 550, 1480, 900),
        "axolux-west": (50, 400, 350, 700),
        "brain-west": (200, 200, 550, 550),
        "spawn-portal": (500, 650, 1050, 1000),
    }.items():
        Image.open(OUT_DIR / "after-full.png").crop(box).save(OUT_DIR / f"after-{name}.png")

    (OUT_DIR / "noctis-spot.txt").write_text(f"{noctis[0]},{noctis[1]}\n")
    leak_n = int((water & walk_cells).sum())
    print("walkable water leak px", leak_n)
    print("overlays ->", OUT_DIR)


if __name__ == "__main__":
    main()
