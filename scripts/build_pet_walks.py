#!/usr/bin/env python3
"""Give every pet a readable walk cycle.

Mew, Isis, and Sajani shipped as one still pose per direction, so they slid.
Chispita, Nube, and Byte only swapped a sit pose for one stand pose.
Koda, Axolux, and Noctis had a single step. Each walk frame lifts and
plants paws, and side views also swing the tail. Ear tips tick on the step.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SHEETS = ROOT / "public/assets/sprites_clean"
MANIFEST = SHEETS / "sprites_clean_manifest.json"
DIRS = ("down", "up", "left", "right")
# Pets whose committed sheet is a single idle pose per direction.
STILL_PETS = ("mew", "isis", "sajani")
# Sit while idle; the second frame of each direction is the standing pose.
SIT_PETS = ("chispita", "nube", "byte")
# Already standing; idle is frame 0 of each pair, and a second step is added.
STEP_PETS = ("koda", "axolux", "noctis")
# These rescue sheets store the right-facing pair before the left-facing pair.
SIDE_SWAPPED = {"koda", "noctis", "byte"}


def source_pair_index(name: str, direction_index: int) -> int:
    if name in SIDE_SWAPPED and direction_index >= 2:
        return 5 - direction_index
    return direction_index


def git_sheet(name: str) -> Image.Image:
    blob = subprocess.check_output(
        ["git", "show", f"HEAD:public/assets/sprites_clean/{name}_sheet.png"],
        cwd=ROOT,
    )
    path = Path("/tmp") / f"{name}_walk_src.png"
    path.write_bytes(blob)
    return Image.open(path).convert("RGBA")


def spans_at(im: Image.Image, y: int) -> list[tuple[int, int]]:
    px = im.load()
    spans: list[tuple[int, int]] = []
    start: int | None = None
    for x in range(im.width):
        on = px[x, y][3] > 20
        if on and start is None:
            start = x
        elif not on and start is not None:
            spans.append((start, x - 1))
            start = None
    if start is not None:
        spans.append((start, im.width - 1))
    return [span for span in spans if span[1] - span[0] >= 1]


def baseline(im: Image.Image) -> int:
    px = im.load()
    return max(y for y in range(im.height) for x in range(im.width) if px[x, y][3] > 20)


def paw_spans(im: Image.Image) -> tuple[int, list[tuple[int, int]]]:
    base = baseline(im)
    for y in range(base, max(0, base - 4), -1):
        spans = [span for span in spans_at(im, y) if span[1] - span[0] >= 2]
        if len(spans) >= 2:
            spans = sorted(sorted(spans, key=lambda span: span[1] - span[0], reverse=True)[:2])
            return base, spans
    wide = spans_at(im, max(0, base - 3)) or spans_at(im, base)
    left, right = wide[0][0], wide[-1][1]
    mid = (left + right) // 2
    return base, [(left, max(left, mid - 1)), (min(right, mid + 1), right)]


def bbox(im: Image.Image) -> tuple[int, int, int, int]:
    px = im.load()
    xs: list[int] = []
    ys: list[int] = []
    for y in range(im.height):
        for x in range(im.width):
            if px[x, y][3] > 20:
                xs.append(x)
                ys.append(y)
    return min(xs), min(ys), max(xs), max(ys)


def cut_leg(im: Image.Image, span: tuple[int, int], base: int, top: int) -> list[tuple[int, int, tuple[int, int, int, int]]]:
    px = im.load()
    x0, x1 = max(0, span[0] - 1), min(im.width - 1, span[1] + 1)
    cells: list[tuple[int, int, tuple[int, int, int, int]]] = []
    for y in range(top, min(im.height, base + 1)):
        for x in range(x0, x1 + 1):
            if px[x, y][3] > 20:
                cells.append((x, y, px[x, y]))
                px[x, y] = (0, 0, 0, 0)
    return cells


def paste(im: Image.Image, cells: list[tuple[int, int, tuple[int, int, int, int]]], dx: int, dy: int) -> None:
    px = im.load()
    for x, y, color in cells:
        nx, ny = x + dx, y + dy
        if 0 <= nx < im.width and 0 <= ny < im.height:
            px[nx, ny] = color


def connect(
    im: Image.Image,
    cells: list[tuple[int, int, tuple[int, int, int, int]]],
    dx: int,
    dy: int,
    anchor_y: int,
) -> None:
    if not cells:
        return
    px = im.load()
    top = min(y for _, y, _ in cells)
    tops = [(x + dx, color) for x, y, color in cells if y == top]
    y = top + dy - 1
    while y >= anchor_y:
        for x, color in tops:
            if 0 <= x < im.width and 0 <= y < im.height and px[x, y][3] <= 20:
                px[x, y] = color
        y -= 1


def shift_loose(im: Image.Image, pred, dx: int, dy: int) -> None:
    px = im.load()
    held = [
        (x, y, px[x, y])
        for y in range(im.height)
        for x in range(im.width)
        if px[x, y][3] > 20 and pred(x, y)
    ]
    for x, y, _color in held:
        px[x, y] = (0, 0, 0, 0)
    for x, y, color in held:
        nx, ny = x + dx, y + dy
        if 0 <= nx < im.width and 0 <= ny < im.height and px[nx, ny][3] <= 20:
            px[nx, ny] = color
        else:
            px[x, y] = color


def walk_frame(idle: Image.Image, direction: str, step: int) -> Image.Image:
    base, spans = paw_spans(idle)
    frame = idle.copy()
    if len(spans) < 2:
        return frame
    top = max(0, base - 8)
    legs = [cut_leg(frame, span, base, top) for span in spans]
    if direction in ("down", "up"):
        planted = 0 if step == 1 else 1
        for index, cells in enumerate(legs):
            if index == planted:
                dx, dy = ((-1, 0) if index == 0 else (1, 0))
            else:
                dx, dy = ((-2, -3) if index == 0 else (2, -3))
            paste(frame, cells, dx, dy)
            if dy < 0:
                connect(frame, cells, dx, dy, top)
        if direction == "up":
            x0, _y0, x1, y1 = bbox(idle)
            mid = (x0 + x1) // 2
            shift_loose(frame, lambda x, y: abs(x - mid) <= 3 and y1 - 16 <= y <= y1 - 8, -2 if step == 1 else 2, 0)
    else:
        facing = 1 if direction == "right" else -1
        back, front = (0, 1) if direction == "right" else (1, 0)
        if step == 1:
            moves = {front: (facing * 4, -2), back: (-facing * 3, 0)}
        else:
            moves = {front: (-facing * 2, 0), back: (facing * 3, -3)}
        for index, cells in enumerate(legs):
            dx, dy = moves[index]
            paste(frame, cells, dx, dy)
            connect(frame, cells, dx, dy, top)
        x0, y0, x1, _y1 = bbox(idle)
        if direction == "right":
            shift_loose(
                frame,
                lambda x, y: x <= x0 + 5 and y0 + 4 <= y <= base - 12,
                -1 if step == 1 else 1,
                -2 if step == 1 else 1,
            )
        else:
            shift_loose(
                frame,
                lambda x, y: x >= x1 - 5 and y0 + 4 <= y <= base - 12,
                1 if step == 1 else -1,
                -2 if step == 1 else 1,
            )
    _x0, y0, _x1, _y1 = bbox(idle)
    if step == 1:
        flicked = frame.copy()
        shift_loose(flicked, lambda _x, y: y <= y0 + 1, 0, -1)
        if speck_pixels(flicked) <= speck_pixels(frame):
            frame = flicked
    return frame


def opaque_count(im: Image.Image) -> int:
    px = im.load()
    return sum(1 for y in range(im.height) for x in range(im.width) if px[x, y][3] > 20)


def speck_pixels(im: Image.Image) -> int:
    """Count pixels in tiny detached specks, ignoring a lifted paw or ear."""
    px = im.load()
    seen = [[False] * im.width for _ in range(im.height)]
    specks = 0
    sizes: list[int] = []
    for y in range(im.height):
        for x in range(im.width):
            if seen[y][x] or px[x, y][3] <= 20:
                continue
            stack = [(x, y)]
            seen[y][x] = True
            size = 0
            while stack:
                cx, cy = stack.pop()
                size += 1
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < im.width and 0 <= ny < im.height and not seen[ny][nx] and px[nx, ny][3] > 20:
                        seen[ny][nx] = True
                        stack.append((nx, ny))
            sizes.append(size)
    if not sizes:
        return 0
    main = max(sizes)
    return sum(size for size in sizes if size != main and size <= 3)


def stray_pixels(im: Image.Image) -> int:
    px = im.load()
    seen = [[False] * im.width for _ in range(im.height)]
    sizes: list[int] = []
    for y in range(im.height):
        for x in range(im.width):
            if seen[y][x] or px[x, y][3] <= 20:
                continue
            stack = [(x, y)]
            seen[y][x] = True
            size = 0
            while stack:
                cx, cy = stack.pop()
                size += 1
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < im.width and 0 <= ny < im.height and not seen[ny][nx] and px[nx, ny][3] > 20:
                        seen[ny][nx] = True
                        stack.append((nx, ny))
            sizes.append(size)
    if not sizes:
        return 0
    sizes.sort(reverse=True)
    return sum(sizes[1:])


def foot_clusters(im: Image.Image) -> int:
    """Count separate foot blobs on the lowest rows. A torn step splits or drops one."""
    px = im.load()
    base = baseline(im)
    seen = [[False] * im.width for _ in range(im.height)]
    clusters = 0
    for y in range(max(0, base - 3), base + 1):
        for x in range(im.width):
            if seen[y][x] or px[x, y][3] <= 20:
                continue
            stack = [(x, y)]
            seen[y][x] = True
            size = 0
            while stack:
                cx, cy = stack.pop()
                size += 1
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < im.width and max(0, base - 3) <= ny <= base and not seen[ny][nx] and px[nx, ny][3] > 20:
                        seen[ny][nx] = True
                        stack.append((nx, ny))
            if size >= 3:
                clusters += 1
    return clusters


def changed_pixels(source: Image.Image, frame: Image.Image) -> int:
    src = source.load()
    dst = frame.load()
    changed = 0
    for y in range(frame.height):
        for x in range(frame.width):
            if src[x, y] != dst[x, y]:
                changed += 1
    return changed


def frame_intact(source: Image.Image, frame: Image.Image) -> bool:
    """Reject a generated step that tore the tail or dropped the feet."""
    before = opaque_count(source)
    after = opaque_count(frame)
    if before == 0 or after < before * 0.88 or after > before * 1.12:
        return False
    if speck_pixels(frame) > 4:
        return False
    src = source.load()
    dst = frame.load()
    for y in range(frame.height):
        for x in range(frame.width):
            if dst[x, y][3] <= 20:
                continue
            near = False
            for oy in range(-6, 7):
                for ox in range(-6, 7):
                    sx, sy = x + ox, y + oy
                    if 0 <= sx < source.width and 0 <= sy < source.height and src[sx, sy][3] > 20:
                        near = True
                        break
                if near:
                    break
            if not near:
                return False
    return True


def koda_side_opposite(idle: Image.Image, direction: str) -> Image.Image:
    """Shift Koda's planted feet the other way. The tail stays put."""
    frame = idle.copy()
    src = idle.load()
    px = frame.load()
    if direction == "right":
        box = (16, 50, 33, 56)
        dx = -3
    else:
        box = (30, 50, 47, 56)
        dx = 3
    dy = -2
    held: list[tuple[int, int, tuple[int, int, int, int]]] = []
    x0, y0, x1, y1 = box
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            color = src[x, y]
            if color[3] <= 20:
                continue
            red, green, blue, _alpha = color
            # Cyan tail feathers dip into the foot box. Leave them.
            if blue > red + 30 and green > 70 and blue > 90:
                continue
            held.append((x, y, color))
            px[x, y] = (0, 0, 0, 0)
    for x, y, color in held:
        nx, ny = x + dx, y + dy
        if 0 <= nx < 64 and 0 <= ny < 64:
            px[nx, ny] = color
    for x, y, color in held:
        nx, ny = x + dx, y + dy
        yy = ny - 1
        guard = 0
        while yy >= 48 and 0 <= nx < 64 and px[nx, yy][3] <= 20 and guard < 5:
            px[nx, yy] = color
            yy -= 1
            guard += 1
    return frame


def noctis_side_opposite(idle: Image.Image, direction: str) -> Image.Image:
    """Lift and shift Noctis's yellow feet the other way from the authored step."""
    frame = idle.copy()
    src = idle.load()
    px = frame.load()
    dx = -3 if direction == "right" else 3
    dy = -2
    feet: set[tuple[int, int]] = set()
    for y in range(52, 60):
        for x in range(64):
            color = src[x, y]
            if color[3] <= 20:
                continue
            red, green, blue, _alpha = color
            if red > 120 and green > 55 and blue < 150:
                feet.add((x, y))
    extra: set[tuple[int, int]] = set()
    for x, y in feet:
        for oy in (-1, 0, 1):
            for ox in (-1, 0, 1):
                nx, ny = x + ox, y + oy
                if not (0 <= nx < 64 and 52 <= ny <= 59) or (nx, ny) in feet:
                    continue
                color = src[nx, ny]
                if color[3] > 20 and color[0] < 70 and color[1] < 60 and color[2] < 70:
                    extra.add((nx, ny))
    held = [(x, y, src[x, y]) for x, y in feet | extra]
    for x, y, _color in held:
        px[x, y] = (0, 0, 0, 0)
    for x, y, color in held:
        nx, ny = x + dx, y + dy
        if 0 <= nx < 64 and 0 <= ny < 64:
            px[nx, ny] = color
    for x, y, color in held:
        nx, ny = x + dx, y + dy
        yy = ny - 1
        guard = 0
        while yy >= 50 and 0 <= nx < 64 and px[nx, yy][3] <= 20 and guard < 4:
            px[nx, yy] = color
            yy -= 1
            guard += 1
    return frame


def frame_at(sheet: Image.Image, index: int) -> Image.Image:
    return sheet.crop((index * 64, 0, index * 64 + 64, 64))


def write_sheet(name: str, frames: list[Image.Image]) -> None:
    sheet = Image.new("RGBA", (64 * len(frames), 64), (0, 0, 0, 0))
    for index, frame in enumerate(frames):
        sheet.paste(frame, (index * 64, 0))
    sheet.save(SHEETS / f"{name}_sheet.png")


def rebuild_still(name: str) -> tuple[dict[str, list[int]], dict[str, list[int]]]:
    src = git_sheet(name)
    if src.size != (256, 64):
        raise SystemExit(f"{name} source sheet is {src.size}, expected 256x64")
    frames: list[Image.Image] = []
    idle_map: dict[str, list[int]] = {}
    walk_map: dict[str, list[int]] = {}
    for direction_index, direction in enumerate(DIRS):
        idle = frame_at(src, direction_index)
        start = len(frames)
        step_a = walk_frame(idle, direction, 1)
        step_b = walk_frame(idle, direction, 2)
        if not frame_intact(idle, step_a) or not frame_intact(idle, step_b):
            raise SystemExit(f"{name} {direction} walk frame tore the sprite")
        frames.extend([idle, step_a, step_b])
        idle_map[direction] = [start]
        walk_map[direction] = [start, start + 1, start + 2]
    write_sheet(name, frames)
    return idle_map, walk_map


def rebuild_sit(name: str) -> tuple[dict[str, list[int]], dict[str, list[int]]]:
    src = Image.open(SHEETS / f"{name}_sheet.png").convert("RGBA")
    if src.size[0] not in (512, 768):
        raise SystemExit(f"{name} sheet is {src.size}")
    # Current sheets are sit/stand pairs. If a previous run already wrote 12 frames, use git.
    if src.size[0] != 512:
        blob = subprocess.check_output(
            ["git", "show", f"HEAD:public/assets/sprites_clean/{name}_sheet.png"],
            cwd=ROOT,
        )
        path = Path("/tmp") / f"{name}_walk_src.png"
        path.write_bytes(blob)
        src = Image.open(path).convert("RGBA")
    frames: list[Image.Image] = []
    idle_map: dict[str, list[int]] = {}
    walk_map: dict[str, list[int]] = {}
    for direction_index, direction in enumerate(DIRS):
        pair = source_pair_index(name, direction_index)
        sit = frame_at(src, pair * 2)
        stand = frame_at(src, pair * 2 + 1)
        start = len(frames)
        step_a = walk_frame(stand, direction, 1)
        step_b = walk_frame(stand, direction, 2)
        if not frame_intact(stand, step_a):
            step_a = stand
        if not frame_intact(stand, step_b):
            step_b = stand
        frames.extend([sit, step_a, step_b])
        idle_map[direction] = [start]
        walk_map[direction] = [start + 1, start + 2]
    write_sheet(name, frames)
    return idle_map, walk_map


def rebuild_step(name: str) -> tuple[dict[str, list[int]], dict[str, list[int]]]:
    src_path = SHEETS / f"{name}_sheet.png"
    src = Image.open(src_path).convert("RGBA")
    if src.size[0] != 512:
        blob = subprocess.check_output(
            ["git", "show", f"HEAD:public/assets/sprites_clean/{name}_sheet.png"],
            cwd=ROOT,
        )
        path = Path("/tmp") / f"{name}_walk_src.png"
        path.write_bytes(blob)
        src = Image.open(path).convert("RGBA")
    frames: list[Image.Image] = []
    idle_map: dict[str, list[int]] = {}
    walk_map: dict[str, list[int]] = {}
    for direction_index, direction in enumerate(DIRS):
        pair = source_pair_index(name, direction_index)
        idle = frame_at(src, pair * 2)
        authored = frame_at(src, pair * 2 + 1)
        start = len(frames)
        opposite = walk_frame(idle, direction, 2)
        # Side views put the tail on the baseline, so a generated paw shift tears the feet.
        # These opposites move only the feet and keep the tail attached.
        if name == "koda" and direction in ("left", "right"):
            opposite = koda_side_opposite(idle, direction)
        elif name == "noctis" and direction in ("left", "right"):
            opposite = noctis_side_opposite(idle, direction)
        # Axolux's rear tail hangs below the feet, so a generated step tears it.
        # The authored rear step already lifts a foot and swings the tail.
        if name == "axolux" and direction == "up":
            opposite = idle
        # Keep the authored step. Add the opposite plant only when the feet stay attached
        # and the new pose is actually a different step. A near-copy or a torn foot
        # makes the bird look like it is sliding, so those directions hop on two frames.
        handmade = (name == "koda" and direction in ("left", "right")) or (
            name == "noctis" and direction in ("left", "right")
        )
        opposite_ok = opposite is not idle and frame_intact(idle, opposite)
        if handmade:
            opposite_ok = opposite_ok and frame_intact(authored, opposite)
        if opposite_ok:
            frames.extend([idle, authored, opposite])
            walk_map[direction] = [start, start + 1, start + 2]
        else:
            frames.extend([idle, authored, idle])
            walk_map[direction] = [start, start + 1]
        idle_map[direction] = [start]
    write_sheet(name, frames)
    return idle_map, walk_map


def main() -> None:
    manifest = json.loads(MANIFEST.read_text())
    only_step = len(sys.argv) > 1 and sys.argv[1] == "step"
    jobs = (
        [(name, rebuild_still) for name in STILL_PETS]
        + [(name, rebuild_sit) for name in SIT_PETS]
        + [(name, rebuild_step) for name in STEP_PETS]
    )
    if only_step:
        jobs = [(name, rebuild_step) for name in STEP_PETS]
    elif len(sys.argv) > 1:
        wanted = set(sys.argv[1:])
        jobs = [(name, builder) for name, builder in jobs if name in wanted]
    for name, builder in jobs:
        idle_map, walk_map = builder(name)
        entry = manifest["characters"][name]
        entry["frame_count"] = 12
        entry["frames"] = {direction: idle_map[direction] for direction in DIRS}
        entry["walk"] = walk_map
        entry["frame_details"] = [
            {"index": index, "dir": direction, "pose": "idle"}
            for direction, indices in idle_map.items()
            for index in indices
        ] + [
            {"index": index, "dir": direction, "pose": "walk"}
            for direction, indices in walk_map.items()
            for index in indices
            if index not in idle_map[direction]
        ]
        print(name, "walk", walk_map)
    MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
