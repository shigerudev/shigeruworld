#!/usr/bin/env python3
"""Build crisp multi-frame pixel-art spritesheets for world ambient animations."""

from __future__ import annotations

from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parents[1] / "public/assets/fx"
OUT.mkdir(parents=True, exist_ok=True)


def blank(w: int, h: int) -> Image.Image:
    return Image.new("RGBA", (w, h), (0, 0, 0, 0))


def put(im: Image.Image, x: int, y: int, color: tuple[int, int, int, int]) -> None:
    if 0 <= x < im.width and 0 <= y < im.height:
        im.putpixel((x, y), color)


def sheet(frames: list[Image.Image], name: str) -> None:
    w, h = frames[0].size
    out = Image.new("RGBA", (w * len(frames), h), (0, 0, 0, 0))
    for i, frame in enumerate(frames):
        out.paste(frame, (i * w, 0))
    out.save(OUT / name)
    print(name, out.size, "frames", len(frames), "cell", w, h)


def steam_frames() -> list[Image.Image]:
    frames = []
    for f in range(8):
        im = blank(14, 22)
        # Two curling wisps that rise and fade.
        for wisp, ox in enumerate((4, 8)):
            for i in range(10):
                y = 20 - ((i + f) % 12) * 2
                x = ox + ((i + f + wisp) % 3) - 1
                alpha = 210 - i * 16
                if 0 <= y < 22 and alpha > 30:
                    put(im, x, y, (236, 244, 255, alpha))
                    put(im, x + 1, y, (200, 220, 235, alpha // 2))
        frames.append(im)
    return frames


def fire_frames() -> list[Image.Image]:
    frames = []
    palette = [
        (255, 236, 120, 255),
        (255, 168, 42, 255),
        (232, 72, 28, 255),
        (255, 210, 70, 255),
    ]
    for f in range(6):
        im = blank(18, 16)
        heights = [6, 10, 8, 12, 7, 11]
        for x in range(3, 15):
            h = heights[(x + f) % len(heights)]
            for y in range(h):
                color = palette[min(3, y // 3)]
                put(im, x, 15 - y, color)
                if y > 2:
                    put(im, x, 14 - y, palette[(y + f) % 3])
        # Ember tips
        put(im, 6 + (f % 3), 15 - heights[f % 6] - 1, (255, 244, 180, 220))
        put(im, 11 - (f % 2), 4 + (f % 3), (255, 120, 40, 200))
        frames.append(im)
    return frames


def halo_frames() -> list[Image.Image]:
    frames = []
    for f in range(6):
        im = blank(28, 28)
        radius = 8 + (f % 3)
        cx = cy = 14
        for y in range(28):
            for x in range(28):
                d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
                if d <= radius:
                    alpha = int(max(0, 150 - d * 12) * (0.75 + 0.08 * (f % 3)))
                    put(im, x, y, (255, 214, 120, alpha))
                elif d <= radius + 2:
                    put(im, x, y, (255, 186, 70, 50))
        # Hot core
        for dx, dy in ((0, 0), (1, 0), (0, 1), (-1, 0), (0, -1)):
            put(im, cx + dx, cy + dy, (255, 244, 190, 230))
        frames.append(im)
    return frames


def moth_frames() -> list[Image.Image]:
    frames = []
    for f in range(4):
        im = blank(10, 8)
        wing = 1 if f % 2 == 0 else 0
        put(im, 4, 3, (255, 230, 150, 255))
        put(im, 5, 3, (255, 214, 110, 255))
        put(im, 3, 2 + wing, (255, 236, 180, 230))
        put(im, 6, 2 + wing, (255, 236, 180, 230))
        put(im, 2, 3 - wing, (255, 220, 140, 180))
        put(im, 7, 3 - wing, (255, 220, 140, 180))
        frames.append(im)
    return frames


def ripple_frames() -> list[Image.Image]:
    frames = []
    for f in range(6):
        im = blank(36, 16)
        for ring in range(3):
            rx = 6 + ring * 5 + (f % 3)
            cy = 8
            for x in range(36):
                dx = abs(x - 18)
                if abs(dx - rx) <= 1:
                    put(im, x, cy - 1 - ring % 2, (170, 240, 255, 180))
                    put(im, x, cy + 1, (90, 200, 230, 140))
        # Specular glints
        put(im, 10 + f, 6, (230, 255, 255, 220))
        put(im, 24 - f, 9, (180, 240, 255, 180))
        frames.append(im)
    return frames


def led_frames() -> list[Image.Image]:
    frames = []
    colors = [(70, 255, 140, 255), (60, 230, 255, 255), (255, 190, 50, 255), (40, 80, 70, 255)]
    for f in range(8):
        im = blank(8, 8)
        for i, x in enumerate((1, 3, 5)):
            color = colors[(f + i) % len(colors)]
            put(im, x, 3, color)
            put(im, x, 4, color)
            put(im, x + 1, 3, color)
        frames.append(im)
    return frames


def screen_frames(kind: str) -> list[Image.Image]:
    frames = []
    for f in range(6):
        im = blank(32, 24)
        if kind == "code":
            bg = (8, 28, 36, 150)
            ink = (90, 240, 255, 230)
            accent = (252, 238, 10, 230)
        elif kind == "design":
            bg = (28, 16, 48, 140)
            ink = (255, 80, 210, 220)
            accent = (255, 220, 70, 230)
        elif kind == "arcade":
            bg = (10, 8, 28, 120)
            ink = (80, 255, 210, 230)
            accent = (255, 70, 180, 230)
        elif kind == "tv":
            bg = (6, 18, 28, 90)
            ink = (120, 230, 255, 200)
            accent = (255, 255, 255, 160)
        else:
            bg = (12, 28, 18, 140)
            ink = (140, 230, 90, 230)
            accent = (220, 255, 160, 230)
        for y in range(24):
            for x in range(32):
                put(im, x, y, bg)
        # Scanlines
        for y in range(f % 2, 24, 2):
            for x in range(32):
                put(im, x, y, (0, 0, 0, 40))
        if kind == "code":
            for row in range(5):
                y = 3 + row * 4
                length = 8 + ((row * 3 + f) % 14)
                for x in range(2, 2 + length):
                    put(im, x, y, ink if row % 2 == 0 else accent)
            # Blinking cursor
            if f % 2 == 0:
                put(im, 3, 20, accent)
                put(im, 4, 20, accent)
        elif kind == "design":
            for i in range(6):
                x = 4 + ((i * 4 + f) % 22)
                y = 6 + ((i + f) % 10)
                put(im, x, y, ink)
                put(im, x + 1, y, accent)
            for x in range(3, 28):
                put(im, x, 18, ink)
        elif kind == "gb":
            # Tiny creature bobbing on the handheld screen.
            ox = 12 + (f % 3) - 1
            oy = 8 + (1 if f % 2 == 0 else 0)
            for dx, dy in ((0, 0), (1, 0), (2, 0), (0, 1), (2, 1), (1, 2)):
                put(im, ox + dx, oy + dy, ink)
            put(im, ox + 1, oy, accent)
        else:
            # Arcade / TV gameplay glints and a scrolling sprite.
            sx = 4 + (f * 3) % 20
            for dx in range(4):
                put(im, sx + dx, 10, ink)
                put(im, sx + dx, 11, accent)
            for i in range(4):
                put(im, 3 + i * 6, 4 + ((f + i) % 3), accent)
            for x in range(2, 30):
                if (x + f) % 4 == 0:
                    put(im, x, 18, ink)
        frames.append(im)
    return frames


def arrow_frames() -> list[Image.Image]:
    frames = []
    for f in range(4):
        im = blank(16, 16)
        color = (255, 70, 210, 255) if f % 2 == 0 else (80, 240, 255, 255)
        dim = (color[0], color[1], color[2], 90)
        # Up chevron
        for i, y in enumerate((11, 8, 5)):
            span = 1 + i
            for x in range(8 - span, 8 + span):
                put(im, x, y, color if f != 3 else dim)
        frames.append(im)
    return frames


def city_frames() -> list[Image.Image]:
    frames = []
    lights = [
        (18, 40), (34, 52), (52, 36), (70, 58), (88, 44), (110, 50),
        (128, 38), (150, 56), (172, 42), (196, 60), (214, 46), (236, 54),
        (28, 78), (64, 86), (102, 74), (146, 90), (188, 80), (226, 88),
        (46, 110), (92, 118), (140, 108), (184, 120), (220, 112),
    ]
    for f in range(6):
        im = blank(260, 150)
        for i, (x, y) in enumerate(lights):
            on = (i + f) % 3 != 0
            color = (255, 220, 90, 230) if on else (255, 220, 90, 40)
            if i % 5 == 0:
                color = (255, 70, 200, 230 if (f + i) % 2 == 0 else 70)
            elif i % 4 == 0:
                color = (70, 230, 255, 220 if on else 50)
            put(im, x, y, color)
            put(im, x + 1, y, color)
            put(im, x, y + 1, color)
        # Tiny traffic glint sliding along the street band.
        tx = 12 + (f * 18) % 230
        put(im, tx, 132, (255, 240, 180, 230))
        put(im, tx + 1, 132, (255, 80, 80, 200))
        # Star glints
        put(im, 40 + f * 7, 16, (255, 255, 255, 200 if f % 2 == 0 else 60))
        put(im, 180 - f * 5, 22, (200, 230, 255, 180))
        frames.append(im)
    return frames


def spark_frames() -> list[Image.Image]:
    frames = []
    for f in range(4):
        im = blank(8, 8)
        put(im, 3, 3, (255, 240, 160, 255))
        put(im, 4, 3, (255, 210, 80, 220))
        if f % 2 == 0:
            put(im, 3, 2, (255, 255, 220, 180))
            put(im, 2, 3, (255, 255, 220, 180))
        frames.append(im)
    return frames


def main() -> None:
    sheet(steam_frames(), "steam.png")
    sheet(fire_frames(), "fire.png")
    sheet(halo_frames(), "lamp_halo.png")
    sheet(moth_frames(), "moth.png")
    sheet(ripple_frames(), "ripple.png")
    sheet(led_frames(), "led.png")
    sheet(screen_frames("code"), "screen_code.png")
    sheet(screen_frames("design"), "screen_design.png")
    sheet(screen_frames("arcade"), "screen_arcade.png")
    sheet(screen_frames("tv"), "screen_tv.png")
    sheet(screen_frames("gb"), "screen_gb.png")
    sheet(arrow_frames(), "arrow.png")
    sheet(city_frames(), "city.png")
    sheet(spark_frames(), "spark.png")


if __name__ == "__main__":
    main()
