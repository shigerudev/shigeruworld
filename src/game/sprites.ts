export type SpriteDir = "down" | "up" | "left" | "right";

export interface CleanSpriteSheet {
  frame_width: number;
  frame_height: number;
  frame_count: number;
  frames: Record<SpriteDir, number[]>;
  /** Walk cycle. Sitters keep the seated pose in `frames` and step only on these. */
  walk?: Record<SpriteDir, number[]>;
}

export interface CleanSpriteManifest {
  cell_width: number;
  cell_height: number;
  baseline_y: number;
  characters: Record<string, CleanSpriteSheet>;
}

/** Opaque content height of each clean sprite, used to keep pets near 0.6× adult height. */
export const PET_CONTENT_H: Record<string, number> = {
  tutuke: 42,
  mew: 58,
  isis: 55,
  sajani: 40,
  chispita: 56,
  nube: 58,
  koda: 53,
  axolux: 42,
  noctis: 57,
  byte: 57,
  sheldon: 58,
  amy: 58,
  dexter: 58,
};

export const PET_SCALE: Record<string, number> = {
  tutuke: 0.82,
  mew: 0.58,
  isis: 0.62,
  sajani: 0.86,
  chispita: 0.64,
  nube: 0.58,
  koda: 0.68,
  axolux: 0.82,
  noctis: 0.62,
  byte: 0.6,
  sheldon: 0.58,
  amy: 0.58,
  dexter: 0.58,
};

/** Illustrated-room adults are drawn at 3× so they stand about 1.2× a chair. */
export const APARTMENT_ADULT_SCALE = 3;
export const ADULT_CONTENT_H = 56;

export function actorScale(char: string, illustrated = false): number {
  if (!illustrated) {
    if (char === "saulo") return 0.78;
    return PET_SCALE[char] ?? 1;
  }
  if (char === "saulo") return APARTMENT_ADULT_SCALE * 0.78;
  const petHeight = PET_CONTENT_H[char];
  if (petHeight) {
    const target = ADULT_CONTENT_H * APARTMENT_ADULT_SCALE * 0.6;
    return target / petHeight;
  }
  return APARTMENT_ADULT_SCALE;
}

export function adultHeight(illustrated: boolean): number {
  return ADULT_CONTENT_H * (illustrated ? APARTMENT_ADULT_SCALE : 1);
}
