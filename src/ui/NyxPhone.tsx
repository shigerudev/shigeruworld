import { useEffect, type ReactNode } from "react";
import { nyxDisplayName, playerDisplayName, store, withNyxName } from "../state/store";

export interface NyxChoice {
  id: string;
  label: string;
}

export interface NyxMessage {
  from: "nyx" | "player" | "friend";
  text: string;
}

interface Props {
  messages: NyxMessage[];
  choices?: NyxChoice[];
  onAdvance: (choice?: string) => void;
  portrait?: string;
  playerPortrait?: string;
  playerLabel?: string;
  friendPortrait?: string;
  friendLabel?: string;
  channelLabel?: string;
  displayName?: string;
  variant?: "nyx" | "sms";
  children?: ReactNode;
}

function bubbleText(text: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`^${escaped}:\\s*`, "i"), "").replace(/^Nyx:\s*/i, "");
}

export function NyxPhone({ messages, choices, onAdvance, portrait, playerPortrait, playerLabel, friendPortrait, friendLabel, channelLabel, displayName, variant = "nyx", children }: Props) {
  const lang = store.data.lang;
  const name = displayName?.trim() || nyxDisplayName();
  const advanceLabel = lang === "es" ? "Seguir" : "Continue";
  const choosing = Boolean(choices && choices.length > 0);
  const lastFrom = messages[messages.length - 1]?.from;
  const speaking = lastFrom === "player" && playerPortrait ? "player" : lastFrom === "friend" && friendPortrait ? "friend" : "nyx";
  const speakerName = speaking === "player" ? (playerLabel || playerDisplayName(lang)) : speaking === "friend" ? (friendLabel || name) : name;
  const speakerPortrait = speaking === "player" ? playerPortrait : speaking === "friend" ? friendPortrait : (portrait ?? "./__cursor/assets/portrait_nyx.png");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (children) return;
      if (choosing && choices) {
        if (event.key === "1" || event.key === "2") {
          event.preventDefault();
          event.stopPropagation();
          const choice = choices[event.key === "1" ? 0 : 1];
          if (choice) onAdvance(choice.id);
        }
        return;
      }
      if (event.key === "e" || event.key === "E" || event.key === " " || event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        onAdvance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choosing, choices, onAdvance, children]);

  return (
    <div
      className="nyx-stage"
      data-testid="nyx-phone"
      role="dialog"
      aria-label={name}
      onClick={() => {
        if (!choosing && !children) onAdvance();
      }}
    >
      <div
        className={`nyx-phone buzz ${variant === "sms" ? "sms" : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          if (!choosing && !children) onAdvance();
        }}
      >
        <img className="nyx-phone-frame" data-testid="nyx-phone-frame" src="./__cursor/assets/ui_nyx_phone.png" alt="" />
        <div className="nyx-phone-header" data-testid="nyx-header">
          <span className="nyx-status" aria-hidden="true" />
          <strong>{name.toLocaleUpperCase()}</strong>
        </div>
        <div className="nyx-phone-screen">
          {children ?? (
            <>
          {channelLabel && <p className="phone-sms-label" data-testid="prologue-friend-channel">{channelLabel}</p>}
          <img className="nyx-phone-portrait" data-testid="nyx-portrait" data-speaker={speaking} src={speakerPortrait} alt={speakerName} />
          {(playerPortrait || friendPortrait) && <p className="nyx-speaker" data-testid="nyx-speaker">{speakerName}</p>}
          <div className="nyx-phone-chat" data-testid="nyx-chat">
            {messages.map((message, index) => (
              <p key={`${message.from}-${index}`} className={`nyx-bubble ${message.from}`} data-testid="nyx-bubble" data-speaker={message.from}>
                {bubbleText(withNyxName(message.text, name), name)}
              </p>
            ))}
          </div>
          {choosing && choices ? (
            <div className="choices nyx-choices">
              {choices.map((choice, index) => (
                <button
                  key={choice.id}
                  type="button"
                  className="btn"
                  onClick={(event) => {
                    event.stopPropagation();
                    onAdvance(choice.id);
                  }}
                >
                  {index + 1}. {choice.label}
                </button>
              ))}
            </div>
          ) : (
            <button
              type="button"
              className="nyx-advance"
              data-testid="nyx-advance"
              onClick={(event) => {
                event.stopPropagation();
                onAdvance();
              }}
            >
              {advanceLabel} ▼
            </button>
          )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
