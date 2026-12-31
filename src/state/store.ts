export type Lang = "es" | "en";
export type ZoneId = "apartment" | "mami" | "street" | "dream" | "brossnet" | "capitol";
export type PrologueTone = "gentle" | "direct" | "warm";
export type PrologueSleep = "awake" | "restless";
export type PrologueWorry = "work" | "alone";
export type PrologueWho = "nobody" | "coworker";

export interface PrologueSave {
  done: boolean;
  step: string;
  name: string;
  tone: PrologueTone;
  sleep: PrologueSleep;
  worry: PrologueWorry;
  who: PrologueWho;
  bonded: boolean;
}

export const MEMORY_IDS = [
  "identity",
  "psychologist",
  "developer",
  "philosophy",
  "sentinell",
  "aura",
  "churn",
  "cuchulink",
  "kaikei",
  "sos",
  "ataraxia",
  "futbol",
  "gameboy",
  "clubnintendo",
  "pumpitup",
] as const;

export const PET_IDS = [
  "tutuke",
  "mew",
  "isis",
  "sajani",
  "chispita",
  "nube",
  "koda",
  "axolux",
  "noctis",
  "byte",
] as const;

export const ITEM_IDS = [
  "bone",
  "laser",
  "yarn",
  "coffee",
  "dish",
  "journal",
  "controller",
  "vinyl",
  "arrow",
  "usb",
  "trophy",
  "crystal",
  "churu",
  "dish2",
  "churu2",
  "key",
] as const;

export type RescuerName = string;
export type PlayerName = string;

export function cleanRescuerName(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, 12);
}

export function cleanPlayerName(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, 12);
}

export type MemoryId = (typeof MEMORY_IDS)[number];
export type PetId = (typeof PET_IDS)[number];
export type ItemId = (typeof ITEM_IDS)[number];

export type DreamArchetypeId = "axolux" | "noctis" | "byte";

export interface SaveData {
  lang: Lang;
  muted: boolean;
  zone: ZoneId;
  x: number;
  y: number;
  hasGear: boolean;
  memories: MemoryId[];
  pets: PetId[];
  items: ItemId[];
  flags: Record<string, boolean>;
  started: boolean;
  finaleSeen: boolean;
  layout: number;
  rescuerName: RescuerName;
  playerName: PlayerName;
  playerNamePending: boolean;
  following: PetId | null;
  /** Additional quest pets trailing the first follower, in recruitment order. */
  followingExtra?: PetId[];
  /** Unscaled dream-map positions after an archetype flees (survives leave/return). */
  dreamPetPos: Partial<Record<DreamArchetypeId, { x: number; y: number }>>;
  nyxName: string;
  prologue: PrologueSave;
  /** Frozen save taken just before the final rave choice. */
  preRaveCheckpoint?: boolean;
}

const SAVE_KEY = "shigeru-world-save-v1";

type Listener = () => void;

function detectLang(): Lang {
  const params = new URLSearchParams(window.location.search);
  const query = params.get("lang");
  if (query === "en" || query === "es") return query;
  const stored = localStorage.getItem("shigeru-world-lang");
  if (stored === "en" || stored === "es") return stored;
  const nav = navigator.language.toLowerCase();
  if (nav.startsWith("en")) return "en";
  return "es";
}

function freshSave(lang: Lang, muted: boolean): SaveData {
  return {
    lang,
    muted,
    zone: "street",
    x: 4520,
    y: 1200,
    hasGear: false,
    memories: [],
    pets: [],
    items: [],
    flags: {},
    started: false,
    finaleSeen: false,
    layout: 4,
    rescuerName: "",
    playerName: "",
    playerNamePending: false,
    following: null,
    dreamPetPos: {},
    nyxName: "Nyx",
    prologue: freshPrologue(),
  };
}

function freshPrologue(): PrologueSave {
  return {
    done: false,
    step: "arrive",
    name: "Nyx",
    tone: "gentle",
    sleep: "awake",
    worry: "work",
    who: "nobody",
    bonded: false,
  };
}

function mainGameStarted(parsed: Partial<SaveData>): boolean {
  const flags = parsed.flags ?? {};
  return Boolean(
    flags.introSeen ||
    Object.keys(flags).length > 0 ||
    (parsed.items ?? []).length > 0 ||
    (parsed.pets ?? []).length > 0 ||
    (parsed.memories ?? []).length > 0 ||
    parsed.hasGear ||
    parsed.finaleSeen ||
    (parsed.zone && parsed.zone !== "street") ||
    (typeof parsed.x === "number" && parsed.x !== 672) ||
    (typeof parsed.y === "number" && parsed.y !== 1120),
  );
}

function readPrologue(parsed: Partial<SaveData>): PrologueSave {
  const fallback = freshPrologue();
  const saved = parsed.prologue;
  if (saved && typeof saved === "object") {
    const tones: PrologueTone[] = ["gentle", "direct", "warm"];
    const sleeps: PrologueSleep[] = ["awake", "restless"];
    const worries: PrologueWorry[] = ["work", "alone"];
    const whos: PrologueWho[] = ["nobody", "coworker"];
    return {
      done: Boolean(saved.done),
      step: typeof saved.step === "string" && saved.step ? saved.step : "arrive",
      name: cleanNyxName(saved.name ?? parsed.nyxName),
      tone: tones.includes(saved.tone) ? saved.tone : "gentle",
      sleep: sleeps.includes(saved.sleep) ? saved.sleep : "awake",
      worry: worries.includes(saved.worry) ? saved.worry : "work",
      who: whos.includes(saved.who) ? saved.who : "nobody",
      bonded: Boolean(saved.bonded),
    };
  }
  if (parsed.started && mainGameStarted(parsed)) return { ...fallback, done: true, name: cleanNyxName(parsed.nyxName) };
  return { ...fallback, name: cleanNyxName(parsed.nyxName) };
}

export function cleanNyxName(value: unknown): string {
  if (typeof value !== "string") return "Nyx";
  const cleaned = value.replace(/\s+/g, " ").trim().slice(0, 16);
  return cleaned || "Nyx";
}

const DREAM_ARCHETYPE_IDS: DreamArchetypeId[] = ["axolux", "noctis", "byte"];

function readDreamPetPos(raw: unknown): Partial<Record<DreamArchetypeId, { x: number; y: number }>> {
  if (!raw || typeof raw !== "object") return {};
  const out: Partial<Record<DreamArchetypeId, { x: number; y: number }>> = {};
  for (const id of DREAM_ARCHETYPE_IDS) {
    const spot = (raw as Record<string, unknown>)[id];
    if (!spot || typeof spot !== "object") continue;
    const x = (spot as { x?: unknown }).x;
    const y = (spot as { y?: unknown }).y;
    if (typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y)) {
      out[id] = { x, y };
    }
  }
  return out;
}

export function nyxDisplayName(data: SaveData = store.data): string {
  return cleanNyxName(data.nyxName);
}

export function playerDisplayName(lang: Lang = store.data.lang, data: SaveData = store.data): string {
  const named = cleanPlayerName(data.playerName);
  if (named) return named;
  return lang === "es" ? "Tú" : "You";
}

export function withNyxName(text: string, name = nyxDisplayName()): string {
  if (name === "Nyx") return text;
  return text.replaceAll("NYX", name.toLocaleUpperCase()).replaceAll("Nyx", name);
}

function migrateItems(items: ItemId[], flags: Record<string, boolean>, pets: PetId[]): ItemId[] {
  const next: ItemId[] = [];
  const add = (id: ItemId) => {
    if (!next.includes(id)) next.push(id);
  };
  items.forEach((id) => {
    if (id === "dish2") add("dish");
    else if (id === "churu2") add("churu");
    else if ((ITEM_IDS as readonly string[]).includes(id)) add(id);
  });
  const rescued = (id: PetId) => pets.includes(id) || Boolean(flags[`home_${id}`]) || Boolean(flags[`rescued_${id}`]);
  if (rescued("chispita")) {
    const index = next.indexOf("dish");
    if (index >= 0) next.splice(index, 1);
  }
  if (rescued("nube")) {
    const index = next.indexOf("churu");
    if (index >= 0) next.splice(index, 1);
  }
  return next;
}

function migrateDreamBrief(flags: Record<string, boolean>): Record<string, boolean> {
  if (flags.hypnosisDone || flags.dreamEntered || flags.nyxGone || flags.nyxGoodbye) {
    return { ...flags, dreamBriefed: true };
  }
  return flags;
}

function loadSave(): SaveData {
  const lang = detectLang();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return freshSave(lang, false);
    const parsed = JSON.parse(raw) as SaveData;
    const migrated = {
      ...freshSave(lang, false),
      ...parsed,
      lang,
      memories: (parsed.memories ?? []).filter((id) => (MEMORY_IDS as readonly string[]).includes(id)),
      pets: parsed.pets ?? [],
      items: migrateItems(parsed.items ?? [], parsed.flags ?? {}, parsed.pets ?? []),
      flags: migrateDreamBrief(parsed.flags ?? {}),
      layout: 4,
      rescuerName: cleanRescuerName(parsed.rescuerName),
      playerName: cleanPlayerName(parsed.playerName),
      playerNamePending: Boolean(parsed.playerNamePending) && !cleanPlayerName(parsed.playerName),
      following: parsed.following ?? null,
      dreamPetPos: readDreamPetPos(parsed.dreamPetPos),
      nyxName: cleanNyxName(parsed.nyxName),
      prologue: readPrologue(parsed),
    };
    if (parsed.followingExtra !== undefined) {
      const extra = Array.isArray(parsed.followingExtra) ? parsed.followingExtra : [];
      const clean: PetId[] = [];
      for (const id of extra) {
        if (
          (id === "tutuke" || id === "sajani" || id === "isis" || id === "mew") &&
          id !== migrated.following &&
          !clean.includes(id) &&
          !migrated.flags[`home_${id}`]
        ) clean.push(id);
      }
      if (!migrated.following && clean.length) migrated.following = clean.shift() ?? null;
      if (clean.length) migrated.followingExtra = clean;
      else delete migrated.followingExtra;
    }
    if (parsed.layout !== 2 && parsed.layout !== 3 && parsed.layout !== 4 && migrated.zone === "apartment") {
      migrated.x = 768;
      migrated.y = 819;
    }
    if (parsed.layout !== 3 && parsed.layout !== 4 && migrated.zone === "mami") {
      migrated.x = 778;
      migrated.y = 900;
    }
    if (parsed.layout !== 4 && (migrated.zone === "street" || migrated.zone === "dream")) {
      migrated.zone = "apartment";
      migrated.x = 768;
      migrated.y = 819;
    }
    return migrated;
  } catch {
    return freshSave(lang, false);
  }
}

class GameStore {
  data: SaveData = loadSave();
  uiLock = false;
  private listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.persist();
    this.listeners.forEach((listener) => listener());
  }

  private checkpoint: SaveData | null = null;
  private resumeCheckpoint = false;

  initializeCheckpoint(): void {
    const d = this.data;
    const f = d.flags;
    const legacy = d.finaleSeen || f.nyxEnding || f.nyxEndingDone || f.nyxEndingMetal ||
      Object.keys(f).some((key) => f[key] && key !== "raveInvited" && /^rave/i.test(key));
    if (!d.preRaveCheckpoint && !legacy) return;
    const snapshot = JSON.parse(JSON.stringify(d)) as SaveData;
    snapshot.preRaveCheckpoint = true;
    snapshot.finaleSeen = false;
    for (const key of Object.keys(snapshot.flags)) {
      if (/^nyx(Ending|Redeemed|WhiteThreshold|Redemption|HappyEnding)/.test(key) || (key !== "raveInvited" && /^rave/i.test(key))) delete snapshot.flags[key];
    }
    this.checkpoint = snapshot;
    this.data = JSON.parse(JSON.stringify(snapshot)) as SaveData;
  }

  savePreRaveCheckpoint(zone: ZoneId, x: number, y: number): void {
    if (this.checkpoint) return;
    this.data.zone = zone;
    this.data.x = x;
    this.data.y = y;
    this.data.preRaveCheckpoint = true;
    this.persist();
    this.checkpoint = JSON.parse(JSON.stringify(this.data)) as SaveData;
  }

  consumeResumeCheckpoint(): boolean {
    const pending = this.resumeCheckpoint;
    this.resumeCheckpoint = false;
    return pending;
  }

  hasPreRaveCheckpoint(): boolean {
    return this.checkpoint !== null;
  }

  persist(): void {
    if (this.checkpoint) return;
    localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    localStorage.setItem("shigeru-world-lang", this.data.lang);
  }

  hasSave(): boolean {
    return this.data.started;
  }

  setLang(lang: Lang): void {
    this.data.lang = lang;
    this.notify();
  }

  toggleLang(): void {
    this.setLang(this.data.lang === "es" ? "en" : "es");
  }

  setMuted(muted: boolean): void {
    this.data.muted = muted;
    this.notify();
  }

  toggleMute(): void {
    this.setMuted(!this.data.muted);
  }

  startNew(): void {
    const { lang, muted } = this.data;
    this.checkpoint = null;
    this.resumeCheckpoint = false;
    this.data = freshSave(lang, muted);
    this.data.started = true;
    this.data.playerNamePending = true;
    this.notify();
  }

  needsPlayerName(): boolean {
    return this.data.playerNamePending && !cleanPlayerName(this.data.playerName);
  }

  setPlayerName(name: PlayerName): void {
    const cleaned = cleanPlayerName(name);
    if (!cleaned) return;
    this.data.playerName = cleaned;
    this.data.playerNamePending = false;
    this.notify();
  }

  continueGame(): void {
    if (this.checkpoint) {
      this.data = JSON.parse(JSON.stringify(this.checkpoint)) as SaveData;
      this.resumeCheckpoint = true;
    }
    this.data.started = true;
    this.notify();
  }

  setPosition(zone: ZoneId, x: number, y: number): void {
    this.data.zone = zone;
    this.data.x = x;
    this.data.y = y;
    this.persist();
  }

  giveGear(): void {
    this.data.hasGear = true;
    this.notify();
  }

  addItem(item: ItemId): boolean {
    if (this.data.items.includes(item)) return false;
    this.data.items.push(item);
    this.notify();
    return true;
  }

  hasItem(item: ItemId): boolean {
    return this.data.items.includes(item);
  }

  removeItem(item: ItemId): boolean {
    const index = this.data.items.indexOf(item);
    if (index < 0) return false;
    this.data.items.splice(index, 1);
    this.notify();
    return true;
  }

  rescuePet(pet: PetId): boolean {
    if (this.data.pets.includes(pet)) return false;
    this.data.pets.push(pet);
    this.notify();
    return true;
  }

  unlockMemory(memory: MemoryId): boolean {
    if (this.data.memories.includes(memory)) return false;
    this.data.memories.push(memory);
    this.notify();
    return true;
  }

  setFlag(flag: string): void {
    this.data.flags[flag] = true;
    this.notify();
  }

  clearFlag(flag: string): void {
    if (!this.data.flags[flag]) return;
    delete this.data.flags[flag];
    this.notify();
  }

  setRescuerName(name: RescuerName): void {
    const cleaned = cleanRescuerName(name);
    if (!cleaned) return;
    this.data.rescuerName = cleaned;
    this.data.flags.rescuerNamedByPlayer = true;
    this.notify();
  }

  setNyxName(name: string): void {
    this.data.nyxName = cleanNyxName(name);
    this.notify();
  }

  prologueDone(): boolean {
    return this.data.prologue.done;
  }

  savePrologue(progress: PrologueSave): void {
    this.data.prologue = {
      ...progress,
      name: cleanNyxName(progress.name),
      done: false,
    };
    this.data.nyxName = this.data.prologue.name;
    this.persist();
  }

  completePrologue(name: string): void {
    const chosen = cleanNyxName(name);
    this.data.nyxName = chosen;
    this.data.prologue = { ...this.data.prologue, done: true, name: chosen };
    this.notify();
  }

  followedPets(): PetId[] {
    const out: PetId[] = [];
    const extra = Array.isArray(this.data.followingExtra) ? this.data.followingExtra : [];
    for (const id of [this.data.following, ...extra]) {
      if (id && !out.includes(id)) out.push(id);
    }
    return out;
  }

  isFollowedPet(id: string): boolean {
    return this.followedPets().some((pet) => pet === id);
  }

  private writeFollowedPets(pets: PetId[]): void {
    this.data.following = pets[0] ?? null;
    if (pets.length > 1) this.data.followingExtra = pets.slice(1);
    else delete this.data.followingExtra;
  }

  setFollowing(pet: PetId | null): void {
    this.writeFollowedPets(pet ? [pet] : []);
    this.notify();
  }

  addFollowing(pet: PetId): void {
    const pets = this.followedPets();
    if (pets.includes(pet)) return;
    this.writeFollowedPets([...pets, pet]);
    this.notify();
  }

  /** Save the whole following party as home in a single write. */
  deliverAllFollowedPets(pets: PetId[]): void {
    this.writeFollowedPets([]);
    for (const pet of pets) {
      this.data.flags[`home_${pet}`] = true;
      if (!this.data.pets.includes(pet)) this.data.pets.push(pet);
    }
    this.notify();
  }

  setDreamPetPos(pet: DreamArchetypeId, pos: { x: number; y: number } | null): void {
    if (!pos) {
      delete this.data.dreamPetPos[pet];
    } else {
      this.data.dreamPetPos[pet] = { x: pos.x, y: pos.y };
    }
    this.persist();
  }

  hasFlag(flag: string): boolean {
    return Boolean(this.data.flags[flag]);
  }

  markFinale(): void {
    this.savePreRaveCheckpoint(this.data.zone, this.data.x, this.data.y);
    this.data.finaleSeen = true;
    this.notify();
  }

  dateReady(): boolean {
    return Boolean(this.data.flags.nyxGoodbye);
  }

  dateComplete(): boolean {
    return Boolean(this.data.flags.dinnerDone && this.data.flags.photoDone && this.data.flags.pumpDone);
  }

  finaleReady(): boolean {
    return Boolean(this.data.flags.nyxGone && this.data.flags.nyxGoodbye && this.dateComplete() && (this.data.flags.hugoDateTalk || this.data.finaleSeen));
  }

  setUiLock(locked: boolean): void {
    this.uiLock = locked;
    this.listeners.forEach((listener) => listener());
  }
}

export const store = new GameStore();
store.initializeCheckpoint();
