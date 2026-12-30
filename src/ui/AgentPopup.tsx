import { useEffect, useRef } from "react";
import type { AgentId } from "../i18n/gearGuide";
import { speakerName } from "../i18n/strings";
import { store, withNyxName } from "../state/store";
import { useTypewriter } from "./useTypewriter";

interface Props {
  agent: AgentId;
  text: string;
  onOpen: () => void;
  onDismiss: () => void;
  /** Auto-dismiss ms; default ~4.5s */
  ttlMs?: number;
}

export function AgentPopup({ agent, text, onOpen, onDismiss, ttlMs = 4500 }: Props) {
  const lang = store.data.lang;
  const full = withNyxName(text);
  const { shown, done, complete } = useTypewriter(full, "agent", true);
  const dismissed = useRef(false);

  const finish = (open: boolean) => {
    if (dismissed.current) return;
    dismissed.current = true;
    complete();
    if (open) onOpen();
    else onDismiss();
  };

  useEffect(() => {
    const timer = window.setTimeout(() => finish(false), ttlMs);
    return () => window.clearTimeout(timer);
  }, [ttlMs]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "g" || event.key === "G") {
        event.preventDefault();
        event.stopPropagation();
        finish(true);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  return (
    <button
      type="button"
      className="agent-popup"
      data-testid="agent-popup"
      data-agent={agent}
      onClick={() => finish(true)}
    >
      <img src={`./game/portraits/${agent}.png`} alt="" />
      <div className="agent-popup-body">
        <strong>{speakerName[lang][agent]}</strong>
        <p data-testid="agent-popup-text">{shown}{!done ? "" : ""}</p>
      </div>
    </button>
  );
}
