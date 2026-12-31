import { store } from "../state/store";

export type UiBgmId = "intro" | "neglected" | "nyxEnding" | "nyxSuccubus" | "nyxAngelic";

const TRACKS: Record<UiBgmId, string> = {
  intro: "./__cursor/assets/audio/bgm_intro.ogg",
  neglected: "./__cursor/assets/audio/bgm_apartment_neglected.ogg",
  nyxEnding: "./__cursor/assets/audio/bgm_nyx_ending.ogg",
  nyxSuccubus: "./__cursor/assets/audio/bgm_nyx_succubus_metal.ogg",
  nyxAngelic: "./__cursor/assets/audio/bgm_nyx_redemption_angelic.ogg",
};

const TARGET_VOLUME = 0.4;
const FADE_MS = 1400;
const PUNCHY_FADE_MS = 300;

export type UiBgmSetOptions = {
  /** Short ~0.3s cut/fade — used at the succubus transformation hit. */
  punchy?: boolean;
};

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

interface FadeJob {
  audio: HTMLAudioElement;
  from: number;
  to: number;
  start: number;
  duration: number;
  stopAtEnd: boolean;
}

class UiBgmController {
  private current: HTMLAudioElement | null = null;
  private currentId: UiBgmId | null = null;
  private desired: UiBgmId | null = null;
  private jobs: FadeJob[] = [];
  private raf = 0;
  private unlocked = false;
  private unlockBound = false;
  private lastMuted = store.data.muted;
  private muteUnsub: (() => void) | null = null;
  private pool = new Map<UiBgmId, HTMLAudioElement>();
  private nextFadeMs = FADE_MS;

  init(): void {
    if (this.unlockBound) return;
    this.unlockBound = true;
    this.lastMuted = store.data.muted;
    const unlock = () => {
      this.unlocked = true;
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      if (this.desired && !store.data.muted) this.apply(this.desired);
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    this.muteUnsub = store.subscribe(() => {
      if (store.data.muted === this.lastMuted) return;
      this.lastMuted = store.data.muted;
      if (store.data.muted) this.silencePlaying();
      else if (this.desired) this.apply(this.desired);
    });
  }

  dispose(): void {
    this.set(null);
    this.muteUnsub?.();
    this.muteUnsub = null;
  }

  /** Test/debug snapshot — not used by gameplay. */
  snapshot(): { desired: UiBgmId | null; currentId: UiBgmId | null; unlocked: boolean; paused: boolean; volume: number } {
    return {
      desired: this.desired,
      currentId: this.currentId,
      unlocked: this.unlocked,
      paused: this.current?.paused ?? true,
      volume: this.current?.volume ?? 0,
    };
  }

  /** Request a track, or null to stop UI BGM. Crossfades; no-ops if already current. */
  set(id: UiBgmId | null, opts?: UiBgmSetOptions): void {
    this.init();
    this.desired = id;
    this.nextFadeMs = opts?.punchy ? PUNCHY_FADE_MS : FADE_MS;
    if (!id) {
      this.crossfade(null);
      return;
    }
    if (store.data.muted) {
      this.silencePlaying();
      return;
    }
    this.apply(id);
  }

  private apply(id: UiBgmId): void {
    if (this.currentId === id && this.current && !this.current.paused) return;
    if (!this.unlocked) {
      const probe = this.audioFor(id);
      void probe
        .play()
        .then(() => {
          this.unlocked = true;
          if (this.desired === id && !store.data.muted) this.crossfade(id);
          else {
            probe.pause();
            probe.currentTime = 0;
          }
        })
        .catch(() => {
          // Wait for unlock gesture — no error spam, no double start.
        });
      return;
    }
    this.crossfade(id);
  }

  /** Gentle volume swell for the happy ending kiss. */
  swell(): () => void {
    const audio = this.current;
    if (!audio || this.currentId !== "nyxAngelic" || store.data.muted || audio.paused) return () => undefined;
    this.enqueueFade(audio, audio.volume, 0.62, false, 1300);
    const timer = window.setTimeout(() => {
      if (this.current === audio && this.currentId === "nyxAngelic" && !store.data.muted) {
        this.enqueueFade(audio, audio.volume, TARGET_VOLUME, false, 1600);
      }
    }, 1600);
    return () => {
      window.clearTimeout(timer);
      if (this.current === audio && this.currentId === "nyxAngelic" && !store.data.muted) {
        this.enqueueFade(audio, audio.volume, TARGET_VOLUME, false, 600);
      }
    };
  }

  private audioFor(id: UiBgmId): HTMLAudioElement {
    let audio = this.pool.get(id);
    if (!audio) {
      audio = new Audio(TRACKS[id]);
      audio.loop = true;
      audio.preload = "auto";
      audio.volume = 0;
      this.pool.set(id, audio);
    }
    return audio;
  }

  private crossfade(id: UiBgmId | null): void {
    if (this.currentId === id && this.current && !this.current.paused) return;

    const previous = this.current;
    const fadeMs = this.nextFadeMs;
    this.nextFadeMs = FADE_MS;
    if (!id) {
      this.current = null;
      this.currentId = null;
      if (previous) this.enqueueFade(previous, previous.volume, 0, true, fadeMs);
      return;
    }

    const next = this.audioFor(id);
    if (previous === next) {
      this.current = next;
      this.currentId = id;
      void next.play().catch(() => undefined);
      this.enqueueFade(next, next.volume, TARGET_VOLUME, false, fadeMs);
      return;
    }

    this.current = next;
    this.currentId = id;
    if (next.paused) {
      next.currentTime = 0;
      void next.play().catch(() => undefined);
    }
    this.enqueueFade(next, next.volume > 0 ? next.volume : 0, TARGET_VOLUME, false, fadeMs);
    if (previous && previous !== next) this.enqueueFade(previous, previous.volume, 0, true, fadeMs);
  }

  private enqueueFade(
    audio: HTMLAudioElement,
    from: number,
    to: number,
    stopAtEnd: boolean,
    duration = FADE_MS,
  ): void {
    this.jobs = this.jobs.filter((job) => job.audio !== audio);
    this.jobs.push({ audio, from, to, start: now(), duration, stopAtEnd });
    if (!this.raf) this.raf = requestAnimationFrame(() => this.tick());
  }

  private tick(): void {
    const tNow = now();
    const remaining: FadeJob[] = [];
    for (const job of this.jobs) {
      const t = Math.min(1, (tNow - job.start) / job.duration);
      job.audio.volume = Math.max(0, Math.min(1, job.from + (job.to - job.from) * t));
      if (t < 1) {
        remaining.push(job);
        continue;
      }
      job.audio.volume = job.to;
      if (job.stopAtEnd) {
        job.audio.pause();
        job.audio.currentTime = 0;
      }
    }
    this.jobs = remaining;
    this.raf = remaining.length ? requestAnimationFrame(() => this.tick()) : 0;
  }

  private silencePlaying(): void {
    this.jobs = [];
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.pool.forEach((audio) => {
      audio.pause();
    });
  }
}

export const uiBgm = new UiBgmController();

/** Which UI BGM the Nyx alternate ending should own given save flags. */
export function nyxEndingUiBgm(): UiBgmId {
  if (store.hasFlag("nyxEndingDone") || store.hasFlag("nyxEndingMetal")) return "nyxSuccubus";
  return "nyxEnding";
}
