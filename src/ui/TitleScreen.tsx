import { store } from "../state/store";
import { t } from "../i18n/strings";

interface Props {
  onPlay: (fresh: boolean) => void;
}

export function TitleScreen({ onPlay }: Props) {
  const lang = store.data.lang;
  const hasSave = store.hasSave();

  return (
    <div className="title-screen">
      <img className="title-art" src="./assets/ui/title_screen.png" alt="SHIGERU WORLD" />
      <div className="title-panel">
        <p className="eyebrow">shigeru.dev</p>
        <h1>SHIGERU WORLD</h1>
        <p className="title-sub">
          {lang === "es"
            ? "Un RPG cozy para conocer a Hugo y traer a todas las mascotas a casa."
            : "A cozy RPG to meet Hugo and bring every pet home."}
        </p>
        <div className="title-actions">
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
          <button className="btn" onClick={() => store.toggleLang()}>
            {t(lang, "langToggle")}
          </button>
          <button className="btn" onClick={() => store.toggleMute()}>
            {store.data.muted ? t(lang, "unmute") : t(lang, "mute")}
          </button>
        </div>
        <p className="hint">{t(lang, "titleHint")}</p>
      </div>
    </div>
  );
}
