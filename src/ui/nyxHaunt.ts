/** Haunted-title state for the Nyx loop. Stored apart from the save so the save is never touched. */
export const HAUNT_KEY = "shigeru-world-nyx-haunt";

export type HauntState = "title" | "loop" | "awaken";

export function readHaunt(): HauntState | null {
  try {
    const v = localStorage.getItem(HAUNT_KEY);
    return v === "title" || v === "loop" || v === "awaken" ? v : null;
  } catch {
    return null;
  }
}

export function writeHaunt(state: HauntState | null): void {
  try {
    if (state) localStorage.setItem(HAUNT_KEY, state);
    else localStorage.removeItem(HAUNT_KEY);
  } catch {
    /* storage unavailable */
  }
}
