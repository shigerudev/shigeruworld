import { useEffect, useRef, useState } from "react";
import { bus } from "../game/bus";
import { store } from "../state/store";

const LANES = [
  { key: "q", label: "Q", name: "↖" },
  { key: "e", label: "E", name: "↗" },
  { key: "s", label: "S", name: "●" },
  { key: "z", label: "Z", name: "↙" },
  { key: "c", label: "C", name: "↘" },
] as const;

type Overlay =
  | { kind: "phone"; text: string }
  | { kind: "eyelids" }
  | { kind: "breath" }
  | { kind: "polaroid" }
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
      <div className="story-phone" role="dialog">
        <strong>Nyx</strong>
        <p>{overlay.text}</p>
        <button
          className="btn"
          onClick={() => {
            setOverlay(null);
            bus.emit("phone:done");
          }}
        >
          {lang === "es" ? "Cerrar" : "Close"}
        </button>
      </div>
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
      <div className="story-polaroid">
        <div className="polaroid-frame">
          <img src="./game/portraits/player.png" alt="" />
          <img src="./game/portraits/rescuer.png" alt="" />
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
  if (overlay.kind === "pump") return <PumpGame onDone={(score) => { setOverlay(null); bus.emit("pump:done", score); }} />;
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

function PumpGame({ onDone }: { onDone: (score: { player: number; rescuer: number }) => void }) {
  const [time, setTime] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [player, setPlayer] = useState(0);
  const [rescuer, setRescuer] = useState(0);
  const notes = useRef(
    Array.from({ length: 48 }, (_, index) => ({
      at: 800 + index * 580,
      lane: index % 5,
      hit: false,
    })),
  );
  const started = useRef(performance.now());
  const playerScore = useRef(0);
  const rescuerScore = useRef(0);

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const elapsed = performance.now() - started.current;
      setTime(elapsed);
      notes.current.forEach((note) => {
        if (!note.hit && elapsed - note.at > 340) {
          note.hit = true;
          setFeedback("MISS");
          if (Math.random() > 0.35) {
            rescuerScore.current += 1;
            setRescuer(rescuerScore.current);
          }
        }
      });
      if (elapsed >= 30000) {
        onDone({ player: playerScore.current, rescuer: rescuerScore.current });
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [onDone]);

  const hit = (lane: number) => {
    const elapsed = performance.now() - started.current;
    const note = notes.current.find((item) => !item.hit && item.lane === lane && Math.abs(elapsed - item.at) < 340);
    if (!note) {
      setFeedback("MISS");
      return;
    }
    note.hit = true;
    const perfect = Math.abs(elapsed - note.at) < 140;
    setFeedback(perfect ? "PERFECT" : "GOOD");
    playerScore.current += perfect ? 2 : 1;
    setPlayer(playerScore.current);
    if (Math.random() > 0.4) {
      rescuerScore.current += 1;
      setRescuer(rescuerScore.current);
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const lane = LANES.findIndex((item) => item.key === event.key.toLowerCase());
      if (lane < 0) return;
      event.preventDefault();
      event.stopPropagation();
      hit(lane);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  return (
    <div className="story-pump">
      <header>
        <strong>Pump It Up</strong>
        <span>
          {Math.max(0, Math.ceil((30000 - time) / 1000))}s · {player} / {rescuer}
        </span>
        <em>{feedback}</em>
      </header>
      <div className="pump-lanes">
        {LANES.map((lane, index) => {
          const active = notes.current.some((note) => !note.hit && note.lane === index && Math.abs(time - note.at) < 340);
          return (
            <button key={lane.key} className={active ? "pump-pad active" : "pump-pad"} onClick={() => hit(index)}>
              <b>{lane.name}</b>
              <span>{lane.label}</span>
            </button>
          );
        })}
      </div>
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
      <span className="nyx-core">Nyx</span>
    </div>
  );
}
