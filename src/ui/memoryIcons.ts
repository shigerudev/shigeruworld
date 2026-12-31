import type { MemoryId } from "../state/store";

/** One icon per memory, shared by the diary and the unlock popup. */
export const MEMORY_ICONS: Record<MemoryId, string> = {
  identity: "badge_identity",
  psychologist: "item_journal",
  developer: "badge_developer",
  philosophy: "badge_philosophy",
  sentinell: "badge_repair",
  aura: "badge_design",
  churn: "badge_play",
  cuchulink: "badge_home",
  trustlink: "badge_justice",
  kaikei: "badge_pets",
  sos: "badge_sos",
  ataraxia: "item_crystal",
  futbol: "memory_futbol",
  gameboy: "memory_gameboy",
  clubnintendo: "memory_clubnintendo",
  pumpitup: "memory_pumpitup",
};

export function memoryIcon(id: MemoryId): string {
  return "./game/icons/" + MEMORY_ICONS[id] + ".png";
}
