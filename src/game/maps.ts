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
    items: [],
    spots: [
      { id: "pc", x: 445, y: 478 },
      { id: "trophy", x: 653, y: 408 },
      { id: "bookshelf", x: 248, y: 430 },
      { id: "console", x: 1228, y: 432 },
      { id: "rug", x: 899, y: 563 },
    ],
    // Spawn south of the sidewalk planter collision (clear at y>=1400).
    doors: [{ id: "toStreet", x: 708, y: 938, w: 120, h: 78, to: "street", spawnX: 672, spawnY: 1400 }],
    rug: { x: 707, y: 410, w: 384, h: 307 },
    solids: [
      { x: 0, y: 0, w: 1536, h: 228 },
      { x: 700, y: 228, w: 430, h: 108 },
      { x: 0, y: 0, w: 46, h: 1024 },
      { x: 1486, y: 0, w: 50, h: 1024 },
      { x: 0, y: 974, w: 704, h: 50 },
      { x: 832, y: 974, w: 704, h: 50 },
      { x: 308, y: 214, w: 292, h: 156 },
      { x: 408, y: 366, w: 88, h: 92 },
      { x: 606, y: 156, w: 108, h: 230 },
      { x: 1096, y: 312, w: 272, h: 128 },
      { x: 1034, y: 326, w: 70, h: 62 },
      { x: 1384, y: 328, w: 96, h: 96 },
      { x: 58, y: 516, w: 108, h: 138 },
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
    spots: [
      { id: "photos", x: 1368, y: 640 },
      { id: "futbol", x: 1188, y: 878 },
      { id: "gameboy", x: 1246, y: 862 },
      { id: "clubnintendo", x: 1315, y: 842 },
    ],
    // Spawn on open sidewalk south of the Comedor Mami planter collision (clear at y>=1400).
    doors: [{ id: "toStreet", x: 708, y: 952, w: 140, h: 68, to: "street", spawnX: 1752, spawnY: 1400 }],
    solids: [
      { x: 0, y: 0, w: 1536, h: 78 },
      { x: 0, y: 0, w: 56, h: 1024 },
      { x: 1488, y: 0, w: 48, h: 1024 },
      { x: 0, y: 968, w: 700, h: 56 },
      { x: 856, y: 968, w: 680, h: 56 },
      { x: 64, y: 156, w: 1428, h: 248 },
      { x: 1396, y: 404, w: 92, h: 236 },
      { x: 64, y: 548, w: 188, h: 264 },
      { x: 48, y: 792, w: 128, h: 168 },
      { x: 1378, y: 748, w: 108, h: 156 },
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
    // Keep the fallback spawn on open sidewalk — not inside a building door rect.
    spawn: { x: 224, y: 480 },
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
      { id: "toApartment", x: 211, y: 268, w: 86, h: 105, to: "apartment", spawnX: APARTMENT_SPAWN.x, spawnY: APARTMENT_SPAWN.y },
      { id: "toMami", x: 546, y: 286, w: 76, h: 92, to: "mami", spawnX: MAMI_SPAWN.x, spawnY: MAMI_SPAWN.y },
      { id: "toBrossnet", x: 996, y: 292, w: 80, h: 86, to: "brossnet", spawnX: 768, spawnY: 900 },
      { id: "toCapitol", x: 1338, y: 292, w: 78, h: 86, to: "capitol", spawnX: 768, spawnY: 900 },
    ],
    solids: [
      { x: 0, y: 0, w: 1536, h: 16 },
      { x: 0, y: 0, w: 16, h: 1024 },
      { x: 1520, y: 0, w: 16, h: 1024 },
      { x: 0, y: 1008, w: 1536, h: 16 },
      { x: 36, y: 16, w: 160, h: 352 },
      { x: 306, y: 16, w: 76, h: 352 },
      { x: 392, y: 20, w: 154, h: 348 },
      { x: 622, y: 20, w: 150, h: 348 },
      { x: 776, y: 16, w: 220, h: 352 },
      { x: 1076, y: 16, w: 100, h: 352 },
      { x: 1176, y: 16, w: 162, h: 352 },
      { x: 1416, y: 16, w: 104, h: 352 },
    ],
  },
  brossnet: {
    id: "brossnet",
    cols: 48,
    rows: 32,
    bgm: "bgm_brossnet",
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
    doors: [{ id: "toStreet", x: 700, y: 948, w: 140, h: 70, to: "street", spawnX: 3108, spawnY: 1400 }],
    solids: [
      { x: 0, y: 0, w: 1536, h: 72 },
      { x: 0, y: 0, w: 48, h: 1024 },
      { x: 1488, y: 0, w: 48, h: 1024 },
      { x: 0, y: 968, w: 700, h: 56 },
      { x: 848, y: 968, w: 688, h: 56 },
      { x: 56, y: 88, w: 70, h: 250 },
      { x: 140, y: 150, w: 620, h: 296 },
      { x: 250, y: 360, w: 48, h: 42 },
      { x: 760, y: 150, w: 430, h: 308 },
      { x: 900, y: 350, w: 70, h: 70 },
      { x: 1354, y: 150, w: 128, h: 350 },
    ],
  },
  capitol: {
    id: "capitol",
    cols: 48,
    rows: 32,
    bgm: "bgm_capitol",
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
    spots: [{ id: "pumpitup", x: 778, y: 414 }],
    doors: [{ id: "toStreet", x: 700, y: 948, w: 140, h: 70, to: "street", spawnX: 4134, spawnY: 1400 }],
    solids: [
      { x: 0, y: 0, w: 1536, h: 262 },
      { x: 0, y: 0, w: 52, h: 1024 },
      { x: 1484, y: 0, w: 52, h: 1024 },
      { x: 0, y: 968, w: 700, h: 56 },
      { x: 848, y: 968, w: 688, h: 56 },
      { x: 56, y: 80, w: 120, h: 200 },
      { x: 470, y: 200, w: 56, h: 70 },
      { x: 640, y: 90, w: 250, h: 210 },
      { x: 980, y: 200, w: 56, h: 70 },
      { x: 1280, y: 70, w: 180, h: 50 },
      { x: 74, y: 124, w: 134, h: 186 },
      { x: 346, y: 168, w: 184, h: 172 },
      { x: 1004, y: 166, w: 190, h: 172 },
      { x: 46, y: 292, w: 106, h: 424 },
      { x: 1370, y: 270, w: 106, h: 434 },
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
      // Homes are the first waypoint of DREAM_PET_ESCAPE_CYCLES: open, reachable, never behind a prop.
      { id: "axolux", x: 396, y: 690 },
      { id: "noctis", x: 1206, y: 762 },
      { id: "byte", x: 985, y: 540 },
    ],
    items: [],
    spots: [
      // Stand south of the brain capsule solid so Ataraxia is reachable on foot.
      { id: "shrine", x: 404, y: 490 },
    ],
    doors: [{ id: "returnPortal", x: 700, y: 930, w: 140, h: 70, to: "apartment", spawnX: 899, spawnY: 690 }],
    solids: [],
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
      { id: "rescuer", char: "chica_rescatista", x: 760, y: 650 },
    ],
    raveSolids: [],
  },
};

/**
 * Cyclic escape waypoints per dream archetype, in unscaled 1536x1024 map pixels (multiply by mapScale).
 * Index 0 is the pet home; after the last point the cycle returns to it.
 */
export const DREAM_PET_ESCAPE_CYCLES: Record<"axolux" | "noctis" | "byte", Array<{ x: number; y: number }>> = {
  axolux: [
    { x: 396, y: 690 },
    { x: 180, y: 682 },
    { x: 150, y: 500 },
    { x: 490, y: 494 },
  ],
  noctis: [
    { x: 1206, y: 762 },
    { x: 1455, y: 656 },
    { x: 1262, y: 468 },
    { x: 1080, y: 484 },
  ],
  byte: [
    { x: 985, y: 540 },
    { x: 790, y: 660 },
    { x: 590, y: 542 },
    { x: 768, y: 424 },
  ],
};

export const RAVE_PROPS: PropDef[] = [];

export const RAVE_CAST: NpcDef[] = [];
