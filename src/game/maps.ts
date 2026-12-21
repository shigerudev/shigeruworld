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
  mapScale?: number;
  terrain?: string;
  raveBackground?: string;
  raveTerrain?: string;
  raveSolids?: Rect[];
  raveNpcs?: NpcDef[];
  raveSpots?: SpotDef[];
  raveDoors?: DoorDef[];
  raveSpawn?: { x: number; y: number };
}

export const APARTMENT_W = 1536;
export const APARTMENT_H = 1024;
export const APARTMENT_SPAWN = { x: 768, y: 819 };
export const MAMI_W = 1536;
export const MAMI_H = 1024;
export const MAMI_SPAWN = { x: 778, y: 900 };

export function zoneSize(zone: ZoneMap): { w: number; h: number } {
  const scale = zone.mapScale ?? 1;
  return {
    w: (zone.pixelWidth ?? zone.cols * TILE) * scale,
    h: (zone.pixelHeight ?? zone.rows * TILE) * scale,
  };
}

function scaleRect(rect: Rect, scale: number): Rect {
  return { x: rect.x * scale, y: rect.y * scale, w: rect.w * scale, h: rect.h * scale };
}

/** Street, Dreamworld, and Rave are authored in map pixels and expanded by mapScale at runtime. */
export function activeZone(id: ZoneId, rave = false): ZoneMap {
  const base = ZONES[id];
  const scale = base.mapScale ?? 1;
  const source: ZoneMap = rave
    ? {
        ...base,
        background: base.raveBackground ?? base.background,
        terrain: base.raveTerrain ?? base.terrain,
        solids: base.raveSolids ?? base.solids,
        npcs: base.raveNpcs ?? base.npcs,
        spots: base.raveSpots ?? base.spots,
        doors: base.raveDoors ?? base.doors,
        spawn: base.raveSpawn ?? base.spawn,
        pets: [],
        items: [],
      }
    : base;
  if (scale === 1) return source;
  return {
    ...source,
    spawn: { x: source.spawn.x * scale, y: source.spawn.y * scale },
    npcs: source.npcs.map((npc) => ({ ...npc, x: npc.x * scale, y: npc.y * scale })),
    pets: source.pets.map((pet) => ({ ...pet, x: pet.x * scale, y: pet.y * scale })),
    items: source.items.map((item) => ({ ...item, x: item.x * scale, y: item.y * scale })),
    spots: source.spots.map((spot) => ({ ...spot, x: spot.x * scale, y: spot.y * scale })),
    doors: source.doors.map((door) => ({
      ...door,
      x: door.x * scale,
      y: door.y * scale,
      w: door.w * scale,
      h: door.h * scale,
    })),
    solids: source.solids.map((solid) => scaleRect(solid, scale)),
  };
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
    zoom: 0.75,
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
    doors: [{ id: "toStreet", x: 708, y: 938, w: 120, h: 78, to: "street", spawnX: 672, spawnY: 1044 }],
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
      { x: 1096, y: 312, w: 272, h: 128 },
      { x: 1034, y: 326, w: 70, h: 62 },
      { x: 232, y: 512, w: 58, h: 38 },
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
    zoom: 0.75,
    speed: 188,
    spawn: { ...MAMI_SPAWN },
    props: [],
    npcs: [{ id: "mami", char: "mami", x: 372, y: 548 }],
    pets: [],
    items: [],
    spots: [{ id: "photos", x: 1368, y: 640 }],
    doors: [{ id: "toStreet", x: 708, y: 952, w: 140, h: 68, to: "street", spawnX: 1752, spawnY: 1056 }],
    solids: [
      { x: 0, y: 0, w: 1536, h: 78 },
      { x: 0, y: 0, w: 56, h: 1024 },
      { x: 1488, y: 0, w: 48, h: 1024 },
      { x: 0, y: 968, w: 700, h: 56 },
      { x: 856, y: 968, w: 680, h: 56 },
      { x: 64, y: 156, w: 1428, h: 248 },
      { x: 496, y: 528, w: 348, h: 196 },
      { x: 440, y: 548, w: 64, h: 156 },
      { x: 844, y: 548, w: 68, h: 156 },
      { x: 548, y: 480, w: 92, h: 56 },
      { x: 708, y: 480, w: 92, h: 56 },
      { x: 544, y: 688, w: 96, h: 76 },
      { x: 704, y: 688, w: 96, h: 76 },
      { x: 1008, y: 500, w: 136, h: 92 },
      { x: 1164, y: 500, w: 228, h: 144 },
      { x: 1122, y: 636, w: 162, h: 86 },
      { x: 1306, y: 408, w: 52, h: 40 },
      { x: 1318, y: 430, w: 36, h: 28 },
      { x: 1396, y: 404, w: 92, h: 236 },
      { x: 64, y: 548, w: 188, h: 264 },
      { x: 48, y: 792, w: 128, h: 168 },
      { x: 996, y: 768, w: 164, h: 124 },
      { x: 1168, y: 852, w: 76, h: 58 },
      { x: 1256, y: 848, w: 56, h: 52 },
      { x: 1316, y: 824, w: 88, h: 68 },
      { x: 1400, y: 872, w: 80, h: 60 },
    ],
  },
  street: {
    id: "street",
    cols: 48,
    rows: 32,
    bgm: "bgm_street_park",
    floor: "sidewalk",
    floorB: "grass",
    wall: "road",
    outdoor: true,
    background: "map_street_park",
    pixelWidth: 1536,
    pixelHeight: 1024,
    mapScale: 3,
    zoom: 0.5,
    speed: 210,
    spawn: { x: 224, y: 346 },
    props: [],
    npcs: [
      { id: "saulo", char: "saulo", x: 430, y: 780 },
      { id: "dax", char: "dax", x: 556, y: 824 },
    ],
    pets: [
      { id: "chispita", x: 250, y: 820 },
      { id: "nube", x: 1116, y: 856 },
      { id: "koda", x: 910, y: 760 },
      { id: "tutuke", x: 520, y: 860 },
      { id: "mew", x: 1000, y: 900 },
      { id: "isis", x: 340, y: 860 },
      { id: "sajani", x: 640, y: 930 },
    ],
    items: [],
    spots: [],
    doors: [
      { id: "toApartment", x: 196, y: 268, w: 58, h: 46, to: "apartment", spawnX: APARTMENT_SPAWN.x, spawnY: APARTMENT_SPAWN.y },
      { id: "toMami", x: 546, y: 286, w: 76, h: 42, to: "mami", spawnX: MAMI_SPAWN.x, spawnY: MAMI_SPAWN.y },
      { id: "toBrossnet", x: 996, y: 292, w: 80, h: 42, to: "brossnet", spawnX: 768, spawnY: 900 },
      { id: "toCapitol", x: 1338, y: 292, w: 78, h: 42, to: "capitol", spawnX: 768, spawnY: 900 },
    ],
    solids: [
      { x: 0, y: 0, w: 1536, h: 16 },
      { x: 0, y: 0, w: 16, h: 1024 },
      { x: 1520, y: 0, w: 16, h: 1024 },
      { x: 0, y: 1008, w: 1536, h: 16 },
      { x: 36, y: 16, w: 160, h: 352 },
      { x: 254, y: 16, w: 128, h: 352 },
      { x: 392, y: 20, w: 154, h: 348 },
      { x: 622, y: 20, w: 150, h: 348 },
      { x: 776, y: 16, w: 220, h: 352 },
      { x: 1076, y: 16, w: 100, h: 352 },
      { x: 1176, y: 16, w: 162, h: 352 },
      { x: 1416, y: 16, w: 104, h: 352 },
      { x: 58, y: 292, w: 22, h: 28 },
      { x: 418, y: 300, w: 22, h: 28 },
      { x: 778, y: 304, w: 22, h: 28 },
      { x: 1136, y: 308, w: 22, h: 28 },
      { x: 1478, y: 300, w: 22, h: 28 },
      { x: 118, y: 352, w: 70, h: 20 },
      { x: 268, y: 352, w: 70, h: 20 },
      { x: 470, y: 356, w: 64, h: 20 },
      { x: 640, y: 356, w: 64, h: 20 },
      { x: 840, y: 360, w: 64, h: 20 },
      { x: 1090, y: 360, w: 64, h: 20 },
      { x: 1200, y: 364, w: 64, h: 20 },
      { x: 1430, y: 364, w: 64, h: 20 },
      { x: 88, y: 676, w: 42, h: 46 },
      { x: 862, y: 676, w: 40, h: 38 },
      { x: 1434, y: 708, w: 48, h: 42 },
      { x: 34, y: 948, w: 46, h: 46 },
      { x: 1462, y: 958, w: 48, h: 42 },
      { x: 236, y: 728, w: 112, h: 50 },
      { x: 338, y: 678, w: 78, h: 52 },
      { x: 444, y: 742, w: 26, h: 22 },
      { x: 622, y: 742, w: 28, h: 22 },
      { x: 506, y: 704, w: 30, h: 26 },
      { x: 566, y: 704, w: 30, h: 26 },
      { x: 662, y: 730, w: 96, h: 26 },
      { x: 1016, y: 736, w: 130, h: 44 },
      { x: 1214, y: 708, w: 144, h: 58 },
      { x: 708, y: 812, w: 128, h: 92 },
      { x: 692, y: 806, w: 160, h: 18 },
      { x: 676, y: 896, w: 192, h: 28 },
      { x: 676, y: 820, w: 28, h: 76 },
      { x: 840, y: 820, w: 28, h: 76 },
      { x: 196, y: 856, w: 96, h: 26 },
      { x: 1084, y: 856, w: 96, h: 26 },
      { x: 708, y: 552, w: 96, h: 22 },
      { x: 292, y: 872, w: 22, h: 22 },
      { x: 1184, y: 872, w: 22, h: 22 },
      { x: 148, y: 768, w: 52, h: 24 },
      { x: 724, y: 638, w: 50, h: 26 },
      { x: 556, y: 786, w: 46, h: 22 },
      { x: 988, y: 752, w: 34, h: 16 },
      { x: 1286, y: 766, w: 48, h: 22 },
      { x: 1368, y: 688, w: 46, h: 24 },
      { x: 168, y: 742, w: 28, h: 22 },
      { x: 500, y: 628, w: 28, h: 22 },
      { x: 948, y: 612, w: 28, h: 22 },
      { x: 1036, y: 668, w: 28, h: 22 },
      { x: 548, y: 900, w: 28, h: 22 },
      { x: 768, y: 892, w: 28, h: 22 },
      { x: 300, y: 848, w: 28, h: 22 },
      { x: 1268, y: 848, w: 28, h: 22 },
      { x: 70, y: 400, w: 28, h: 22 },
      { x: 176, y: 430, w: 28, h: 22 },
      { x: 408, y: 430, w: 28, h: 22 },
      { x: 608, y: 432, w: 28, h: 22 },
      { x: 868, y: 434, w: 28, h: 22 },
      { x: 1116, y: 436, w: 28, h: 22 },
      { x: 1254, y: 448, w: 28, h: 22 },
      { x: 1476, y: 430, w: 28, h: 22 },
      { x: 40, y: 700, w: 70, h: 36 },
      { x: 250, y: 600, w: 70, h: 28 },
      { x: 560, y: 620, w: 80, h: 28 },
      { x: 680, y: 640, w: 70, h: 28 },
      { x: 1180, y: 620, w: 80, h: 30 },
      { x: 100, y: 900, w: 60, h: 28 },
      { x: 1320, y: 900, w: 70, h: 28 },
    ],
  },
  brossnet: {
    id: "brossnet",
    cols: 48,
    rows: 32,
    bgm: "bgm_street_park",
    floor: "sidewalk",
    floorB: "sidewalk",
    wall: "sidewalk",
    outdoor: false,
    background: "map_brossnet",
    pixelWidth: 1536,
    pixelHeight: 1024,
    zoom: 0.75,
    speed: 188,
    spawn: { x: 768, y: 900 },
    props: [],
    npcs: [
      { id: "orsy", char: "orsy", x: 300, y: 500 },
      { id: "neih", char: "neih", x: 1120, y: 500 },
    ],
    pets: [],
    items: [],
    spots: [],
    doors: [{ id: "toStreet", x: 700, y: 948, w: 140, h: 70, to: "street", spawnX: 3108, spawnY: 1020 }],
    solids: [
      { x: 0, y: 0, w: 1536, h: 72 },
      { x: 0, y: 0, w: 48, h: 1024 },
      { x: 1488, y: 0, w: 48, h: 1024 },
      { x: 0, y: 968, w: 700, h: 56 },
      { x: 848, y: 968, w: 688, h: 56 },
      { x: 56, y: 88, w: 70, h: 250 },
      { x: 140, y: 150, w: 620, h: 210 },
      { x: 250, y: 360, w: 48, h: 42 },
      { x: 760, y: 150, w: 430, h: 200 },
      { x: 900, y: 350, w: 70, h: 70 },
      { x: 1320, y: 120, w: 160, h: 280 },
      { x: 70, y: 430, w: 90, h: 90 },
      { x: 78, y: 500, w: 52, h: 36 },
      { x: 70, y: 760, w: 100, h: 110 },
      { x: 90, y: 560, w: 280, h: 150 },
      { x: 150, y: 710, w: 52, h: 48 },
      { x: 560, y: 500, w: 280, h: 150 },
      { x: 1040, y: 620, w: 200, h: 120 },
      { x: 1240, y: 600, w: 200, h: 170 },
      { x: 1360, y: 560, w: 40, h: 90 },
      { x: 1400, y: 820, w: 90, h: 100 },
    ],
  },
  capitol: {
    id: "capitol",
    cols: 48,
    rows: 32,
    bgm: "bgm_street_park",
    floor: "sidewalk",
    floorB: "sidewalk",
    wall: "sidewalk",
    outdoor: false,
    background: "map_capitol",
    pixelWidth: 1536,
    pixelHeight: 1024,
    zoom: 0.75,
    speed: 188,
    spawn: { x: 768, y: 900 },
    props: [],
    npcs: [
      { id: "dash", char: "dash", x: 640, y: 500 },
      { id: "pao", char: "pao", x: 900, y: 510 },
    ],
    pets: [],
    items: [],
    spots: [],
    doors: [{ id: "toStreet", x: 700, y: 948, w: 140, h: 70, to: "street", spawnX: 4134, spawnY: 1020 }],
    solids: [
      { x: 0, y: 0, w: 1536, h: 64 },
      { x: 0, y: 0, w: 42, h: 1024 },
      { x: 1494, y: 0, w: 42, h: 1024 },
      { x: 0, y: 968, w: 700, h: 56 },
      { x: 848, y: 968, w: 688, h: 56 },
      { x: 56, y: 80, w: 120, h: 200 },
      { x: 250, y: 140, w: 90, h: 150 },
      { x: 350, y: 140, w: 90, h: 150 },
      { x: 470, y: 200, w: 56, h: 70 },
      { x: 640, y: 90, w: 250, h: 210 },
      { x: 600, y: 300, w: 70, h: 90 },
      { x: 860, y: 300, w: 70, h: 90 },
      { x: 980, y: 200, w: 56, h: 70 },
      { x: 1080, y: 140, w: 90, h: 150 },
      { x: 1180, y: 140, w: 90, h: 150 },
      { x: 1280, y: 70, w: 180, h: 50 },
      { x: 48, y: 300, w: 90, h: 280 },
      { x: 1400, y: 300, w: 90, h: 280 },
      { x: 70, y: 860, w: 80, h: 90 },
      { x: 90, y: 680, w: 150, h: 180 },
      { x: 250, y: 640, w: 40, h: 80 },
      { x: 250, y: 740, w: 180, h: 110 },
      { x: 1120, y: 620, w: 70, h: 80 },
      { x: 1160, y: 680, w: 300, h: 180 },
    ],
  },
  dream: {
    id: "dream",
    cols: 48,
    rows: 32,
    bgm: "bgm_dreamworld",
    floor: "dream_floor",
    floorB: "dream_floor_b",
    wall: "dream_floor",
    outdoor: true,
    background: "map_dreamworld",
    pixelWidth: 1536,
    pixelHeight: 1024,
    mapScale: 3,
    zoom: 0.75,
    speed: 210,
    terrain: "dream",
    spawn: { x: 768, y: 790 },
    props: [],
    npcs: [],
    pets: [
      { id: "axolux", x: 340, y: 780 },
      { id: "noctis", x: 1120, y: 780 },
      { id: "byte", x: 768, y: 700 },
    ],
    items: [{ id: "crystal", x: 300, y: 430 }],
    spots: [
      { id: "shrine", x: 310, y: 430 },
    ],
    doors: [{ id: "returnPortal", x: 700, y: 930, w: 140, h: 70, to: "apartment", spawnX: 899, spawnY: 690 }],
    solids: [
      { x: 428, y: 188, w: 32, h: 32 },
      { x: 444, y: 156, w: 116, h: 44 },
      { x: 512, y: 200, w: 124, h: 48 },
      { x: 632, y: 200, w: 52, h: 36 },
      { x: 692, y: 172, w: 156, h: 40 },
      { x: 892, y: 196, w: 32, h: 32 },
      { x: 928, y: 200, w: 104, h: 44 },
      { x: 1084, y: 204, w: 68, h: 40 },
      { x: 1136, y: 158, w: 92, h: 44 },
      { x: 338, y: 392, w: 116, h: 50 },
      { x: 1104, y: 376, w: 128, h: 52 },
      { x: 684, y: 512, w: 176, h: 76 },
      { x: 156, y: 432, w: 44, h: 36 },
      { x: 1368, y: 444, w: 48, h: 36 },
      { x: 268, y: 408, w: 52, h: 28 },
      { x: 1300, y: 658, w: 80, h: 28 },
      { x: 228, y: 708, w: 80, h: 22 },
      { x: 1184, y: 708, w: 72, h: 22 },
      { x: 640, y: 860, w: 42, h: 110 },
      { x: 860, y: 860, w: 42, h: 110 },
      { x: 636, y: 508, w: 48, h: 32 },
      { x: 868, y: 508, w: 48, h: 32 },
      { x: 628, y: 628, w: 48, h: 32 },
      { x: 868, y: 628, w: 52, h: 32 },
      { x: 168, y: 500, w: 56, h: 36 },
      { x: 1248, y: 500, w: 64, h: 36 },
      { x: 200, y: 430, w: 70, h: 28 },
      { x: 1180, y: 430, w: 80, h: 28 },
    ],
    raveBackground: "map_dreamworld_rave",
    raveTerrain: "dreamRave",
    raveSpawn: { x: 768, y: 640 },
    raveSpots: [],
    raveDoors: [{ id: "returnPortal", x: 700, y: 930, w: 140, h: 70, to: "apartment", spawnX: 899, spawnY: 690 }],
    raveNpcs: [
      { id: "hugo", char: "hugo", x: 700, y: 600 },
      { id: "amelia", char: "amelia", x: 820, y: 610 },
      { id: "mami", char: "mami", x: 640, y: 680 },
      { id: "saulo", char: "saulo", x: 880, y: 690 },
      { id: "dax", char: "dax", x: 768, y: 278 },
      { id: "dash", char: "dash", x: 620, y: 560 },
      { id: "pao", char: "pao", x: 920, y: 560 },
      { id: "orsy", char: "orsy", x: 560, y: 640 },
      { id: "neih", char: "neih", x: 980, y: 640 },
    ],
    raveSolids: [
      { x: 532, y: 204, w: 108, h: 48 },
      { x: 908, y: 204, w: 112, h: 48 },
      { x: 640, y: 196, w: 260, h: 56 },
      { x: 152, y: 240, w: 68, h: 40 },
      { x: 200, y: 252, w: 116, h: 44 },
      { x: 304, y: 236, w: 92, h: 44 },
      { x: 388, y: 244, w: 108, h: 44 },
      { x: 1204, y: 236, w: 52, h: 52 },
      { x: 1168, y: 272, w: 68, h: 40 },
      { x: 1272, y: 272, w: 76, h: 44 },
      { x: 1208, y: 312, w: 96, h: 32 },
      { x: 1340, y: 304, w: 68, h: 40 },
      { x: 252, y: 472, w: 160, h: 44 },
      { x: 156, y: 504, w: 68, h: 40 },
      { x: 72, y: 508, w: 44, h: 40 },
      { x: 152, y: 668, w: 96, h: 72 },
      { x: 272, y: 708, w: 76, h: 44 },
      { x: 404, y: 708, w: 84, h: 48 },
      { x: 176, y: 764, w: 76, h: 44 },
      { x: 1212, y: 504, w: 52, h: 36 },
      { x: 1272, y: 504, w: 52, h: 36 },
      { x: 1332, y: 504, w: 52, h: 36 },
      { x: 1392, y: 504, w: 48, h: 36 },
      { x: 1164, y: 684, w: 116, h: 36 },
      { x: 1288, y: 704, w: 44, h: 28 },
      { x: 1332, y: 744, w: 52, h: 32 },
      { x: 1052, y: 684, w: 68, h: 40 },
      { x: 640, y: 860, w: 42, h: 110 },
      { x: 860, y: 860, w: 42, h: 110 },
    ],
  },
};

export const RAVE_PROPS: PropDef[] = [];

export const RAVE_CAST: NpcDef[] = [];
