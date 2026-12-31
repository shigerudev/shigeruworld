import { store } from "../state/store";

const SRC = "./assets/audio/bgm_nyx_haunted_darkpsy.ogg";
/** Seconds into the file where the drop begins; the drop section loops from here. */
const DROP_AT = 6.082;
const VOLUME = 0.55;

export interface DarkpsyHandle {
  setAudible(on: boolean): void;
  setMuted(muted: boolean): void;
  stop(): void;
}

let sharedCtx: AudioContext | null = null;
let sharedBuffer: Promise<AudioBuffer> | null = null;

function ctx(): AudioContext {
  if (!sharedCtx) sharedCtx = new AudioContext();
  return sharedCtx;
}

function load(c: AudioContext): Promise<AudioBuffer> {
  if (!sharedBuffer) {
    sharedBuffer = fetch(SRC)
      .then((r) => r.arrayBuffer())
      .then((b) => c.decodeAudioData(b));
  }
  return sharedBuffer;
}

/** Starts the haunted track at the given offset in seconds; it loops the drop section seamlessly. */
export function startDarkpsy(offset: number): DarkpsyHandle {
  const c = ctx();
  const gain = c.createGain();
  gain.gain.value = 0;
  gain.connect(c.destination);
  let source: AudioBufferSourceNode | null = null;
  let stopped = false;
  let audible = false;
  let muted = store.data.muted;

  const apply = () => {
    const target = audible && !muted ? VOLUME : 0;
    gain.gain.cancelScheduledValues(c.currentTime);
    gain.gain.setTargetAtTime(target, c.currentTime, 0.015);
  };

  const unlock = () => {
    void c.resume().catch(() => undefined);
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock);
  void c.resume().catch(() => undefined);
  const requestedAt = performance.now();

  void load(c)
    .then((buffer) => {
      if (stopped) return;
      source = c.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = DROP_AT;
      source.loopEnd = buffer.duration;
      source.connect(gain);
      // Decoding (and a suspended context) can delay the start: skip ahead by the
      // elapsed time so the drop still lands when the flicker settles.
      let late = (performance.now() - requestedAt) / 1000;
      if (c.state !== "running") late = 0;
      let startAt = Math.max(0, offset) + late;
      const loopLen = buffer.duration - DROP_AT;
      if (startAt >= buffer.duration) startAt = DROP_AT + ((startAt - DROP_AT) % loopLen);
      source.start(0, startAt);
    })
    .catch(() => undefined);

  return {
    setAudible(on) {
      audible = on;
      apply();
    },
    setMuted(m) {
      muted = m;
      apply();
    },
    stop() {
      stopped = true;
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      try {
        source?.stop();
      } catch {
        /* already stopped */
      }
      gain.disconnect();
    },
  };
}
