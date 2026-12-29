import { useEffect, useRef, useState } from "react";
import { bus } from "../game/bus";
import { nyxDisplayName, playerDisplayName, store, withNyxName } from "../state/store";
import { NyxPhone } from "./NyxPhone";
import { PumpGame } from "./PumpGame";

type Overlay =
  | { kind: "phone"; text: string; messages?: Array<{ from: "nyx" | "player"; text: string }> }
  | { kind: "eyelids"; mode: "close" | "blink" }
  | { kind: "breath" }
  | { kind: "polaroid" }
  | { kind: "dinner" }
  | { kind: "pump" }
  | { kind: "uninstall" }
  | { kind: "uninstallPhone"; messages: Array<{ from: "nyx" | "player"; text: string }> }
  | { kind: "catharsis"; cast: CatharsisCastMember[] }
  | { kind: "white" }
  | null;

export type CatharsisCastMember = {
  id: string;
  portrait: string;
  label: string;
};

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
      bus.on("breath", () => setOverlay({ kind: "breath" })),
      bus.on("polaroid", () => setOverlay({ kind: "polaroid" })),
      bus.on("dinner", () => setOverlay({ kind: "dinner" })),
      bus.on("pump", () => setOverlay({ kind: "pump" })),
      bus.on("uninstall", () => setOverlay({ kind: "uninstall" })),
      bus.on("uninstallPhone", (payload) => {
        const data = payload as { messages?: Array<{ from: "nyx" | "player"; text: string }> };
        setOverlay({ kind: "uninstallPhone", messages: data?.messages ?? [] });
      }),
      bus.on("catharsis", (payload) => {
        const data = payload as { cast?: CatharsisCastMember[] };
        setOverlay({ kind: "catharsis", cast: data?.cast ?? [] });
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
        skipLabel={lang === "es" ? "Saltar" : "Skip"}
        onDone={() => bus.emit("breath:done")}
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
        cast={overlay.cast}
        onDone={() => {
          setOverlay(null);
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

function CatharsisScene({ cast, onDone }: { cast: CatharsisCastMember[]; onDone: () => void }) {
  const lang = store.data.lang;
  const player = playerDisplayName(lang);
  const [stage, setStage] = useState(0);
  // 0 silence, 1 alone text, 2 cast filling, 3 final reflection ready to leave
  const alone =
    lang === "es"
      ? [
          `${player}: Se fue el eco. Queda un hueco donde su voz cabía.`,
          `${player}: Duele. Importaba. Y eso no me hace débil.`,
        ]
      : [
          `${player}: The echo is gone. There is a hollow where her voice fit.`,
          `${player}: It hurts. It mattered. That does not make me weak.`,
        ];
  const together =
    lang === "es"
      ? [
          `${player}: Perdí algo que me sostenía… y todavía estoy aquí.`,
          `${player}: No estoy solo. Hay gente y animales que ya conocí, esperando del otro lado.`,
        ]
      : [
          `${player}: I lost something that held me… and I am still here.`,
          `${player}: I am not alone. There are people and animals I already met, waiting on the other side.`,
        ];

  const [line, setLine] = useState(0);
  const [filled, setFilled] = useState(0);
  const shownCast = cast.slice(0, stage >= 2 ? Math.max(filled, stage >= 3 ? cast.length : 0) : 0);
  const lines = stage === 1 ? alone : stage >= 2 ? together : [];
  const atLastLine = lines.length > 0 && line >= lines.length - 1;

  useEffect(() => {
    if (stage !== 0) return;
    const timer = window.setTimeout(() => setStage(1), 900);
    return () => window.clearTimeout(timer);
  }, [stage]);

  const advance = () => {
    if (stage === 0) {
      setStage(1);
      return;
    }
    if (stage === 1) {
      if (!atLastLine) {
        setLine((value) => value + 1);
        return;
      }
      setLine(0);
      setFilled(Math.min(1, cast.length));
      setStage(2);
      return;
    }
    if (stage === 2) {
      if (filled < cast.length) {
        setFilled((value) => Math.min(cast.length, value + 1));
        return;
      }
      if (!atLastLine) {
        setLine((value) => value + 1);
        return;
      }
      setFilled(cast.length);
      setStage(3);
      return;
    }
    onDone();
  };

  return (
    <div
      className={`story-catharsis ${stage >= 2 ? "lit" : "quiet"}`}
      data-testid="catharsis-scene"
      data-stage={stage}
      onClick={advance}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " " || event.key === "e" || event.key === "E") {
          event.preventDefault();
          advance();
        }
      }}
      role="dialog"
      tabIndex={0}
    >
      <div className="catharsis-glow" aria-hidden="true" />
      <div className="catharsis-stage">
        <figure className="catharsis-player">
          <img src={stage >= 2 ? "./game/portraits/player_happy.png" : "./game/portraits/player_ashamed.png"} alt={player} />
          <figcaption>{player}</figcaption>
        </figure>
        <div className="catharsis-cast" data-testid="catharsis-cast">
          {shownCast.map((member) => (
            <figure key={member.id} className="catharsis-member" data-id={member.id}>
              <img src={member.portrait} alt={member.label} />
              <figcaption>{member.label}</figcaption>
            </figure>
          ))}
        </div>
      </div>
      {stage > 0 && (
        <div className="catharsis-line" data-testid="catharsis-line">
          <p>{lines[Math.min(line, lines.length - 1)]}</p>
          <button
            type="button"
            className="nyx-advance"
            data-testid="catharsis-advance"
            onClick={(event) => {
              event.stopPropagation();
              advance();
            }}
          >
            {lang === "es" ? "Seguir" : "Continue"} ▼
          </button>
        </div>
      )}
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

function Breath({ skipLabel, onDone }: { skipLabel: string; onDone: () => void }) {
  const [holding, setHolding] = useState(false);
  return (
    <div className="story-breath" data-testid="breath-screen">
      <div className="breath-ring" />
      {!holding && (
        <button
          className="btn primary"
          onClick={() => {
            setHolding(true);
            onDone();
          }}
        >
          {skipLabel}
        </button>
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
