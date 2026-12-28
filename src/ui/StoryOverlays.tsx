import { useEffect, useState } from "react";
import { bus } from "../game/bus";
import { nyxDisplayName, store, withNyxName } from "../state/store";
import { NyxPhone } from "./NyxPhone";
import { PumpGame } from "./PumpGame";

type Overlay =
  | { kind: "phone"; text: string; messages?: Array<{ from: "nyx" | "player"; text: string }> }
  | { kind: "eyelids" }
  | { kind: "breath" }
  | { kind: "polaroid" }
  | { kind: "dinner" }
  | { kind: "pump" }
  | { kind: "uninstall" }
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
      bus.on("eyelids", () => setOverlay({ kind: "eyelids" })),
      bus.on("breath", () => setOverlay({ kind: "breath" })),
      bus.on("polaroid", () => setOverlay({ kind: "polaroid" })),
      bus.on("dinner", () => setOverlay({ kind: "dinner" })),
      bus.on("pump", () => setOverlay({ kind: "pump" })),
      bus.on("uninstall", () => setOverlay({ kind: "uninstall" })),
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
  if (overlay.kind === "eyelids") return <Eyelids onDone={() => { setOverlay(null); bus.emit("eyelids:done"); }} />;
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
  return (
    <div className="story-white">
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

function Eyelids({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 1800);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  return (
    <div className="story-eyelids" aria-hidden="true">
      <div className="lid lid-top" />
      <div className="lid lid-bottom" />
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

function UninstallBeams({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 2600);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  return (
    <div className="story-uninstall">
      <i className="beam beam-a" />
      <i className="beam beam-b" />
      <i className="beam beam-c" />
      <span className="nyx-core">{nyxDisplayName()}</span>
    </div>
  );
}
