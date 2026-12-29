import { useEffect, useState } from "react";
import { bus } from "../game/bus";
import { cleanRescuerName, store } from "../state/store";
import { PlayerName } from "./PlayerName";

export function RescuerName() {
  const [open, setOpen] = useState(false);
  const lang = store.data.lang;

  useEffect(() => bus.on("rescuer-name", () => setOpen(true)), []);

  if (!open) return null;

  return (
    <PlayerName
      portrait="./game/portraits/rescuer_friendly.png"
      prompt={lang === "es" ? "¿Cómo se llama?" : "What is her name?"}
      label={lang === "es" ? "Nombre de la chica" : "Girl's name"}
      testId="rescuer-name"
      valueTestId="rescuer-name-value"
      letterPrefix="rescuer-letter"
      caseTestId="rescuer-name-case"
      backTestId="rescuer-name-back"
      okTestId="rescuer-name-ok"
      clean={cleanRescuerName}
      onDone={(name) => {
        setOpen(false);
        bus.emit("rescuer-name:done", name);
      }}
    />
  );
}
