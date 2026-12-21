import { useEffect } from "react";
import { store } from "../state/store";

export interface NyxChoice {
  id: string;
  label: string;
}

export interface NyxMessage {
  from: "nyx" | "player";
  text: string;
}

interface Props {
  messages: NyxMessage[];
  choices?: NyxChoice[];
  onAdvance: (choice?: string) => void;
}

function bubbleText(text: string): string {
  return text.replace(/^Nyx:\s*/i, "");
}

export function NyxPhone({ messages, choices, onAdvance }: Props) {
  const lang = store.data.lang;
  const advanceLabel = lang === "es" ? "Seguir" : "Continue";
  const choosing = Boolean(choices && choices.length > 0);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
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
  }, [choosing, choices, onAdvance]);

  return (
    <div
      className="nyx-stage"
      data-testid="nyx-phone"
      role="dialog"
      aria-label="NYX"
      onClick={() => {
        if (!choosing) onAdvance();
      }}
    >
      <div
        className="nyx-phone buzz"
        onClick={(event) => {
          event.stopPropagation();
          if (!choosing) onAdvance();
        }}
      >
        <img className="nyx-phone-frame" data-testid="nyx-phone-frame" src="./__cursor/assets/ui_nyx_phone.png" alt="" />
        <div className="nyx-phone-header" data-testid="nyx-header">
          <span className="nyx-status" aria-hidden="true" />
          <strong>NYX</strong>
        </div>
        <div className="nyx-phone-screen">
          <img className="nyx-phone-portrait" data-testid="nyx-portrait" src="./__cursor/assets/portrait_nyx.png" alt="Nyx" />
          <div className="nyx-phone-chat" data-testid="nyx-chat">
            {messages.map((message, index) => (
              <p key={`${message.from}-${index}`} className={`nyx-bubble ${message.from}`} data-testid="nyx-bubble">
                {bubbleText(message.text)}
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
        </div>
      </div>
    </div>
  );
}
