import { useEffect, useRef, useState, type CSSProperties } from "react";
import { bus } from "../game/bus";
import {
  CATHARSIS_FACES,
  CATHARSIS_PHOTO_H,
  CATHARSIS_PHOTO_SRC,
  CATHARSIS_PHOTO_W,
  CATHARSIS_SPEAKER_FACE,
  preloadCatharsisPhoto,
  type CatharsisFace,
  type CatharsisFaceId,
} from "../game/catharsisPhoto";
import type { DialogueLine } from "../i18n/dialogue";
import { storyLines } from "../i18n/story";
import { nyxDisplayName, store, withNyxName } from "../state/store";
import { NyxPhone } from "./NyxPhone";
import { PumpGame } from "./PumpGame";

type Overlay =
  | { kind: "phone"; text: string; messages?: Array<{ from: "nyx" | "player"; text: string }> }
  | { kind: "eyelids"; mode: "close" | "blink" }
  | { kind: "breath"; guided?: boolean }
  | { kind: "polaroid" }
  | { kind: "dinner" }
  | { kind: "pump" }
  | { kind: "uninstall" }
  | { kind: "uninstallPhone"; messages: Array<{ from: "nyx" | "player"; text: string }> }
  | { kind: "catharsis" }
  | { kind: "white" }
  | null;

export function StoryOverlays() {
  const [overlay, setOverlay] = useState<Overlay>(null);
  const lang = store.data.lang;

  useEffect(() => {
    const offs = [
      bus.on("phone", (payload) => {
        const data = payload as { text?: string; messages?: Array<{ from: "nyx" | "player"; text: string }> };
        setOverlay({ kind: "phone", text: String(data?.text ?? ""), messages: data?.messages });
      }),
      bus.on("eyelids", (payload) => {
        const mode = (payload as { mode?: string } | undefined)?.mode === "blink" ? "blink" : "close";
        setOverlay({ kind: "eyelids", mode });
      }),
      bus.on("breath", (payload) => setOverlay({ kind: "breath", guided: Boolean((payload as { guided?: boolean } | undefined)?.guided) })),
      bus.on("polaroid", () => setOverlay({ kind: "polaroid" })),
      bus.on("dinner", () => setOverlay({ kind: "dinner" })),
      bus.on("pump", () => setOverlay({ kind: "pump" })),
      bus.on("uninstall", () => setOverlay({ kind: "uninstall" })),
      bus.on("uninstallPhone", (payload) => {
        const data = payload as { messages?: Array<{ from: "nyx" | "player"; text: string }> };
        setOverlay({ kind: "uninstallPhone", messages: data?.messages ?? [] });
      }),
      bus.on("catharsis", () => {
        void preloadCatharsisPhoto();
        setOverlay({ kind: "catharsis" });
      }),
      bus.on("white", () => setOverlay({ kind: "white" })),
      bus.on("story:clear", () => setOverlay(null)),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  if (!overlay) return null;
  if (overlay.kind === "phone") {
    const thread =
      overlay.messages && overlay.messages.length
        ? overlay.messages.map((message) => ({ ...message, text: withNyxName(message.text) }))
        : [{ from: "nyx" as const, text: withNyxName(overlay.text) }];
    return (
      <FarewellPhone
        messages={thread}
        onDone={() => {
          setOverlay(null);
          bus.emit("phone:done");
        }}
      />
    );
  }
  if (overlay.kind === "eyelids") {
    return (
      <Eyelids
        mode={overlay.mode}
        onDone={() => {
          setOverlay(null);
          bus.emit("eyelids:done");
        }}
      />
    );
  }
  if (overlay.kind === "breath") {
    return (
      <Breath
        lang={lang}
        guided={Boolean(overlay.guided)}
        onDone={() => {
          setOverlay({ kind: "breath", guided: false });
          bus.emit("breath:done");
        }}
      />
    );
  }
  if (overlay.kind === "polaroid") {
    const player = store.data.playerName || (lang === "es" ? "Tú" : "You");
    const girl = store.data.rescuerName || (lang === "es" ? "ella" : "her");
    const startsWithI = /^h?i/i.test(girl.trim());
    const caption =
      lang === "es"
        ? `${player} ${startsWithI ? "e" : "y"} ${girl} — Nuestra primera cita`
        : `${player} & ${girl} — Our first date`;
    return (
      <div className="story-polaroid" data-testid="brossnet-photo">
        <div className="polaroid-frame photo-cast">
          <img className="photo-asset" src="./game/props/brossnet_photo.png" alt="" />
          <p data-testid="photo-caption">{caption}</p>
        </div>
        <button
          className="btn primary"
          onClick={() => {
            setOverlay(null);
            bus.emit("polaroid:done");
          }}
        >
          {lang === "es" ? "Guardar recuerdo" : "Keep the memory"}
        </button>
      </div>
    );
  }
  if (overlay.kind === "dinner") {
    return (
      <div className="story-dinner" data-testid="dinner-scene">
        <button
          className="btn primary"
          data-testid="dinner-continue"
          onClick={() => {
            setOverlay(null);
            bus.emit("dinner:done");
          }}
        >
          {lang === "es" ? "Seguir" : "Continue"}
        </button>
      </div>
    );
  }
  if (overlay.kind === "pump") return <PumpGame onDone={() => { setOverlay(null); bus.emit("pump:done"); }} />;
  if (overlay.kind === "uninstall") {
    return <UninstallBeams onDone={() => { setOverlay(null); bus.emit("uninstall:done"); }} />;
  }
  if (overlay.kind === "uninstallPhone") {
    return (
      <UninstallPhoneSequence
        messages={overlay.messages.map((message) => ({ ...message, text: withNyxName(message.text) }))}
        onDone={() => {
          setOverlay(null);
          bus.emit("uninstallPhone:done");
        }}
      />
    );
  }
  if (overlay.kind === "catharsis") {
    return (
      <CatharsisScene
        onDone={() => {
          // Stay on black until WorldScene clears after the apartment loads.
          bus.emit("catharsis:done");
        }}
      />
    );
  }
  // Legacy white placeholder — should not appear in the new uninstall path.
  return (
    <div className="story-white" data-testid="story-white-legacy">
      <img src="./game/portraits/player.png" alt="" />
      <button
        className="btn"
        onClick={() => {
          setOverlay(null);
          bus.emit("white:done");
        }}
      >
        {lang === "es" ? "Volver" : "Return"}
      </button>
    </div>
  );
}

function FarewellPhone({
  messages,
  onDone,
}: {
  messages: Array<{ from: "nyx" | "player"; text: string }>;
  onDone: () => void;
}) {
  const [index, setIndex] = useState(0);
  const shown = messages.slice(0, index + 1);
  const last = index >= messages.length - 1;
  return (
    <NyxPhone
      messages={shown}
      playerPortrait="./game/portraits/player.png"
      onAdvance={() => {
        if (!last) {
          setIndex((value) => value + 1);
          return;
        }
        onDone();
      }}
    />
  );
}

function UninstallPhoneSequence({
  messages,
  onDone,
}: {
  messages: Array<{ from: "nyx" | "player"; text: string }>;
  onDone: () => void;
}) {
  const lang = store.data.lang;
  const [phase, setPhase] = useState<"chat" | "removing">("chat");
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const shown = messages.slice(0, index + 1);
  const last = index >= messages.length - 1;
  const name = nyxDisplayName();

  useEffect(() => {
    if (phase !== "removing") return;
    let frame = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const pct = Math.min(100, Math.round(((now - started) / 2800) * 100));
      setProgress(pct);
      if (pct >= 100) {
        window.setTimeout(onDone, 700);
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [phase, onDone]);

  if (phase === "removing") {
    return (
      <NyxPhone messages={[]} onAdvance={() => undefined} displayName={name}>
        <div className="phone-panel uninstall-panel" data-testid="nyx-uninstalling">
          <img
            className="prologue-icon uninstall-portrait"
            src="./game/portraits/nyx.png"
            alt={name}
            style={{ opacity: Math.max(0.08, 1 - progress / 100) }}
          />
          <strong>{progress >= 100 ? (lang === "es" ? "Desinstalada" : "Uninstalled") : lang === "es" ? `Desinstalando a ${name}…` : `Uninstalling ${name}…`}</strong>
          <div className="prologue-bar" data-testid="uninstall-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
            <span style={{ width: `${progress}%` }} />
          </div>
          <p>{progress}%</p>
          {progress >= 100 && <p className="uninstall-quiet">{lang === "es" ? "El teléfono se queda en silencio." : "The phone goes quiet."}</p>}
        </div>
      </NyxPhone>
    );
  }

  return (
    <NyxPhone
      messages={shown}
      playerPortrait="./game/portraits/player.png"
      onAdvance={() => {
        if (!last) {
          setIndex((value) => value + 1);
          return;
        }
        setPhase("removing");
      }}
    />
  );
}

type CatharsisPhase = "silence" | "alone" | "reveal" | "voices" | "close" | "dateAsk" | "fade";

function faceFocus(face: CatharsisFace | null, mode: "idle" | "focus" | "bright") {
  if (!face || mode === "bright" || mode === "idle") {
    return {
      scale: mode === "bright" ? 1.02 : 1,
      tx: 0,
      ty: 0,
      fx: 50,
      fy: 42,
      spotlight: mode === "bright" ? 0 : mode === "idle" ? 0.12 : 0.55,
      glow: mode === "bright" ? 0.55 : 0,
    };
  }
  const fx = (face.faceCenter.x / CATHARSIS_PHOTO_W) * 100;
  const fy = (face.faceCenter.y / CATHARSIS_PHOTO_H) * 100;
  // Gentle pan toward the upper-center so the face sits above the dialogue band.
  const tx = Math.max(-7, Math.min(7, (50 - fx) * 0.35));
  const ty = Math.max(-5, Math.min(5, (36 - fy) * 0.4));
  return {
    scale: 1.07,
    tx,
    ty,
    fx,
    fy,
    spotlight: 0.58,
    glow: 1,
  };
}

function CatharsisScene({ onDone }: { onDone: () => void }) {
  const lang = store.data.lang;
  const [phase, setPhase] = useState<CatharsisPhase>("silence");
  const [photoReady, setPhotoReady] = useState(false);
  const [reveal, setReveal] = useState(0);
  const [focusId, setFocusId] = useState<CatharsisFaceId | null>(null);
  const [focusMode, setFocusMode] = useState<"idle" | "focus" | "bright">("idle");
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    let alive = true;
    void preloadCatharsisPhoto().then(() => {
      if (alive) setPhotoReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    let dialogueOff: (() => void) | null = null;

    const waitLines = (lines: DialogueLine[]) =>
      new Promise<void>((resolve) => {
        dialogueOff?.();
        dialogueOff = bus.on("dialogue:done", () => {
          dialogueOff?.();
          dialogueOff = null;
          resolve();
        });
        bus.emit("dialogue", { lines });
      });

    const run = async () => {
      await preloadCatharsisPhoto();
      if (!alive) return;
      await new Promise((r) => window.setTimeout(r, 900));
      if (!alive) return;
      setPhase("alone");
      await waitLines(storyLines.catharsisAlone[lang]);
      if (!alive) return;

      setPhase("reveal");
      setFocusMode("idle");
      setFocusId(null);
      setReveal(0);
      const started = performance.now();
      await new Promise<void>((resolve) => {
        const tick = (now: number) => {
          if (!alive) {
            resolve();
            return;
          }
          const t = Math.min(1, (now - started) / 2800);
          setReveal(t);
          if (t < 1) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
      if (!alive) return;

      setPhase("voices");
      const voices = storyLines.catharsisVoices[lang];
      for (const line of voices) {
        if (!alive) return;
        const faceKey = CATHARSIS_SPEAKER_FACE[line.speaker] ?? null;
        setFocusId(faceKey);
        setFocusMode("focus");
        await new Promise((r) => window.setTimeout(r, 280));
        if (!alive) return;
        await waitLines([line]);
      }
      if (!alive) return;

      setFocusId(null);
      setFocusMode("bright");
      setPhase("close");
      await new Promise((r) => window.setTimeout(r, 400));
      if (!alive) return;
      await waitLines(storyLines.catharsisWith[lang]);
      if (!alive) return;

      // Girl's real-date ask is the last line over the photo before leaving the dream.
      setFocusId("girl");
      setFocusMode("focus");
      setPhase("dateAsk");
      await new Promise((r) => window.setTimeout(r, 280));
      if (!alive) return;
      await waitLines(storyLines.catharsisDateAsk[lang]);
      if (!alive) return;

      setPhase("fade");
      await new Promise((r) => window.setTimeout(r, 1100));
      if (!alive) return;
      onDoneRef.current();
    };
    void run();
    return () => {
      alive = false;
      dialogueOff?.();
      dialogueOff = null;
    };
  }, [lang]);

  const face = focusId ? CATHARSIS_FACES[focusId] : null;
  const focus = faceFocus(
    face,
    phase === "voices" || phase === "dateAsk" ? focusMode : focusMode === "bright" ? "bright" : "idle",
  );
  const showPhoto =
    phase === "reveal" || phase === "voices" || phase === "close" || phase === "dateAsk" || phase === "fade";
  const blur = showPhoto ? Math.max(0, 14 * (1 - reveal)) : 0;
  const bright = showPhoto ? 0.28 + 0.72 * reveal : 0;
  const photoOpacity = showPhoto ? Math.min(1, reveal * 1.15) : 0;
  const fading = phase === "fade";

  return (
    <div
      className={`story-catharsis ${showPhoto ? "lit" : "quiet"}${fading ? " fading" : ""}`}
      data-testid="catharsis-scene"
      data-phase={phase}
      data-focus={focusId ?? ""}
      role="dialog"
      aria-label={lang === "es" ? "Fotografía mental" : "Mental photograph"}
    >
      <div className="catharsis-photo-stage" data-testid="catharsis-photo" aria-hidden={!showPhoto}>
        <div
          className="catharsis-photo-frame"
          style={{
            opacity: photoOpacity * (fading ? 0 : 1),
            filter: `blur(${blur.toFixed(2)}px) brightness(${bright.toFixed(3)}) saturate(${0.85 + 0.15 * reveal})`,
            transform: `translate(${focus.tx}%, ${focus.ty}%) scale(${focus.scale})`,
          }}
        >
          {photoReady && (
            <img className="catharsis-photo" src={CATHARSIS_PHOTO_SRC} alt="" draggable={false} />
          )}
          <div
            className="catharsis-dim"
            style={{
              opacity: showPhoto ? 1 : 0,
              background:
                focusMode === "focus" && face
                  ? `radial-gradient(ellipse 22% 28% at ${focus.fx}% ${focus.fy}%, transparent 0%, transparent 42%, rgba(4, 3, 10, ${focus.spotlight}) 78%)`
                  : focusMode === "bright"
                    ? "rgba(4, 3, 10, 0.08)"
                    : `rgba(4, 3, 10, ${focus.spotlight})`,
            }}
          />
          <div
            className="catharsis-warm"
            style={{
              opacity: showPhoto ? focus.glow * reveal : 0,
              left: `${focus.fx}%`,
              top: `${focus.fy}%`,
            }}
          />
        </div>
        {showPhoto && reveal > 0.15 && reveal < 0.95 && (
          <div className="catharsis-particles" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
                <span key={i} style={{ "--i": i } as CSSProperties} />
            ))}
          </div>
        )}
      </div>
      {phase === "silence" && <div className="catharsis-silence" data-testid="catharsis-silence" />}
      {fading && <div className="catharsis-blackout" data-testid="catharsis-fade" />}
    </div>
  );
}

function Eyelids({ mode = "close", onDone }: { mode?: "close" | "blink"; onDone: () => void }) {
  const [phase, setPhase] = useState<"closing" | "black" | "opening">("closing");
  const [painted, setPainted] = useState(false);
  const closedEmitted = useRef(false);
  const finished = useRef(false);
  const openArmed = useRef(false);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onDone();
  };

  useEffect(() => {
    if (mode !== "blink") {
      const timer = window.setTimeout(finish, 1800);
      return () => window.clearTimeout(timer);
    }
    closedEmitted.current = false;
    finished.current = false;
    openArmed.current = false;
    setPainted(false);
    // Let the lid-close animation finish, then switch to the solid black curtain.
    const timer = window.setTimeout(() => setPhase("black"), 300);
    return () => window.clearTimeout(timer);
  }, [mode, onDone]);

  useEffect(() => {
    if (mode !== "blink" || phase !== "black") return;
    let cancelled = false;
    // Double rAF: the solid #000 curtain is in the DOM and has been painted.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (cancelled || closedEmitted.current) return;
        closedEmitted.current = true;
        setPainted(true);
        bus.emit("eyelids:closed");
      });
    });
    return () => {
      cancelled = true;
    };
  }, [mode, phase]);

  useEffect(() => {
    if (mode !== "blink") return;
    return bus.on("eyelids:open", () => {
      if (openArmed.current) return;
      openArmed.current = true;
      // Hold the painted black curtain after the scene swap, then open the lids.
      window.setTimeout(() => {
        setPainted(false);
        setPhase("opening");
      }, 280);
    });
  }, [mode]);

  useEffect(() => {
    if (mode !== "blink" || phase !== "opening") return;
    const timer = window.setTimeout(finish, 320);
    return () => window.clearTimeout(timer);
  }, [mode, phase]);

  return (
    <div
      className={`story-eyelids${mode === "blink" ? " blink" : ""}`}
      data-phase={phase}
      data-fully-black={painted ? "1" : "0"}
      data-testid="eyelids"
      aria-hidden="true"
    >
      <div className={`lid lid-top ${mode === "blink" ? phase : "closing"}`} />
      <div className={`lid lid-bottom ${mode === "blink" ? phase : "closing"}`} />
    </div>
  );
}

const BREATH_CYCLES = 3;
const BREATH_IN_MS = 4000;
const BREATH_OUT_MS = 6000;

export function Breath({ lang, guided, onDone, guidance }: { lang: "es" | "en"; guided: boolean; onDone: () => void; guidance?: string[] }) {
  const [phase, setPhase] = useState(0);
  const ring = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (!guided) return;
    const inhale = phase % 2 === 0;
    const duration = inhale ? BREATH_IN_MS : BREATH_OUT_MS;
    const small = { transform: "scale(1)", opacity: 0.7 };
    const large = { transform: "scale(1.8)", opacity: 1 };
    const animation = ring.current?.animate(inhale ? [small, large] : [large, small], {
      duration,
      easing: "ease-in-out",
      fill: "forwards",
    });
    const timer = window.setTimeout(() => {
      if (phase + 1 < BREATH_CYCLES * 2) setPhase(phase + 1);
      else {
        setPhase(0);
        doneRef.current();
      }
    }, duration);
    return () => {
      window.clearTimeout(timer);
      animation?.cancel();
    };
  }, [guided, phase]);

  return (
    <div className="story-breath" data-testid="breath-screen" data-guided={guided ? "1" : "0"}>
      <div ref={ring} className={"breath-ring" + (guided ? " breath-ring-guided" : "")} />
      {guided && (
        <div className="breath-guide" data-testid="breath-guide" data-phase={phase % 2 === 0 ? "inhale" : "exhale"} aria-live="polite">
          <div className="breath-cue">
            {phase % 2 === 0 ? (lang === "es" ? "Inhalá…" : "Breathe in…") : (lang === "es" ? "Exhalá…" : "Breathe out…")}
          </div>
          <div className="breath-count">{Math.floor(phase / 2) + 1} / {BREATH_CYCLES}</div>
        </div>
      )}
      {guided && guidance && (
        <div className="dialogue redemption-breath-guide" data-testid="redemption-breath-guide" data-speaker="hugo" aria-live="polite">
          <img className="portrait" src="./game/portraits/hugo_calm.png" alt="" />
          <div className="dialogue-body">
            <div className="speaker">Hugo</div>
            <p>{guidance[Math.floor(phase / 2)]}</p>
          </div>
        </div>
      )}
    </div>
  );
}

/** Fallback DOM beams if Phaser sequence is skipped (tests / resume edge). */
function UninstallBeams({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 4200);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  const name = nyxDisplayName();
  return (
    <div className="story-uninstall" data-testid="uninstall-beams-fallback">
      <i className="beam beam-a" />
      <i className="beam beam-b" />
      <i className="beam beam-c" />
      <span className="nyx-core">{name}</span>
    </div>
  );
}
