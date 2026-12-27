import { useEffect, useState } from "react";
import { bus } from "../game/bus";
import { nyxDisplayName, store, withNyxName } from "../state/store";
import { NyxPhone } from "./NyxPhone";
import { PumpGame } from "./PumpGame";

type Overlay =
  | { kind: "phone"; text: string }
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
      bus.on("phone", (payload) => setOverlay({ kind: "phone", text: String((payload as { text?: string })?.text ?? "") })),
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
    return (
      <NyxPhone
        messages={[{ from: "nyx", text: withNyxName(overlay.text) }]}
        onAdvance={() => {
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
        onDone={() => {
          setOverlay(null);
          bus.emit("breath:done");
        }}
      />
    );
  }
  if (overlay.kind === "polaroid") {
    return (
      <div className="story-polaroid" data-testid="brossnet-photo">
        <div className="polaroid-frame photo-cast">
          <img className="photo-asset" src="./game/props/brossnet_photo.png" alt="" onError={(event) => { event.currentTarget.style.display = "none"; }} />
          <div className="photo-fallback">
            <img src="./game/portraits/nube.png" alt="" />
            <img src="./game/portraits/player.png" alt="" />
            <img src="./game/portraits/rescuer.png" alt="" />
            <img src="./game/portraits/chispita.png" alt="" />
            <img src="./game/portraits/koda.png" alt="" />
          </div>
          <p>{store.data.rescuerName}</p>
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
    const sauloAway = store.hasFlag("sauloLaunched");
    return (
      <div className="story-dinner" data-testid="dinner-scene">
        <img className="dinner-asset" src="./game/props/dinner_scene.png" alt="" onError={(event) => { event.currentTarget.style.display = "none"; }} />
        <div className="dinner-cast">
          <img src="./game/portraits/mami_dish.png" alt="" />
          <img src="./game/portraits/dax.png" alt="" />
          <img src="./game/portraits/player.png" alt="" />
          <img src="./game/portraits/rescuer.png" alt="" />
          {!sauloAway && <img src="./game/portraits/saulo.png" alt="" />}
        </div>
        <p>{sauloAway ? (lang === "es" ? "Saulo no está en la mesa." : "Saulo is not at the table.") : (lang === "es" ? "Saulo está en la cena." : "Saulo is at dinner.")}</p>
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
  return (
    <div className="story-breath">
      <div className="breath-ring" />
      <button className="btn primary" onClick={onDone}>
        {skipLabel}
      </button>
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
