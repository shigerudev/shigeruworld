import { useEffect, useState } from "react";
import { bus } from "../game/bus";
import { cleanRescuerName, store } from "../state/store";

const LETTERS = [
  "A", "B", "C", "D", "E", "F", "G",
  "H", "I", "J", "K", "L", "M", "N",
  "Ñ", "O", "P", "Q", "R", "S", "T",
  "U", "V", "W", "X", "Y", "Z",
  "Á", "É", "Í", "Ó", "Ú",
];

export function RescuerName() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const lang = store.data.lang;

  useEffect(() => bus.on("rescuer-name", () => {
    setName("");
    setOpen(true);
  }), []);

  useEffect(() => {
    if (!open) return;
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
        setName((value) => cleanRescuerName(`${value}${event.key.toLocaleUpperCase()}`));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, name]);

  const confirm = (value: string) => {
    const cleaned = cleanRescuerName(value);
    if (!cleaned) return;
    setOpen(false);
    bus.emit("rescuer-name:done", cleaned);
  };

  if (!open) return null;

  return (
    <div className="rescuer-name" data-testid="rescuer-name" role="dialog" aria-label={lang === "es" ? "Nombre de la chica" : "Girl's name"}>
      <img className="rescuer-name-girl" src="./game/portraits/rescuer.png" alt="" />
      <div className="rescuer-name-panel">
        <p className="rescuer-name-prompt">{lang === "es" ? "¿Cómo se llama?" : "What is her name?"}</p>
        <p className="rescuer-name-value" data-testid="rescuer-name-value">{name || "········"}</p>
        <div className="rescuer-name-grid">
          {LETTERS.map((letter) => (
            <button
              key={letter}
              type="button"
              className="btn"
              data-testid={`rescuer-letter-${letter}`}
              onClick={() => setName((value) => cleanRescuerName(`${value}${letter}`))}
            >
              {letter}
            </button>
          ))}
        </div>
        <div className="rescuer-name-actions">
          <button type="button" className="btn" data-testid="rescuer-name-back" onClick={() => setName((value) => value.slice(0, -1))}>
            {lang === "es" ? "Borrar" : "Delete"}
          </button>
          <button type="button" className="btn primary" data-testid="rescuer-name-ok" disabled={!cleanRescuerName(name)} onClick={() => confirm(name)}>
            {lang === "es" ? "Listo" : "OK"}
          </button>
        </div>
      </div>
    </div>
  );
}
