import { useEffect, useMemo, useState } from "react";
import { voiceForSpeaker } from "../audio/babble";
import { bus } from "../game/bus";
import { speakerName } from "../i18n/strings";
import { playerDisplayName, store, withNyxName } from "../state/store";
import type { DialogueLine } from "../i18n/dialogue";
import { isPortraitMobile } from "./isPortraitMobile";
import { NyxPhone } from "./NyxPhone";
import { useTypewriter } from "./useTypewriter";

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
  if (key === "dexter") return "./game/portraits/dexter_v2.png";
  if (key === "sheldon") return "./game/portraits/sheldon_v2.png";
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

function speakerLabelFor(line: DialogueLine, lang: "es" | "en"): string {
  if (line.name) return line.name;
  if (line.speaker === "player") return playerDisplayName(lang);
  if (line.speaker === "rescuer") {
    if (store.hasFlag("rescuerNamedByPlayer") && store.data.rescuerName) return store.data.rescuerName;
    return lang === "es" ? "Chica" : "Girl";
  }
  if (line.speaker === "nyx") return store.data.nyxName;
  if (line.speaker === "narrator") return lang === "es" ? "Narrador" : "Narrator";
  return speakerName[lang][line.speaker] ?? line.speaker;
}

function PhoneNyxLine({
  line,
  last,
  choices,
  onAdvance,
}: {
  line: DialogueLine;
  last: boolean;
  choices?: Record<string, string>;
  onAdvance: (choice?: string) => void;
}) {
  const text = withNyxName(line.text);
  const messages = useMemo(() => [{ from: "nyx" as const, text }], [text]);
  const phoneChoices = useMemo(() => {
    if (!last || !choices) return undefined;
    return Object.entries(choices).map(([id, label]) => ({ id, label: withNyxName(label) }));
  }, [last, choices]);
  return <NyxPhone messages={messages} choices={phoneChoices} onAdvance={onAdvance} nyxVoice="nyx" />;
}

function MapDialogueLine({
  line,
  last,
  choices,
  onAdvance,
}: {
  line: DialogueLine;
  last: boolean;
  choices?: Record<string, string>;
  onAdvance: (choice?: string) => void;
}) {
  const lang = store.data.lang;
  const fullText = withNyxName(line.text);
  const voice = voiceForSpeaker(line.speaker, line.portrait);
  const { shown, done, complete } = useTypewriter(fullText, voice, true);
  const speakerLabel = speakerLabelFor(line, lang);
  const playerLine = line.speaker === "player";
  const narrator = line.speaker === "narrator";

  const activate = (choice?: string) => {
    if (!done) {
      complete();
      return;
    }
    onAdvance(choice);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (choices && last) {
        if (!done) {
          if (event.key === "e" || event.key === "E" || event.key === " " || event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            complete();
          }
          return;
        }
        if (event.key === "1" || event.key === "2") {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          const ids = Object.keys(choices);
          const id = ids[event.key === "1" ? 0 : 1];
          if (id) onAdvance(id);
        }
        return;
      }
      if (event.key === "e" || event.key === "E" || event.key === " " || event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        activate();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [line, last, choices, done, complete, onAdvance]);

  // Portrait phones: a tap on the scene behind the box also completes / advances.
  useEffect(() => {
    const onTap = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!isPortraitMobile() || !target || target.closest("button, a, .dialogue")) return;
      if (target.closest(".game-host, .story-catharsis, .nyx-ending")) activate();
    };
    document.addEventListener("click", onTap);
    return () => document.removeEventListener("click", onTap);
  }, [done, complete, onAdvance]);

  if (narrator) {
    return (
      <div className="dialogue dialogue-narrator" onClick={() => activate()} data-testid="dialogue-narrator">
        <div className="dialogue-body">
          <div className="speaker">{speakerLabel}</div>
          <p data-testid="dialogue-text">{shown}</p>
          {done && <span className="advance">▼</span>}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`dialogue${line.glitch ? " dialogue-glitch" : ""}${playerLine ? " dialogue-player" : ""}`}
      onClick={() => activate()}
      data-testid="dialogue"
      data-speaker={line.speaker}
      data-voice={voice}
    >
      <img className="portrait" src={portraitUrl(line.portrait)} alt="" />
      <div className="dialogue-body">
        <div className="speaker">{speakerLabel}</div>
        <p
          className={line.glitch ? "glitch-text" : undefined}
          data-text={line.glitch ? fullText : undefined}
          data-testid="dialogue-text"
        >
          {shown}
        </p>
        {done && fullText.includes("@dextergatito") && (
          <a
            href="https://www.instagram.com/dextergatito/"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="dexter-instagram"
            onClick={(event) => event.stopPropagation()}
            style={{ display: "inline-block", marginTop: 8, color: "#7ef9ff", textDecoration: "underline", fontWeight: 600 }}
          >
            {lang === "es" ? "Abrir su Instagram" : "Open his Instagram"} ↗
          </a>
        )}
        {last && choices && done ? (
          <div className="choices">
            {Object.entries(choices).map(([id, label]) => (
              <button
                key={id}
                className="btn"
                onClick={(event) => {
                  event.stopPropagation();
                  onAdvance(id);
                }}
              >
                {withNyxName(label)}
              </button>
            ))}
          </div>
        ) : (
          done && <span className="advance">▼</span>
        )}
      </div>
    </div>
  );
}

function DialogueLineView(props: {
  line: DialogueLine;
  last: boolean;
  choices?: Record<string, string>;
  onAdvance: (choice?: string) => void;
}) {
  const { line } = props;
  if (line.speaker === "nyx" && (!line.portrait || line.portrait === "nyx")) {
    return <PhoneNyxLine {...props} />;
  }
  return <MapDialogueLine {...props} />;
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

  if (!payload) return null;
  const line = payload.lines[index];

  return (
    <DialogueLineView
      key={`${index}:${line.speaker}:${line.text}`}
      line={line}
      last={last}
      choices={last ? payload.choices : undefined}
      onAdvance={advance}
    />
  );
}
