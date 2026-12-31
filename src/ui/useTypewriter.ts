import { useCallback, useEffect, useRef, useState } from "react";
import { babble, isBabbleChar, type BabbleVoice } from "../audio/babble";

/** ~30–45 chars/s — middle of Hugo's range, word-paced feel. */
const CPS = 38;
const MS_PER_CHAR = 1000 / CPS;
/** Typing speed multiplier (the Nyx déjà-vu replay types a bit faster). */
let rate = 1;
export function setDialogueRate(next: number): void {
  rate = next > 0 ? next : 1;
}
/** Blip roughly every two letters (skip spaces/punctuation). */
const BLIP_EVERY = 2;

export function useTypewriter(text: string, voice: BabbleVoice, enabled = true) {
  const [shown, setShown] = useState(() => (enabled ? "" : text));
  const [done, setDone] = useState(() => !enabled || text.length === 0);
  const indexRef = useRef(0);
  const letterCountRef = useRef(0);
  const textRef = useRef(text);
  const voiceRef = useRef(voice);
  textRef.current = text;
  voiceRef.current = voice;

  const complete = useCallback(() => {
    babble.stopAll();
    indexRef.current = textRef.current.length;
    setShown(textRef.current);
    setDone(true);
  }, []);

  useEffect(() => {
    babble.stopAll();
    indexRef.current = 0;
    letterCountRef.current = 0;
    if (!enabled) {
      setShown(text);
      setDone(true);
      return;
    }
    setShown("");
    setDone(text.length === 0);
    if (!text.length) return;

    let timer = 0;
    const tick = () => {
      const full = textRef.current;
      const next = indexRef.current + 1;
      indexRef.current = next;
      const ch = full[next - 1] ?? "";
      if (isBabbleChar(ch)) {
        letterCountRef.current += 1;
        if (letterCountRef.current % BLIP_EVERY === 1) babble.blip(voiceRef.current);
      }
      setShown(full.slice(0, next));
      if (next >= full.length) {
        setDone(true);
        return;
      }
      timer = window.setTimeout(tick, MS_PER_CHAR / rate);
    };
    timer = window.setTimeout(tick, MS_PER_CHAR / rate);
    return () => {
      window.clearTimeout(timer);
      babble.stopAll();
    };
  }, [text, voice, enabled]);

  return { shown, done, complete };
}
