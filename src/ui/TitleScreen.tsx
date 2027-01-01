import { useEffect, useState } from "react";
import { store } from "../state/store";
import { t } from "../i18n/strings";
import { isPortraitMobile, onPortraitChange } from "./isPortraitMobile";
import { gamepadUi } from "../input/gamepad";
import { useSyncExternalStore } from "react";

interface Props {
  onPlay: (fresh: boolean) => void;
}

export function TitleScreen({ onPlay }: Props) {
  const lang = store.data.lang;
  const hasSave = store.hasSave();
  const [menu, setMenu] = useState(false);
  const [portrait, setPortrait] = useState(() => isPortraitMobile());
  const pad = useSyncExternalStore(gamepadUi.subscribe, gamepadUi.get, gamepadUi.get);

  useEffect(() => onPortraitChange(setPortrait), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        setMenu(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="title-screen" onClick={() => setMenu(true)}>
      <img
        className="title-art"
        src={portrait ? "./game/ui/mobile/title_screen_portrait.webp" : "./assets/ui/title_screen.png"}
        onError={(e) => {
          const img = e.currentTarget;
          if (!img.dataset.fallback) {
            img.dataset.fallback = "1";
            img.src = "./assets/ui/title_screen.png";
          }
        }}
        alt="SHIGERU WORLD"
      />
      <div className="title-tools" onClick={(event) => event.stopPropagation()}>
        <button className="title-pill" onClick={() => store.toggleLang()}>
          {lang.toUpperCase()}
        </button>
        <button className="title-pill" onClick={() => store.toggleMute()}>
          {store.data.muted ? t(lang, "unmute") : t(lang, "mute")}
        </button>
      </div>
      {menu ? (
        <div className="title-menu" onClick={(event) => event.stopPropagation()}>
          <button className="btn primary" onClick={() => onPlay(!hasSave)}>
            {hasSave ? t(lang, "titleContinue") : t(lang, "titleStart")}
          </button>
          {hasSave && (
            <button
              className="btn"
              onClick={() => {
                if (window.confirm(t(lang, "newGameConfirm"))) onPlay(true);
              }}
            >
              {t(lang, "titleNew")}
            </button>
          )}
        </div>
      ) : (
        <p className="title-prompt">{pad.active ? (lang === "es" ? "Pulsa A para empezar" : "Press A to start") : t(lang, "titlePrompt")}</p>
      )}
    </div>
  );
}
