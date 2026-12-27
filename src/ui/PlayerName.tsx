import { useEffect, useState } from "react";
import { cleanPlayerName, store } from "../state/store";

const LETTERS = [
  "A", "B", "C", "D", "E", "F", "G",
  "H", "I", "J", "K", "L", "M", "N",
  "Ñ", "O", "P", "Q", "R", "S", "T",
  "U", "V", "W", "X", "Y", "Z",
  "Á", "É", "Í", "Ó", "Ú",
];

interface Props {
  onDone: (name: string) => void;
}

export function PlayerName({ onDone }: Props) {
  const [name, setName] = useState("");
  const [lower, setLower] = useState(false);
  const lang = store.data.lang;
  const letters = lower ? LETTERS.map((letter) => letter.toLocaleLowerCase()) : LETTERS;

  const append = (letter: string) => {
    setName((value) => cleanPlayerName(`${value}${letter}`));
  };

  const confirm = (value: string) => {
    const cleaned = cleanPlayerName(value);
    if (!cleaned) return;
    onDone(cleaned);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Backspace") {
        event.preventDefault();
        setName((value) => value.slice(0, -1));
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        confirm(name);
        return;
      }
      if (event.key.length === 1 && /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]/.test(event.key)) {
        event.preventDefault();
        append(event.key);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [name]);

  return (
    <div className="player-name" data-testid="player-name" role="dialog" aria-label={lang === "es" ? "Tu nombre" : "Your name"}>
      <img className="player-name-hero" src="./game/portraits/player.png" alt="" />
      <div className="player-name-panel">
        <p className="player-name-prompt">{lang === "es" ? "¿Cómo te llamas?" : "What is your name?"}</p>
        <p className="player-name-value" data-testid="player-name-value">{name || "········"}</p>
        <div className="player-name-grid">
          {letters.map((letter) => (
            <button
              key={letter}
              type="button"
              className="btn"
              data-testid={`player-letter-${letter}`}
              onClick={() => append(letter)}
            >
              {letter}
            </button>
          ))}
        </div>
        <div className="player-name-actions">
          <button
            type="button"
            className="btn"
            data-testid="player-name-case"
            onClick={() => setLower((value) => !value)}
          >
            {lower ? "ABC" : "abc"}
          </button>
          <button type="button" className="btn" data-testid="player-name-back" onClick={() => setName((value) => value.slice(0, -1))}>
            {lang === "es" ? "Borrar" : "Delete"}
          </button>
          <button type="button" className="btn primary" data-testid="player-name-ok" disabled={!cleanPlayerName(name)} onClick={() => confirm(name)}>
            {lang === "es" ? "Listo" : "OK"}
          </button>
        </div>
      </div>
    </div>
  );
}
