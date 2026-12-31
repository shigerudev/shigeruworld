import { memoryCopy, t } from "../i18n/strings";
import { store, type MemoryId } from "../state/store";
import { bus } from "../game/bus";

const TROPHIES: Array<{ memory: MemoryId; icon: string }> = [
  { memory: "sentinell", icon: "badge_repair" },
  { memory: "aura", icon: "badge_design" },
  { memory: "churn", icon: "badge_developer" },
  { memory: "cuchulink", icon: "badge_home" },
  { memory: "trustlink", icon: "badge_justice" },
  { memory: "kaikei", icon: "badge_pets" },
];

interface Props {
  onClose: () => void;
}

export function HugoPC({ onClose }: Props) {
  const lang = store.data.lang;

  const unlock = (memory: MemoryId) => {
    if (store.unlockMemory(memory)) {
      bus.emit("toast", { title: t(lang, "toastMemory"), body: memoryCopy[lang][memory].title });
      bus.emit("memory", memory);
    }
  };

  return (
    <div className="overlay hugo-pc-overlay">
      <div className="pc">
        <img className="pc-art" src="./game/ui/hugo_pc.png" alt="" />
        <div className="pc-screen">
          <header>
            <h2>{t(lang, "pcTitle")}</h2>
            <button className="btn" onClick={onClose}>
              {t(lang, "pcClose")}
            </button>
          </header>
          <div className="panel-body">
          <div className="pc-grid">
            <img className="pc-portrait" src="./game/portraits/hugo.png" alt="Hugo" />
            <section>
              <h3>{t(lang, "pcBioTitle")}</h3>
              <p>{memoryCopy[lang].identity.body}</p>
              <p>{memoryCopy[lang].psychologist.body}</p>
              <p>{memoryCopy[lang].developer.body}</p>
            </section>
          </div>
          <section>
            <h3>{t(lang, "pcSkillsTitle")}</h3>
            <p>{memoryCopy[lang].philosophy.body}</p>
            <p>{memoryCopy[lang].ataraxia.body}</p>
          </section>
          <section>
            <h3>{t(lang, "pcTrophies")}</h3>
            <div className="trophy-row">
              {TROPHIES.map((trophy) => (
                <button key={trophy.memory} className="trophy" onClick={() => unlock(trophy.memory)}>
                  <img src={`./game/icons/${trophy.icon}.png`} alt="" />
                  <span>{memoryCopy[lang][trophy.memory].title}</span>
                </button>
              ))}
            </div>
            <p className="mono">{memoryCopy[lang].sos.body}</p>
          </section>
          <section className="pc-links">
            <h3>{t(lang, "pcLinks")}</h3>
            <div className="link-row">
              <a href="https://shigeru.dev" target="_blank" rel="noreferrer">
                {t(lang, "pcSite")}
              </a>
              <a href="https://www.linkedin.com/in/shigerudev/" target="_blank" rel="noreferrer">
                {t(lang, "pcLinkedin")}
              </a>
            </div>
          </section>
          </div>
        </div>
      </div>
    </div>
  );
}
