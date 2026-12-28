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
  portrait?: string;
  prompt?: string;
  label?: string;
  testId?: string;
  valueTestId?: string;
  letterPrefix?: string;
  caseTestId?: string;
  backTestId?: string;
  okTestId?: string;
  clean?: (value: unknown) => string;
}

export function PlayerName({
  onDone,
  portrait = "./game/portraits/player.png",
  prompt,
  label,
  testId = "player-name",
  valueTestId = "player-name-value",
  letterPrefix = "player-letter",
  caseTestId = "player-name-case",
  backTestId = "player-name-back",
  okTestId = "player-name-ok",
  clean = cleanPlayerName,
}: Props) {
  const [name, setName] = useState("");
  const [lower, setLower] = useState(false);
  const lang = store.data.lang;
  const letters = lower ? LETTERS.map((letter) => letter.toLocaleLowerCase()) : LETTERS;
  const heading = prompt ?? (lang === "es" ? "¿Cómo te llamas?" : "What is your name?");

  const append = (letter: string) => {
    setName((value) => clean(`${value}${letter}`));
  };

  const confirm = (value: string) => {
    const cleaned = clean(value);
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
    <div className="player-name" data-testid={testId} role="dialog" aria-label={label ?? heading}>
      <img className="player-name-hero" src={portrait} alt="" />
      <div className="player-name-panel">
        <p className="player-name-prompt">{heading}</p>
        <p className="player-name-value" data-testid={valueTestId}>{name || "········"}</p>
        <div className="player-name-grid">
          {letters.map((letter) => (
            <button
              key={letter}
              type="button"
              className="btn"
              data-testid={`${letterPrefix}-${letter}`}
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
            data-testid={caseTestId}
            onClick={() => setLower((value) => !value)}
          >
            {lower ? "ABC" : "abc"}
          </button>
          <button type="button" className="btn" data-testid={backTestId} onClick={() => setName((value) => value.slice(0, -1))}>
            {lang === "es" ? "Borrar" : "Delete"}
          </button>
          <button type="button" className="btn primary" data-testid={okTestId} disabled={!clean(name)} onClick={() => confirm(name)}>
            {lang === "es" ? "Listo" : "OK"}
          </button>
        </div>
      </div>
    </div>
  );
}
