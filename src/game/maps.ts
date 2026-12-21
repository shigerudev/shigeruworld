import type { ItemId, PetId, ZoneId } from "../state/store";

export const TILE = 32;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PropDef {
  key: string;
  x: number;
  y: number;
  scale?: number;
  solid?: Rect;
}

export interface NpcDef {
  id: string;
  char: string;
  x: number;
  y: number;
  scale?: number;
}

export interface PetDef {
  id: PetId;
  x: number;
  y: number;
  scale?: number;
}

export interface ItemDef {
  id: ItemId;
  x: number;
  y: number;
}

export interface SpotDef {
  id: string;
  x: number;
  y: number;
  label?: string;
}

export interface DoorDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  to: ZoneId;
  spawnX: number;
  spawnY: number;
}

export interface ZoneMap {
  id: ZoneId;
  cols: number;
  rows: number;
  bgm: string;
  floor: string;
  floorB: string;
  wall: string;
  outdoor: boolean;
  spawn: { x: number; y: number };
  props: PropDef[];
  npcs: NpcDef[];
  pets: PetDef[];
  items: ItemDef[];
  spots: SpotDef[];
  doors: DoorDef[];
  solids: Rect[];
  background?: string;
  pixelWidth?: number;
  pixelHeight?: number;
  zoom?: number;
  speed?: number;
  homePets?: PetDef[];
  rug?: Rect;
}

export const APARTMENT_W = 1536;
export const APARTMENT_H = 1024;
export const APARTMENT_SPAWN = { x: 768, y: 819 };
export const MAMI_W = 1536;
export const MAMI_H = 1024;
export const MAMI_SPAWN = { x: 778, y: 900 };

export function zoneSize(zone: ZoneMap): { w: number; h: number } {
  return {
    w: zone.pixelWidth ?? zone.cols * TILE,
    h: zone.pixelHeight ?? zone.rows * TILE,
  };
}

function borderSolids(cols: number, rows: number, gaps: Rect[] = []): Rect[] {
  const w = cols * TILE;
  const h = rows * TILE;
  const walls: Rect[] = [
    { x: 0, y: 0, w, h: 28 },
    { x: 0, y: h - 18, w, h: 18 },
    { x: 0, y: 0, w: 18, h },
    { x: w - 18, y: 0, w: 18, h },
  ];
  return walls.filter((wall) => !gaps.some((gap) => overlaps(wall, gap)));
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export const ZONES: Record<ZoneId, ZoneMap> = {
  apartment: {
    id: "apartment",
    cols: 48,
    rows: 32,
    bgm: "bgm_apartment",
    floor: "apt_floor",
    floorB: "apt_floor_b",
    wall: "apt_wall",
    outdoor: false,
    background: "map_apartment",
    pixelWidth: APARTMENT_W,
    pixelHeight: APARTMENT_H,
    zoom: 1,
    speed: 188,
    spawn: { ...APARTMENT_SPAWN },
    props: [],
    npcs: [
      { id: "hugo", char: "hugo", x: 614, y: 430 },
      { id: "amelia", char: "amelia", x: 1048, y: 760 },
    ],
    pets: [],
    homePets: [
      { id: "tutuke", x: 176, y: 760 },
      { id: "mew", x: 310, y: 772 },
      { id: "isis", x: 444, y: 784 },
      { id: "sajani", x: 250, y: 868 },
    ],
    items: [
      { id: "journal", x: 248, y: 455 },
      { id: "trophy", x: 700, y: 408 },
      { id: "coffee", x: 360, y: 478 },
      { id: "laser", x: 530, y: 478 },
      { id: "controller", x: 1052, y: 430 },
      { id: "bone", x: 318, y: 868 },
      { id: "yarn", x: 400, y: 860 },
    ],
    spots: [
      { id: "pc", x: 445, y: 478 },
      { id: "trophy", x: 653, y: 408 },
      { id: "bookshelf", x: 248, y: 430 },
      { id: "console", x: 1228, y: 432 },
      { id: "rug", x: 899, y: 563 },
    ],
    doors: [{ id: "toStreet", x: 708, y: 938, w: 120, h: 78, to: "street", spawnX: 220, spawnY: 150 }],
    rug: { x: 707, y: 410, w: 384, h: 307 },
    solids: [
      { x: 0, y: 0, w: 1536, h: 228 },
      { x: 700, y: 228, w: 430, h: 108 },
      { x: 0, y: 0, w: 46, h: 1024 },
      { x: 1486, y: 0, w: 50, h: 1024 },
      { x: 0, y: 974, w: 704, h: 50 },
      { x: 832, y: 974, w: 704, h: 50 },
      { x: 54, y: 200, w: 164, h: 340 },
      { x: 222, y: 478, w: 48, h: 42 },
      { x: 308, y: 214, w: 292, h: 156 },
      { x: 408, y: 366, w: 88, h: 92 },
      { x: 606, y: 156, w: 108, h: 230 },
      { x: 1096, y: 312, w: 272, h: 104 },
      { x: 1384, y: 328, w: 96, h: 96 },
      { x: 1272, y: 456, w: 206, h: 272 },
      { x: 1110, y: 508, w: 166, h: 168 },
      { x: 58, y: 516, w: 108, h: 138 },
      { x: 1404, y: 752, w: 90, h: 116 },
    ],
  },
  mami: {
    id: "mami",
    cols: 48,
    rows: 32,
    bgm: "bgm_mami_house",
    floor: "mami_floor",
    floorB: "mami_floor_b",
    wall: "mami_wall",
    outdoor: false,
    background: "map_mami_house",
    pixelWidth: MAMI_W,
    pixelHeight: MAMI_H,
    zoom: 1,
    speed: 188,
    spawn: { ...MAMI_SPAWN },
    props: [],
    npcs: [{ id: "mami", char: "mami", x: 372, y: 548 }],
    pets: [],
    items: [],
    spots: [{ id: "photos", x: 1336, y: 500 }],
    doors: [{ id: "toStreet", x: 708, y: 952, w: 140, h: 68, to: "street", spawnX: 980, spawnY: 150 }],
    solids: [
      { x: 0, y: 0, w: 1536, h: 78 },
      { x: 0, y: 0, w: 56, h: 1024 },
      { x: 1488, y: 0, w: 48, h: 1024 },
      { x: 0, y: 968, w: 700, h: 56 },
      { x: 856, y: 968, w: 680, h: 56 },
      { x: 64, y: 156, w: 1428, h: 260 },
      { x: 1156, y: 400, w: 156, h: 48 },
      { x: 496, y: 528, w: 348, h: 196 },
      { x: 440, y: 548, w: 64, h: 156 },
      { x: 844, y: 548, w: 68, h: 156 },
      { x: 548, y: 480, w: 92, h: 56 },
      { x: 708, y: 480, w: 92, h: 56 },
      { x: 544, y: 688, w: 96, h: 76 },
      { x: 704, y: 688, w: 96, h: 76 },
      { x: 1044, y: 456, w: 128, h: 156 },
      { x: 1168, y: 452, w: 188, h: 200 },
      { x: 1116, y: 636, w: 140, h: 140 },
      { x: 1344, y: 460, w: 36, h: 80 },
      { x: 1372, y: 336, w: 120, h: 288 },
      { x: 64, y: 548, w: 188, h: 264 },
      { x: 48, y: 792, w: 128, h: 168 },
      { x: 1004, y: 764, w: 152, h: 144 },
      { x: 1164, y: 844, w: 268, h: 92 },
      { x: 1376, y: 748, w: 116, h: 200 },
    ],
  },
  street: {
    id: "street",
    cols: 40,
    rows: 26,
    bgm: "bgm_street_park",
    floor: "sidewalk",
    floorB: "grass",
    wall: "road",
    outdoor: true,
    spawn: { x: 220, y: 160 },
    props: [
      { key: "building_cafe", x: 220, y: 120, scale: 0.55, solid: { x: 150, y: 40, w: 140, h: 70 } },
      { key: "building_tech", x: 520, y: 120, scale: 0.55, solid: { x: 450, y: 40, w: 140, h: 70 } },
      { key: "building_shop", x: 980, y: 120, scale: 0.55, solid: { x: 910, y: 40, w: 140, h: 70 } },
      { key: "lamp", x: 80, y: 200, scale: 0.42 },
      { key: "lamp", x: 700, y: 200, scale: 0.42 },
      { key: "lamp", x: 1180, y: 210, scale: 0.42 },
      { key: "bench", x: 400, y: 210, scale: 0.4, solid: { x: 372, y: 190, w: 56, h: 16 } },
      { key: "tree", x: 90, y: 560, scale: 0.5, solid: { x: 70, y: 530, w: 36, h: 22 } },
      { key: "tree_pink", x: 1180, y: 560, scale: 0.48, solid: { x: 1160, y: 530, w: 36, h: 22 } },
      { key: "tree", x: 640, y: 700, scale: 0.46, solid: { x: 622, y: 674, w: 34, h: 20 } },
      { key: "bush", x: 300, y: 620, scale: 0.5 },
      { key: "flowers", x: 860, y: 600, scale: 0.5 },
      { key: "playground", x: 180, y: 700, scale: 0.42, solid: { x: 130, y: 650, w: 90, h: 36 } },
      { key: "swing", x: 340, y: 710, scale: 0.4, solid: { x: 300, y: 680, w: 80, h: 24 } },
      { key: "seesaw", x: 500, y: 720, scale: 0.38 },
      { key: "sandbox", x: 1080, y: 700, scale: 0.4, solid: { x: 1030, y: 670, w: 90, h: 24 } },
      { key: "pump", x: 760, y: 250, scale: 0.38, solid: { x: 710, y: 200, w: 100, h: 36 } },
      { key: "workbench", x: 1120, y: 250, scale: 0.34, solid: { x: 1060, y: 200, w: 110, h: 36 } },
      { key: "easel", x: 200, y: 250, scale: 0.32 },
      { key: "fence", x: 900, y: 560, scale: 0.4 },
    ],
    npcs: [
      { id: "saulo", char: "saulo", x: 260, y: 640, scale: 0.5 },
      { id: "dax", char: "dax", x: 430, y: 230, scale: 0.46 },
      { id: "dash", char: "dash", x: 720, y: 280, scale: 0.4 },
      { id: "pao", char: "pao", x: 800, y: 286, scale: 0.38 },
      { id: "orsy", char: "orsy", x: 1080, y: 280, scale: 0.4 },
      { id: "neih", char: "neih", x: 1160, y: 286, scale: 0.38 },
    ],
    pets: [
      { id: "tutuke", x: 300, y: 200, scale: 0.28 },
      { id: "isis", x: 600, y: 210, scale: 0.26 },
      { id: "sajani", x: 900, y: 200, scale: 0.24 },
      { id: "mew", x: 340, y: 600, scale: 0.26 },
      { id: "chispita", x: 200, y: 740, scale: 0.26 },
      { id: "nube", x: 1040, y: 340, scale: 0.26 },
      { id: "koda", x: 1160, y: 600, scale: 0.24 },
    ],
    items: [],
    spots: [],
    doors: [
      { id: "toApartment", x: 190, y: 118, w: 60, h: 28, to: "apartment", spawnX: APARTMENT_SPAWN.x, spawnY: APARTMENT_SPAWN.y },
      { id: "toMami", x: 950, y: 118, w: 60, h: 28, to: "mami", spawnX: MAMI_SPAWN.x, spawnY: MAMI_SPAWN.y },
    ],
    solids: borderSolids(40, 26),
  },
  dream: {
    id: "dream",
    cols: 30,
    rows: 22,
    bgm: "bgm_dreamworld",
    floor: "dream_floor",
    floorB: "dream_floor_b",
    wall: "dream_floor",
    outdoor: true,
    spawn: { x: 480, y: 540 },
    props: [
      { key: "dream_portal", x: 480, y: 150, scale: 0.55 },
      { key: "apt_eye_rug", x: 480, y: 610, scale: 0.52 },
      { key: "dream_lotus", x: 180, y: 220, scale: 0.4 },
      { key: "dream_lotus_b", x: 780, y: 230, scale: 0.4 },
      { key: "dream_crystal", x: 140, y: 400, scale: 0.42, solid: { x: 122, y: 376, w: 32, h: 18 } },
      { key: "dream_crystal_b", x: 820, y: 400, scale: 0.42, solid: { x: 802, y: 376, w: 32, h: 18 } },
      { key: "dream_crystal_c", x: 300, y: 520, scale: 0.38 },
      { key: "dream_brain", x: 620, y: 300, scale: 0.4 },
      { key: "dream_bust", x: 480, y: 300, scale: 0.4 },
      { key: "dream_mirror", x: 700, y: 520, scale: 0.38 },
      { key: "dream_lantern", x: 200, y: 560, scale: 0.36 },
      { key: "dream_book", x: 760, y: 560, scale: 0.36 },
      { key: "dream_bench", x: 480, y: 430, scale: 0.4 },
    ],
    npcs: [],
    pets: [
      { id: "axolux", x: 180, y: 480, scale: 0.28 },
      { id: "noctis", x: 760, y: 470, scale: 0.26 },
      { id: "byte", x: 390, y: 248, scale: 0.26 },
    ],
    items: [{ id: "crystal", x: 620, y: 340 }],
    spots: [
      { id: "returnRug", x: 480, y: 610 },
      { id: "shrine", x: 620, y: 330 },
    ],
    doors: [],
    solids: borderSolids(30, 22),
  },
};

export const RAVE_PROPS: PropDef[] = [
  { key: "rave_stage", x: 480, y: 180, scale: 0.5 },
  { key: "rave_dj", x: 300, y: 250, scale: 0.42 },
  { key: "rave_pump", x: 680, y: 260, scale: 0.4 },
  { key: "rave_speaker", x: 140, y: 240, scale: 0.4 },
  { key: "rave_speaker_b", x: 820, y: 240, scale: 0.4 },
  { key: "rave_disco", x: 480, y: 80, scale: 0.36 },
  { key: "dream_lotus", x: 180, y: 520, scale: 0.36 },
  { key: "dream_lotus_b", x: 780, y: 520, scale: 0.36 },
  { key: "apt_eye_rug", x: 480, y: 610, scale: 0.52 },
];

export const RAVE_CAST: NpcDef[] = [
  { id: "hugo", char: "hugo", x: 480, y: 340, scale: 0.34 },
  { id: "amelia", char: "amelia", x: 420, y: 360, scale: 0.26 },
  { id: "mami", char: "mami", x: 540, y: 370, scale: 0.4 },
  { id: "saulo", char: "saulo", x: 360, y: 400, scale: 0.48 },
  { id: "dax", char: "dax", x: 300, y: 300, scale: 0.44 },
  { id: "dash", char: "dash", x: 650, y: 320, scale: 0.38 },
  { id: "pao", char: "pao", x: 710, y: 326, scale: 0.36 },
  { id: "orsy", char: "orsy", x: 200, y: 400, scale: 0.38 },
  { id: "neih", char: "neih", x: 250, y: 410, scale: 0.36 },
];
