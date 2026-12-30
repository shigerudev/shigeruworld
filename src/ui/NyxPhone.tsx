import { useEffect, useRef, useState, type ReactNode } from "react";
import { voiceForSpeaker, type BabbleVoice } from "../audio/babble";
import { nyxDisplayName, playerDisplayName, store, withNyxName } from "../state/store";
import { useTypewriter } from "./useTypewriter";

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
  /** Override babble for Nyx bubbles. Default: soft digital Nyx (not succubus). */
  nyxVoice?: BabbleVoice;
  children?: ReactNode;
}

function bubbleText(text: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`^${escaped}:\\s*`, "i"), "").replace(/^Nyx:\s*/i, "");
}

function voiceForFrom(from: NyxMessage["from"], nyxVoice: BabbleVoice): BabbleVoice {
  if (from === "nyx") return nyxVoice;
  if (from === "friend") return voiceForSpeaker("friend");
  return voiceForSpeaker("player");
}

function ActiveBubble({
  message,
  name,
  nyxVoice,
  completeRef,
  onDoneChange,
}: {
  message: NyxMessage;
  name: string;
  nyxVoice: BabbleVoice;
  completeRef: React.MutableRefObject<(() => void) | null>;
  onDoneChange: (done: boolean) => void;
}) {
  const full = bubbleText(withNyxName(message.text, name), name);
  const voice = voiceForFrom(message.from, nyxVoice);
  const { shown, done, complete } = useTypewriter(full, voice, true);
  useEffect(() => {
    completeRef.current = complete;
    return () => {
      completeRef.current = null;
    };
  }, [complete, completeRef]);
  useEffect(() => {
    onDoneChange(done);
  }, [done, onDoneChange]);
  return (
    <p className={`nyx-bubble ${message.from}`} data-testid="nyx-bubble" data-speaker={message.from} data-voice={voice}>
      {shown}
    </p>
  );
}

export function NyxPhone({
  messages,
  choices,
  onAdvance,
  portrait,
  playerPortrait,
  playerLabel,
  friendPortrait,
  friendLabel,
  channelLabel,
  displayName,
  variant = "nyx",
  nyxVoice = "nyx",
  children,
}: Props) {
  const lang = store.data.lang;
  const name = displayName?.trim() || nyxDisplayName();
  const advanceLabel = lang === "es" ? "Seguir" : "Continue";
  const choosing = Boolean(choices && choices.length > 0);
  const lastFrom = messages[messages.length - 1]?.from;
  const speaking = lastFrom === "player" && playerPortrait ? "player" : lastFrom === "friend" && friendPortrait ? "friend" : "nyx";
  const speakerNameLabel =
    speaking === "player" ? playerLabel || playerDisplayName(lang) : speaking === "friend" ? friendLabel || name : name;
  const speakerPortrait =
    speaking === "player" ? playerPortrait : speaking === "friend" ? friendPortrait : (portrait ?? "./__cursor/assets/portrait_nyx.png");
  const lastIndex = messages.length - 1;
  const completeRef = useRef<(() => void) | null>(null);
  const [typingDone, setTypingDone] = useState(Boolean(children) || messages.length === 0);

  useEffect(() => {
    setTypingDone(Boolean(children) || messages.length === 0);
  }, [messages, children, lastIndex]);

  const tryAdvance = (choice?: string) => {
    if (children) {
      onAdvance(choice);
      return;
    }
    if (!typingDone && !choice) {
      completeRef.current?.();
      return;
    }
    onAdvance(choice);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (children) return;
      if (choosing && choices) {
        if (!typingDone) {
          if (event.key === "e" || event.key === "E" || event.key === " " || event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            tryAdvance();
          }
          return;
        }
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
        tryAdvance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choosing, choices, onAdvance, children, typingDone]);

  return (
    <div
      className="nyx-stage"
      data-testid="nyx-phone"
      role="dialog"
      aria-label={name}
      onClick={() => {
        if (!choosing && !children) tryAdvance();
      }}
    >
      <div
        className={`nyx-phone buzz ${variant === "sms" ? "sms" : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          if (!choosing && !children) tryAdvance();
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
              {channelLabel && (
                <p className="phone-sms-label" data-testid="prologue-friend-channel">
                  {channelLabel}
                </p>
              )}
              <img className="nyx-phone-portrait" data-testid="nyx-portrait" data-speaker={speaking} src={speakerPortrait} alt={speakerNameLabel} />
              {(playerPortrait || friendPortrait) && (
                <p className="nyx-speaker" data-testid="nyx-speaker">
                  {speakerNameLabel}
                </p>
              )}
              <div className="nyx-phone-chat" data-testid="nyx-chat">
                {messages.map((message, index) =>
                  index === lastIndex ? (
                    <ActiveBubble
                      key={`${message.from}-${index}-${message.text}`}
                      message={message}
                      name={name}
                      nyxVoice={nyxVoice}
                      completeRef={completeRef}
                      onDoneChange={setTypingDone}
                    />
                  ) : (
                    <p key={`${message.from}-${index}`} className={`nyx-bubble ${message.from}`} data-testid="nyx-bubble" data-speaker={message.from}>
                      {bubbleText(withNyxName(message.text, name), name)}
                    </p>
                  ),
                )}
              </div>
              {choosing && choices && typingDone ? (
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
                typingDone && (
                  <button
                    type="button"
                    className="nyx-advance"
                    data-testid="nyx-advance"
                    onClick={(event) => {
                      event.stopPropagation();
                      tryAdvance();
                    }}
                  >
                    {advanceLabel} ▼
                  </button>
                )
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
