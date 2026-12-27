#!/usr/bin/env python3
"""Normalize the seven scene manifests into src/game/sceneCatalog.ts."""

from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SCENES = ROOT / "public" / "assets" / "scenes"
OUT = ROOT / "src" / "game" / "sceneCatalog.ts"

SKIP_SOLID = (
    "mug",
    "laptop",
    "leaves",
    "window",
    "neon",
    "sconce",
    "vending",
    "arcade",
    "platform",
    "dancefloor",
    "laser",
    "star",
    "cloud",
    "water",
    "dax",
)


def png_size(path: Path) -> tuple[int, int]:
    with Image.open(path) as image:
        return image.size


def resolve(scene_dir: Path, file: str) -> Path:
    if file.startswith("/workspace/") or file.startswith("assets/"):
        # Dream manifest stores absolute build paths for reused sheets.
        marker = "assets/scenes/"
        if marker in file:
            return SCENES / file.split(marker, 1)[1]
        return SCENES / file
    return (scene_dir / file).resolve()


def rel_url(path: Path) -> str:
    rel = path.relative_to(ROOT / "public").as_posix()
    if rel.startswith("assets/scenes/"):
        rel = "__cursor/" + rel
    return "./" + rel


def tex_key(path: Path) -> str:
    rel = path.relative_to(SCENES).as_posix()
    return "scene_" + rel.replace("/", "_").replace(".", "_").replace("-", "_")


def solid_for(name: str, x: float, y: float, w: float, h: float, baseline: float) -> list[dict]:
    key = name.lower()
    if any(token in key for token in SKIP_SOLID):
        return []
    if "portal_arch" in key:
        pillar_w = max(18, w * 0.16)
        pillar_h = max(28, h * 0.34)
        top = baseline - pillar_h
        return [
            {"x": round(x + w * 0.04), "y": round(top), "w": round(pillar_w), "h": round(pillar_h)},
            {"x": round(x + w - w * 0.04 - pillar_w), "y": round(top), "w": round(pillar_w), "h": round(pillar_h)},
        ]
    if "tree" in key:
        trunk_w = max(16, w * 0.18)
        trunk_h = max(18, h * 0.16)
        return [
            {
                "x": round(x + (w - trunk_w) / 2),
                "y": round(baseline - trunk_h),
                "w": round(trunk_w),
                "h": round(trunk_h),
            }
        ]
    if "lamp" in key or "lantern" in key:
        base_w = max(10, min(28, w * 0.34))
        base_h = max(10, min(22, h * 0.16))
        return [
            {
                "x": round(x + (w - base_w) / 2),
                "y": round(baseline - base_h),
                "w": round(base_w),
                "h": round(base_h),
            }
        ]
    if "bowl" in key or "ball" in key or "puff" in key:
        return [{"x": round(x + w * 0.12), "y": round(baseline - h * 0.55), "w": round(w * 0.76), "h": round(h * 0.5)}]
    band = min(max(16, h * 0.38), 78)
    inset = w * 0.08
    return [
        {
            "x": round(x + inset),
            "y": round(baseline - band),
            "w": round(max(8, w - inset * 2)),
            "h": round(band),
        }
    ]


class Catalog:
    def __init__(self) -> None:
        self.textures: dict[str, dict] = {}

    def texture(self, path: Path, animated: bool, fps: int) -> str:
        key = tex_key(path)
        if key not in self.textures:
            width, height = png_size(path)
            frame_w = width // 4 if animated else width
            self.textures[key] = {
                "key": key,
                "url": rel_url(path),
                "animated": animated,
                "frameWidth": frame_w,
                "frameHeight": height,
                "fps": fps,
            }
        return key


def placement(
    catalog: Catalog,
    scene_dir: Path,
    *,
    pid: str,
    name: str,
    file: str,
    animated: bool,
    fps: int,
    x: float,
    y: float,
    w: float,
    h: float,
    baseline: float,
    role: str,
    flip: bool = False,
    phase: int = 0,
    solid: bool = True,
) -> dict:
    path = resolve(scene_dir, file)
    if not path.exists():
        raise FileNotFoundError(path)
    key = catalog.texture(path, animated, fps)
    item = {
        "id": pid,
        "name": name,
        "key": key,
        "x": round(x, 2),
        "y": round(y, 2),
        "w": round(w, 2),
        "h": round(h, 2),
        "baseline": round(baseline, 2),
        "role": role,
        "flip": flip,
        "phase": phase,
        "solids": solid_for(name, x, y, w, h, baseline) if solid else [],
    }
    return item


def apply_surgical_fixes(scenes: dict) -> None:
    """Keep the five Brossnet/Capitol layering and collision fixes if the catalog is rebuilt."""
    by_id = {item["id"]: item for scene in scenes.values() for item in scene["placements"]}

    laptop = by_id["brossnet_center_laptop"]
    laptop["depth"] = 711

    # Apartment reuses these ids, so only the Brossnet placements are updated.
    for item in scenes["brossnet"]["placements"]:
        if item["id"] == "apt_sofa_right":
            item["solids"] = [{"x": 1255, "y": 505, "w": 179, "h": 291}]
        if item["id"] == "apt_coffee_table_right":
            item["solids"] = [{"x": 1135, "y": 591, "w": 119, "h": 209}]

    mug = by_id["mami_coffee_mug_table"]
    mug["depth"] = 801

    sofa = by_id["capitol_lounge_sofa_0"]
    sofa["depth"] = 891
    sofa["solids"] = [{"x": 96, "y": 820, "w": 222, "h": 112}]

    table = by_id["capitol_lounge_table_0"]
    table["solids"] = [{"x": 258, "y": 760, "w": 124, "h": 132}]

    capitol_mug = by_id["mami_coffee_mug_0"]
    capitol_mug["depth"] = 893

    vending = by_id["capitol_vending_0"]
    vending["solids"] = [{"x": 78, "y": 128, "w": 126, "h": 180}]

    invaders = by_id["capitol_arcades_top_left_pair"]
    invaders["solids"] = [{"x": 346, "y": 168, "w": 184, "h": 172}]
    top_right = by_id["capitol_arcades_top_right_pair"]
    top_right["solids"] = [{"x": 1004, "y": 166, "w": 190, "h": 172}]
    left_wall = by_id["capitol_arcades_left_wall"]
    left_wall["solids"] = [{"x": 46, "y": 292, "w": 106, "h": 424}]
    right_wall = by_id["capitol_arcades_right_wall"]
    right_wall["solids"] = [{"x": 1370, "y": 270, "w": 106, "h": 434}]


def role_for(name: str, z_layer: str | None, layer: str | None) -> str:
    blob = f"{name} {z_layer or ''} {layer or ''}".lower()
    if "portal_arch" in blob:
        return "portal"
    if "dax" in blob:
        return "dax"
    if "dj_stage" in blob or "stage_back" in blob:
        return "stage"
    if "dancefloor" in blob or "floor_prop" in blob or "floor_overlay" in blob or "platform" in blob:
        return "floor"
    if any(token in blob for token in ("bg_", "sky", "pond", "laser", "star", "cloud", "water")):
        return "bg"
    if "bg_overlay" in blob or "wall" in blob:
        return "wall"
    if "on_table" in blob or "mug" in blob or "laptop" in blob:
        return "tabletop"
    return "ysort"


def from_box(box: list[float]) -> tuple[float, float, float, float, float]:
    x, y, w, h = box
    return x, y, w, h, y + h


def build() -> None:
    catalog = Catalog()
    scenes: dict[str, dict] = {}

    # Scene 1
    scene_dir = SCENES / "01_mami_house"
    manifest = json.loads((scene_dir / "manifest.json").read_text())
    base = resolve(scene_dir, manifest["base_map"]["file"])
    placements = []
    for prop in manifest["props_static"]:
        p = prop["placement"]
        placements.append(
            placement(
                catalog,
                scene_dir,
                pid=prop["name"],
                name=prop["name"],
                file=prop["file"],
                animated=False,
                fps=0,
                x=p["x"],
                y=p["y"],
                w=p["render_size"][0],
                h=p["render_size"][1],
                baseline=p["z_sort_y"],
                role="ysort",
            )
        )
    for prop in manifest["props_animated"]:
        if "gameboy" in prop["name"]:
            continue
        p = prop["placement"]
        placements.append(
            placement(
                catalog,
                scene_dir,
                pid=prop["name"],
                name=prop["name"],
                file=prop["file"],
                animated=True,
                fps=prop.get("fps", 5),
                x=p["x"],
                y=p["y"],
                w=p["render_size"][0],
                h=p["render_size"][1],
                baseline=p["z_sort_y"],
                role="tabletop" if "mug" in prop["name"] else "ysort",
            )
        )
    scenes["mami"] = {
        "baseKey": catalog.texture(base, False, 0),
        "placements": placements,
        "trees": [],
    }

    # Scene 2
    scene_dir = SCENES / "02_apartment"
    manifest = json.loads((scene_dir / "manifest.json").read_text())
    base = resolve(scene_dir, manifest["base_map"]["file"])
    placements = []
    for prop in manifest["props_static"]:
        p = prop["placement"]
        placements.append(
            placement(
                catalog,
                scene_dir,
                pid=prop["name"],
                name=prop["name"],
                file=prop["file"],
                animated=False,
                fps=0,
                x=p["x"],
                y=p["y"],
                w=p["w"],
                h=p["h"],
                baseline=p["ysort_baseline_y"],
                role="ysort",
            )
        )
    for prop in manifest["props_animated"]:
        p = prop["placement"]
        role = "wall" if prop.get("z_layer") == "bg_overlay" else "ysort"
        placements.append(
            placement(
                catalog,
                scene_dir,
                pid=prop["name"],
                name=prop["name"],
                file=prop["file"],
                animated=True,
                fps=prop.get("fps", 5),
                x=p["x"],
                y=p["y"],
                w=p["w"],
                h=p["h"],
                baseline=p["ysort_baseline_y"],
                role=role,
                solid=role != "wall",
            )
        )
    mug = manifest["shared_props"][0]
    for index, p in enumerate(mug["placements"]):
        placements.append(
            placement(
                catalog,
                scene_dir,
                pid=f"mami_coffee_mug_{index}",
                name="mami_coffee_mug",
                file="../01_mami_house/props_animated/mami_coffee_mug_sheet.png",
                animated=True,
                fps=4,
                x=p["x"],
                y=p["y"],
                w=p["w"],
                h=p["h"],
                baseline=p["y"] + p["h"],
                role="tabletop",
                solid=False,
            )
        )
    scenes["apartment"] = {"baseKey": catalog.texture(base, False, 0), "placements": placements, "trees": []}

    # Scene 3
    scene_dir = SCENES / "03_street_park"
    manifest = json.loads((scene_dir / "manifest.json").read_text())
    base = resolve(scene_dir, manifest["base_map"]["file"])
    files = {prop["name"]: prop for prop in manifest["props_static"] + manifest["props_animated"]}
    placements = []
    trees = []
    for index, inst in enumerate(manifest["instances"]):
        spec = files[inst["name"]]
        animated = inst["kind"] == "animated"
        item = placement(
            catalog,
            scene_dir,
            pid=f"{inst['name']}_{index}",
            name=inst["name"],
            file=spec["file"],
            animated=animated,
            fps=spec.get("fps", 5),
            x=inst["x"],
            y=inst["y"],
            w=inst["w"],
            h=inst["h"],
            baseline=inst["ysort_baseline_y"],
            role="ysort",
            flip=bool(inst.get("flip_x")),
        )
        placements.append(item)
        if inst["name"] == "park_tree":
            trees.append(
                {
                    "x": inst["x"],
                    "y": inst["y"],
                    "w": inst["w"],
                    "h": inst["h"],
                    "baseline": inst["ysort_baseline_y"],
                }
            )
    leaf = files["park_falling_leaves"]
    catalog.texture(resolve(scene_dir, leaf["file"]), True, leaf.get("fps", 5))
    scenes["street"] = {
        "baseKey": catalog.texture(base, False, 0),
        "placements": placements,
        "trees": trees,
        "leafKey": tex_key(resolve(scene_dir, leaf["file"])),
    }

    # Scene 4
    scene_dir = SCENES / "04_brossnet"
    manifest = json.loads((scene_dir / "manifest.json").read_text())
    base = resolve(scene_dir, manifest["base_map"]["file"])
    placements = []

    def add_bross(prop: dict, animated: bool) -> None:
        p = prop["placement"]
        z = prop.get("z_layer")
        role = role_for(prop["name"], z, None)
        if z == "bg_overlay":
            role = "wall" if "neon" in prop["name"] else "ysort"
        placements.append(
            placement(
                catalog,
                scene_dir,
                pid=prop["name"],
                name=prop["name"],
                file=prop["file"],
                animated=animated,
                fps=prop.get("fps", 5),
                x=p["x"],
                y=p["y"],
                w=p["w"],
                h=p["h"],
                baseline=p["ysort_baseline_y"],
                role=role,
                solid=role not in ("wall", "tabletop") and "mug" not in prop["name"] and "laptop" not in prop["name"],
            )
        )

    for prop in manifest["props_static"]:
        add_bross(prop, False)
    for prop in manifest["props_animated"]:
        add_bross(prop, True)
    for prop in manifest["reused_props"]["static"]:
        add_bross(prop, False)
    for prop in manifest["reused_props"]["animated"]:
        add_bross(prop, True)
    scenes["brossnet"] = {"baseKey": catalog.texture(base, False, 0), "placements": placements, "trees": []}

    # Scene 5
    scene_dir = SCENES / "05_capitol"
    manifest = json.loads((scene_dir / "manifest.json").read_text())
    base = resolve(scene_dir, manifest["base_map"]["file"])
    placements = []
    for prop in manifest["props_static"]:
        for index, p in enumerate(prop["placements"]):
            placements.append(
                placement(
                    catalog,
                    scene_dir,
                    pid=f"{prop['name']}_{index}",
                    name=prop["name"],
                    file=prop["file"],
                    animated=False,
                    fps=0,
                    x=p["x"],
                    y=p["y"],
                    w=p["w"],
                    h=p["h"],
                    baseline=p["ysort_baseline_y"],
                    role="ysort",
                )
            )
    for prop in manifest["props_animated"]:
        role = "floor" if prop.get("z_layer") == "floor_prop" else ("wall" if prop.get("z_layer") == "bg_overlay" else "ysort")
        for index, p in enumerate(prop["placements"]):
            placements.append(
                placement(
                    catalog,
                    scene_dir,
                    pid=f"{prop['name']}_{index}",
                    name=prop["name"],
                    file=prop["file"],
                    animated=True,
                    fps=prop.get("fps", 5),
                    x=p["x"],
                    y=p["y"],
                    w=p["w"],
                    h=p["h"],
                    baseline=p["ysort_baseline_y"],
                    role=role,
                    solid=role == "ysort",
                )
            )
    for prop in manifest["shared_props"]:
        file = prop["source_sheet"].split("assets/scenes/", 1)[1]
        for index, p in enumerate(prop["placements"]):
            role = "tabletop" if "mug" in prop["name"] else "ysort"
            placements.append(
                placement(
                    catalog,
                    scene_dir,
                    pid=f"{prop['name']}_{index}",
                    name=prop["name"],
                    file="../" + file,
                    animated=True,
                    fps=4,
                    x=p["x"],
                    y=p["y"],
                    w=p["w"],
                    h=p["h"],
                    baseline=p.get("ysort_baseline_y", p["y"] + p["h"]),
                    role=role,
                    solid=role == "ysort",
                )
            )
    for prop in manifest["animated_props"]:
        p = prop["placement"]
        path = resolve(scene_dir, prop["file"])
        width, height = png_size(path)
        placements.append(
            placement(
                catalog,
                scene_dir,
                pid=prop["id"],
                name=prop["id"],
                file=prop["file"],
                animated=True,
                fps=5,
                x=p["x"],
                y=p["y"],
                w=p["w"],
                h=p["h"],
                baseline=p["y"] + p["h"],
                role="wall",
                solid=False,
            )
        )
        _ = (width, height)
    scenes["capitol"] = {"baseKey": catalog.texture(base, False, 0), "placements": placements, "trees": []}

    # Scene 6
    scene_dir = SCENES / "06_dreamworld"
    manifest = json.loads((scene_dir / "manifest.json").read_text())
    base = resolve(scene_dir, manifest["base_clean"])
    placements = []
    for prop in manifest["placements"]:
        x, y, w, h, baseline = from_box(prop["box"])
        layer = prop.get("layer", "")
        role = role_for(prop["id"], None, layer)
        if prop["id"] == "portal_arch":
            role = "portal"
        animated = bool(prop.get("animated"))
        placements.append(
            placement(
                catalog,
                scene_dir,
                pid=prop["id"],
                name=prop["id"],
                file=prop["file"],
                animated=animated,
                fps=5,
                x=x,
                y=y,
                w=w,
                h=h,
                baseline=baseline,
                role=role,
                flip=bool(prop.get("flip_x")),
                phase=int(prop.get("phase") or 0),
                solid=role in ("ysort", "portal"),
            )
        )
    scenes["dream"] = {"baseKey": catalog.texture(base, False, 0), "placements": placements, "trees": []}

    # Scene 7
    scene_dir = SCENES / "07_dreamworld_rave"
    manifest = json.loads((scene_dir / "manifest.json").read_text())
    base = resolve(scene_dir, manifest["base_clean"])
    placements = []

    def rave_box(path: Path, animated: bool, spot: dict) -> tuple[float, float, float, float, float]:
        width, height = png_size(path)
        frame_w = width // 4 if animated else width
        frame_h = height
        if "w" in spot and "h" in spot and "x_center" in spot and "y_center" in spot:
            w, h = spot["w"], spot["h"]
            x = spot["x_center"] - w / 2
            y = spot["y_center"] - h / 2
            return x, y, w, h, y + h
        h = spot["h"]
        w = h * (frame_w / frame_h)
        if "x_center" in spot:
            x = spot["x_center"] - w / 2
        else:
            x = spot["x"]
        if "y_bottom" in spot:
            y = spot["y_bottom"] - h
            baseline = spot["y_bottom"]
        else:
            y = spot["y"]
            baseline = y + h
        return x, y, w, h, baseline

    for layer in manifest["layers_bg_animated"]:
        path = resolve(scene_dir, layer["file"])
        role = "floor" if layer["z_layer"] == "floor_overlay" else "bg"
        for index, spot in enumerate(layer["placements"]):
            x, y, w, h, baseline = rave_box(path, True, spot)
            placements.append(
                placement(
                    catalog,
                    scene_dir,
                    pid=f"{layer['name']}_{index}",
                    name=layer["name"],
                    file=layer["file"],
                    animated=True,
                    fps=5,
                    x=x,
                    y=y,
                    w=w,
                    h=h,
                    baseline=baseline,
                    role=role,
                    flip=bool(spot.get("flip_x")),
                    solid=False,
                )
            )
    for prop in manifest["props_static"]:
        path = resolve(scene_dir, prop["file"])
        for index, spot in enumerate(prop["placements"]):
            x, y, w, h, baseline = rave_box(path, False, spot)
            placements.append(
                placement(
                    catalog,
                    scene_dir,
                    pid=f"{prop['name']}_{index}",
                    name=prop["name"],
                    file=prop["file"],
                    animated=False,
                    fps=0,
                    x=x,
                    y=y,
                    w=w,
                    h=h,
                    baseline=baseline,
                    role="ysort",
                    flip=bool(spot.get("flip_x")),
                )
            )
    for prop in manifest["props_animated"]:
        path = resolve(scene_dir, prop["file"])
        role = role_for(prop["name"], prop.get("z_layer"), None)
        for index, spot in enumerate(prop["placements"]):
            x, y, w, h, baseline = rave_box(path, True, spot)
            placements.append(
                placement(
                    catalog,
                    scene_dir,
                    pid=f"{prop['name']}_{index}",
                    name=prop["name"],
                    file=prop["file"],
                    animated=True,
                    fps=5,
                    x=x,
                    y=y,
                    w=w,
                    h=h,
                    baseline=baseline,
                    role=role,
                    flip=bool(spot.get("flip_x")),
                    solid=role in ("ysort", "portal", "stage"),
                )
            )
    scenes["rave"] = {"baseKey": catalog.texture(base, False, 0), "placements": placements, "trees": []}

    apply_surgical_fixes(scenes)

    lines = [
        "/* Generated by scripts/build_scene_catalog.py from public/assets/scenes manifests. */",
        'import type { Rect } from "./maps";',
        "",
        'export type SceneRole = "bg" | "floor" | "wall" | "ysort" | "tabletop" | "portal" | "stage" | "dax";',
        "",
        "export interface SceneTexture {",
        "  key: string;",
        "  url: string;",
        "  animated: boolean;",
        "  frameWidth: number;",
        "  frameHeight: number;",
        "  fps: number;",
        "}",
        "",
        "export interface ScenePlacement {",
        "  id: string;",
        "  name: string;",
        "  key: string;",
        "  x: number;",
        "  y: number;",
        "  w: number;",
        "  h: number;",
        "  baseline: number;",
        "  role: SceneRole;",
        "  flip: boolean;",
        "  phase: number;",
        "  solids: Rect[];",
        "  depth?: number;",
        "}",
        "",
        "export interface SceneTree {",
        "  x: number;",
        "  y: number;",
        "  w: number;",
        "  h: number;",
        "  baseline: number;",
        "}",
        "",
        "export interface SceneDef {",
        "  baseKey: string;",
        "  placements: ScenePlacement[];",
        "  trees: SceneTree[];",
        "  leafKey?: string;",
        "}",
        "",
        "export const SCENE_TEXTURES: SceneTexture[] = " + json.dumps(list(catalog.textures.values()), indent=2) + ";",
        "",
        "export const SCENES: Record<string, SceneDef> = " + json.dumps(scenes, indent=2) + ";",
        "",
        "export function sceneFor(zoneId: string, rave: boolean): SceneDef | null {",
        '  if (zoneId === "dream" && rave) return SCENES.rave;',
        "  return SCENES[zoneId] ?? null;",
        "}",
        "",
    ]
    OUT.write_text("\n".join(lines))
    print(f"wrote {OUT} textures={len(catalog.textures)} scenes={list(scenes)}")
    for name, scene in scenes.items():
        print(name, "placements", len(scene["placements"]), "trees", len(scene["trees"]))


if __name__ == "__main__":
    build()
