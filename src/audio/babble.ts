import { store } from "../state/store";

/** Procedural Animal-Crossing/Undertale-style dialogue blips (Web Audio, no samples). */
export type BabbleVoice =
  | "female"
  | "male"
  | "childMale"
  | "nyx"
  | "nyxSuccubus"
  | "cat"
  | "catSheldon"
  | "catAmy"
  | "catDexter"
  | "dog"
  | "bird"
  | "owl"
  | "turkey"
  | "axolotl"
  | "agent"
  | "narrator";

const FEMALE = new Set(["amelia", "mami", "pao", "neih", "rescuer"]);
const MALE = new Set(["hugo", "player", "dax", "dash", "orsy", "friend"]);
const CHILD_MALE = new Set(["saulo"]);
const CAT = new Set(["mew", "isis", "nube", "byte"]);
const DOG = new Set(["tutuke", "sajani", "chispita"]);
const BIRD = new Set(["koda"]);
const OWL = new Set(["noctis"]);
const AXOLOTL = new Set(["axolux"]);
const AGENT = new Set(["sentinell", "ataraxia", "aura", "kaikei"]);
/** Ready for a guajolote/turkey speaker — none in the cast yet. */
const TURKEY = new Set<string>(["turkey", "guajolote"]);

const SKIP_CHAR = /[\s.,;:!?¡¿…"'“”‘’«»()[\]{}<>/\\|_+=*&^%$#@~`—–\-]/u;

export function isBabbleChar(ch: string): boolean {
  return Boolean(ch) && !SKIP_CHAR.test(ch);
}

export function voiceForSpeaker(speaker: string, portrait?: string): BabbleVoice {
  const id = (speaker || "").toLowerCase();
  if (id === "narrator" || id === "system") return "narrator";
  if (id === "nyx") {
    const p = (portrait || "").toLowerCase();
    if (p.includes("succubus") || p === "nyx_succubus") return "nyxSuccubus";
    return "nyx";
  }
  if (FEMALE.has(id)) return "female";
  if (CHILD_MALE.has(id)) return "childMale";
  if (MALE.has(id)) return "male";
  if (id === "sheldon") return "catSheldon";
  if (id === "amy") return "catAmy";
  if (id === "dexter") return "catDexter";
  if (CAT.has(id)) return "cat";
  if (DOG.has(id)) return "dog";
  if (BIRD.has(id)) return "bird";
  if (OWL.has(id)) return "owl";
  if (AXOLOTL.has(id)) return "axolotl";
  if (AGENT.has(id)) return "agent";
  if (TURKEY.has(id)) return "turkey";
  // Dynamic display names still arrive as role ids (player / rescuer / nyx).
  return "male";
}

interface VoiceTune {
  kind: "tone" | "noise" | "dual";
  base: number;
  spread: number;
  dur: number;
  vol: number;
  type?: OscillatorType;
  /** Mild waveshaper drive 0–1 for digital/succubus grit. */
  grit?: number;
  /** Second oscillator detune ratio for shimmer / menace. */
  dualRatio?: number;
}

const TUNES: Record<BabbleVoice, VoiceTune> = {
  female: { kind: "tone", base: 380, spread: 70, dur: 0.045, vol: 0.055, type: "sine" },
  male: { kind: "tone", base: 165, spread: 40, dur: 0.05, vol: 0.06, type: "triangle" },
  childMale: { kind: "tone", base: 300, spread: 55, dur: 0.04, vol: 0.05, type: "square" },
  nyx: { kind: "dual", base: 340, spread: 50, dur: 0.055, vol: 0.048, type: "sine", grit: 0.22, dualRatio: 1.01 },
  nyxSuccubus: { kind: "dual", base: 95, spread: 28, dur: 0.07, vol: 0.07, type: "sawtooth", grit: 0.55, dualRatio: 0.97 },
  cat: { kind: "tone", base: 720, spread: 120, dur: 0.035, vol: 0.045, type: "sine" },
  // Paola & Joshua's cats and Orsy & Neih's cat: same cat blip, slightly different pitch each.
  catSheldon: { kind: "tone", base: 800, spread: 120, dur: 0.035, vol: 0.045, type: "sine" },
  catAmy: { kind: "tone", base: 640, spread: 100, dur: 0.04, vol: 0.045, type: "sine" },
  catDexter: { kind: "tone", base: 560, spread: 90, dur: 0.045, vol: 0.048, type: "sine" },
  dog: { kind: "noise", base: 220, spread: 40, dur: 0.04, vol: 0.05 },
  bird: { kind: "tone", base: 1400, spread: 250, dur: 0.028, vol: 0.04, type: "sine" },
  owl: { kind: "tone", base: 240, spread: 30, dur: 0.08, vol: 0.045, type: "sine" },
  turkey: { kind: "dual", base: 260, spread: 80, dur: 0.07, vol: 0.05, type: "sawtooth", dualRatio: 1.15 },
  axolotl: { kind: "tone", base: 420, spread: 90, dur: 0.06, vol: 0.042, type: "sine" },
  agent: { kind: "tone", base: 290, spread: 35, dur: 0.04, vol: 0.035, type: "triangle", grit: 0.12 },
  narrator: { kind: "tone", base: 210, spread: 18, dur: 0.03, vol: 0.018, type: "triangle" },
};

class BabbleEngine {
  private ctx: AudioContext | null = null;
  private live: AudioNode[] = [];
  private generation = 0;

  private ensure(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) this.ctx = new AC();
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  /** Drop every scheduled blip (line complete / unmount / fast skip). */
  stopAll(): void {
    this.generation += 1;
    for (const node of this.live) {
      try {
        if ("stop" in node && typeof (node as OscillatorNode).stop === "function") {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // already stopped
      }
    }
    this.live = [];
  }

  blip(voice: BabbleVoice): void {
    if (store.data.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const tune = TUNES[voice];
    const gen = this.generation;
    const t0 = ctx.currentTime;
    const freq = tune.base + (Math.random() * 2 - 1) * tune.spread;
    const vol = tune.vol * (0.85 + Math.random() * 0.3);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, t0);
    master.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t0 + 0.008);
    master.gain.exponentialRampToValueAtTime(0.0001, t0 + tune.dur);
    master.connect(ctx.destination);

    const grit = tune.grit
      ? (() => {
          const shaper = ctx.createWaveShaper();
          const curve = new Float32Array(256);
          const k = tune.grit! * 40;
          for (let i = 0; i < curve.length; i++) {
            const x = (i * 2) / curve.length - 1;
            curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
          }
          shaper.curve = curve;
          shaper.connect(master);
          return shaper as AudioNode;
        })()
      : master;

    const track = (node: AudioNode) => {
      this.live.push(node);
      window.setTimeout(() => {
        if (gen !== this.generation) return;
        try {
          node.disconnect();
        } catch {
          /* */
        }
        this.live = this.live.filter((n) => n !== node);
      }, tune.dur * 1000 + 40);
    };

    if (tune.kind === "noise") {
      const frames = Math.max(1, Math.floor(ctx.sampleRate * tune.dur));
      const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (frames * 0.35));
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = freq;
      filter.Q.value = 4;
      src.connect(filter);
      filter.connect(grit);
      src.start(t0);
      src.stop(t0 + tune.dur);
      track(src);
      track(filter);
      track(master);
      return;
    }

    const osc = ctx.createOscillator();
    osc.type = tune.type || "sine";
    osc.frequency.setValueAtTime(Math.max(40, freq), t0);
    if (voice === "axolotl") {
      osc.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.55), t0 + tune.dur);
    }
    if (voice === "cat" || voice === "bird") {
      osc.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 1.35), t0 + tune.dur * 0.7);
    }
    osc.connect(grit);
    osc.start(t0);
    osc.stop(t0 + tune.dur);
    track(osc);

    if (tune.kind === "dual" && tune.dualRatio) {
      const osc2 = ctx.createOscillator();
      osc2.type = voice === "nyxSuccubus" ? "square" : "sine";
      const f2 = Math.max(40, freq * tune.dualRatio);
      osc2.frequency.setValueAtTime(f2, t0);
      const g2 = ctx.createGain();
      g2.gain.value = voice === "nyxSuccubus" ? 0.45 : 0.28;
      osc2.connect(g2);
      g2.connect(grit);
      osc2.start(t0);
      osc2.stop(t0 + tune.dur);
      track(osc2);
      track(g2);
    }
    track(master);
  }
}

export const babble = new BabbleEngine();
