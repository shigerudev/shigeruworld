import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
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

export interface NyxPhoneHandle {
  /** Complete typewriter or fire Seguir / notify parent; no-op for choice rows (use 1/2). */
  tryAdvance: () => void;
  typingDone: boolean;
  choosing: boolean;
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
  /** Parent owns Enter/Space (e.g. dual phone+dialogue gate). */
  disableKeys?: boolean;
  /** When true, phone still needs a Seguir/choice — blink the indicator. Default true. */
  pending?: boolean;
  handleRef?: MutableRefObject<NyxPhoneHandle | null>;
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

function messagesFingerprint(messages: NyxMessage[]): string {
  return messages.map((message) => `${message.from}\u0000${message.text}`).join("\u0001");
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
  completeRef: MutableRefObject<(() => void) | null>;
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
  disableKeys = false,
  pending = true,
  handleRef,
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
  const fingerprint = messagesFingerprint(messages);
  const completeRef = useRef<(() => void) | null>(null);
  const typingDoneRef = useRef(Boolean(children) || messages.length === 0);
  const [typingDone, setTypingDone] = useState(Boolean(children) || messages.length === 0);
  const onAdvanceRef = useRef(onAdvance);
  onAdvanceRef.current = onAdvance;

  const setDone = useCallback((done: boolean) => {
    typingDoneRef.current = done;
    setTypingDone(done);
  }, []);

  // Reset only when message *content* changes — not when the parent passes a new array reference
  // (dual-gate setState was wiping typingDone and hiding Seguir forever).
  useEffect(() => {
    setDone(Boolean(children) || messages.length === 0);
  }, [fingerprint, children, lastIndex, setDone]);

  const tryAdvance = (choice?: string) => {
    if (children) {
      // Panel buttons own completion; keyboard may still nudge via onAdvance for Seguir-less dual steps.
      onAdvanceRef.current(choice);
      return;
    }
    if (!typingDoneRef.current && !choice) {
      completeRef.current?.();
      // Force done even if the bubble was already complete (stale typingDone after parent re-render).
      setDone(true);
      return;
    }
    // Choice rows require an explicit id (or 1/2) — never skip with bare Enter.
    if (choosing && !choice) return;
    // Parent cleared pending after this side finished (dual gate) — ignore extra Seguir taps.
    if (!pending && !choice) return;
    onAdvanceRef.current(choice);
  };

  useEffect(() => {
    if (!handleRef) return;
    handleRef.current = {
      tryAdvance: () => tryAdvance(),
      typingDone,
      choosing,
    };
    return () => {
      handleRef.current = null;
    };
  }, [handleRef, typingDone, choosing, children, pending]);

  useEffect(() => {
    if (disableKeys || children) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (choosing && choices) {
        if (!typingDoneRef.current) {
          if (event.key === "e" || event.key === "E" || event.key === " " || event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            tryAdvance();
          }
          return;
        }
        if (event.key === "1" || event.key === "2") {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          const choice = choices[event.key === "1" ? 0 : 1];
          if (choice) onAdvanceRef.current(choice.id);
        }
        return;
      }
      if (event.key === "e" || event.key === "E" || event.key === " " || event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        tryAdvance();
      }
    };
    // Capture phase so the phone wins over Phaser/world Enter handlers.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [choosing, choices, children, typingDone, disableKeys, pending]);

  /** Blink only while this side still needs input (parent clears `pending` after phone completes in dual-gate). */
  const showBlink = !children && typingDone && pending;

  return (
    <div
      className="nyx-stage"
      data-testid="nyx-phone"
      data-pending={pending && !children ? "1" : "0"}
      data-typing-done={typingDone ? "1" : "0"}
      role="dialog"
      aria-label={name}
      onClick={() => {
        if (children) return;
        // Always allow typewriter skip on the phone, including choice rows.
        if (!typingDoneRef.current || !choosing) tryAdvance();
      }}
    >
      <div
        className={`nyx-phone buzz ${variant === "sms" ? "sms" : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          if (children) return;
          if (!typingDoneRef.current || !choosing) tryAdvance();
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
                      onDoneChange={setDone}
                    />
                  ) : (
                    <p key={`${message.from}-${index}`} className={`nyx-bubble ${message.from}`} data-testid="nyx-bubble" data-speaker={message.from}>
                      {bubbleText(withNyxName(message.text, name), name)}
                    </p>
                  ),
                )}
              </div>
              {choosing && choices && typingDone && pending ? (
                <div className="choices nyx-choices">
                  {choices.map((choice, index) => (
                    <button
                      key={choice.id}
                      type="button"
                      className="btn"
                      data-testid={`nyx-phone-choice-${choice.id}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onAdvanceRef.current(choice.id);
                      }}
                    >
                      {index + 1}. {choice.label}
                    </button>
                  ))}
                  {showBlink && <span className="nyx-pending-dot blink" data-testid="nyx-pending" aria-hidden />}
                </div>
              ) : (
                typingDone &&
                pending && (
                  <button
                    type="button"
                    className={`nyx-advance${showBlink ? " blink" : ""}`}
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
