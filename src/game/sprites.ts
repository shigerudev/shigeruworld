export type SpriteDir = "down" | "up" | "left" | "right";

export interface CleanSpriteSheet {
  frame_width: number;
  frame_height: number;
  frame_count: number;
  frames: Record<SpriteDir, number[]>;
}

export interface CleanSpriteManifest {
  cell_width: number;
  cell_height: number;
  baseline_y: number;
  characters: Record<string, CleanSpriteSheet>;
}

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
};

export function actorScale(char: string): number {
  if (char === "saulo") return 0.78;
  return PET_SCALE[char] ?? 1;
}
