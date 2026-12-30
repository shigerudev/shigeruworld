import { useEffect, useState } from "react";
import { bus } from "../game/bus";
import { speakerName } from "../i18n/strings";
import { playerDisplayName, store, withNyxName } from "../state/store";
import type { DialogueLine } from "../i18n/dialogue";
import { NyxPhone } from "./NyxPhone";

interface DialoguePayload {
  lines: DialogueLine[];
  choices?: Record<string, string>;
}

const RESCUER_PORTRAITS = [
  "rescuer",
  "rescuer_friendly",
  "rescuer_shy",
  "rescuer_worried",
  "rescuer_relieved",
  "rescuer_happy",
  "rescuer_laughing",
  "rescuer_tender",
  "rescuer_playful",
] as const;

const preloadedPortraits = new Set<string>();

const ENDING_PORTRAITS = new Set([
  "nyx_sweet",
  "nyx_succubus",
  "player_bad_exhausted",
  "player_bad_hollow",
  "player_bad_desperate",
]);

function portraitUrl(key: string): string {
  if (ENDING_PORTRAITS.has(key)) return `./__cursor/assets/nyx-ending/portraits/${key}.webp`;
  return `./game/portraits/${key}.png`;
}

function preloadPortrait(key: string): void {
  if (!key || preloadedPortraits.has(key)) return;
  preloadedPortraits.add(key);
  const img = new Image();
  img.src = portraitUrl(key);
}

function preloadRescuerPortraits(): void {
  RESCUER_PORTRAITS.forEach((key) => preloadPortrait(key));
}

export function DialogueBox() {
  const [payload, setPayload] = useState<DialoguePayload | null>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    preloadRescuerPortraits();
  }, []);

  useEffect(() => {
    return bus.on("dialogue", (raw) => {
      const next = raw as DialoguePayload;
      next.lines.forEach((line) => preloadPortrait(line.portrait));
      setPayload(next);
      setIndex(0);
    });
  }, []);

  const last = payload ? index >= payload.lines.length - 1 : false;

  const advance = (choice?: string) => {
    if (!payload) return;
    if (!last) {
      setIndex((value) => value + 1);
      return;
    }
    if (payload.choices && !choice) return;
    setPayload(null);
    bus.emit("dialogue:done", choice);
  };

  useEffect(() => {
    if (!payload) return;
    const current = payload.lines[index];
    // Phone Nyx advances via NyxPhone UI only; on-map / CG Nyx uses normal keys.
    if (current?.speaker === "nyx" && (!current.portrait || current.portrait === "nyx")) return;
    const onKey = (event: KeyboardEvent) => {
      if (payload.choices && last) {
        if (event.key === "1" || event.key === "2") {
          event.preventDefault();
          event.stopPropagation();
          const ids = Object.keys(payload.choices);
          const id = ids[event.key === "1" ? 0 : 1];
          if (id) advance(id);
        }
        return;
      }
      if (event.key === "e" || event.key === "E" || event.key === " " || event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        advance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [payload, index, last]);

  if (!payload) return null;
  const line = payload.lines[index];
  const lang = store.data.lang;

  // Phone thread only for classic in-phone Nyx lines (portrait "nyx").
  if (line.speaker === "nyx" && (!line.portrait || line.portrait === "nyx")) {
    const choices =
      last && payload.choices
        ? Object.entries(payload.choices).map(([id, label]) => ({ id, label }))
        : undefined;
    return <NyxPhone messages={[{ from: "nyx", text: withNyxName(line.text) }]} choices={choices?.map((choice) => ({ ...choice, label: withNyxName(choice.label) }))} onAdvance={advance} />;
  }

  if (line.speaker === "narrator") {
    return (
      <div className="dialogue dialogue-narrator" onClick={() => advance()} data-testid="dialogue-narrator">
        <div className="dialogue-body">
          <div className="speaker">{lang === "es" ? "Narrador" : "Narrator"}</div>
          <p>{withNyxName(line.text)}</p>
          <span className="advance">▼</span>
        </div>
      </div>
    );
  }

  const speakerLabel = line.name
    ? line.name
    : line.speaker === "player"
      ? playerDisplayName(lang)
      : line.speaker === "rescuer"
        ? store.hasFlag("rescuerNamedByPlayer") && store.data.rescuerName
          ? store.data.rescuerName
          : lang === "es"
            ? "Chica"
            : "Girl"
        : line.speaker === "nyx"
          ? store.data.nyxName
          : speakerName[lang][line.speaker] ?? line.speaker;

  const playerLine = line.speaker === "player";
  return (
    <div
      className={`dialogue${line.glitch ? " dialogue-glitch" : ""}${playerLine ? " dialogue-player" : ""}`}
      onClick={() => advance()}
    >
      <img className="portrait" src={portraitUrl(line.portrait)} alt="" />
      <div className="dialogue-body">
        <div className="speaker">{speakerLabel}</div>
        <p className={line.glitch ? "glitch-text" : undefined} data-text={line.glitch ? withNyxName(line.text) : undefined}>
          {withNyxName(line.text)}
        </p>
        {last && payload.choices ? (
          <div className="choices">
            {Object.entries(payload.choices).map(([id, label]) => (
              <button
                key={id}
                className="btn"
                onClick={(event) => {
                  event.stopPropagation();
                  advance(id);
                }}
              >
                {withNyxName(label)}
              </button>
            ))}
          </div>
        ) : (
          <span className="advance">▼</span>
        )}
      </div>
    </div>
  );
}
