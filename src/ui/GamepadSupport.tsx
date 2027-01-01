import { useEffect, useState, useSyncExternalStore } from "react";
import { bus } from "../game/bus";
import { store } from "../state/store";
import { gamepadUi, startGamepad } from "../input/gamepad";

const COPY = {
  es: {
    connected: "Control conectado",
    disconnected: "Control desconectado",
    title: "Controles",
    entry: "🎮 Controles",
    close: "Cerrar",
    rows: [
      ["Stick izq. / Cruceta", "Mover · elegir en menús"],
      ["A", "Hablar / aceptar"],
      ["B", "Cancelar / cerrar"],
      ["Start", "Abrir / cerrar ShigeruGear"],
      ["Select", "ShigeruGear (diario)"],
      ["Stick der.", "Desplazar textos y listas"],
      ["RB / RT", "Correr"],
      ["Y", "Silenciar / activar sonido"],
    ],
  },
  en: {
    connected: "Controller connected",
    disconnected: "Controller disconnected",
    title: "Controls",
    entry: "🎮 Controls",
    close: "Close",
    rows: [
      ["Left stick / D-pad", "Move · choose in menus"],
      ["A", "Talk / confirm"],
      ["B", "Cancel / close"],
      ["Start", "Open / close ShigeruGear"],
      ["Select", "ShigeruGear (diary)"],
      ["Right stick", "Scroll text and lists"],
      ["RB / RT", "Run"],
      ["Y", "Mute / unmute"],
    ],
  },
} as const;

export function GamepadSupport() {
  const state = useSyncExternalStore(gamepadUi.subscribe, gamepadUi.get, gamepadUi.get);
  const [, setTick] = useState(0);
  const [toast, setToast] = useState<{ connected: boolean } | null>(null);
  const [gearOpen, setGearOpen] = useState(false);

  useEffect(() => startGamepad(), []);
  useEffect(() => store.subscribe(() => setTick((v) => v + 1)), []);

  useEffect(() => bus.on("gamepad-toast", (payload) => {
    setToast(payload as { connected: boolean });
    window.setTimeout(() => setToast(null), 3200);
  }), []);

  useEffect(() => {
    if (!state.connected) return;
    const check = () => setGearOpen(Boolean(document.querySelector(".gear-screen")));
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, [state.connected]);

  if (!state.connected && !toast) return null;
  const lang = store.data.lang;
  const c = COPY[lang];

  return (
    <>
      {toast && (
        <div className="toast gamepad-toast" role="status" data-testid="gamepad-toast">
          <strong>🎮 {toast.connected ? c.connected : c.disconnected}</strong>
        </div>
      )}
      {state.connected && gearOpen && !state.legend && (
        <button
          type="button"
          className="btn gamepad-controls-entry"
          data-testid="gamepad-controls-entry"
          onClick={() => gamepadUi.setLegend(true)}
        >
          {c.entry}
        </button>
      )}
      {state.connected && state.legend && (
        <div className="gamepad-legend" role="dialog" aria-label={c.title} data-testid="gamepad-legend">
          <strong className="gamepad-legend-title">🎮 {c.title}</strong>
          <dl>
            {c.rows.map(([k, v]) => (
              <div key={k} className="gamepad-legend-row">
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <button type="button" className="btn" data-testid="gamepad-legend-close" onClick={() => gamepadUi.setLegend(false)}>
            {c.close} (B)
          </button>
        </div>
      )}
    </>
  );
}
