import { useEffect, useState } from "react";
import { bus } from "../game/bus";
import { speakerName } from "../i18n/strings";
import { store } from "../state/store";
import type { DialogueLine } from "../i18n/dialogue";

interface DialoguePayload {
  lines: DialogueLine[];
  choices?: Record<string, string>;
}

export function DialogueBox() {
  const [payload, setPayload] = useState<DialoguePayload | null>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    return bus.on("dialogue", (raw) => {
      setPayload(raw as DialoguePayload);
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
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "e" || event.key === "E" || event.key === " " || event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        if (payload.choices && last) return;
        advance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [payload, index, last]);

  if (!payload) return null;
  const line = payload.lines[index];
  const lang = store.data.lang;

  return (
    <div className="dialogue" onClick={() => advance()}>
      <img className="portrait" src={`./game/portraits/${line.portrait}.png`} alt="" />
      <div className="dialogue-body">
        <div className="speaker">
          {line.speaker === "rescuer" ? store.data.rescuerName : speakerName[lang][line.speaker] ?? line.speaker}
        </div>
        <p>{line.text}</p>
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
                {label}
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
